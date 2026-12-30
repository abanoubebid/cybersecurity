import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  Question,
  ReviewHistoryEntry,
  Room,
  RoomSnapshot,
  Screen,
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
import {
  computeNextSchedule,
  createInitialSchedule,
  toLocalDateString,
} from './lib/spacedRepetition';
import { ParsedRoomInput } from './lib/jsonValidator';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { RoomsScreen } from './components/RoomsScreen';
import { AddRoomScreen } from './components/AddRoomScreen';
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
    updatedAt: new Date().toISOString(),
  });

  const [screen, setScreen] = useState<Screen>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [lastOutcome, setLastOutcome] = useState<ReviewOutcome | null>(null);
  const [repeatQuestions, setRepeatQuestions] = useState<Question[] | null>(null);
  const [missedCleared, setMissedCleared] = useState(false);

  const [undoToastRoomId, setUndoToastRoomId] = useState<string | null>(null);

  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingOps, setPendingOps] = useState<PendingOp[]>([]);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const retryTimerRef = useRef<number | null>(null);

  // PWA install prompt listener
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Auth initialization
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
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  // Flush pending cloud operations without losing data
  const flushPendingOps = useCallback(
    async (userId: string, opsToRun: PendingOp[]) => {
      if (!isCloudConfigured || opsToRun.length === 0) {
        setSyncState(navigator.onLine ? 'synced' : 'offline');
        setSyncError(null);
        return;
      }

      if (!navigator.onLine) {
        setSyncState('offline');
        return;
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
          setSyncState('error');
          setSyncError(`Save failed: ${msg}. Your changes are safe locally.`);
          return;
        }
      }

      setSyncState('synced');
      setSyncError(null);
    },
    []
  );

  // Load user dataset when user changes
  useEffect(() => {
    if (!user) {
      setDataset({
        rooms: [],
        history: [],
        displayName: 'User',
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

  // Auto-retry when coming back online or on backoff timer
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
    (updater: (prev: UserDataset) => UserDataset, newOps: PendingOp[]) => {
      if (!user) return;
      setDataset((prev) => {
        const next = updater(prev);
        saveLocalDataset(user.id, next);
        return next;
      });

      if (isCloudConfigured && newOps.length > 0) {
        const updatedQueue = [...loadPendingOps(user.id), ...newOps];
        savePendingOps(user.id, updatedQueue);
        setPendingOps(updatedQueue);
        flushPendingOps(user.id, updatedQueue);
      }
    },
    [user, flushPendingOps]
  );

  // Auth handlers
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

  // Room & Review actions
  function handleSaveRoom(parsed: ParsedRoomInput, replaceExistingId: string | null) {
    const now = new Date();
    const nowIso = now.toISOString();

    if (replaceExistingId) {
      let updatedRoom: Room | null = null;
      commitDatasetAndSync(
        (prev) => ({
          ...prev,
          updatedAt: nowIso,
          rooms: prev.rooms.map((r) => {
            if (r.id !== replaceExistingId) return r;
            const snapshot: RoomSnapshot = {
              name: r.name,
              section: r.section,
              summary: r.summary,
              links: r.links,
              questions: r.questions,
              schedule: r.schedule,
              updatedAt: r.updatedAt,
            };
            updatedRoom = {
              ...r,
              name: parsed.room,
              section: parsed.section,
              summary: parsed.summary,
              links: parsed.links,
              questions: parsed.questions,
              previousVersion: snapshot,
              updatedAt: nowIso,
            };
            return updatedRoom;
          }),
        }),
        updatedRoom ? [{ type: 'upsert_room', room: updatedRoom }] : []
      );
      setUndoToastRoomId(replaceExistingId);
      setTimeout(() => setUndoToastRoomId(null), 10000);
      setScreen('rooms');
      return;
    }

    const newRoom: Room = {
      id: crypto.randomUUID(),
      name: parsed.room,
      section: parsed.section,
      summary: parsed.summary,
      links: parsed.links,
      questions: parsed.questions,
      schedule: createInitialSchedule(now),
      previousVersion: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    commitDatasetAndSync(
      (prev) => ({
        ...prev,
        updatedAt: nowIso,
        rooms: [...prev.rooms, newRoom],
      }),
      [{ type: 'upsert_room', room: newRoom }]
    );
    setScreen('rooms');
  }

  function handleUndoReplace(roomId: string) {
    const target = dataset.rooms.find((r) => r.id === roomId);
    if (!target || !target.previousVersion) return;
    const prevSnap = target.previousVersion;
    const restored: Room = {
      ...target,
      name: prevSnap.name,
      section: prevSnap.section,
      summary: prevSnap.summary,
      links: prevSnap.links,
      questions: prevSnap.questions,
      schedule: prevSnap.schedule,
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

  function handleStartReview(roomId: string) {
    setActiveRoomId(roomId);
    setRepeatQuestions(null);
    setLastOutcome(null);
    setMissedCleared(false);
    setScreen('review');
  }

  function handleCompleteInitialReview(outcome: ReviewOutcome) {
    const now = new Date();
    const nowIso = now.toISOString();
    const target = dataset.rooms.find((r) => r.id === outcome.roomId);
    if (!target) return;

    const nextSchedule = computeNextSchedule(target.schedule, outcome.scorePercent, now);
    const updatedRoom: Room = {
      ...target,
      schedule: nextSchedule,
      updatedAt: nowIso,
    };

    const historyEntry: ReviewHistoryEntry = {
      id: crypto.randomUUID(),
      roomId: target.id,
      roomName: target.name,
      reviewedAt: nowIso,
      reviewedDate: toLocalDateString(now),
      totalQuestions: outcome.totalQuestions,
      correctFirstAttempts: outcome.correctFirstAttempts,
      scorePercent: outcome.scorePercent,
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
    setMissedCleared(false);
    setScreen('results');
  }

  function handleStartRepeatMissed() {
    if (!lastOutcome || lastOutcome.missedQuestions.length === 0) return;
    setRepeatQuestions(lastOutcome.missedQuestions);
    setScreen('review');
  }

  function handleCompleteRepeat() {
    setRepeatQuestions(null);
    setMissedCleared(true);
    setScreen('results');
  }

  function handleUpdateDisplayName(name: string) {
    commitDatasetAndSync(
      (prev) => ({
        ...prev,
        displayName: name,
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
      <div className="min-h-screen bg-[#f4f7fb] flex items-center justify-center text-sm font-medium text-slate-500">
        Loading...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onSignIn={handleSignIn} onSignUp={handleSignUp} />;
  }

  const activeRoom = dataset.rooms.find((r) => r.id === activeRoomId) || null;

  return (
    <div className="min-h-screen flex bg-[#f4f7fb] text-[#111c33]">
      <Sidebar activeScreen={screen} onNavigate={setScreen} />

      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        <Header
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          rooms={dataset.rooms}
          displayName={dataset.displayName}
          onStartReview={handleStartReview}
          onNavigate={setScreen}
          syncState={syncState}
          syncError={syncError}
          pendingOpsCount={pendingOps.length}
          onRetrySync={() => flushPendingOps(user.id, loadPendingOps(user.id))}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto">
          {undoToastRoomId && (
            <div className="mb-5 rounded-2xl bg-[#111c33] text-white px-4 py-3 flex items-center justify-between gap-3 shadow-md">
              <span className="text-sm font-medium">
                Room replaced. Previous version saved automatically.
              </span>
              <button
                type="button"
                onClick={() => handleUndoReplace(undoToastRoomId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#111c33] text-xs font-bold cursor-pointer"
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
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onStartReview={handleStartReview}
              onNavigate={setScreen}
            />
          )}

          {screen === 'rooms' && (
            <RoomsScreen
              rooms={dataset.rooms}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onStartReview={handleStartReview}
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

          {screen === 'review' && activeRoom && (
            <ReviewScreen
              key={`${activeRoom.id}-${repeatQuestions ? 'repeat' : 'initial'}`}
              room={activeRoom}
              repeatQuestions={repeatQuestions}
              onCompleteInitial={handleCompleteInitialReview}
              onCompleteRepeat={handleCompleteRepeat}
              onBack={() => {
                setRepeatQuestions(null);
                setScreen('dashboard');
              }}
            />
          )}

          {screen === 'results' && lastOutcome && activeRoom && (
            <ResultsScreen
              outcome={lastOutcome}
              roomName={activeRoom.name}
              missedCleared={missedCleared}
              onRepeatMissed={handleStartRepeatMissed}
              onBackToDashboard={() => setScreen('dashboard')}
            />
          )}

          {screen === 'settings' && (
            <SettingsScreen
              user={user}
              displayName={dataset.displayName}
              onUpdateDisplayName={handleUpdateDisplayName}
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
