import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  CardGroup,
  CardReviewLog,
  ReviewHistoryEntry,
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
    updatedAt: new Date().toISOString(),
  });

  const [screen, setScreen] = useState<Screen>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [lastOutcome, setLastOutcome] = useState<ReviewOutcome | null>(null);

  const [undoToastRoomId, setUndoToastRoomId] = useState<string | null>(null);

  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingOps, setPendingOps] = useState<PendingOp[]>([]);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const retryTimerRef = useRef<number | null>(null);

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

  function handleSaveRoom(draft: EditableRoomDraft, replaceExistingId: string | null) {
    const now = new Date();
    const nowIso = now.toISOString();

    if (replaceExistingId) {
      let updatedRoom: Room | null = null;
      commitDatasetAndSync(
        (prev) => ({
          ...prev,
          updatedAt: nowIso,
          rooms: prev.rooms.map((existing) => {
            if (existing.id !== replaceExistingId) return existing;

            const snapshot: RoomSnapshot = {
              name: existing.name,
              section: existing.section,
              groups: existing.groups,
              updatedAt: existing.updatedAt,
            };

            // Index existing cards to preserve progress of unchanged cards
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

            updatedRoom = {
              ...existing,
              name: draft.room.trim(),
              section: draft.section.trim(),
              groups: mergedGroups,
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

  function handleStartReview(roomId: string, groupId: string) {
    setActiveRoomId(roomId);
    setActiveGroupId(groupId);
    setLastOutcome(null);
    setScreen('review');
  }

  function handleCompleteReview(outcome: ReviewOutcome) {
    const now = new Date();
    const nowIso = now.toISOString();
    const reviewedDate = toLocalDateString(now);
    const target = dataset.rooms.find((r) => r.id === outcome.roomId);
    if (!target) return;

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
  const activeGroup =
    activeRoom?.groups.find((g) => g.id === activeGroupId) || null;

  return (
    <div className="min-h-screen flex bg-[var(--bg-page)] text-[var(--text-main)]">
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

          {screen === 'review' && activeRoom && activeGroup && (
            <ReviewScreen
              key={`${activeRoom.id}-${activeGroup.id}`}
              room={activeRoom}
              group={activeGroup}
              onComplete={handleCompleteReview}
              onBack={() => setScreen('dashboard')}
            />
          )}

          {screen === 'results' && lastOutcome && (
            <ResultsScreen
              outcome={lastOutcome}
              onBackToDashboard={() => setScreen('dashboard')}
              onBrowseRooms={() => setScreen('rooms')}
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
