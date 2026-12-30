import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  CardGroup,
  CardReviewLog,
  ReviewHistoryEntry,
  ReviewMode,
  Room,
  RoomSnapshot,
  Screen,
  StudyCard,
  SyncState,
  UserDataset,
  UserProfile,
} from './types';
import { getSupabaseClient, isCloudConfigured } from './lib/supabase';
import {
  executeCloudOp,
  fetchCloudDataset,
  getCurrentLocalSession,
  loadLocalDataset,
  loadPendingOps,
  PendingOp,
  saveLocalDataset,
  savePendingOps,
  signInLocal,
  signOutLocal,
  signUpLocal,
} from './lib/storage';
import { createNewFsrsCard, toLocalDateString } from './lib/fsrs';
import { computeDashboardStats, isGroupNew } from './lib/stats';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { RoomsScreen } from './components/RoomsScreen';
import { AddRoomScreen, EditableRoomDraft } from './components/AddRoomScreen';
import { ReviewOutcome, ReviewScreen } from './components/ReviewScreen';
import { ResultsScreen } from './components/ResultsScreen';
import { SettingsScreen } from './components/SettingsScreen';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [dataset, setDataset] = useState<UserDataset>({
    rooms: [],
    history: [],
    displayName: 'User',
    newGroupsPerDay: 2,
    updatedAt: new Date().toISOString(),
  });

  const [screen, setScreen] = useState<Screen>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [reviewMode, setReviewMode] = useState<ReviewMode>('today');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [adhocPracticeGroup, setAdhocPracticeGroup] = useState<CardGroup | null>(null);
  const [practiceRoomQueue, setPracticeRoomQueue] = useState<
    { roomId: string; groupId: string }[]
  >([]);
  const [lastOutcome, setLastOutcome] = useState<ReviewOutcome | null>(null);

  const [undoToastRoomId, setUndoToastRoomId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingOps, setPendingOps] = useState<PendingOp[]>([]);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const datasetRef = useRef<UserDataset>(dataset);
  datasetRef.current = dataset;

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !isCloudConfigured) {
      setUser(getCurrentLocalSession());
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      const sUser = data.session?.user;
      if (sUser) {
        setUser({
          id: sUser.id,
          email: sUser.email || '',
          displayName:
            (sUser.user_metadata?.display_name as string) ||
            (sUser.email?.split('@')[0] ?? 'User'),
        });
      } else {
        setUser(null);
      }
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const sUser = session?.user;
      if (sUser) {
        setUser((prev) => {
          if (prev && prev.id === sUser.id) return prev;
          return {
            id: sUser.id,
            email: sUser.email || '',
            displayName:
              (sUser.user_metadata?.display_name as string) ||
              (sUser.email?.split('@')[0] ?? 'User'),
          };
        });
      } else {
        setUser(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const flushPendingOps = useCallback(
    async (
      userId: string,
      opsToRun: PendingOp[]
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!isCloudConfigured || opsToRun.length === 0) {
        setSyncState(navigator.onLine ? 'synced' : 'offline');
        setSyncError(null);
        return { ok: true };
      }

      if (!navigator.onLine) {
        const msg = 'You are offline. Changes are saved locally and will sync when online.';
        setSyncState('offline');
        setSyncError(msg);
        return { ok: false, error: msg };
      }

      setSyncState('syncing');
      setSyncError(null);
      const remaining = [...opsToRun];

      while (remaining.length > 0) {
        const op = remaining[0];
        try {
          await executeCloudOp(userId, op);
          remaining.shift();
          savePendingOps(userId, remaining);
          setPendingOps([...remaining]);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Network error while saving.';
          const fullMsg = `Save failed: ${msg}. Your changes are safe locally.`;
          setSyncState('error');
          setSyncError(fullMsg);
          return { ok: false, error: fullMsg };
        }
      }

      setSyncState('synced');
      setSyncError(null);
      return { ok: true };
    },
    []
  );

  useEffect(() => {
    if (!user) {
      setDataset({
        rooms: [],
        history: [],
        displayName: 'User',
        newGroupsPerDay: 2,
        updatedAt: new Date().toISOString(),
      });
      setPendingOps([]);
      return;
    }

    const local = loadLocalDataset(user.id, user.displayName);
    setDataset(local);

    const queued = loadPendingOps(user.id);
    setPendingOps(queued);

    if (isCloudConfigured) {
      flushPendingOps(user.id, queued).then(() => {
        if (loadPendingOps(user.id).length === 0) {
          fetchCloudDataset(user.id, user.displayName)
            .then((cloudData) => {
              setDataset(cloudData);
              setSyncState('synced');
            })
            .catch((err) => {
              setSyncState('error');
              setSyncError(
                err instanceof Error ? err.message : 'Could not refresh cloud data.'
              );
            });
        }
      });
    }
  }, [user, flushPendingOps]);

  useEffect(() => {
    if (!user) return;
    const onOnline = () => {
      const queued = loadPendingOps(user.id);
      if (queued.length > 0) {
        flushPendingOps(user.id, queued);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [user, flushPendingOps]);

  useEffect(() => {
    if (!user || pendingOps.length === 0 || !isCloudConfigured) return;
    if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = window.setTimeout(() => {
      flushPendingOps(user.id, pendingOps);
    }, 15000);
    return () => {
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    };
  }, [user, pendingOps, flushPendingOps]);

  const commitDatasetAndSync = useCallback(
    async (
      updater: (prev: UserDataset) => UserDataset,
      newOps: PendingOp[]
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!user) return { ok: false, error: 'Not signed in.' };

      const next = updater(datasetRef.current);
      datasetRef.current = next;
      setDataset(next);

      try {
        saveLocalDataset(user.id, next);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to write to local storage.';
        setSyncState('error');
        setSyncError(msg);
        return { ok: false, error: msg };
      }

      if (isCloudConfigured && newOps.length > 0) {
        const updatedQueue = [...loadPendingOps(user.id), ...newOps];
        savePendingOps(user.id, updatedQueue);
        setPendingOps(updatedQueue);
        return await flushPendingOps(user.id, updatedQueue);
      }

      setSyncState('synced');
      setSyncError(null);
      return { ok: true };
    },
    [user, flushPendingOps]
  );

  async function handleSignIn(email: string, password: string) {
    const supabase = getSupabaseClient();
    if (!supabase || !isCloudConfigured) {
      const profile = await signInLocal(email, password);
      setUser(profile);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }

  async function handleSignUp(email: string, password: string, displayName: string) {
    const supabase = getSupabaseClient();
    if (!supabase || !isCloudConfigured) {
      const profile = await signUpLocal(email, password, displayName);
      setUser(profile);
      return;
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName || email.split('@')[0] },
      },
    });
    if (error) throw new Error(error.message);
  }

  async function handleSignOut() {
    const supabase = getSupabaseClient();
    if (supabase && isCloudConfigured) {
      await supabase.auth.signOut();
    } else {
      signOutLocal();
    }
    setUser(null);
    setScreen('dashboard');
  }

  async function handleSaveRoom(
    draft: EditableRoomDraft,
    replaceExistingId: string | null
  ): Promise<{ ok: boolean; error?: string }> {
    const now = new Date();
    const nowIso = now.toISOString();

    if (replaceExistingId) {
      const existing = datasetRef.current.rooms.find((r) => r.id === replaceExistingId);
      if (!existing) {
        return { ok: false, error: 'Existing room not found.' };
      }

      const snapshot: RoomSnapshot = {
        name: existing.name,
        section: existing.section,
        groups: existing.groups,
        updatedAt: existing.updatedAt,
      };

      const cardLookup = new Map<string, StudyCard>();
      const groupIdByTitle = new Map<string, string>();
      for (const eg of existing.groups) {
        groupIdByTitle.set(eg.title.trim().toLowerCase(), eg.id);
        for (const ec of eg.cards) {
          cardLookup.set(`${ec.type}::${ec.q.trim()}::${ec.a.trim()}`, ec);
        }
      }

      const mergedGroups: CardGroup[] = draft.groups.map((dg) => {
        const existingGroupId = groupIdByTitle.get(dg.title.trim().toLowerCase());
        return {
          id: existingGroupId || crypto.randomUUID(),
          title: dg.title.trim(),
          map: dg.map,
          cards: dg.cards.map((dc) => {
            const key = `${dc.type}::${dc.q.trim()}::${dc.a.trim()}`;
            const prevCard = cardLookup.get(key);
            return {
              id: prevCard ? prevCard.id : crypto.randomUUID(),
              type: dc.type,
              q: dc.q,
              a: dc.a,
              explain: dc.explain,
              image: dc.image || undefined,
              image_query: dc.image_query || undefined,
              imageData: dc.imageData ?? prevCard?.imageData ?? null,
              fsrs: prevCard ? prevCard.fsrs : createNewFsrsCard(now),
            };
          }),
        };
      });

      const updatedRoom: Room = {
        ...existing,
        name: draft.room.trim(),
        section: draft.section.trim(),
        groups: mergedGroups,
        previousVersion: snapshot,
        updatedAt: nowIso,
      };

      const result = await commitDatasetAndSync(
        (prev) => ({
          ...prev,
          updatedAt: nowIso,
          rooms: prev.rooms.map((r) => (r.id === replaceExistingId ? updatedRoom : r)),
        }),
        [{ type: 'upsert_room', room: updatedRoom }]
      );

      if (result.ok) {
        setSavedNotice('Saved');
        setTimeout(() => setSavedNotice(null), 4000);
        setUndoToastRoomId(replaceExistingId);
        setTimeout(() => setUndoToastRoomId(null), 10000);
        setScreen('rooms');
      }
      return result;
    }

    const newRoom: Room = {
      id: crypto.randomUUID(),
      name: draft.room.trim(),
      section: draft.section.trim(),
      groups: draft.groups.map((dg) => ({
        id: crypto.randomUUID(),
        title: dg.title.trim(),
        map: dg.map,
        cards: dg.cards.map((dc) => ({
          id: crypto.randomUUID(),
          type: dc.type,
          q: dc.q,
          a: dc.a,
          explain: dc.explain,
          image: dc.image || undefined,
          image_query: dc.image_query || undefined,
          imageData: dc.imageData ?? null,
          fsrs: createNewFsrsCard(now),
        })),
      })),
      previousVersion: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const result = await commitDatasetAndSync(
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        rooms: [...prev.rooms, newRoom],
      }),
      [{ type: 'upsert_room', room: newRoom }]
    );

    if (result.ok) {
      setSavedNotice('Saved');
      setTimeout(() => setSavedNotice(null), 4000);
      setScreen('rooms');
    }
    return result;
  }

  function handleUndoReplace(roomId: string) {
    const target = dataset.rooms.find((r) => r.id === roomId);
    if (!target || !target.previousVersion) return;
    const prevSnap = target.previousVersion;
    const restored: Room = {
      ...target,
      name: prevSnap.name,
      section: prevSnap.section,
      groups: prevSnap.groups,
      updatedAt: new Date().toISOString(),
      previousVersion: null,
    };
    commitDatasetAndSync(
      (prev) => ({
        ...prev,
        updatedAt: restored.updatedAt,
        rooms: prev.rooms.map((r) => (r.id === roomId ? restored : r)),
      }),
      [{ type: 'upsert_room', room: restored }]
    );
    if (undoToastRoomId === roomId) {
      setUndoToastRoomId(null);
    }
  }

  function handleDeleteRoom(roomId: string) {
    const nowIso = new Date().toISOString();
    commitDatasetAndSync(
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        rooms: prev.rooms.filter((r) => r.id !== roomId),
      }),
      [{ type: 'delete_room', roomId }]
    );
  }

  // Mode 1: Today (updates FSRS & retention)
  function handleStartTodayReview(roomId: string, groupId: string) {
    setReviewMode('today');
    setAdhocPracticeGroup(null);
    setPracticeRoomQueue([]);
    setActiveRoomId(roomId);
    setActiveGroupId(groupId);
    setLastOutcome(null);
    setScreen('review');
  }

  // Mode 2: Practice single group (does NOT update FSRS or retention)
  function handlePracticeGroup(roomId: string, groupId: string) {
    setReviewMode('practice');
    setAdhocPracticeGroup(null);
    setPracticeRoomQueue([]);
    setActiveRoomId(roomId);
    setActiveGroupId(groupId);
    setLastOutcome(null);
    setScreen('review');
  }

  // Mode 2: Practice whole room one group at a time (does NOT update FSRS or retention)
  function handlePracticeRoom(roomId: string) {
    const room = dataset.rooms.find((r) => r.id === roomId);
    if (!room) return;
    const queue = room.groups
      .filter((g) => g.cards.length > 0)
      .map((g) => ({ roomId: room.id, groupId: g.id }));
    if (queue.length === 0) return;

    const [first, ...rest] = queue;
    setReviewMode('practice');
    setAdhocPracticeGroup(null);
    setPracticeRoomQueue(rest);
    setActiveRoomId(first.roomId);
    setActiveGroupId(first.groupId);
    setLastOutcome(null);
    setScreen('review');
  }

  // Mode 2: Practice only weak cards in a room (does NOT update FSRS or retention)
  function handlePracticeWeakCards(roomId: string) {
    const room = dataset.rooms.find((r) => r.id === roomId);
    if (!room) return;
    const weakCards = room.groups.flatMap((g) =>
      g.cards.filter((c) => (c.fsrs.lapses ?? 0) > 0)
    );
    if (weakCards.length === 0) return;

    setReviewMode('practice');
    setPracticeRoomQueue([]);
    setActiveRoomId(room.id);
    setActiveGroupId(null);
    setAdhocPracticeGroup({
      id: `weak-${room.id}`,
      title: 'Weak Cards Practice',
      map: room.groups
        .map((g) => g.map)
        .filter(Boolean)
        .join('\n'),
      cards: weakCards,
    });
    setLastOutcome(null);
    setScreen('review');
  }

  function handleCompleteReview(outcome: ReviewOutcome) {
    // Practice mode NEVER updates FSRS, due dates, or retention
    if (outcome.mode === 'practice') {
      setLastOutcome(outcome);
      setScreen('results');
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const reviewedDate = toLocalDateString(now);
    const target = dataset.rooms.find((r) => r.id === outcome.roomId);
    if (!target) return;

    const targetGroup = target.groups.find((g) => g.id === outcome.groupId);
    const wasNewGroup = targetGroup ? isGroupNew(targetGroup) : false;

    const updatedRoom: Room = {
      ...target,
      updatedAt: nowIso,
      groups: target.groups.map((g) =>
        g.id === outcome.groupId ? { ...g, cards: outcome.updatedCards } : g
      ),
    };

    const cardLogs: CardReviewLog[] = outcome.updatedCards.map((c) => ({
      id: crypto.randomUUID(),
      roomId: outcome.roomId,
      roomName: outcome.roomName,
      groupId: outcome.groupId,
      groupTitle: outcome.groupTitle,
      cardId: c.id,
      reviewedAt: nowIso,
      reviewedDate,
      firstAttemptRating: outcome.firstAttemptRatings[c.id],
    }));

    const historyEntry: ReviewHistoryEntry = {
      id: crypto.randomUUID(),
      roomId: outcome.roomId,
      roomName: outcome.roomName,
      groupId: outcome.groupId,
      groupTitle: outcome.groupTitle,
      reviewedAt: nowIso,
      reviewedDate,
      totalCards: outcome.totalCards,
      retainedFirstAttempts: outcome.retainedFirstAttempts,
      retentionPercent: outcome.retentionPercent,
      isNewGroup: wasNewGroup,
      cardLogs,
    };

    commitDatasetAndSync(
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        rooms: prev.rooms.map((r) => (r.id === target.id ? updatedRoom : r)),
        history: [historyEntry, ...prev.history],
      }),
      [
        { type: 'upsert_room', room: updatedRoom },
        { type: 'insert_history', entry: historyEntry },
      ]
    );

    setLastOutcome(outcome);
    setScreen('results');
  }

  function handleUpdateProfile(name: string, newGroupsPerDay: number) {
    commitDatasetAndSync(
      (prev) => ({
        ...prev,
        displayName: name,
        newGroupsPerDay,
        updatedAt: new Date().toISOString(),
      }),
      [{ type: 'update_profile', displayName: name }]
    );
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] flex items-center justify-center text-sm font-medium text-[var(--text-secondary)]">
        Loading...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onSignIn={handleSignIn} onSignUp={handleSignUp} />;
  }

  const newGroupsPerDay = dataset.newGroupsPerDay ?? 2;
  const activeRoom = dataset.rooms.find((r) => r.id === activeRoomId) || null;
  const activeGroup =
    adhocPracticeGroup ||
    activeRoom?.groups.find((g) => g.id === activeGroupId) ||
    null;

  // Determine next session for ResultsScreen
  let nextSessionTitle: string | null = null;
  let handleNextSession: (() => void) | undefined = undefined;

  if (lastOutcome?.mode === 'today') {
    const todayStats = computeDashboardStats(
      dataset.rooms,
      dataset.history,
      new Date(),
      newGroupsPerDay
    );
    const nextDue = todayStats.dueGroups[0];
    if (nextDue) {
      nextSessionTitle = nextDue.group.title;
      handleNextSession = () =>
        handleStartTodayReview(nextDue.roomId, nextDue.group.id);
    }
  } else if (lastOutcome?.mode === 'practice' && practiceRoomQueue.length > 0) {
    const [nextItem, ...restQueue] = practiceRoomQueue;
    const nextRoom = dataset.rooms.find((r) => r.id === nextItem.roomId);
    const nextGroup = nextRoom?.groups.find((g) => g.id === nextItem.groupId);
    if (nextRoom && nextGroup) {
      nextSessionTitle = nextGroup.title;
      handleNextSession = () => {
        setPracticeRoomQueue(restQueue);
        setActiveRoomId(nextItem.roomId);
        setActiveGroupId(nextItem.groupId);
        setAdhocPracticeGroup(null);
        setLastOutcome(null);
        setScreen('review');
      };
    }
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg-page)] text-[var(--text-main)]">
      <Sidebar activeScreen={screen} onNavigate={setScreen} />

      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        <Header
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          rooms={dataset.rooms}
          displayName={dataset.displayName}
          onStartReview={handleStartTodayReview}
          onNavigate={setScreen}
          syncState={syncState}
          syncError={syncError}
          pendingOpsCount={pendingOps.length}
          onRetrySync={() => flushPendingOps(user.id, loadPendingOps(user.id))}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {savedNotice && (
            <div className="mb-4 rounded-[10px] bg-[var(--valid-bg)] text-[var(--valid-text)] border border-[var(--valid-text)]/30 px-4 py-2.5 text-sm font-semibold">
              {savedNotice}
            </div>
          )}

          {undoToastRoomId && (
            <div className="mb-5 rounded-[10px] bg-[var(--sidebar-top)] text-white px-4 py-3 flex items-center justify-between gap-3 shadow-md">
              <span className="text-sm font-medium">
                Room replaced. Unchanged card progress preserved &amp; previous version saved.
              </span>
              <button
                type="button"
                onClick={() => handleUndoReplace(undoToastRoomId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-[var(--note-gold)] text-[var(--text-main)] text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Undo Replace
              </button>
            </div>
          )}

          {screen === 'dashboard' && (
            <Dashboard
              displayName={dataset.displayName}
              rooms={dataset.rooms}
              history={dataset.history}
              newGroupsPerDay={newGroupsPerDay}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onStartTodayReview={handleStartTodayReview}
              onNavigate={setScreen}
            />
          )}

          {screen === 'rooms' && (
            <RoomsScreen
              rooms={dataset.rooms}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onPracticeGroup={handlePracticeGroup}
              onPracticeRoom={handlePracticeRoom}
              onPracticeWeakCards={handlePracticeWeakCards}
              onUndoReplace={handleUndoReplace}
              onDeleteRoom={handleDeleteRoom}
              onNavigate={setScreen}
            />
          )}

          {screen === 'add-room' && (
            <AddRoomScreen
              existingRooms={dataset.rooms}
              onSaveRoom={handleSaveRoom}
              onCancel={() => setScreen('dashboard')}
            />
          )}

          {screen === 'review' && activeRoom && activeGroup && (
            <ReviewScreen
              key={`${reviewMode}-${activeRoom.id}-${activeGroup.id}`}
              mode={reviewMode}
              room={activeRoom}
              group={activeGroup}
              onComplete={handleCompleteReview}
              onBack={() =>
                setScreen(reviewMode === 'practice' ? 'rooms' : 'dashboard')
              }
            />
          )}

          {screen === 'results' && lastOutcome && (
            <ResultsScreen
              outcome={lastOutcome}
              nextSessionTitle={nextSessionTitle}
              onNextSession={handleNextSession}
              onBackToDashboard={() => setScreen('dashboard')}
              onBrowseRooms={() => setScreen('rooms')}
            />
          )}

          {screen === 'settings' && (
            <SettingsScreen
              user={user}
              displayName={dataset.displayName}
              newGroupsPerDay={newGroupsPerDay}
              onUpdateProfile={handleUpdateProfile}
              onSignOut={handleSignOut}
              syncState={syncState}
              pendingOpsCount={pendingOps.length}
              onRetrySync={() => flushPendingOps(user.id, loadPendingOps(user.id))}
              canInstallPwa={Boolean(installPrompt)}
              onInstallPwa={handleInstallPwa}
            />
          )}
        </main>
      </div>

      <BottomNav activeScreen={screen} onNavigate={setScreen} />
    </div>
  );
}

export default App;
