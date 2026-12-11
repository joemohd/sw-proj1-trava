import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { RefundsService } from './refunds.service.js';
import { StripeService } from './stripe.service.js';

@Module({
  imports: [DatabaseModule],
  providers: [StripeService, RefundsService],
  exports: [StripeService, RefundsService],
})
export class StripeModule {}
