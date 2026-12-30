import { describe, expect, it } from 'vitest';
import { validateRoomJson } from '../jsonValidator';
import {
  addDaysToDateString,
  computeNextSchedule,
  createInitialSchedule,
  isRoomDueToday,
  isRoomOverdue,
  toLocalDateString,
} from '../spacedRepetition';
import { computeDashboardStats } from '../stats';
import { ReviewHistoryEntry, Room } from '../../types';

describe('validateRoomJson', () => {
  it('accepts valid JSON with string links', () => {
    const raw = JSON.stringify({
      room: 'Web Attacks',
      section: 'Web',
      summary: 'IDOR and XSS basics',
      links: 'IDOR connects to broken access control',
      questions: [{ q: 'What is IDOR?', a: 'Insecure Direct Object Reference' }],
    });
    const res = validateRoomJson(raw);
    expect(res.valid).toBe(true);
    expect(res.data?.links).toEqual(['IDOR connects to broken access control']);
    expect(res.data?.questions).toHaveLength(1);
  });

  it('accepts valid JSON with array links', () => {
    const raw = JSON.stringify({
      room: 'Linux Fundamentals',
      section: 'Linux',
      summary: 'File permissions',
      links: ['chmod changes permissions', 'chown changes owner'],
      questions: [{ q: 'Command for permissions?', a: 'chmod' }],
    });
    const res = validateRoomJson(raw);
    expect(res.valid).toBe(true);
    expect(res.data?.links).toEqual(['chmod changes permissions', 'chown changes owner']);
  });

  it('rejects invalid JSON syntax and missing fields with clear errors', () => {
    expect(validateRoomJson('{bad').valid).toBe(false);
    const missing = validateRoomJson(JSON.stringify({ room: '', questions: [] }));
    expect(missing.valid).toBe(false);
    expect(missing.errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe('spacedRepetition', () => {
  it('schedules first review 1 day after adding and advances 1 -> 3 -> 7 -> 14 -> 30 -> 30', () => {
    const day0 = new Date(2026, 11, 1, 10, 0, 0);
    let sched = createInitialSchedule(day0);
    expect(sched.intervalDays).toBe(1);
    expect(sched.nextReviewDate).toBe('2026-12-02');

    // Review 1 (>= 80%) -> 3 days
    sched = computeNextSchedule(sched, 85, new Date(2026, 11, 2, 10, 0, 0));
    expect(sched.intervalDays).toBe(3);
    expect(sched.nextReviewDate).toBe('2026-12-05');

    // Review 2 (>= 80%) -> 7 days
    sched = computeNextSchedule(sched, 100, new Date(2026, 11, 5, 10, 0, 0));
    expect(sched.intervalDays).toBe(7);

    // Review 3 -> 14 days
    sched = computeNextSchedule(sched, 80, new Date(2026, 11, 12, 10, 0, 0));
    expect(sched.intervalDays).toBe(14);

    // Review 4 -> 30 days
    sched = computeNextSchedule(sched, 90, new Date(2026, 11, 26, 10, 0, 0));
    expect(sched.intervalDays).toBe(30);

    // Review 5 -> stays 30 days
    sched = computeNextSchedule(sched, 95, new Date(2027, 0, 25, 10, 0, 0));
    expect(sched.intervalDays).toBe(30);
  });

  it('resets interval to 1 day when score is below 80%', () => {
    const sched = {
      intervalIndex: 3,
      intervalDays: 14,
      nextReviewDate: '2026-12-20',
      lastReviewedAt: '2026-12-06T10:00:00.000Z',
      reviewCount: 4,
    };
    const next = computeNextSchedule(sched, 75, new Date(2026, 11, 20, 10, 0, 0));
    expect(next.intervalIndex).toBe(0);
    expect(next.intervalDays).toBe(1);
    expect(next.nextReviewDate).toBe('2026-12-21');
  });
});

describe('computeDashboardStats', () => {
  it('computes due today, overdue, rooms studied, 30-day retention, weekly chart and consistency', () => {
    const now = new Date(2026, 11, 30, 12, 0, 0); // Wednesday
    const today = toLocalDateString(now);
    const yesterday = addDaysToDateString(today, -1);
    const tomorrow = addDaysToDateString(today, 1);

    const rooms: Room[] = [
      {
        id: '1',
        name: 'Room Due Today',
        section: 'Web',
        summary: 'S',
        links: [],
        questions: [{ q: 'Q', a: 'A' }],
        schedule: {
          intervalIndex: 0,
          intervalDays: 1,
          nextReviewDate: today,
          lastReviewedAt: null,
          reviewCount: 0,
        },
        previousVersion: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: '2',
        name: 'Room Overdue',
        section: 'Linux',
        summary: 'S',
        links: [],
        questions: [{ q: 'Q', a: 'A' }],
        schedule: {
          intervalIndex: 1,
          intervalDays: 3,
          nextReviewDate: yesterday,
          lastReviewedAt: new Date(2026, 11, 26, 12, 0, 0).toISOString(),
          reviewCount: 1,
        },
        previousVersion: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: '3',
        name: 'Room Future',
        section: 'Network',
        summary: 'S',
        links: [],
        questions: [{ q: 'Q', a: 'A' }],
        schedule: {
          intervalIndex: 1,
          intervalDays: 3,
          nextReviewDate: tomorrow,
          lastReviewedAt: now.toISOString(),
          reviewCount: 1,
        },
        previousVersion: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ];

    expect(isRoomDueToday(rooms[0], today)).toBe(true);
    expect(isRoomOverdue(rooms[1], today)).toBe(true);

    const history: ReviewHistoryEntry[] = [
      {
        id: 'h1',
        roomId: '3',
        roomName: 'Room Future',
        reviewedAt: now.toISOString(),
        reviewedDate: today,
        totalQuestions: 10,
        correctFirstAttempts: 9,
        scorePercent: 90,
      },
      {
        id: 'h2',
        roomId: '2',
        roomName: 'Room Overdue',
        reviewedAt: new Date(2026, 9, 1, 12, 0, 0).toISOString(), // > 30 days ago
        reviewedDate: '2026-10-01',
        totalQuestions: 10,
        correctFirstAttempts: 2,
        scorePercent: 20,
      },
    ];

    const stats = computeDashboardStats(rooms, history, now);
    expect(stats.dueTodayCount).toBe(1);
    expect(stats.overdueCount).toBe(1);
    expect(stats.roomsStudiedCount).toBe(2);
    expect(stats.retentionPercent).toBe(90); // Only last 30 days
    expect(stats.consistencyDays).toBe(1);
  });
});
