import { PipelineStage, Types } from 'mongoose';
import { BookingStatus } from '../database/schemas/expense.schema.js';
import { PAGE_SIZE } from '../flights/flights.constants.js';

export const BOOKING_GROUPS = ['upcoming', 'past', 'cancelled'] as const;
export type BookingGroup = (typeof BOOKING_GROUPS)[number];
export type GroupPages = Record<BookingGroup, number>;

const CANCELLED_STATUSES = [BookingStatus.CANCELLED, BookingStatus.EXPIRED];

export function bookingListPipeline(
  userId: Types.ObjectId,
  pages: GroupPages,
  now: Date,
  flightsCollection: string,
): PipelineStage[] {
  const facets: Record<string, PipelineStage.FacetPipelineStage[]> = {};
  for (const group of BOOKING_GROUPS) {
    facets[group] = [
      { $match: { listGroup: group } },
      { $sort: { createdAt: -1, _id: -1 } },
      { $skip: (pages[group] - 1) * PAGE_SIZE },
      { $limit: PAGE_SIZE },
      { $project: { listGroup: 0, outboundDeparture: 0 } },
    ];
    facets[`${group}Total`] = [{ $match: { listGroup: group } }, { $count: 'count' }];
  }

  return [
    { $match: { userId, expenseType: 'flight_booking' } },
    {
      $lookup: {
        from: flightsCollection,
        let: { outboundFlightId: { $arrayElemAt: ['$segments.flightId', 0] } },
        pipeline: [{ $match: { $expr: { $eq: ['$_id', '$$outboundFlightId'] } } }, { $project: { 'departure.timestamp': 1 } }],
        as: 'outboundFlight',
      },
    },
    { $set: { outboundDeparture: { $first: '$outboundFlight.departure.timestamp' } } },
    { $unset: 'outboundFlight' },
    {
      $set: {
        listGroup: {
          $cond: [
            { $in: ['$status', CANCELLED_STATUSES] },
            'cancelled',
            { $cond: [{ $gt: ['$outboundDeparture', now] }, 'upcoming', 'past'] },
          ],
        },
      },
    },
    { $facet: facets },
  ];
}
