import { describe, expect, it, vi } from 'vitest';
import { Rating } from 'ts-fsrs';
import { validateRoomJson } from '../jsonValidator';
import {
  addDaysToDateString,
  createNewFsrsCard,
  getGroupEarliestDueDate,
  isGroupDueToday,
  isGroupOverdue,
  migrateRoomIfNeeded,
  scheduleCardWithRating,
  toLocalDateString,
} from '../fsrs';
import { computeDashboardStats } from '../stats';
import {
  getBidiInputProps,
  getTextDir,
  hasArabic,
  isLongOrMultiLineCommand,
  parseConnectionMapSteps,
  splitMixedLine,
} from '../bidi';
import {
  loadLocalDataset,
  loadPendingOps,
  saveLocalDataset,
  savePendingOps,
} from '../storage';
import { ReviewHistoryEntry, Room } from '../../types';

describe('validateRoomJson (v2 groups format)', () => {
  it('accepts valid JSON with 9+ groups and all 4 card types (Arabic + English)', () => {
    const groups = Array.from({ length: 10 }, (_, i) => ({
      title: `Heading ${i + 1}`,
      map: `ملاحظات ${i + 1} -> link`,
      cards: [
        {
          type: i % 4 === 0 ? 'basic' : i % 4 === 1 ? 'type' : i % 4 === 2 ? 'cloze' : 'scenario',
          q: i % 4 === 2 ? 'Use {{c1::nmap}} to scan ports' : `Question ${i + 1}`,
          a: i % 4 === 2 ? 'nmap' : `Answer ${i + 1}`,
          explain: 'Short explanation',
          image: '',
          image_query: 'network port scan',
        },
      ],
    }));

    const res = validateRoomJson(
      JSON.stringify({ room: 'Network Services', section: 'Networking', groups })
    );
    expect(res.valid).toBe(true);
    expect(res.data?.groups).toHaveLength(10);
  });

  it('rejects groups with more than 10 cards', () => {
    const cards = Array.from({ length: 11 }, (_, i) => ({
      type: 'basic',
      q: `Q${i}`,
      a: `A${i}`,
    }));
    const res = validateRoomJson(
      JSON.stringify({
        room: 'Big Room',
        section: 'Sec',
        groups: [{ title: 'Too Big', map: 'm', cards }],
      })
    );
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('maximum 10'))).toBe(true);
  });

  it('rejects invalid JSON syntax and missing fields', () => {
    expect(validateRoomJson('{bad').valid).toBe(false);
    const missing = validateRoomJson(JSON.stringify({ room: '', groups: [] }));
    expect(missing.valid).toBe(false);
    expect(missing.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe('FSRS scheduling & legacy migration', () => {
  it('schedules Again/Hard/Good/Easy with minimum 1 day interval', () => {
    const now = new Date(2026, 11, 30, 10, 0, 0);
    const card = createNewFsrsCard(now);

    for (const grade of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const) {
      const next = scheduleCardWithRating(card, grade, now);
      expect(next.scheduled_days).toBeGreaterThanOrEqual(1);
      expect(new Date(next.due).getTime()).toBeGreaterThan(now.getTime());
    }
  });

  it('migrates legacy v1 room into groups of up to 10 cards without losing progress', () => {
    const legacy = {
      id: 'legacy-1',
      name: 'Old Room',
      section: 'Web',
      summary: 'Old summary',
      links: ['Old link 1'],
      questions: Array.from({ length: 12 }, (_, i) => ({ q: `Q${i + 1}`, a: `A${i + 1}` })),
      schedule: {
        intervalIndex: 2,
        intervalDays: 7,
        nextReviewDate: '2027-01-05',
        lastReviewedAt: '2026-12-29T10:00:00.000Z',
        reviewCount: 3,
      },
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-29T10:00:00.000Z',
    };

    const migrated = migrateRoomIfNeeded(legacy);
    expect(migrated.groups).toHaveLength(2);
    expect(migrated.groups[0].cards).toHaveLength(10);
    expect(migrated.groups[1].cards).toHaveLength(2);
    expect(migrated.groups[0].cards[0].fsrs.reps).toBe(3);
    expect(migrated.groups[0].cards[0].fsrs.scheduled_days).toBe(7);
  });

  it('determines group due date from its earliest card', () => {
    const today = '2026-12-30';
    const cardDueToday = {
      ...createNewFsrsCard(new Date(2026, 11, 29, 10, 0, 0)),
      due: new Date(2026, 11, 30, 10, 0, 0),
    };
    const cardDueLater = {
      ...createNewFsrsCard(new Date(2026, 11, 30, 10, 0, 0)),
      due: new Date(2027, 0, 5, 10, 0, 0),
    };

    const group = {
      id: 'g1',
      title: 'G1',
      map: 'map',
      cards: [
        { id: 'c1', type: 'basic' as const, q: 'q1', a: 'a1', explain: '', fsrs: cardDueLater },
        { id: 'c2', type: 'basic' as const, q: 'q2', a: 'a2', explain: '', fsrs: cardDueToday },
      ],
    };

    expect(getGroupEarliestDueDate(group)).toBe(today);
    expect(isGroupDueToday(group, today)).toBe(true);
    expect(isGroupOverdue(group, today)).toBe(false);
  });
});

describe('computeDashboardStats', () => {
  it('computes due/overdue groups, weak cards, and 30-day non-Again retention', () => {
    const now = new Date(2026, 11, 30, 12, 0, 0);
    const today = toLocalDateString(now);
    const yesterday = addDaysToDateString(today, -1);

    const rooms: Room[] = [
      {
        id: 'r1',
        name: 'Web Attacks',
        section: 'Web',
        previousVersion: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        groups: [
          {
            id: 'g1',
            title: 'IDOR',
            map: 'map',
            cards: [
              {
                id: 'c1',
                type: 'basic',
                q: 'What is IDOR?',
                a: 'Insecure Direct Object Reference',
                explain: '',
                fsrs: {
                  ...createNewFsrsCard(now),
                  due: new Date(2026, 11, 29, 12, 0, 0), // yesterday -> overdue
                  reps: 2,
                  lapses: 2,
                },
              },
            ],
          },
          {
            id: 'g2',
            title: 'XSS',
            map: 'map',
            cards: [
              {
                id: 'c2',
                type: 'type',
                q: 'XSS payload',
                a: '<script>alert(1)</script>',
                explain: '',
                fsrs: {
                  ...createNewFsrsCard(now),
                  due: new Date(2026, 11, 30, 12, 0, 0), // today
                  reps: 1,
                  lapses: 0,
                },
              },
            ],
          },
        ],
      },
    ];

    expect(yesterday).toBe('2026-12-29');

    const history: ReviewHistoryEntry[] = [
      {
        id: 'h1',
        roomId: 'r1',
        roomName: 'Web Attacks',
        groupId: 'g1',
        groupTitle: 'IDOR',
        reviewedAt: now.toISOString(),
        reviewedDate: today,
        totalCards: 4,
        retainedFirstAttempts: 3,
        retentionPercent: 75,
      },
    ];

    const stats = computeDashboardStats(rooms, history, now);
    expect(stats.overdueCount).toBe(1);
    expect(stats.dueTodayCount).toBe(1);
    expect(stats.roomsStudiedCount).toBe(1);
    expect(stats.retentionPercent).toBe(75);
    expect(stats.weakCards).toHaveLength(1);
    expect(stats.weakCards[0].card.id).toBe('c1');
  });

  it('orders Today queue oldest overdue first and limits new groups per day', () => {
    const now = new Date(2026, 11, 30, 12, 0, 0);
    const makeCard = (dueDate: Date, reps: number) => ({
      id: crypto.randomUUID(),
      type: 'basic' as const,
      q: 'Q',
      a: 'A',
      explain: '',
      fsrs: { ...createNewFsrsCard(now), due: dueDate, reps },
    });

    const rooms: Room[] = [
      {
        id: 'r1',
        name: 'Room 1',
        section: 'Web',
        previousVersion: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        groups: [
          {
            id: 'g-due-today',
            title: 'Due Today',
            map: '',
            cards: [makeCard(new Date(2026, 11, 30, 10, 0, 0), 1)],
          },
          {
            id: 'g-oldest-overdue',
            title: 'Oldest Overdue',
            map: '',
            cards: [makeCard(new Date(2026, 11, 25, 10, 0, 0), 2)],
          },
          {
            id: 'g-new-1',
            title: 'New 1',
            map: '',
            cards: [makeCard(new Date(2026, 11, 31, 10, 0, 0), 0)],
          },
          {
            id: 'g-new-2',
            title: 'New 2',
            map: '',
            cards: [makeCard(new Date(2026, 11, 31, 10, 0, 0), 0)],
          },
          {
            id: 'g-new-3',
            title: 'New 3',
            map: '',
            cards: [makeCard(new Date(2026, 11, 31, 10, 0, 0), 0)],
          },
        ],
      },
    ];

    const stats = computeDashboardStats(rooms, [], now, 2);
    expect(stats.dueGroups.map((g) => g.group.title)).toEqual([
      'Oldest Overdue',
      'Due Today',
      'New 1',
      'New 2',
    ]);
    expect(stats.newInQueueCount).toBe(2);
    expect(stats.todayDoneCount).toBe(0);
    expect(stats.todayTotalCount).toBe(4);
    expect(stats.dueGroups[0].estimatedMinutes).toBe(1);
  });
});

describe('bidi Arabic/English direction & <bdi> isolation', () => {
  it('detects Arabic anywhere in a line and sets rtl + text-align right', () => {
    const shodanLine =
      'Shodan يفحص الأجهزة المتصلة بالإنترنت ← يسجل الخدمة والبورتات والمالك والمكان ← تعرف الأجهزة المعرضة للثغرات';
    expect(hasArabic(shodanLine)).toBe(true);
    expect(getTextDir(shodanLine)).toBe('rtl');
    expect(getBidiInputProps(shodanLine)).toEqual({
      dir: 'rtl',
      style: { textAlign: 'right' },
    });

    const englishOnly = 'nmap -sV 10.10.10.5';
    expect(hasArabic(englishOnly)).toBe(false);
    expect(getTextDir(englishOnly)).toBe('ltr');
    expect(getBidiInputProps(englishOnly)).toEqual({
      dir: 'ltr',
      style: { textAlign: 'left' },
    });
  });

  it('keeps full tokens (profile.php?id=6, /api/user?id=X, curl -b, --cookie) intact in <bdi dir="ltr"> and splits map on →', () => {
    const sample =
      'افتح profile.php?id=6 ثم جرب /api/user?id=X باستخدام curl -b و --cookie للتحقق';
    expect(getTextDir(sample)).toBe('rtl');
    const ltrTokens = splitMixedLine(sample)
      .filter((s) => s.isLtrRun)
      .map((s) => s.text);
    expect(ltrTokens).toEqual([
      'profile.php?id=6',
      '/api/user?id=X',
      'curl -b',
      '--cookie',
    ]);

    const mapStr =
      'افتح profile.php?id=6 → غيره إلى /api/user?id=X → استخدم curl -b مع --cookie';
    expect(parseConnectionMapSteps(mapStr)).toEqual([
      'افتح profile.php?id=6',
      'غيره إلى /api/user?id=X',
      'استخدم curl -b مع --cookie',
    ]);

    expect(isLongOrMultiLineCommand('curl -b "a=1"\nhttp://example.com')).toBe(true);
    expect(isLongOrMultiLineCommand('اختصار لـ curl -b')).toBe(false);
  });

  it('wraps inline English/code tokens in <bdi dir="ltr"> and keeps Arabic parentheses untouched', () => {
    // 1. Single English word + Arabic parentheses
    const case1 = 'بيعمل scan (يفحص) للأجهزة المتصلة بالإنترنت';
    expect(getTextDir(case1)).toBe('rtl');
    expect(splitMixedLine(case1)).toEqual([
      { text: 'بيعمل ', isLtrRun: false },
      { text: 'scan', isLtrRun: true },
      { text: ' (يفحص) للأجهزة المتصلة بالإنترنت', isLtrRun: false },
    ]);

    // 2. Key:value filter + single English word
    const case2 = 'اكتب org:"Amazon.com" في Shodan';
    expect(getTextDir(case2)).toBe('rtl');
    expect(splitMixedLine(case2)).toEqual([
      { text: 'اكتب ', isLtrRun: false },
      { text: 'org:"Amazon.com"', isLtrRun: true },
      { text: ' في ', isLtrRun: false },
      { text: 'Shodan', isLtrRun: true },
    ]);

    // 3. Single command name + standalone flags (-v, -p)
    const case3 = 'في nc، إيه وظيفة -v و -p؟';
    expect(getTextDir(case3)).toBe('rtl');
    expect(
      splitMixedLine(case3)
        .filter((s) => s.isLtrRun)
        .map((s) => s.text)
    ).toEqual(['nc', '-v', '-p']);

    // 4. Shodan + Arabic + arrows
    const case4 = 'Shodan يفحص الأجهزة ← يسجل الخدمة';
    expect(getTextDir(case4)).toBe('rtl');
    expect(
      splitMixedLine(case4)
        .filter((s) => s.isLtrRun)
        .map((s) => s.text)
    ).toEqual(['Shodan']);

    // 5. Full curl command with quoted cookie + URL + leading -b flag + trailing id=1.
    const case6 =
      '-b اختصار لـ cookie (تحديدًا بيحمل اسم وقيمة الكوكي). مثال: curl -b "PHPSESSID=abc123" http://MACHINE_IP/profile.php?id=1 بيبعت الطلب وكأنك داخل جلسة بالكوكي ده، والناتج بيبقى محتوى صفحة profile.php بتاعة صاحب id=1.';
    expect(
      splitMixedLine(case6)
        .filter((s) => s.isLtrRun)
        .map((s) => s.text)
    ).toEqual([
      '-b',
      'cookie',
      'curl -b "PHPSESSID=abc123" http://MACHINE_IP/profile.php?id=1',
      'profile.php',
      'id=1',
    ]);
  });
});

describe('persistence across refresh & restart', () => {
  it('saves a new room/card to storage, survives reload, and cleans up only the test card', () => {
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
    });

    const userId = 'test-user-1';
    const now = new Date('2026-12-30T15:00:00.000Z');
    const testRoom: Room = {
      id: 'room-persist-test',
      name: 'Persistence Test Room',
      section: 'QA',
      groups: [
        {
          id: 'g-persist-1',
          title: 'Test Group',
          map: 'Step 1 → Step 2',
          cards: [
            {
              id: 'card-persist-1',
              type: 'basic',
              q: 'Test question?',
              a: 'Test answer',
              explain: '',
              fsrs: createNewFsrsCard(now),
            },
          ],
        },
      ],
      previousVersion: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    // 1. Write dataset + pending op
    saveLocalDataset(userId, {
      rooms: [testRoom],
      history: [],
      displayName: 'Alex',
      newGroupsPerDay: 2,
      updatedAt: now.toISOString(),
    });
    savePendingOps(userId, [{ type: 'upsert_room', room: testRoom }]);

    // 2. Simulate page refresh (read back from storage)
    const afterRefresh = loadLocalDataset(userId, 'Alex');
    expect(afterRefresh.rooms).toHaveLength(1);
    expect(afterRefresh.rooms[0].groups[0].cards[0].q).toBe('Test question?');
    expect(loadPendingOps(userId)).toHaveLength(1);

    // 3. Simulate app restart after cloud confirmation (pending ops cleared)
    savePendingOps(userId, []);
    const afterRestart = loadLocalDataset(userId, 'Alex');
    expect(afterRestart.rooms).toHaveLength(1);
    expect(afterRestart.rooms[0].id).toBe('room-persist-test');

    // 4. Delete only the test card/room
    saveLocalDataset(userId, {
      ...afterRestart,
      rooms: afterRestart.rooms.filter((r) => r.id !== 'room-persist-test'),
    });
    expect(loadLocalDataset(userId, 'Alex').rooms).toHaveLength(0);

    vi.unstubAllGlobals();
  });
});
