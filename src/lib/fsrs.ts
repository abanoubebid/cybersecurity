import {
  Card as FsrsCard,
  createEmptyCard,
  fsrs,
  Grade,
  Rating,
  State,
} from 'ts-fsrs';
import { CardGroup, Room, StudyCard } from '../types';

const scheduler = fsrs({ enable_short_term: false });

export const FSRS_GRADES: { grade: Grade; label: string }[] = [
  { grade: Rating.Again, label: 'Again' },
  { grade: Rating.Hard, label: 'Hard' },
  { grade: Rating.Good, label: 'Good' },
  { grade: Rating.Easy, label: 'Easy' },
];

export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDate(base: Date, days: number): Date {
  const copy = new Date(base.getTime());
  copy.setDate(copy.getDate() + days);
  return copy;
}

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

export function formatDisplayDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return 'Never';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  const datePart =
    typeof dateInput === 'string' && !dateInput.includes('T')
      ? dateInput
      : toLocalDateString(d);
  const parts = datePart.split('-');
  if (parts.length !== 3) return String(dateInput);
  const [y, m, day] = parts;
  return `${m}/${day}/${y}`;
}

/**
 * Ensures a newly created card has its first due date at least 1 day after creation.
 */
export function createNewFsrsCard(now: Date = new Date()): FsrsCard {
  const card = createEmptyCard(now);
  const tomorrow = addDaysToDate(now, 1);
  return {
    ...card,
    due: tomorrow,
    scheduled_days: 1,
  };
}

/**
 * Normalizes a deserialized FSRS card object (converting ISO date strings back to Date).
 */
export function hydrateFsrsCard(raw: unknown, fallbackDate: Date = new Date()): FsrsCard {
  if (!raw || typeof raw !== 'object') {
    return createNewFsrsCard(fallbackDate);
  }
  const r = raw as Record<string, unknown>;
  const empty = createNewFsrsCard(fallbackDate);
  return {
    ...empty,
    ...(r as Partial<FsrsCard>),
    due: r.due ? new Date(r.due as string | number | Date) : empty.due,
    last_review: r.last_review
      ? new Date(r.last_review as string | number | Date)
      : undefined,
  };
}

/**
 * Schedules a card using ts-fsrs and enforces the minimum 1-day interval rule.
 */
export function scheduleCardWithRating(
  card: FsrsCard,
  grade: Grade,
  now: Date = new Date()
): FsrsCard {
  const hydrated = hydrateFsrsCard(card, now);
  const result = scheduler.repeat(hydrated, now);
  const nextCard = result[grade].card;

  const minDue = addDaysToDate(now, 1);
  const dueDate = new Date(nextCard.due);
  const scheduledDays = Math.max(1, Math.round(nextCard.scheduled_days || 1));

  if (dueDate.getTime() < minDue.getTime() || nextCard.scheduled_days < 1) {
    return {
      ...nextCard,
      due: minDue,
      scheduled_days: 1,
    };
  }

  return {
    ...nextCard,
    due: dueDate,
    scheduled_days: scheduledDays,
  };
}

export function formatIntervalDays(days: number): string {
  const d = Math.max(1, Math.round(days));
  if (d < 30) return `${d}d`;
  if (d < 365) {
    const months = Math.round((d / 30) * 10) / 10;
    return `${months}mo`;
  }
  const years = Math.round((d / 365) * 10) / 10;
  return `${years}y`;
}

export interface RatingPreview {
  grade: Grade;
  label: string;
  intervalLabel: string;
  nextCard: FsrsCard;
}

export function getRatingPreviews(card: FsrsCard, now: Date = new Date()): RatingPreview[] {
  return FSRS_GRADES.map(({ grade, label }) => {
    const nextCard = scheduleCardWithRating(card, grade, now);
    return {
      grade,
      label,
      intervalLabel: formatIntervalDays(nextCard.scheduled_days),
      nextCard,
    };
  });
}

/**
 * A group is due when its earliest card is due.
 */
export function getGroupEarliestDueDate(group: CardGroup): string {
  if (group.cards.length === 0) return toLocalDateString(addDaysToDate(new Date(), 1));
  let earliest = toLocalDateString(new Date(group.cards[0].fsrs.due));
  for (let i = 1; i < group.cards.length; i++) {
    const d = toLocalDateString(new Date(group.cards[i].fsrs.due));
    if (d < earliest) earliest = d;
  }
  return earliest;
}

export function getGroupLastReviewedAt(group: CardGroup): string | null {
  let latest: Date | null = null;
  for (const card of group.cards) {
    if (card.fsrs.last_review) {
      const d = new Date(card.fsrs.last_review);
      if (!latest || d.getTime() > latest.getTime()) {
        latest = d;
      }
    }
  }
  return latest ? latest.toISOString() : null;
}

export function isGroupOverdue(
  group: CardGroup,
  today: string = toLocalDateString()
): boolean {
  if (group.cards.length === 0) return false;
  return getGroupEarliestDueDate(group) < today;
}

export function isGroupDueToday(
  group: CardGroup,
  today: string = toLocalDateString()
): boolean {
  if (group.cards.length === 0) return false;
  return getGroupEarliestDueDate(group) === today;
}

export function isGroupDueOrOverdue(
  group: CardGroup,
  today: string = toLocalDateString()
): boolean {
  if (group.cards.length === 0) return false;
  return getGroupEarliestDueDate(group) <= today;
}

export function getGroupDaysOverdue(
  group: CardGroup,
  today: string = toLocalDateString()
): number {
  const earliest = getGroupEarliestDueDate(group);
  if (earliest >= today) return 0;
  const [ty, tm, td] = today.split('-').map(Number);
  const [ny, nm, nd] = earliest.split('-').map(Number);
  const todayMs = new Date(ty, tm - 1, td).getTime();
  const nextMs = new Date(ny, nm - 1, nd).getTime();
  return Math.max(1, Math.round((todayMs - nextMs) / (1000 * 60 * 60 * 24)));
}

/**
 * Migrates any legacy v1 room (with flat `questions`, `summary`, `links`, `schedule`)
 * into v2 `groups` (up to 10 cards per group) without losing saved progress.
 */
export function migrateRoomIfNeeded(raw: unknown): Room {
  const obj = raw as Record<string, unknown>;
  const now = new Date();
  const nowIso = now.toISOString();

  // Already v2 with groups
  if (Array.isArray(obj.groups)) {
    const groups: CardGroup[] = obj.groups.map((gRaw, gIdx) => {
      const g = gRaw as Record<string, unknown>;
      const cardsRaw = Array.isArray(g.cards) ? g.cards : [];
      const cards: StudyCard[] = cardsRaw.map((cRaw) => {
        const c = cRaw as Record<string, unknown>;
        return {
          id: typeof c.id === 'string' && c.id ? c.id : crypto.randomUUID(),
          type:
            c.type === 'type' || c.type === 'cloze' || c.type === 'scenario'
              ? c.type
              : 'basic',
          q: String(c.q ?? ''),
          a: String(c.a ?? ''),
          explain: String(c.explain ?? ''),
          image: typeof c.image === 'string' ? c.image : undefined,
          image_query: typeof c.image_query === 'string' ? c.image_query : undefined,
          imageData: (c.imageData as StudyCard['imageData']) ?? null,
          fsrs: hydrateFsrsCard(c.fsrs, now),
        };
      });

      return {
        id: typeof g.id === 'string' && g.id ? g.id : crypto.randomUUID(),
        title: String(g.title ?? `Group ${gIdx + 1}`),
        map: String(g.map ?? ''),
        cards,
      };
    });

    return {
      id: String(obj.id ?? crypto.randomUUID()),
      name: String(obj.name ?? 'Untitled Room'),
      section: String(obj.section ?? 'General'),
      groups,
      previousVersion: (obj.previousVersion as Room['previousVersion']) ?? null,
      createdAt: String(obj.createdAt ?? nowIso),
      updatedAt: String(obj.updatedAt ?? nowIso),
    };
  }

  // Legacy v1 room -> migrate into groups of up to 10 cards
  const legacyQuestions = Array.isArray(obj.questions)
    ? (obj.questions as { q?: string; a?: string }[])
    : [];
  const legacyLinks = Array.isArray(obj.links) ? (obj.links as string[]) : [];
  const legacySummary = typeof obj.summary === 'string' ? obj.summary : '';
  const legacySchedule = (obj.schedule as Record<string, unknown> | undefined) ?? {};
  const roomName = String(obj.name ?? 'Untitled Room');

  const baseFsrs = createNewFsrsCard(now);
  const nextReviewStr =
    typeof legacySchedule.nextReviewDate === 'string'
      ? legacySchedule.nextReviewDate
      : null;
  const legacyInterval =
    typeof legacySchedule.intervalDays === 'number'
      ? Math.max(1, legacySchedule.intervalDays)
      : 1;
  const legacyReps =
    typeof legacySchedule.reviewCount === 'number' ? legacySchedule.reviewCount : 0;
  const legacyLast =
    typeof legacySchedule.lastReviewedAt === 'string'
      ? new Date(legacySchedule.lastReviewedAt)
      : undefined;

  let migratedDue = baseFsrs.due;
  if (nextReviewStr) {
    const [y, m, d] = nextReviewStr.split('-').map(Number);
    if (y && m && d) {
      migratedDue = new Date(y, m - 1, d, 12, 0, 0);
    }
  }

  const migratedCards: StudyCard[] = legacyQuestions.map((lq) => ({
    id: crypto.randomUUID(),
    type: 'basic',
    q: String(lq.q ?? ''),
    a: String(lq.a ?? ''),
    explain: '',
    imageData: null,
    fsrs: {
      ...baseFsrs,
      due: migratedDue,
      scheduled_days: legacyInterval,
      reps: legacyReps,
      state: legacyReps > 0 ? State.Review : State.New,
      stability: legacyReps > 0 ? legacyInterval : 0,
      last_review: legacyLast,
    },
  }));

  const mapText = [legacySummary, ...legacyLinks].filter(Boolean).join('\n');
  const groups: CardGroup[] = [];
  if (migratedCards.length === 0) {
    groups.push({
      id: crypto.randomUUID(),
      title: roomName,
      map: mapText,
      cards: [],
    });
  } else {
    for (let i = 0; i < migratedCards.length; i += 10) {
      const chunk = migratedCards.slice(i, i + 10);
      const groupNum = Math.floor(i / 10) + 1;
      const totalGroups = Math.ceil(migratedCards.length / 10);
      groups.push({
        id: crypto.randomUUID(),
        title: totalGroups === 1 ? roomName : `${roomName} (Part ${groupNum})`,
        map: mapText,
        cards: chunk,
      });
    }
  }

  return {
    id: String(obj.id ?? crypto.randomUUID()),
    name: roomName,
    section: String(obj.section ?? 'General'),
    groups,
    previousVersion: null,
    createdAt: String(obj.createdAt ?? nowIso),
    updatedAt: String(obj.updatedAt ?? nowIso),
  };
}
