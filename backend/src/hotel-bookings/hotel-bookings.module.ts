import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { HotelBookingsController } from './hotel-bookings.controller.js';
import { ReviewsController } from './reviews.controller.js';
import { HotelBookingsService } from './hotel-bookings.service.js';
import { HotelBookingController } from './hotel-booking.controller.js';
import { HotelBookingService } from './hotel-booking.service.js';
import { HotelHoldExpirySweeper } from './hotel-hold-expiry.sweeper.js';
import { StripeModule } from '../payments/stripe.module.js';

@Module({
  imports: [
    DatabaseModule,
    StripeModule,
    NotificationsModule,
  ],
  controllers: [HotelBookingController, HotelBookingsController, ReviewsController],
  providers: [HotelBookingsService, HotelBookingService, HotelHoldExpirySweeper],
  exports: [HotelBookingsService],
})
export class HotelBookingsModule { }
