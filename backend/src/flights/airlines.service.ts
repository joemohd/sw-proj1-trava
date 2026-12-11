import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { Airline, CancellationPolicy, ProviderStatus } from '../database/schemas/provider.schema.js';
import { BaggagePolicyResponseDto, UpdateBaggagePolicyDto } from './dto/update-baggage-policy.dto.js';
import {
  CancellationPolicyResponseDto,
  AirlineCancellationTierDto,
  UpdateCancellationPolicyDto,
} from './dto/update-cancellation-policy.dto.js';

export interface OwnedAirline {
  _id: Types.ObjectId;
  moderatorId: Types.ObjectId;
  status: ProviderStatus;
}

interface AirlineBagPolicy {
  priceExtraBag: number;
  maxExtraBagCount: number;
}

interface BagPolicyRecord {
  _id: Types.ObjectId;
  bagPolicy: AirlineBagPolicy;
}

interface CancellationPolicyRecord {
  _id: Types.ObjectId;
  cancellationPolicies: CancellationPolicy[];
}

const AIRLINE_NOT_FOUND = 'Airline not found.';

@Injectable()
export class AirlinesService {
  constructor(@InjectModel(Airline.name) private readonly airlineModel: Model<Airline>) {}

  async findOwnedAirline(airlineId: string, moderatorId: string): Promise<OwnedAirline> {
    if (!isValidObjectId(airlineId)) {
      throw new NotFoundException(AIRLINE_NOT_FOUND);
    }

    const airline = await this.airlineModel.findById(airlineId).select('moderatorId status').lean<OwnedAirline>().exec();
    if (!airline) {
      throw new NotFoundException(AIRLINE_NOT_FOUND);
    }
    if (airline.moderatorId.toString() !== moderatorId) {
      throw new ForbiddenException('You can only manage your own airline.');
    }
    return airline;
  }

  async findAirlineForModerator(moderatorId: string): Promise<OwnedAirline> {
    if (!isValidObjectId(moderatorId)) {
      throw new NotFoundException('No airline is assigned to your account.');
    }
    const airline = await this.airlineModel
      .findOne({ moderatorId: new Types.ObjectId(moderatorId) })
      .select('moderatorId status')
      .lean<OwnedAirline>()
      .exec();
    if (!airline) {
      throw new NotFoundException('No airline is assigned to your account.');
    }
    return airline;
  }

  async updateBaggagePolicy(
    airlineId: string,
    moderatorId: string,
    dto: UpdateBaggagePolicyDto,
  ): Promise<BaggagePolicyResponseDto> {
    const airline = await this.findOwnedAirline(airlineId, moderatorId);

    const updated = await this.airlineModel
      .findOneAndUpdate(
        { _id: airline._id, moderatorId: airline.moderatorId },
        { $set: { bagPolicy: { priceExtraBag: dto.priceExtraBag, maxExtraBagCount: dto.maxExtraBagCount } } },
        { returnDocument: 'after', runValidators: true },
      )
      .select('bagPolicy')
      .lean<BagPolicyRecord>()
      .exec();
    if (!updated) {
      throw new NotFoundException(AIRLINE_NOT_FOUND);
    }

    return { airlineId: updated._id.toString(), ...updated.bagPolicy };
  }

  async updateCancellationPolicy(
    airlineId: string,
    moderatorId: string,
    dto: UpdateCancellationPolicyDto,
  ): Promise<CancellationPolicyResponseDto> {
    const policies = toCancellationPolicies(dto.tiers);
    const airline = await this.findOwnedAirline(airlineId, moderatorId);

    const updated = await this.airlineModel
      .findOneAndUpdate(
        { _id: airline._id, moderatorId: airline.moderatorId },
        { $set: { cancellationPolicies: policies } },
        { returnDocument: 'after', runValidators: true },
      )
      .select('cancellationPolicies')
      .lean<CancellationPolicyRecord>()
      .exec();
    if (!updated) {
      throw new NotFoundException(AIRLINE_NOT_FOUND);
    }

    return { airlineId: updated._id.toString(), tiers: toCancellationTiers(updated.cancellationPolicies) };
  }

  async getBaggagePolicy(airlineId: string): Promise<BaggagePolicyResponseDto> {
    if (!isValidObjectId(airlineId)) {
      throw new NotFoundException(AIRLINE_NOT_FOUND);
    }
    const airline = await this.airlineModel
      .findById(airlineId)
      .select('bagPolicy')
      .lean<BagPolicyRecord>()
      .exec();
    if (!airline) {
      throw new NotFoundException(AIRLINE_NOT_FOUND);
    }
    return {
      airlineId: airline._id.toString(),
      priceExtraBag: airline.bagPolicy?.priceExtraBag ?? 0,
      maxExtraBagCount: airline.bagPolicy?.maxExtraBagCount ?? 0,
    };
  }

  async getCancellationPolicy(airlineId: string): Promise<CancellationPolicyResponseDto> {
    if (!isValidObjectId(airlineId)) {
      throw new NotFoundException(AIRLINE_NOT_FOUND);
    }
    const airline = await this.airlineModel
      .findById(airlineId)
      .select('cancellationPolicies')
      .lean<CancellationPolicyRecord>()
      .exec();
    if (!airline) {
      throw new NotFoundException(AIRLINE_NOT_FOUND);
    }
    return {
      airlineId: airline._id.toString(),
      tiers: toCancellationTiers(airline.cancellationPolicies ?? []),
    };
  }
}

export function toCancellationPolicies(tiers: AirlineCancellationTierDto[]): CancellationPolicy[] {
  const sorted = [...tiers].sort((a, b) => a.daysBeforeDeparture - b.daysBeforeDeparture);

  const duplicates = sorted
    .filter((tier, index) => index > 0 && tier.daysBeforeDeparture === sorted[index - 1].daysBeforeDeparture)
    .map((tier) => tier.daysBeforeDeparture);
  if (duplicates.length) {
    throw new BadRequestException(
      `Each tier needs a unique daysBeforeDeparture; duplicated: ${[...new Set(duplicates)].join(', ')}.`,
    );
  }

  return sorted.map((tier, index) => ({
    daysBeforeService: {
      startDay: tier.daysBeforeDeparture,
      endDay: sorted[index + 1]?.daysBeforeDeparture ?? null,
    },
    refundPercentage: tier.refundPercentage,
  }));
}

export function toCancellationTiers(policies: CancellationPolicy[]): AirlineCancellationTierDto[] {
  return policies
    .map((policy) => ({
      daysBeforeDeparture: policy.daysBeforeService.startDay,
      refundPercentage: policy.refundPercentage,
    }))
    .sort((a, b) => a.daysBeforeDeparture - b.daysBeforeDeparture);
}
