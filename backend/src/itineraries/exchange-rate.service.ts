import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  FX_BASE_CURRENCY,
  FX_DEFAULT_API_URL,
  FX_REQUEST_TIMEOUT_MS,
} from './itineraries.constants.js';
import { isoDate } from './itinerary-rules.js';
import { ExchangeRate } from './schemas/exchange-rate.schema.js';

export interface RateTable {
  base: string;
  rates: Record<string, number>;
  rateDate: Date;
  source: 'live' | 'cached';
}

interface ExchangeRateRecord {
  base: string;
  fetchedOn: string;
  rateDate: Date;
  rates: Record<string, number>;
}

interface DuplicateKeyError {
  code?: number;
}

interface FetchedExchangeRates {
  rates: Record<string, number>;
  rateDate: Date;
}

interface FxRatesApiResponse {
  success?: boolean;
  base?: string;
  date?: string;
  timestamp?: number;
  rates?: Record<string, unknown>;
}

@Injectable()
export class ExchangeRateService {
  private readonly logger = new Logger(ExchangeRateService.name);

  constructor(
    @InjectModel(ExchangeRate.name) private readonly rateModel: Model<ExchangeRate>,
    private readonly config: ConfigService,
  ) {}

  async getRates(now: Date = new Date()): Promise<RateTable> {
    const today = isoDate(now);
    const cachedToday = await this.rateModel
      .findOne({ base: FX_BASE_CURRENCY, fetchedOn: today })
      .lean<ExchangeRateRecord>()
      .exec();
    if (cachedToday) {
      return this.toTable(cachedToday, 'live');
    }

    try {
      const fetched = await this.fetchFromApi();
      await this.rateModel
        .updateOne(
          { base: FX_BASE_CURRENCY, fetchedOn: today },
          { $set: { rateDate: fetched.rateDate, rates: fetched.rates } },
          { upsert: true },
        )
        .exec()
        .catch((error: unknown) => {
          if ((error as DuplicateKeyError).code !== 11000) {
            throw error;
          }
        });
      return { base: FX_BASE_CURRENCY, ...fetched, source: 'live' };
    } catch (error) {
      this.logger.warn(`FXRatesAPI request failed, using cached rates: ${(error as Error).message}`);
      const latest = await this.rateModel
        .findOne({ base: FX_BASE_CURRENCY })
        .sort({ fetchedOn: -1 })
        .lean<ExchangeRateRecord>()
        .exec();
      if (!latest) {
        throw new ServiceUnavailableException(
          'Exchange rates are currently unavailable and no cached rates exist yet. Try again later.',
        );
      }
      return this.toTable(latest, 'cached');
    }
  }

  private async fetchFromApi(): Promise<FetchedExchangeRates> {
    const url = new URL(this.config.get<string>('FXRATES_API_URL') || FX_DEFAULT_API_URL);
    const apiKey = this.config.get<string>('FXRATES_API_KEY');

    const headers: Record<string, string> = {};
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(FX_REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const body = (await response.json()) as FxRatesApiResponse;
    if (body.success === false || !body.rates || typeof body.rates !== 'object') {
      throw new Error('Unexpected response from FXRatesAPI');
    }

    const raw: Record<string, number> = {};
    for (const [code, value] of Object.entries(body.rates)) {
      if (/^[A-Z]{3}$/.test(code) && typeof value === 'number' && value > 0) {
        raw[code] = value;
      }
    }
    const providerBase = (body.base ?? FX_BASE_CURRENCY).toUpperCase();
    raw[providerBase] = 1;
    const usdRate = raw[FX_BASE_CURRENCY];
    if (!usdRate) {
      throw new Error('FXRatesAPI response has no USD rate');
    }
    const rates = Object.fromEntries(
      Object.entries(raw).map(([code, value]) => [code, value / usdRate]),
    );

    let rateDate: Date;
    if (body.date) {
      rateDate = new Date(body.date);
    } else if (body.timestamp) {
      rateDate = new Date(body.timestamp * 1000);
    } else {
      rateDate = new Date();
    }
    let validRateDate = rateDate;
    if (Number.isNaN(rateDate.getTime())) {
      validRateDate = new Date();
    }
    return { rates, rateDate: validRateDate };
  }

  private toTable(record: ExchangeRateRecord, source: RateTable['source']): RateTable {
    let rates: Record<string, number>;
    if (record.rates instanceof Map) {
      rates = Object.fromEntries(record.rates as Map<string, number>);
    } else {
      rates = { ...record.rates };
    }
    return { base: record.base, rates, rateDate: record.rateDate, source };
  }
}
