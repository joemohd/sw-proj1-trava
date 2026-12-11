import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { FlightBookingsModule } from '../flight-bookings/flight-bookings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import {
  BookingPoliciesController,
  PaymentsController,
  PaymentsWebhookController,
  RefundsController,
} from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { StripeModule } from './stripe.module.js';

@Module({
  imports: [DatabaseModule, StripeModule, FlightBookingsModule, NotificationsModule],
  controllers: [PaymentsController, PaymentsWebhookController, BookingPoliciesController, RefundsController],
  providers: [PaymentsService],
})
export class PaymentsModule {}
