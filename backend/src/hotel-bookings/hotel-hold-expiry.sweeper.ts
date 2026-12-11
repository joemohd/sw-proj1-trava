import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { HOTEL_HOLD_SWEEP_INTERVAL_MS } from './hotel-booking.constants.js';
import { HotelBookingService } from './hotel-booking.service.js';

@Injectable()
export class HotelHoldExpirySweeper implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(HotelHoldExpirySweeper.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly hotelBookingService: HotelBookingService) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.sweep(), HOTEL_HOLD_SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  async sweep(): Promise<number> {
    if (this.running) {
      return 0;
    }
    this.running = true;
    try {
      const expired = await this.hotelBookingService.expireOverdueHolds();
      if (expired) {
        this.logger.log(`Expired ${expired} hotel booking hold(s).`);
      }
      return expired;
    } catch (error) {
      let errorDetail: string | undefined;
      if (error instanceof Error) {
        errorDetail = error.stack;
      } else {
        errorDetail = String(error);
      }
      this.logger.error('Hotel booking hold sweep failed', errorDetail);
      return 0;
    } finally {
      this.running = false;
    }
  }
}
