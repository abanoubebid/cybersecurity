import { CardGroup, ReviewHistoryEntry, Room, StudyCard } from '../types';
import {
  addDaysToDateString,
  getGroupEarliestDueDate,
  isGroupDueToday,
  isGroupOverdue,
  toLocalDateString,
} from './fsrs';

export interface DailyProgressPoint {
  dayLabel: string; // Mon..Sun
  dateStr: string;
  score: number | null;
  reviewsCount: number;
}

export interface WeakCardItem {
  roomId: string;
  roomName: string;
  groupId: string;
  groupTitle: string;
  card: StudyCard;
}

export interface DueGroupItem {
  roomId: string;
  roomName: string;
  section: string;
  group: CardGroup;
  earliestDueDate: string;
  isOverdue: boolean;
  isNew: boolean;
  estimatedMinutes: number;
}

export interface DashboardStats {
  dueTodayCount: number;
  overdueCount: number;
  newInQueueCount: number;
  roomsStudiedCount: number;
  retentionPercent: number;
  weeklyProgress: DailyProgressPoint[];
  consistencyDays: number;
  dueGroups: DueGroupItem[];
  weakCards: WeakCardItem[];
  todayDoneCount: number;
  todayTotalCount: number;
  nextReviewDate: string | null;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function isGroupNew(group: CardGroup): boolean {
  return group.cards.length > 0 && group.cards.every((c) => (c.fsrs.reps ?? 0) === 0);
}

export function estimateGroupMinutes(cardCount: number): number {
  return Math.max(1, Math.ceil(cardCount * 0.5));
}

export function getStartOfWeekMonday(now: Date = new Date()): string {
  const local = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = local.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  local.setDate(local.getDate() + diffToMonday);
  return toLocalDateString(local);
}

/**
 * Computes all dashboard statistics and Today's Queue strictly from real user data.
 */
export function computeDashboardStats(
  rooms: Room[],
  history: ReviewHistoryEntry[],
  now: Date = new Date(),
  newGroupsPerDay = 2
): DashboardStats {
  const today = toLocalDateString(now);

  const todayEntries = history.filter((h) => h.reviewedDate === today);
  const newGroupsDoneToday = todayEntries.filter((h) => h.isNewGroup === true).length;
  const todayDoneCount = todayEntries.length;

  let dueTodayCount = 0;
  let overdueCount = 0;
  const dueOrOverdueReviewed: DueGroupItem[] = [];
  const allNewGroups: DueGroupItem[] = [];
  const weakCards: WeakCardItem[] = [];
  let nextReviewDate: string | null = null;

  for (const room of rooms) {
    for (const group of room.groups) {
      if (group.cards.length === 0) continue;

      const groupIsNew = isGroupNew(group);
      const earliestDue = getGroupEarliestDueDate(group);
      const estimatedMinutes = estimateGroupMinutes(group.cards.length);

      if (groupIsNew) {
        allNewGroups.push({
          roomId: room.id,
          roomName: room.name,
          section: room.section,
          group,
          earliestDueDate: earliestDue,
          isOverdue: false,
          isNew: true,
          estimatedMinutes,
        });
      } else {
        const overdue = isGroupOverdue(group, today);
        const dueToday = isGroupDueToday(group, today);

        if (overdue) overdueCount++;
        else if (dueToday) dueTodayCount++;

        if (overdue || dueToday) {
          dueOrOverdueReviewed.push({
            roomId: room.id,
            roomName: room.name,
            section: room.section,
            group,
            earliestDueDate: earliestDue,
            isOverdue: overdue,
            isNew: false,
            estimatedMinutes,
          });
        } else if (earliestDue > today) {
          if (!nextReviewDate || earliestDue < nextReviewDate) {
            nextReviewDate = earliestDue;
          }
        }
      }

      for (const card of group.cards) {
        if ((card.fsrs.lapses ?? 0) > 0) {
          weakCards.push({
            roomId: room.id,
            roomName: room.name,
            groupId: group.id,
            groupTitle: group.title,
            card,
          });
        }
      }
    }
  }

  // Oldest overdue first
  dueOrOverdueReviewed.sort((a, b) => a.earliestDueDate.localeCompare(b.earliestDueDate));

  // Limit new groups per day
  const remainingNewAllowance = Math.max(0, newGroupsPerDay - newGroupsDoneToday);
  const allowedNewGroups = allNewGroups.slice(0, remainingNewAllowance);

  // If there are remaining new groups deferred to tomorrow, tomorrow is a next review date if earlier
  if (allNewGroups.length > remainingNewAllowance) {
    const tomorrow = addDaysToDateString(today, 1);
    if (!nextReviewDate || tomorrow < nextReviewDate) {
      nextReviewDate = tomorrow;
    }
  }

  const dueGroups = [...dueOrOverdueReviewed, ...allowedNewGroups];
  const newInQueueCount = allowedNewGroups.length;
  const todayTotalCount = todayDoneCount + dueGroups.length;

  weakCards.sort((a, b) => {
    const lapseDiff = (b.card.fsrs.lapses ?? 0) - (a.card.fsrs.lapses ?? 0);
    if (lapseDiff !== 0) return lapseDiff;
    return (a.card.fsrs.stability ?? 0) - (b.card.fsrs.stability ?? 0);
  });

  const roomsStudiedCount = rooms.filter((r) =>
    r.groups.some((g) => g.cards.some((c) => (c.fsrs.reps ?? 0) > 0))
  ).length;

  // Retention = cards NOT marked Again on first attempt in the last 30 days
  const thirtyDaysAgoMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const recentHistory = history.filter(
    (entry) => new Date(entry.reviewedAt).getTime() >= thirtyDaysAgoMs
  );

  let totalFirstAttempts = 0;
  let totalRetainedFirst = 0;
  for (const entry of recentHistory) {
    const legacy = entry as unknown as Record<string, unknown>;
    const count =
      typeof entry.totalCards === 'number'
        ? entry.totalCards
        : Number(legacy.totalQuestions ?? 0);
    const retained =
      typeof entry.retainedFirstAttempts === 'number'
        ? entry.retainedFirstAttempts
        : Number(legacy.correctFirstAttempts ?? 0);
    totalFirstAttempts += count;
    totalRetainedFirst += retained;
  }

  const retentionPercent =
    totalFirstAttempts > 0
      ? Math.round((totalRetainedFirst / totalFirstAttempts) * 100)
      : 0;

  const mondayStr = getStartOfWeekMonday(now);
  const weeklyProgress: DailyProgressPoint[] = WEEK_DAYS.map((dayLabel, idx) => {
    const dateStr = addDaysToDateString(mondayStr, idx);
    const dayEntries = history.filter((h) => h.reviewedDate === dateStr);
    if (dayEntries.length === 0) {
      return { dayLabel, dateStr, score: null, reviewsCount: 0 };
    }
    let dayCards = 0;
    let dayRetained = 0;
    for (const e of dayEntries) {
      const legacy = e as unknown as Record<string, unknown>;
      dayCards +=
        typeof e.totalCards === 'number'
          ? e.totalCards
          : Number(legacy.totalQuestions ?? 0);
      dayRetained +=
        typeof e.retainedFirstAttempts === 'number'
          ? e.retainedFirstAttempts
          : Number(legacy.correctFirstAttempts ?? 0);
    }
    const avgScore = dayCards > 0 ? Math.round((dayRetained / dayCards) * 100) : 0;
    return { dayLabel, dateStr, score: avgScore, reviewsCount: dayEntries.length };
  });

  const consistencyDays = weeklyProgress.filter((d) => d.reviewsCount > 0).length;

  return {
    dueTodayCount,
    overdueCount,
    newInQueueCount,
    roomsStudiedCount,
    retentionPercent,
    weeklyProgress,
    consistencyDays,
    dueGroups,
    weakCards,
    todayDoneCount,
    todayTotalCount,
    nextReviewDate,
  };
}
