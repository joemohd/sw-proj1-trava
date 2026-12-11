const DAY_MS = 24 * 60 * 60 * 1000;

export interface RefundTierWindow {
  startDay: number;
  endDay?: number | null;
}

export interface RefundTier {
  daysBeforeService: RefundTierWindow;
  refundPercentage: number;
}

export function daysBeforeService(serviceStart: Date, now: Date = new Date()): number {
  return Math.max(0, Math.floor((serviceStart.getTime() - now.getTime()) / DAY_MS));
}

export function refundPercentage(tiers: RefundTier[], daysLeft: number): number {
  let best: RefundTier | undefined;
  for (const tier of tiers) {
    if (tier.daysBeforeService.startDay <= daysLeft && (!best || tier.daysBeforeService.startDay > best.daysBeforeService.startDay)) {
      best = tier;
    }
  }
  return best?.refundPercentage ?? 0;
}

export function refundAmount(totalPaid: number, percentage: number): number {
  return Math.floor((totalPaid * percentage) / 100);
}

export function refundDisplayStatus(status: string | null): 'Pending' | 'Refunded' | 'Failed' {
  if (status === 'succeeded') {
    return 'Refunded';
  }
  if (status === 'failed' || status === 'canceled') {
    return 'Failed';
  }
  return 'Pending';
}
