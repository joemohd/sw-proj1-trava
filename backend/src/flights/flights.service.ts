import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Airport } from '../database/schemas/airport.schema.js';
import { City } from '../database/schemas/city.schema.js';
import { BookingStatus, FlightBooking } from '../database/schemas/expense.schema.js';
import { Cabin, Flight, FlightStatus, Seat, SeatAvailability } from '../database/schemas/flight.schema.js';
import { NotificationType } from '../database/schemas/notification.schema.js';
import { ProviderStatus } from '../database/schemas/provider.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RefundsService } from '../payments/refunds.service.js';
import { AirlinesService } from './airlines.service.js';
import {
  assertNoRowOverlap,
  assertRowOrder,
  buildCabins,
  layoutOf,
  RowRange,
  rowRangeOf,
  rowsBetween,
  seatsForRows,
} from './cabin-seats.js';
import { CreateCabinDto, CreateFlightDto } from './dto/create-flight.dto.js';
import { FlightResponseDto } from './dto/flight-response.dto.js';
import {
  ListMyFlightsQueryDto,
  ModeratorFlightItemDto,
  ModeratorFlightsPageDto,
} from './dto/list-my-flights.dto.js';
import { UpdateCabinDto } from './dto/update-cabin.dto.js';
import { UpdateFlightDto } from './dto/update-flight.dto.js';
import { localDayBoundsUtc, localToUtc, utcToLocal } from './flight-time.js';

interface AirportCityRecord {
  _id: Types.ObjectId;
  cityId: Types.ObjectId;
}

interface AirportSummaryRecord {
  _id: Types.ObjectId;
  name: string;
  iataCode: string;
  cityId: Types.ObjectId;
}

interface CityZoneRecord {
  _id: Types.ObjectId;
  timeZone?: string;
}

interface FlightRecord extends Flight {
  _id: Types.ObjectId;
}

interface FlightBookingRecord extends FlightBooking {
  _id: Types.ObjectId;
}

interface MongoErrorLike {
  code?: number;
}

interface AirportTimeZones {
  departure: string;
  arrival: string;
}

interface ConfirmedBookingNoticeRecord {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  reference?: string;
  name?: string;
}

const FLIGHT_NOT_FOUND = 'Flight not found.';
const TAKEN_SEATS = [SeatAvailability.HELD, SeatAvailability.BOOKED];

const isDuplicateKeyError = (error: unknown) => (error as MongoErrorLike | null)?.code === 11000;
const existingRanges = (cabins: Cabin[]) => cabins.map(rowRangeOf).filter((range): range is RowRange => range !== null);
const flightChangedError = () =>
  new ConflictException(
    'The flight changed while saving (a seat was held or booked, a cabin changed, or the flight was cancelled). Reload it and try again.',
  );

@Injectable()
export class FlightsService {
  private readonly logger = new Logger(FlightsService.name);

  constructor(
    @InjectModel(Flight.name) private readonly flightModel: Model<Flight>,
    @InjectModel(Airport.name) private readonly airportModel: Model<Airport>,
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    private readonly airlinesService: AirlinesService,
    @Optional() @InjectModel(FlightBooking.name) private readonly bookingModel?: Model<FlightBooking>,
    @Optional() private readonly refundsService?: RefundsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async listMine(moderatorId: string, query: ListMyFlightsQueryDto): Promise<ModeratorFlightsPageDto> {
    const airline = await this.airlinesService.findAirlineForModerator(moderatorId);
    const page = query.page ?? 1;
    const pageSize = 10;
    const now = new Date();

    const filter: Record<string, unknown> = { airlineId: airline._id };
    if (query.status === FlightStatus.SCHEDULED) {
      filter.status = FlightStatus.SCHEDULED;
      filter['departure.timestamp'] = { $gt: now };
    } else if (query.status === FlightStatus.DEPARTED) {
      filter.$or = [
        { status: FlightStatus.DEPARTED },
        { status: FlightStatus.SCHEDULED, 'departure.timestamp': { $lte: now } },
      ];
    } else if (query.status === FlightStatus.CANCELLED) {
      filter.status = FlightStatus.CANCELLED;
    }

    const [flights, total] = await Promise.all([
      this.flightModel
        .find(filter)
        .sort({ 'departure.timestamp': -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean<FlightRecord[]>()
        .exec(),
      this.flightModel.countDocuments(filter).exec(),
    ]);

    const items = await this.toModeratorFlightItems(flights, now);
    return {
      items,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getMineById(flightId: string, moderatorId: string): Promise<ModeratorFlightItemDto> {
    if (!isValidObjectId(flightId)) {
      throw new NotFoundException(FLIGHT_NOT_FOUND);
    }
    const flight = await this.flightModel.findById(flightId).lean<FlightRecord>().exec();
    if (!flight) {
      throw new NotFoundException(FLIGHT_NOT_FOUND);
    }
    await this.airlinesService.findOwnedAirline(flight.airlineId.toString(), moderatorId);
    const [item] = await this.toModeratorFlightItems([flight], new Date());
    return item;
  }

  private async toModeratorFlightItems(flights: FlightRecord[], now: Date): Promise<ModeratorFlightItemDto[]> {
    if (!flights.length) {
      return [];
    }

    const airportIds = [
      ...new Set(
        flights.flatMap((f) => [f.departure.airportId.toString(), f.arrival.airportId.toString()]),
      ),
    ].map((id) => new Types.ObjectId(id));

    const airports = await this.airportModel
      .find({ _id: { $in: airportIds } })
      .select('name iataCode cityId')
      .lean<AirportSummaryRecord[]>()
      .exec();
    const airportMap = new Map(airports.map((a) => [a._id.toString(), a]));

    const cityIds = [...new Set(airports.map((a) => a.cityId.toString()))].map((id) => new Types.ObjectId(id));
    const cities = await this.cityModel
      .find({ _id: { $in: cityIds } })
      .select('timeZone')
      .lean<CityZoneRecord[]>()
      .exec();
    const zoneByCityId = new Map(cities.map((c) => [c._id.toString(), c.timeZone || 'UTC']));

    return flights.map((flight) => {
      const depAirport = airportMap.get(flight.departure.airportId.toString());
      const arrAirport = airportMap.get(flight.arrival.airportId.toString());
      let depZone = 'UTC';
      if (depAirport) {
        depZone = zoneByCityId.get(depAirport.cityId.toString()) ?? 'UTC';
      }
      let arrZone = 'UTC';
      if (arrAirport) {
        arrZone = zoneByCityId.get(arrAirport.cityId.toString()) ?? 'UTC';
      }
      let effectiveStatus = flight.status;
      if (flight.status === FlightStatus.SCHEDULED && flight.departure.timestamp <= now) {
        effectiveStatus = FlightStatus.DEPARTED;
      }

      return {
        id: flight._id.toString(),
        airlineId: flight.airlineId.toString(),
        number: flight.number,
        status: effectiveStatus,
        departure: {
          airportId: flight.departure.airportId.toString(),
          iataCode: depAirport?.iataCode ?? '---',
          airportName: depAirport?.name ?? 'Unknown airport',
          timestamp: flight.departure.timestamp.toISOString(),
          localTime: utcToLocal(flight.departure.timestamp, depZone),
          timeZone: depZone,
        },
        arrival: {
          airportId: flight.arrival.airportId.toString(),
          iataCode: arrAirport?.iataCode ?? '---',
          airportName: arrAirport?.name ?? 'Unknown airport',
          timestamp: flight.arrival.timestamp.toISOString(),
          localTime: utcToLocal(flight.arrival.timestamp, arrZone),
          timeZone: arrZone,
        },
        maxBagWeight: flight.maxBagWeight,
        cabins: flight.cabins.map((cabin) => {
          const range = rowRangeOf(cabin);
          let layout: string | null = null;
          if (cabin.seats.length > 0) {
            const cols = layoutOf(cabin);
            layout = cols
              .map((col, idx) => {
                if (idx > 0 && col.type === 'aisle' && cols[idx - 1].type === 'aisle') {
                  return `-${col.column}`;
                }
                return col.column;
              })
              .join('');
          }
          const cabinItem = {
            name: cabin.name,
            seatPrice: cabin.seatPrice,
            freeBagWeight: cabin.freeBagWeight,
            seatCount: cabin.seats.length,
            availableSeats: cabin.seats.filter((seat) => seat.availability === SeatAvailability.AVAILABLE).length,
            firstRow: range?.firstRow ?? null,
            lastRow: range?.lastRow ?? null,
            layout,
          };
          if (cabin.freeBagCount !== undefined) {
            return { ...cabinItem, freeBagCount: cabin.freeBagCount };
          }
          return cabinItem;
        }),
      };
    });
  }

  async create(moderatorId: string, dto: CreateFlightDto): Promise<FlightResponseDto> {
    if (dto.departureAirportId === dto.arrivalAirportId) {
      throw new BadRequestException('Departure and arrival airports must be different.');
    }
    const cabins = buildCabins(dto.cabins, dto.maxBagWeight);

    const airline = await this.airlinesService.findOwnedAirline(dto.airlineId, moderatorId);
    if (airline.status !== ProviderStatus.ACTIVE) {
      throw new ForbiddenException('This airline is deactivated, so it cannot create flights.');
    }

    const zones = await this.airportTimeZones(dto.departureAirportId, dto.arrivalAirportId);
    const departureAt = localToUtc(dto.departureLocalTime, zones.departure, 'Departure time');
    const arrivalAt = localToUtc(dto.arrivalLocalTime, zones.arrival, 'Arrival time');
    assertSchedule(departureAt, arrivalAt);

    await this.assertNumberFreeOnLocalDate(airline._id, dto.number, departureAt, zones.departure);

    let flight: FlightRecord;
    try {
      flight = await this.flightModel.create({
        airlineId: airline._id,
        number: dto.number,
        status: FlightStatus.SCHEDULED,
        departure: { airportId: new Types.ObjectId(dto.departureAirportId), timestamp: departureAt },
        arrival: { airportId: new Types.ObjectId(dto.arrivalAirportId), timestamp: arrivalAt },
        maxBagWeight: dto.maxBagWeight,
        cabins,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw this.duplicateNumberError(dto.number, departureAt, zones.departure);
      }
      throw error;
    }

    return toFlightResponse(flight, zones.departure, zones.arrival);
  }

  async update(flightId: string, moderatorId: string, dto: UpdateFlightDto): Promise<FlightResponseDto> {
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one of departureAirportId, departureLocalTime, arrivalAirportId or arrivalLocalTime.');
    }
    const flight = await this.findEditableFlight(flightId, moderatorId);

    const departureAirportId = dto.departureAirportId ?? flight.departure.airportId.toString();
    const arrivalAirportId = dto.arrivalAirportId ?? flight.arrival.airportId.toString();
    const departureAirportChanged = departureAirportId !== flight.departure.airportId.toString();
    const arrivalAirportChanged = arrivalAirportId !== flight.arrival.airportId.toString();
    const airportsChanged = departureAirportChanged || arrivalAirportChanged;

    if (departureAirportId === arrivalAirportId) {
      throw new BadRequestException('Departure and arrival airports must be different.');
    }
    if (departureAirportChanged && !dto.departureLocalTime) {
      throw new BadRequestException('Send departureLocalTime when changing the departure airport.');
    }
    if (arrivalAirportChanged && !dto.arrivalLocalTime) {
      throw new BadRequestException('Send arrivalLocalTime when changing the arrival airport.');
    }
    if (airportsChanged && hasTakenSeat(flight)) {
      throw new ConflictException("Airports can't change once a seat on this flight is held or booked.");
    }

    const zones = await this.airportTimeZones(departureAirportId, arrivalAirportId);
    let departureAt = flight.departure.timestamp;
    if (dto.departureLocalTime) {
      departureAt = localToUtc(dto.departureLocalTime, zones.departure, 'Departure time');
    }
    let arrivalAt = flight.arrival.timestamp;
    if (dto.arrivalLocalTime) {
      arrivalAt = localToUtc(dto.arrivalLocalTime, zones.arrival, 'Arrival time');
    }
    assertSchedule(departureAt, arrivalAt);

    await this.assertNumberFreeOnLocalDate(flight.airlineId, flight.number, departureAt, zones.departure, flight._id);

    const updateFilter: Record<string, unknown> = { ...editableFilter(flight._id) };
    if (airportsChanged) {
      updateFilter.cabins = { $not: { $elemMatch: { 'seats.availability': { $in: TAKEN_SEATS } } } };
    }

    let updated: FlightRecord | null;
    try {
      updated = await this.flightModel
        .findOneAndUpdate(
          updateFilter,
          {
            $set: {
              departure: { airportId: new Types.ObjectId(departureAirportId), timestamp: departureAt },
              arrival: { airportId: new Types.ObjectId(arrivalAirportId), timestamp: arrivalAt },
            },
          },
          { returnDocument: 'after', runValidators: true },
        )
        .lean<FlightRecord>()
        .exec();
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw this.duplicateNumberError(flight.number, departureAt, zones.departure);
      }
      throw error;
    }
    if (!updated) {
      throw flightChangedError();
    }

    const timeChanged =
      departureAt.getTime() !== flight.departure.timestamp.getTime() ||
      arrivalAt.getTime() !== flight.arrival.timestamp.getTime();
    if (timeChanged) {
      await this.notifyConfirmedPassengersOfTimeChange(updated, zones);
    }

    return toFlightResponse(updated, zones.departure, zones.arrival);
  }

  async cancel(flightId: string, moderatorId: string): Promise<FlightResponseDto> {
    const flight = await this.findEditableFlight(flightId, moderatorId);

    const cancelled = await this.flightModel
      .findOneAndUpdate(
        editableFilter(flight._id),
        {
          $set: {
            status: FlightStatus.CANCELLED,
            'cabins.$[].seats.$[held].availability': SeatAvailability.AVAILABLE,
          },
        },
        { returnDocument: 'after', arrayFilters: [{ 'held.availability': SeatAvailability.HELD }] },
      )
      .lean<FlightRecord>()
      .exec();
    if (!cancelled) {
      throw flightChangedError();
    }

    await this.handleCancelledFlightBookings(cancelled);

    return this.toResponse(cancelled);
  }

  private async notifyConfirmedPassengersOfTimeChange(
    flight: FlightRecord,
    zones: AirportTimeZones,
  ): Promise<void> {
    if (!this.bookingModel || !this.notificationsService) {
      return;
    }
    const bookings = await this.bookingModel
      .find({ status: BookingStatus.CONFIRMED, 'segments.flightId': flight._id })
      .select('userId reference name')
      .lean<ConfirmedBookingNoticeRecord[]>()
      .exec();

    const newDepLocal = utcToLocal(flight.departure.timestamp, zones.departure);
    const newArrLocal = utcToLocal(flight.arrival.timestamp, zones.arrival);
    for (const booking of bookings) {
      await this.notificationsService.create({
        userId: booking.userId,
        type: NotificationType.FLIGHT_SCHEDULE_CHANGED,
        title: `Schedule updated for flight ${flight.number}`,
        message: `Your confirmed booking ${booking.reference ?? booking._id.toString()} (${booking.name ?? `Flight ${flight.number}`}) has an updated schedule: departure ${newDepLocal} (${zones.departure}), arrival ${newArrLocal} (${zones.arrival}).`,
        metadata: {
          flightId: flight._id.toString(),
          bookingId: booking._id.toString(),
          reference: booking.reference ?? null,
          departureLocalTime: newDepLocal,
          arrivalLocalTime: newArrLocal,
        },
      });
    }
  }

  private async handleCancelledFlightBookings(flight: FlightRecord): Promise<void> {
    if (!this.bookingModel) {
      return;
    }

    await this.bookingModel
      .updateMany(
        { status: BookingStatus.PENDING_PAYMENT, 'segments.flightId': flight._id },
        { $set: { status: BookingStatus.EXPIRED, holdExpiresAt: null } },
      )
      .exec();

    const confirmedBookings = await this.bookingModel
      .find({ status: BookingStatus.CONFIRMED, 'segments.flightId': flight._id })
      .lean<FlightBookingRecord[]>()
      .exec();

    for (const booking of confirmedBookings) {
      const updated = await this.bookingModel
        .findOneAndUpdate(
          { _id: booking._id, status: BookingStatus.CONFIRMED },
          { $set: { status: BookingStatus.CANCELLED, pendingChange: null } },
          { returnDocument: 'after' },
        )
        .lean<FlightBookingRecord>()
        .exec();
      if (!updated) {
        continue;
      }

      if (this.refundsService && updated.payment?.paymentIntentId) {
        const sources = [
          { paymentIntentId: updated.payment.paymentIntentId, amount: updated.payment.amount },
          ...(updated.extraPayments ?? []),
        ];
        const totalPaid = sources.reduce((sum, s) => sum + s.amount, 0);
        if (totalPaid > 0) {
          try {
            await this.refundsService.issueAcross(
              { bookingId: updated._id, bookingType: 'flight', userId: updated.userId },
              sources,
              totalPaid,
            );
          } catch (error) {
            let errorMessage: string;
            if (error instanceof Error) {
              errorMessage = error.message;
            } else {
              errorMessage = String(error);
            }
            this.logger.error(
              `100% refund for flight-cancelled booking ${updated._id.toString()} failed: ${errorMessage}`,
            );
          }
        }
      }

      if (this.notificationsService) {
        await this.notificationsService.create({
          userId: updated.userId,
          type: NotificationType.FLIGHT_CANCELLED,
          title: `Flight ${flight.number} cancelled — 100% refund issued`,
          message: `Flight ${flight.number} on your booking ${updated.reference ?? updated._id.toString()} has been cancelled by the airline. Your booking is now Cancelled and a 100% refund has been initiated.`,
          metadata: {
            flightId: flight._id.toString(),
            bookingId: updated._id.toString(),
            reference: updated.reference ?? null,
            refundPercentage: 100,
          },
        });
      }
    }
  }

  async addCabin(flightId: string, moderatorId: string, dto: CreateCabinDto): Promise<FlightResponseDto> {
    const flight = await this.findEditableFlight(flightId, moderatorId);
    if (flight.cabins.some((cabin) => cabin.name === dto.name)) {
      throw new ConflictException(`This flight already has a ${dto.name} cabin.`);
    }
    const [cabin] = buildCabins([dto], flight.maxBagWeight);
    assertNoRowOverlap([...existingRanges(flight.cabins), dto]);

    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          ...editableFilter(flight._id),
          $and: [
            { 'cabins.name': { $ne: dto.name } },
            { cabins: { $not: { $elemMatch: { seats: { $elemMatch: { row: { $gte: dto.firstRow, $lte: dto.lastRow } } } } } } },
          ],
        },
        { $push: { cabins: cabin } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean<FlightRecord>()
      .exec();
    if (!updated) {
      throw flightChangedError();
    }

    return this.toResponse(updated);
  }

  async updateCabin(
    flightId: string,
    cabinName: string,
    moderatorId: string,
    dto: UpdateCabinDto,
  ): Promise<FlightResponseDto> {
    if (dto.seatPrice === undefined && dto.firstRow === undefined && dto.lastRow === undefined) {
      throw new BadRequestException('Send at least one of seatPrice, firstRow or lastRow.');
    }
    const flight = await this.findEditableFlight(flightId, moderatorId);
    const cabin = flight.cabins.find((candidate) => candidate.name === cabinName);
    if (!cabin) {
      throw new NotFoundException(`This flight has no "${cabinName}" cabin.`);
    }
    const current = rowRangeOf(cabin);
    if (!current) {
      throw new BadRequestException(`${cabin.name} has no seats, so it can't be edited here.`);
    }

    const firstRow = dto.firstRow ?? current.firstRow;
    const lastRow = dto.lastRow ?? current.lastRow;
    assertRowOrder(cabin.name, firstRow, lastRow);
    const otherCabins = flight.cabins.filter((other) => other.name !== cabin.name);
    assertNoRowOverlap([...existingRanges(otherCabins), { name: cabin.name, firstRow, lastRow }]);

    const outsideRange = (seat: Seat) => seat.row < firstRow || seat.row > lastRow;
    const taken = cabin.seats.filter((seat) => outsideRange(seat) && TAKEN_SEATS.includes(seat.availability));
    if (taken.length) {
      const labels = taken.slice(0, 10).map((seat) => `${seat.row}${seat.column}`);
      let overflowSuffix = '';
      if (taken.length > 10) {
        overflowSuffix = ', ...';
      }
      throw new ConflictException(
        `Can't remove those rows: ${taken.length} seat(s) are held or booked (${labels.join(', ')}${overflowSuffix}).`,
      );
    }

    const existingRows = new Set(cabin.seats.map((seat) => seat.row));
    const newRows = rowsBetween(firstRow, lastRow).filter((row) => !existingRows.has(row));
    const addedSeats = seatsForRows(newRows, layoutOf(cabin));

    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          ...editableFilter(flight._id),
          $and: [
            {
              cabins: {
                $elemMatch: {
                  name: cabin.name,
                  seats: {
                    $not: {
                      $elemMatch: {
                        availability: { $in: TAKEN_SEATS },
                        $or: [{ row: { $lt: firstRow } }, { row: { $gt: lastRow } }],
                      },
                    },
                  },
                },
              },
            },
            {
              cabins: {
                $not: {
                  $elemMatch: { name: { $ne: cabin.name }, seats: { $elemMatch: { row: { $gte: firstRow, $lte: lastRow } } } },
                },
              },
            },
          ],
        },
        [resizeCabinStage(cabin.name, firstRow, lastRow, addedSeats, dto.seatPrice ?? cabin.seatPrice)],
        { returnDocument: 'after', updatePipeline: true },
      )
      .lean<FlightRecord>()
      .exec();
    if (!updated) {
      throw flightChangedError();
    }

    return this.toResponse(updated);
  }

  private async findEditableFlight(flightId: string, moderatorId: string): Promise<FlightRecord> {
    if (!isValidObjectId(flightId)) {
      throw new NotFoundException(FLIGHT_NOT_FOUND);
    }
    const flight = await this.flightModel.findById(flightId).lean<FlightRecord>().exec();
    if (!flight) {
      throw new NotFoundException(FLIGHT_NOT_FOUND);
    }

    await this.airlinesService.findOwnedAirline(flight.airlineId.toString(), moderatorId);

    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new ConflictException(`Only scheduled flights can be edited; this flight is ${flight.status}.`);
    }
    if (flight.departure.timestamp <= new Date()) {
      throw new ConflictException('This flight has already departed, so it can no longer be edited.');
    }
    return flight;
  }

  private async toResponse(flight: FlightRecord): Promise<FlightResponseDto> {
    const zones = await this.airportTimeZones(flight.departure.airportId.toString(), flight.arrival.airportId.toString());
    return toFlightResponse(flight, zones.departure, zones.arrival);
  }

  private async airportTimeZones(departureId: string, arrivalId: string): Promise<AirportTimeZones> {
    const airports = await this.airportModel
      .find({ _id: { $in: [departureId, arrivalId] } })
      .select('cityId')
      .lean<AirportCityRecord[]>()
      .exec();
    const cities = await this.cityModel
      .find({ _id: { $in: airports.map((airport) => airport.cityId) } })
      .select('timeZone')
      .lean<CityZoneRecord[]>()
      .exec();

    const zoneOf = (airportId: string, label: string) => {
      const airport = airports.find((candidate) => candidate._id.toString() === airportId);
      if (!airport) {
        throw new BadRequestException(`${label} airport is not in the airport list (GET /api/airports).`);
      }
      const timeZone = cities.find((city) => city._id.toString() === airport.cityId?.toString())?.timeZone;
      if (!timeZone) {
        throw new BadRequestException(`${label} airport's city has no time zone set, so its local time can't be converted.`);
      }
      return timeZone;
    };

    return { departure: zoneOf(departureId, 'Departure'), arrival: zoneOf(arrivalId, 'Arrival') };
  }

  private async assertNumberFreeOnLocalDate(
    airlineId: Types.ObjectId,
    number: string,
    departureAt: Date,
    timeZone: string,
    excludeFlightId?: Types.ObjectId,
  ) {
    const { start, end } = localDayBoundsUtc(departureAt, timeZone);
    const existsFilter: Record<string, unknown> = {
      airlineId,
      number,
      status: { $ne: FlightStatus.CANCELLED },
      'departure.timestamp': { $gte: start, $lt: end },
    };
    if (excludeFlightId) {
      existsFilter._id = { $ne: excludeFlightId };
    }
    const taken = await this.flightModel.exists(existsFilter).exec();
    if (taken) {
      throw this.duplicateNumberError(number, departureAt, timeZone);
    }
  }

  private duplicateNumberError(number: string, departureAt: Date, timeZone: string) {
    const localDate = utcToLocal(departureAt, timeZone).slice(0, 10);
    return new ConflictException(`This airline already has flight ${number} departing on ${localDate}.`);
  }
}

function assertSchedule(departureAt: Date, arrivalAt: Date): void {
  if (arrivalAt <= departureAt) {
    throw new BadRequestException('Arrival must be after departure (compared in UTC).');
  }
  if (departureAt <= new Date()) {
    throw new BadRequestException('Departure must be in the future.');
  }
}

function hasTakenSeat(flight: FlightRecord): boolean {
  return flight.cabins.some((cabin) => cabin.seats.some((seat) => TAKEN_SEATS.includes(seat.availability)));
}

function editableFilter(flightId: Types.ObjectId) {
  return { _id: flightId, status: FlightStatus.SCHEDULED, 'departure.timestamp': { $gt: new Date() } };
}

export function resizeCabinStage(name: string, firstRow: number, lastRow: number, addedSeats: Seat[], seatPrice: number) {
  const keptSeats = {
    $filter: {
      input: '$$cabin.seats',
      as: 'seat',
      cond: { $and: [{ $gte: ['$$seat.row', firstRow] }, { $lte: ['$$seat.row', lastRow] }] },
    },
  };
  return {
    $set: {
      cabins: {
        $map: {
          input: '$cabins',
          as: 'cabin',
          in: {
            $cond: [
              { $eq: ['$$cabin.name', name] },
              {
                $mergeObjects: [
                  '$$cabin',
                  { seatPrice: { $literal: seatPrice }, seats: { $concatArrays: [keptSeats, { $literal: addedSeats }] } },
                ],
              },
              '$$cabin',
            ],
          },
        },
      },
    },
  };
}

function toFlightResponse(flight: FlightRecord, departureZone: string, arrivalZone: string): FlightResponseDto {
  return {
    id: flight._id.toString(),
    airlineId: flight.airlineId.toString(),
    number: flight.number,
    status: flight.status,
    departure: {
      airportId: flight.departure.airportId.toString(),
      timestamp: flight.departure.timestamp.toISOString(),
      localTime: utcToLocal(flight.departure.timestamp, departureZone),
      timeZone: departureZone,
    },
    arrival: {
      airportId: flight.arrival.airportId.toString(),
      timestamp: flight.arrival.timestamp.toISOString(),
      localTime: utcToLocal(flight.arrival.timestamp, arrivalZone),
      timeZone: arrivalZone,
    },
    maxBagWeight: flight.maxBagWeight,
    cabins: flight.cabins.map((cabin) => {
      const cabinDto = {
        name: cabin.name,
        seatPrice: cabin.seatPrice,
        freeBagWeight: cabin.freeBagWeight,
        seatCount: cabin.seats.length,
        availableSeats: cabin.seats.filter((seat) => seat.availability === SeatAvailability.AVAILABLE).length,
      };
      if (cabin.freeBagCount !== undefined) {
        return { ...cabinDto, freeBagCount: cabin.freeBagCount };
      }
      return cabinDto;
    }),
  };
}
