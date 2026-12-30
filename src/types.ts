export interface Question {
  q: string;
  a: string;
}

export interface RoomSchedule {
  /** Index into [1, 3, 7, 14, 30] */
  intervalIndex: number;
  /** Current interval in days */
  intervalDays: number;
  /** Local date string YYYY-MM-DD when the room is next due */
  nextReviewDate: string;
  /** ISO timestamp of the last completed review, or null if never reviewed */
  lastReviewedAt: string | null;
  /** Total number of completed review sessions */
  reviewCount: number;
}

export interface RoomSnapshot {
  name: string;
  section: string;
  summary: string;
  links: string[];
  questions: Question[];
  schedule: RoomSchedule;
  updatedAt: string;
}

export interface Room {
  id: string;
  name: string;
  section: string;
  summary: string;
  links: string[];
  questions: Question[];
  schedule: RoomSchedule;
  previousVersion: RoomSnapshot | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewHistoryEntry {
  id: string;
  roomId: string;
  roomName: string;
  reviewedAt: string; // ISO timestamp
  /** Local date string YYYY-MM-DD */
  reviewedDate: string;
  totalQuestions: number;
  correctFirstAttempts: number;
  /** Integer 0-100 */
  scorePercent: number;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  isLocalOnly?: boolean;
}

export type Screen = 'dashboard' | 'rooms' | 'add-room' | 'review' | 'results' | 'settings';

export type SyncState = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

export interface UserDataset {
  rooms: Room[];
  history: ReviewHistoryEntry[];
  displayName: string;
  updatedAt: string;
}
