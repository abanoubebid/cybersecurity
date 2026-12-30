import { ReviewHistoryEntry, Room } from '../types';
import {
  addDaysToDateString,
  isRoomDueToday,
  isRoomOverdue,
  toLocalDateString,
} from './spacedRepetition';

export interface DailyProgressPoint {
  dayLabel: string; // Mon..Sun
  dateStr: string;
  score: number | null; // null if no reviews that day
  reviewsCount: number;
}

export interface DashboardStats {
  dueTodayCount: number;
  overdueCount: number;
  roomsStudiedCount: number;
  retentionPercent: number;
  weeklyProgress: DailyProgressPoint[];
  consistencyDays: number;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/**
 * Returns the Monday YYYY-MM-DD of the week containing `now`.
 */
export function getStartOfWeekMonday(now: Date = new Date()): string {
  const local = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = local.getDay(); // 0=Sun, 1=Mon, ... 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  local.setDate(local.getDate() + diffToMonday);
  return toLocalDateString(local);
}

/**
 * Computes all dashboard statistics strictly from real user rooms and review history.
 */
export function computeDashboardStats(
  rooms: Room[],
  history: ReviewHistoryEntry[],
  now: Date = new Date()
): DashboardStats {
  const today = toLocalDateString(now);

  const dueTodayCount = rooms.filter((r) => isRoomDueToday(r, today)).length;
  const overdueCount = rooms.filter((r) => isRoomOverdue(r, today)).length;
  const roomsStudiedCount = rooms.filter((r) => r.schedule.reviewCount > 0).length;

  // Retention = correct first attempts in the last 30 days
  const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const recentHistory = history.filter(
    (entry) => new Date(entry.reviewedAt).getTime() >= thirtyDaysAgoMs
  );

  let totalFirstAttempts = 0;
  let totalCorrectFirst = 0;
  for (const entry of recentHistory) {
    totalFirstAttempts += entry.totalQuestions;
    totalCorrectFirst += entry.correctFirstAttempts;
  }
  const retentionPercent =
    totalFirstAttempts > 0 ? Math.round((totalCorrectFirst / totalFirstAttempts) * 100) : 0;

  // Weekly chart (Mon..Sun of current week) = daily score
  const mondayStr = getStartOfWeekMonday(now);
  const weeklyProgress: DailyProgressPoint[] = WEEK_DAYS.map((dayLabel, idx) => {
    const dateStr = addDaysToDateString(mondayStr, idx);
    const dayEntries = history.filter((h) => h.reviewedDate === dateStr);
    if (dayEntries.length === 0) {
      return { dayLabel, dateStr, score: null, reviewsCount: 0 };
    }
    const dayQuestions = dayEntries.reduce((acc, e) => acc + e.totalQuestions, 0);
    const dayCorrect = dayEntries.reduce((acc, e) => acc + e.correctFirstAttempts, 0);
    const avgScore = dayQuestions > 0 ? Math.round((dayCorrect / dayQuestions) * 100) : 0;
    return { dayLabel, dateStr, score: avgScore, reviewsCount: dayEntries.length };
  });

  // Consistency = distinct days reviewed this week
  const consistencyDays = weeklyProgress.filter((d) => d.reviewsCount > 0).length;

  return {
    dueTodayCount,
    overdueCount,
    roomsStudiedCount,
    retentionPercent,
    weeklyProgress,
    consistencyDays,
  };
}
