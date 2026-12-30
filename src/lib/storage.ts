import { ReviewHistoryEntry, Room, UserDataset, UserProfile } from '../types';
import { migrateRoomIfNeeded } from './fsrs';
import { getSupabaseClient, isCloudConfigured } from './supabase';

const DATA_PREFIX = 'thm_sr_data_';
const PENDING_PREFIX = 'thm_sr_pending_';
const LOCAL_USERS_KEY = 'thm_sr_local_users';
const LOCAL_SESSION_KEY = 'thm_sr_local_session';

export type PendingOp =
  | { type: 'upsert_room'; room: Room }
  | { type: 'delete_room'; roomId: string }
  | { type: 'insert_history'; entry: ReviewHistoryEntry }
  | { type: 'update_profile'; displayName: string };

interface LocalUserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
}

function emptyDataset(displayName: string): UserDataset {
  return {
    rooms: [],
    history: [],
    displayName,
    newGroupsPerDay: 2,
    updatedAt: new Date().toISOString(),
  };
}

export function loadLocalDataset(userId: string, fallbackName: string): UserDataset {
  try {
    const raw = localStorage.getItem(`${DATA_PREFIX}${userId}`);
    if (!raw) return emptyDataset(fallbackName);
    const parsed = JSON.parse(raw) as UserDataset;
    const migratedRooms = Array.isArray(parsed.rooms)
      ? parsed.rooms.map((r) => migrateRoomIfNeeded(r))
      : [];
    return {
      rooms: migratedRooms,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      displayName: parsed.displayName || fallbackName,
      newGroupsPerDay:
        typeof parsed.newGroupsPerDay === 'number' && parsed.newGroupsPerDay >= 0
          ? parsed.newGroupsPerDay
          : 2,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return emptyDataset(fallbackName);
  }
}

export function saveLocalDataset(userId: string, dataset: UserDataset): void {
  try {
    localStorage.setItem(`${DATA_PREFIX}${userId}`, JSON.stringify(dataset));
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Browser storage quota exceeded.';
    throw new Error(`Local save failed: ${msg}`);
  }
}

export function loadPendingOps(userId: string): PendingOp[] {
  try {
    const raw = localStorage.getItem(`${PENDING_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingOps(userId: string, ops: PendingOp[]): void {
  if (ops.length === 0) {
    localStorage.removeItem(`${PENDING_PREFIX}${userId}`);
  } else {
    localStorage.setItem(`${PENDING_PREFIX}${userId}`, JSON.stringify(ops));
  }
}

async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getLocalUsers(): LocalUserRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? (JSON.parse(raw) as LocalUserRecord[]) : [];
  } catch {
    return [];
  }
}

export function getCurrentLocalSession(): UserProfile | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export async function signInLocal(email: string, password: string): Promise<UserProfile> {
  const normalized = email.trim().toLowerCase();
  const users = getLocalUsers();
  const found = users.find((u) => u.email === normalized);
  if (!found) {
    throw new Error('No account found for this email. Please sign up first.');
  }
  const hash = await hashPassword(password);
  if (found.passwordHash !== hash) {
    throw new Error('Incorrect password.');
  }
  const profile: UserProfile = {
    id: found.id,
    email: found.email,
    displayName: found.displayName,
    isLocalOnly: true,
  };
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(profile));
  return profile;
}

export async function signUpLocal(
  email: string,
  password: string,
  displayName: string
): Promise<UserProfile> {
  const normalized = email.trim().toLowerCase();
  const users = getLocalUsers();
  if (users.some((u) => u.email === normalized)) {
    throw new Error('An account with this email already exists.');
  }
  const hash = await hashPassword(password);
  const newUser: LocalUserRecord = {
    id: crypto.randomUUID(),
    email: normalized,
    displayName: displayName.trim() || normalized.split('@')[0],
    passwordHash: hash,
  };
  users.push(newUser);
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
  const profile: UserProfile = {
    id: newUser.id,
    email: newUser.email,
    displayName: newUser.displayName,
    isLocalOnly: true,
  };
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(profile));
  return profile;
}

export function signOutLocal(): void {
  localStorage.removeItem(LOCAL_SESSION_KEY);
}

/**
 * Fetches the user's dataset from Supabase cloud, migrating any legacy v1 rooms
 * into v2 groups automatically.
 */
export async function fetchCloudDataset(
  userId: string,
  fallbackName: string
): Promise<UserDataset> {
  const supabase = getSupabaseClient();
  if (!supabase || !isCloudConfigured) {
    return loadLocalDataset(userId, fallbackName);
  }

  const [roomsRes, historyRes, settingsRes] = await Promise.all([
    supabase
      .from('rooms')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('review_history')
      .select('*')
      .eq('user_id', userId)
      .order('reviewed_at', { ascending: false }),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  if (roomsRes.error) throw new Error(roomsRes.error.message);
  if (historyRes.error) throw new Error(historyRes.error.message);
  if (settingsRes.error) throw new Error(settingsRes.error.message);

  const rooms: Room[] = (roomsRes.data || []).map((row) => {
    const qPayload = row.questions as Record<string, unknown> | unknown[];
    const isV2 =
      qPayload &&
      !Array.isArray(qPayload) &&
      typeof qPayload === 'object' &&
      qPayload._v === 2 &&
      Array.isArray(qPayload.groups);

    if (isV2) {
      return migrateRoomIfNeeded({
        id: row.id,
        name: row.name,
        section: row.section,
        groups: (qPayload as { groups: unknown[] }).groups,
        previousVersion: row.previous_version ?? null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    }

    // Legacy v1 row
    return migrateRoomIfNeeded({
      id: row.id,
      name: row.name,
      section: row.section,
      summary: row.summary,
      links: Array.isArray(row.links) ? row.links : [],
      questions: Array.isArray(row.questions) ? row.questions : [],
      schedule: row.schedule,
      previousVersion: row.previous_version ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  });

  const history: ReviewHistoryEntry[] = (historyRes.data || []).map((row) => ({
    id: row.id,
    roomId: row.room_id,
    roomName: row.room_name,
    reviewedAt: row.reviewed_at,
    reviewedDate: row.reviewed_date,
    totalCards: row.total_questions,
    retainedFirstAttempts: row.correct_first_attempts,
    retentionPercent: row.score_percent,
  }));

  const localExisting = loadLocalDataset(userId, fallbackName);
  const displayName = settingsRes.data?.display_name || fallbackName;
  const dataset: UserDataset = {
    rooms,
    history,
    displayName,
    newGroupsPerDay: localExisting.newGroupsPerDay ?? 2,
    updatedAt: new Date().toISOString(),
  };

  saveLocalDataset(userId, dataset);
  return dataset;
}

/**
 * Executes a single pending sync operation against Supabase.
 * Encodes v2 `groups` inside the existing `questions` jsonb column so existing
 * Supabase tables work without manual SQL changes.
 */
export async function executeCloudOp(userId: string, op: PendingOp): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || !isCloudConfigured) return;

  if (op.type === 'upsert_room') {
    const r = op.room;
    const { error } = await supabase.from('rooms').upsert(
      {
        id: r.id,
        user_id: userId,
        name: r.name,
        section: r.section,
        summary: '',
        links: [],
        questions: { _v: 2, groups: r.groups },
        schedule: {},
        previous_version: r.previousVersion,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (error) throw new Error(error.message);
  } else if (op.type === 'delete_room') {
    const { error } = await supabase
      .from('rooms')
      .delete()
      .eq('id', op.roomId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  } else if (op.type === 'insert_history') {
    const h = op.entry;
    const { error } = await supabase.from('review_history').upsert(
      {
        id: h.id,
        user_id: userId,
        room_id: h.roomId,
        room_name: h.roomName,
        reviewed_at: h.reviewedAt,
        reviewed_date: h.reviewedDate,
        total_questions: h.totalCards,
        correct_first_attempts: h.retainedFirstAttempts,
        score_percent: h.retentionPercent,
      },
      { onConflict: 'id' }
    );
    if (error) throw new Error(error.message);
  } else if (op.type === 'update_profile') {
    const { error } = await supabase.from('user_settings').upsert(
      {
        user_id: userId,
        display_name: op.displayName,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    if (error) throw new Error(error.message);
  }
}
