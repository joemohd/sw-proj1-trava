import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { StripeModule } from '../payments/stripe.module.js';
import { FlightBookingsController } from './flight-bookings.controller.js';
import { FlightBookingsService } from './flight-bookings.service.js';
import { HoldExpirySweeper } from './hold-expiry.sweeper.js';

@Module({
  imports: [DatabaseModule, StripeModule, NotificationsModule],
  controllers: [FlightBookingsController],
  providers: [FlightBookingsService, HoldExpirySweeper],
  exports: [FlightBookingsService],
})
export class FlightBookingsModule {}
