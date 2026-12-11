import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { FlightBookingsModule } from '../flight-bookings/flight-bookings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { AirlinesController } from './airlines.controller.js';
import { AirlinesService } from './airlines.service.js';
import { AirportsController } from './airports.controller.js';
import { AirportsService } from './airports.service.js';
import { FlightManifestService } from './flight-manifest.service.js';
import { FlightSearchController } from './flight-search.controller.js';
import { FlightSearchService } from './flight-search.service.js';
import { FlightsController } from './flights.controller.js';
import { FlightsService } from './flights.service.js';

@Module({
  imports: [DatabaseModule, FlightBookingsModule, PaymentsModule, NotificationsModule],
  controllers: [AirportsController, AirlinesController, FlightsController, FlightSearchController],
  providers: [AirportsService, AirlinesService, FlightsService, FlightManifestService, FlightSearchService],
  exports: [FlightSearchService, FlightsService],
})
export class FlightsModule {}
