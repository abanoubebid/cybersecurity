import type { Card as FsrsCard, Grade } from 'ts-fsrs';

export type CardType = 'basic' | 'type' | 'cloze' | 'scenario';

export interface CardImage {
  /** Compressed data URL (for uploads) or remote image URL (Wikimedia/Openverse) */
  url: string;
  /** Original filename if uploaded, or query/title */
  name?: string;
  /** Source platform e.g. 'Upload', 'Wikimedia Commons', 'Openverse' */
  source: string;
  /** License string e.g. 'CC BY-SA 4.0', 'Public Domain', 'User Upload' */
  license: string;
  /** Attribution / author if provided */
  author?: string;
  /** Source page URL */
  sourceUrl?: string;
  /** If true, hide image until after the answer is revealed */
  revealAfterAnswer?: boolean;
}

export interface StudyCard {
  id: string;
  type: CardType;
  q: string;
  a: string;
  explain: string;
  image?: string;
  image_query?: string;
  imageData?: CardImage | null;
  fsrs: FsrsCard;
}

export interface CardGroup {
  id: string;
  title: string;
  map: string;
  cards: StudyCard[];
}

export interface RoomSnapshot {
  name: string;
  section: string;
  groups: CardGroup[];
  updatedAt: string;
}

export interface Room {
  id: string;
  name: string;
  section: string;
  groups: CardGroup[];
  previousVersion: RoomSnapshot | null;
  createdAt: string;
  updatedAt: string;
}

export interface CardReviewLog {
  id: string;
  roomId: string;
  roomName: string;
  groupId: string;
  groupTitle: string;
  cardId: string;
  reviewedAt: string; // ISO timestamp
  reviewedDate: string; // YYYY-MM-DD
  /** First-attempt rating in this session: 1=Again, 2=Hard, 3=Good, 4=Easy */
  firstAttemptRating: Grade;
}

export interface ReviewHistoryEntry {
  id: string;
  roomId: string;
  roomName: string;
  groupId?: string;
  groupTitle?: string;
  reviewedAt: string; // ISO timestamp
  reviewedDate: string; // YYYY-MM-DD
  totalCards: number;
  /** Cards NOT marked Again on first attempt */
  retainedFirstAttempts: number;
  /** Percentage 0-100 */
  retentionPercent: number;
  /** Whether this group was a brand-new group when reviewed in Today mode */
  isNewGroup?: boolean;
  /** Card-level logs for this session */
  cardLogs?: CardReviewLog[];
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  isLocalOnly?: boolean;
}

export type Screen = 'dashboard' | 'rooms' | 'add-room' | 'review' | 'results' | 'settings';

export type SyncState = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

export type ReviewMode = 'today' | 'practice';

export interface UserDataset {
  rooms: Room[];
  history: ReviewHistoryEntry[];
  displayName: string;
  newGroupsPerDay?: number;
  updatedAt: string;
}
