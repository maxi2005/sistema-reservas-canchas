import { isPendingApprovalExpired } from './bookingTime';
import { getDepositUsd } from './bookingPolicy';

export type AdminStats = {
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  todayBookings: number;
  monthBookings: number;
  monthRevenueUsd: number;
  monthRevenueBs: number;
  todayRevenueUsd: number;
  todayRevenueBs: number;
  pendingRevenueUsd: number;
  pendingRevenueBs: number;
  courtBreakdown: { court: string; count: number; revenueUsd: number }[];
};

function timestampMs(createdAt: unknown): number {
  if (!createdAt) return 0;
  if (typeof createdAt === 'object' && createdAt !== null && 'seconds' in createdAt) {
    const sec = (createdAt as { seconds: number }).seconds;
    return typeof sec === 'number' ? sec * 1000 : 0;
  }
  if (createdAt instanceof Date) return createdAt.getTime();
  return 0;
}

function isSameCalendarDay(ms: number, ref: Date): boolean {
  if (!ms) return false;
  const d = new Date(ms);
  return (
    d.getDate() === ref.getDate() &&
    d.getMonth() === ref.getMonth() &&
    d.getFullYear() === ref.getFullYear()
  );
}

function isSameCalendarMonth(ms: number, ref: Date): boolean {
  if (!ms) return false;
  const d = new Date(ms);
  return d.getMonth() === ref.getMonth() && d.getFullYear() === ref.getFullYear();
}

function bookingPrice(b: { price?: unknown }): number {
  const p = typeof b.price === 'number' ? b.price : Number(b.price);
  return Number.isFinite(p) && p > 0 ? p : 0;
}

const REVENUE_STATUSES = new Set(['upcoming', 'completed']);

export function computeAdminStats(bookings: any[], bcvRate: number): AdminStats {
  const now = new Date();
  let pending = 0;
  let confirmed = 0;
  let completed = 0;
  let cancelled = 0;
  let todayBookings = 0;
  let monthBookings = 0;
  let monthRevenueUsd = 0;
  let todayRevenueUsd = 0;
  let pendingRevenueUsd = 0;

  const courtMap = new Map<string, { count: number; revenueUsd: number }>();

  for (const b of bookings) {
    const status = b.status as string;
    if (status === 'pending' && !isPendingApprovalExpired(b, now)) pending += 1;
    else if (status === 'upcoming') confirmed += 1;
    else if (status === 'completed') completed += 1;
    else if (status === 'cancelled') cancelled += 1;

    const ms = timestampMs(b.createdAt);
    const price = bookingPrice(b);
    const court = (b.courtName as string) || 'Sin nombre';

    if (!courtMap.has(court)) courtMap.set(court, { count: 0, revenueUsd: 0 });
    const row = courtMap.get(court)!;
    row.count += 1;

    if (isSameCalendarDay(ms, now)) todayBookings += 1;
    if (isSameCalendarMonth(ms, now)) monthBookings += 1;

    if (status === 'pending' && price > 0 && !isPendingApprovalExpired(b, now)) {
      const deposit =
        typeof b.depositPaid === 'number' && b.depositPaid > 0
          ? b.depositPaid
          : getDepositUsd(price);
      pendingRevenueUsd += deposit;
    }

    if (REVENUE_STATUSES.has(status) && price > 0) {
      row.revenueUsd += price;
      if (isSameCalendarMonth(ms, now)) monthRevenueUsd += price;
      if (isSameCalendarDay(ms, now)) todayRevenueUsd += price;
    }
  }

  const courtBreakdown = [...courtMap.entries()]
    .map(([court, data]) => ({ court, ...data }))
    .sort((a, b) => b.revenueUsd - a.revenueUsd);

  return {
    pending,
    confirmed,
    completed,
    cancelled,
    todayBookings,
    monthBookings,
    monthRevenueUsd,
    monthRevenueBs: monthRevenueUsd * bcvRate,
    todayRevenueUsd,
    todayRevenueBs: todayRevenueUsd * bcvRate,
    pendingRevenueUsd,
    pendingRevenueBs: pendingRevenueUsd * bcvRate,
    courtBreakdown,
  };
}
