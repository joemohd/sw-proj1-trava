import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Airport } from '../database/schemas/airport.schema.js';
import { City } from '../database/schemas/city.schema.js';
import { BookingStatus, FlightBooking } from '../database/schemas/expense.schema.js';
import { Flight, SeatAvailability } from '../database/schemas/flight.schema.js';
import { Airline } from '../database/schemas/provider.schema.js';
import { AirlinesService } from './airlines.service.js';
import { FlightBookingsQueryDto, FlightBookingsReportDto } from './dto/flight-bookings-report.dto.js';
import { utcToLocal } from './flight-time.js';
import { PAGE_SIZE } from './flights.constants.js';
import {
  MANIFEST_CSV_HEADER,
  MANIFEST_STATUSES,
  ManifestBooking,
  manifestEntry,
  manifestFilename,
  manifestRows,
  toCsv,
} from './passenger-manifest.js';

export interface PassengerManifestExport {
  filename: string;
  csv: string;
}

interface FlightRecord extends Flight {
  _id: Types.ObjectId;
}

interface AirlineIataCodeRecord {
  iataCode: string;
}

interface AirportCityIdRecord {
  cityId: Types.ObjectId;
}

interface CityTimeZoneRecord {
  timeZone?: string;
}

const MANIFEST_FIELDS = 'reference status segments.flightId segments.cabinName segments.seats passengers.fullName passengers.type passengers.extraBagWeights';

@Injectable()
export class FlightManifestService {
  constructor(
    @InjectModel(Flight.name) private readonly flightModel: Model<Flight>,
    @InjectModel(FlightBooking.name) private readonly bookingModel: Model<FlightBooking>,
    @InjectModel(Airline.name) private readonly airlineModel: Model<Airline>,
    @InjectModel(Airport.name) private readonly airportModel: Model<Airport>,
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    private readonly airlinesService: AirlinesService,
  ) {}

  async listBookings(flightId: string, moderatorId: string, query: FlightBookingsQueryDto): Promise<FlightBookingsReportDto> {
    const flight = await this.findOwnedFlight(flightId, moderatorId);
    const page = query.page ?? 1;
    const filter = { 'segments.flightId': flight._id, status: { $in: MANIFEST_STATUSES } };

    const [bookings, total, affectedBookingCount] = await Promise.all([
      this.bookingModel
        .find(filter)
        .select(MANIFEST_FIELDS)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean<ManifestBooking[]>()
        .exec(),
      this.bookingModel.countDocuments(filter).exec(),
      this.bookingModel.countDocuments({
        'segments.flightId': flight._id,
        status: { $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT] },
      }).exec(),
    ]);

    return {
      flightId: flight._id.toString(),
      cabins: flight.cabins.map((cabin) => ({
        name: cabin.name,
        seatCount: cabin.seats.length,
        availableSeats: cabin.seats.filter((seat) => seat.availability === SeatAvailability.AVAILABLE).length,
      })),
      items: bookings.map((booking) => manifestEntry(booking, flight._id)),
      page,
      pageSize: PAGE_SIZE,
      total,
      affectedBookingCount,
    };
  }

  async exportPassengers(flightId: string, moderatorId: string): Promise<PassengerManifestExport> {
    const flight = await this.findOwnedFlight(flightId, moderatorId);
    const bookings = await this.bookingModel
      .find({ 'segments.flightId': flight._id, status: { $in: MANIFEST_STATUSES } })
      .select(MANIFEST_FIELDS)
      .sort({ createdAt: 1, _id: 1 })
      .lean<ManifestBooking[]>()
      .exec();

    const csv = toCsv(MANIFEST_CSV_HEADER, manifestRows(bookings.map((booking) => manifestEntry(booking, flight._id))));
    const airline = await this.airlineModel.findById(flight.airlineId).select('iataCode').lean<AirlineIataCodeRecord>().exec();
    const localDate = utcToLocal(flight.departure.timestamp, await this.departureZone(flight)).slice(0, 10);
    return { filename: manifestFilename(airline?.iataCode ?? '', flight.number, localDate), csv };
  }

  private async findOwnedFlight(flightId: string, moderatorId: string): Promise<FlightRecord> {
    if (!isValidObjectId(flightId)) {
      throw new NotFoundException('Flight not found.');
    }
    const flight = await this.flightModel.findById(flightId).lean<FlightRecord>().exec();
    if (!flight) {
      throw new NotFoundException('Flight not found.');
    }
    await this.airlinesService.findOwnedAirline(flight.airlineId.toString(), moderatorId);
    return flight;
  }

  private async departureZone(flight: FlightRecord): Promise<string> {
    const airport = await this.airportModel.findById(flight.departure.airportId).select('cityId').lean<AirportCityIdRecord>().exec();
    let city: CityTimeZoneRecord | null = null;
    if (airport) {
      city = await this.cityModel.findById(airport.cityId).select('timeZone').lean<CityTimeZoneRecord>().exec();
    }
    return city?.timeZone ?? 'UTC';
  }
}
