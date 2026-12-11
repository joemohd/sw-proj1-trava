import { NotFoundException } from '@nestjs/common';
import { isValidObjectId, Types } from 'mongoose';
import type {
  BudgetCategory,
  ItineraryVisibility,
} from '../database/schemas/itinerary.schema.js';

interface ActivityRecord {
  _id: Types.ObjectId;
  name: string;
  description: string;
  time: string | null;
  cost: number | null;
  currency: string | null;
  imageUrls: string[];
}

interface BudgetRecord {
  _id: Types.ObjectId;
  category: BudgetCategory;
  amount: number;
  currency: string;
  note: string;
}

interface DayRecord {
  _id: Types.ObjectId;
  cityId: Types.ObjectId;
  notes: string;
  activities: ActivityRecord[];
  budgets: BudgetRecord[];
  bookingIds: Types.ObjectId[];
}

interface TransportRecord {
  _id: Types.ObjectId;
  mode: string;
  fromCityId: Types.ObjectId;
  toCityId: Types.ObjectId;
  amount: number;
  currency: string;
  dayId: Types.ObjectId;
}

export interface ClonedFromRecord {
  itineraryId: Types.ObjectId;
  authorId: Types.ObjectId;
  authorName: string;
  title: string;
}

export interface ItineraryRecord {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  countries: string[];
  startDate: Date;
  visibility: ItineraryVisibility;
  days: DayRecord[];
  transportCosts: TransportRecord[];
  clonedFrom: ClonedFromRecord | null;
  isHidden?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toObjectIdOr404(id: string, entity: string): Types.ObjectId {
  if (!isValidObjectId(id)) {
    throw new NotFoundException(`${entity} not found.`);
  }
  return new Types.ObjectId(id);
}

export function imageIdFromUrl(url: string): string {
  try {
    const fileName = new URL(url).pathname.split('/').pop() ?? '';
    return fileName.replace(/\.[^.]+$/, '');
  } catch {
    return url;
  }
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
