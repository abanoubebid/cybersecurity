import { Room, RoomSchedule } from '../types';

export const SPACED_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;
export const PASSING_SCORE_PERCENT = 80;

/**
 * Returns local calendar date formatted as YYYY-MM-DD.
 */
export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Adds N calendar days to a YYYY-MM-DD date string or Date and returns YYYY-MM-DD.
 */
export function addDaysToDateString(base: Date | string, days: number): string {
  let d: Date;
  if (typeof base === 'string') {
    const [y, m, day] = base.split('-').map(Number);
    d = new Date(y, m - 1, day);
  } else {
    d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  }
  d.setDate(d.getDate() + days);
  return toLocalDateString(d);
}

/**
 * Format YYYY-MM-DD or ISO string as MM/DD/YYYY for display.
 */
export function formatDisplayDate(dateInput: string | null): string {
  if (!dateInput) return 'Never';
  const datePart = dateInput.includes('T') ? toLocalDateString(new Date(dateInput)) : dateInput;
  const parts = datePart.split('-');
  if (parts.length !== 3) return dateInput;
  const [y, m, d] = parts;
  return `${m}/${d}/${y}`;
}

/**
 * Initial schedule when a room is newly added:
 * First review is 1 day after adding.
 */
export function createInitialSchedule(now: Date = new Date()): RoomSchedule {
  return {
    intervalIndex: 0,
    intervalDays: SPACED_INTERVALS_DAYS[0],
    nextReviewDate: addDaysToDateString(now, SPACED_INTERVALS_DAYS[0]),
    lastReviewedAt: null,
    reviewCount: 0,
  };
}

/**
 * Computes the next spaced-repetition schedule after completing a review.
 * - Intervals: 1 -> 3 -> 7 -> 14 -> 30 -> 30 -> ...
 * - Score below 80% resets to 1 day (intervalIndex = 0).
 */
export function computeNextSchedule(
  current: RoomSchedule,
  scorePercent: number,
  now: Date = new Date()
): RoomSchedule {
  let nextIndex: number;
  if (scorePercent < PASSING_SCORE_PERCENT) {
    nextIndex = 0;
  } else if (current.reviewCount === 0 && current.intervalIndex === 0) {
    // First review completed with >= 80% -> move to 3 days (index 1)
    nextIndex = 1;
  } else {
    nextIndex = Math.min(current.intervalIndex + 1, SPACED_INTERVALS_DAYS.length - 1);
  }

  const nextDays = SPACED_INTERVALS_DAYS[nextIndex];
  return {
    intervalIndex: nextIndex,
    intervalDays: nextDays,
    nextReviewDate: addDaysToDateString(now, nextDays),
    lastReviewedAt: now.toISOString(),
    reviewCount: current.reviewCount + 1,
  };
}

export function isRoomOverdue(room: Room, today: string = toLocalDateString()): boolean {
  return room.schedule.nextReviewDate < today;
}

export function isRoomDueToday(room: Room, today: string = toLocalDateString()): boolean {
  return room.schedule.nextReviewDate === today;
}

export function isRoomDueOrOverdue(room: Room, today: string = toLocalDateString()): boolean {
  return room.schedule.nextReviewDate <= today;
}

export function getDaysOverdue(room: Room, today: string = toLocalDateString()): number {
  if (!isRoomOverdue(room, today)) return 0;
  const [ty, tm, td] = today.split('-').map(Number);
  const [ny, nm, nd] = room.schedule.nextReviewDate.split('-').map(Number);
  const todayMs = new Date(ty, tm - 1, td).getTime();
  const nextMs = new Date(ny, nm - 1, nd).getTime();
  return Math.max(1, Math.round((todayMs - nextMs) / (1000 * 60 * 60 * 24)));
}
