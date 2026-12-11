import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { HOLD_SWEEP_INTERVAL_MS } from './flight-bookings.constants.js';
import { FlightBookingsService } from './flight-bookings.service.js';

@Injectable()
export class HoldExpirySweeper implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(HoldExpirySweeper.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly flightBookingsService: FlightBookingsService) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.sweep(), HOLD_SWEEP_INTERVAL_MS);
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
      const expired = await this.flightBookingsService.expireOverdueHolds();
      if (expired) {
        this.logger.log(`Expired ${expired} flight booking hold(s).`);
      }
      return expired;
    } catch (error) {
      let errorDetail: string | undefined;
      if (error instanceof Error) {
        errorDetail = error.stack;
      } else {
        errorDetail = String(error);
      }
      this.logger.error('Flight booking hold sweep failed', errorDetail);
      return 0;
    } finally {
      this.running = false;
    }
  }
}
