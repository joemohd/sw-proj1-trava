import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({
  collection: 'exchange_rates',
  timestamps: true,
  strict: 'throw',
  minimize: true,
})
export class ExchangeRate {
  @Prop({ type: String, required: true, uppercase: true, match: /^[A-Z]{3}$/ })
  base: string;

  @Prop({ type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ })
  fetchedOn: string;

  @Prop({ type: Date, required: true })
  rateDate: Date;

  @Prop({ type: Map, of: Number, required: true })
  rates: Map<string, number>;
}

type ExchangeRateDocument = HydratedDocument<ExchangeRate>;
export const ExchangeRateSchema = SchemaFactory.createForClass(ExchangeRate);

ExchangeRateSchema.index({ base: 1, fetchedOn: 1 }, { unique: true });
ExchangeRateSchema.index({ base: 1, rateDate: -1 });
