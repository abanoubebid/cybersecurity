import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bell, RefreshCw, Search, X } from 'lucide-react';
import { Room, Screen, SyncState } from '../types';
import {
  getGroupDaysOverdue,
  getGroupEarliestDueDate,
  isGroupDueOrOverdue,
  isGroupOverdue,
} from '../lib/fsrs';
import { getBidiInputProps } from '../lib/bidi';
import { BidiText } from './BidiText';
import { Logo } from './Logo';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  rooms: Room[];
  displayName: string;
  onStartReview: (roomId: string, groupId: string) => void;
  onNavigate: (screen: Screen) => void;
  syncState: SyncState;
  syncError: string | null;
  pendingOpsCount: number;
  onRetrySync: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  searchQuery,
  onSearchChange,
  rooms,
  displayName,
  onStartReview,
  onNavigate,
  syncState,
  syncError,
  pendingOpsCount,
  onRetrySync,
}) => {
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  const dueGroups = rooms
    .flatMap((room) =>
      room.groups
        .filter((g) => isGroupDueOrOverdue(g))
        .map((group) => ({
          room,
          group,
          earliestDue: getGroupEarliestDueDate(group),
          overdue: isGroupOverdue(group),
          daysOverdue: getGroupDaysOverdue(group),
        }))
    )
    .sort((a, b) => a.earliestDue.localeCompare(b.earliestDue));

  const initial = (displayName.trim()[0] || 'U').toUpperCase();

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    }
    if (bellOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [bellOpen]);

  return (
    <header className="sticky top-0 z-30 bg-[var(--bg-topbar)]/95 backdrop-blur border-b border-[var(--border-card)]">
      <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Mobile/Tablet brand */}
        <div className="flex items-center gap-2.5 lg:hidden shrink-0">
          <Logo size="sm" variant="dark" />
          <div className="leading-tight">
            <div className="font-bold text-sm text-[var(--text-main)]">TryHackMe</div>
            <div className="text-[11px] font-semibold text-[var(--blue-primary)]">Study Review</div>
          </div>
        </div>

        {/* Search bar */}
        <div className="flex-1 max-w-md hidden sm:block">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              {...getBidiInputProps(searchQuery)}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search rooms, groups, or cards..."
              aria-label="Search rooms"
              className="w-full pl-10 pr-8 py-2 bg-[var(--bg-card)] border border-[var(--border-card)] rounded-full text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--blue-primary)]/25 focus:border-[var(--blue-primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right actions: Bell + Avatar */}
        <div className="flex items-center gap-3 ml-auto">
          <div className="relative" ref={bellRef}>
            <button
              type="button"
              onClick={() => setBellOpen((prev) => !prev)}
              aria-label={`Notifications (${dueGroups.length} due groups)`}
              className="relative p-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-card)] text-[var(--text-secondary)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {dueGroups.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--btn-incorrect)] text-white text-[10px] font-bold flex items-center justify-center">
                  {dueGroups.length}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] app-card shadow-xl overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-[var(--border-card)] flex items-center justify-between">
                  <span className="font-semibold text-sm text-[var(--text-main)]">Due Groups</span>
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    {dueGroups.length} {dueGroups.length === 1 ? 'group' : 'groups'}
                  </span>
                </div>
                {dueGroups.length === 0 ? (
                  <div className="p-5 text-center text-sm text-[var(--text-secondary)]">
                    You&apos;re all caught up! No groups are due right now.
                  </div>
                ) : (
                  <ul className="max-h-72 overflow-y-auto divide-y divide-[var(--border-card)]">
                    {dueGroups.map(({ room, group, overdue, daysOverdue }) => (
                      <li
                        key={`${room.id}-${group.id}`}
                        className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-[var(--bg-page)]"
                      >
                        <div className="min-w-0">
                          <BidiText
                            text={group.title}
                            className="text-sm font-semibold text-[var(--text-main)] truncate"
                          />
                          <BidiText
                            text={room.name}
                            className="text-[11px] text-[var(--text-secondary)] truncate"
                          />
                          <span
                            className={`inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              overdue
                                ? 'bg-[var(--pill-overdue-bg)] text-[var(--pill-overdue-text)]'
                                : 'bg-[var(--pill-due-bg)] text-[var(--pill-due-text)]'
                            }`}
                          >
                            {overdue ? `${daysOverdue}d overdue` : 'Due today'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setBellOpen(false);
                            onStartReview(room.id, group.id);
                          }}
                          className="shrink-0 px-3 py-1.5 rounded-[10px] bg-[var(--blue-primary)] hover:opacity-95 text-white text-xs font-semibold cursor-pointer"
                        >
                          Review
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            title={`${displayName} — Settings`}
            aria-label="Account settings"
            className="w-9 h-9 rounded-full bg-[var(--sidebar-top)] text-white font-bold text-sm flex items-center justify-center shadow-xs hover:opacity-90 transition-opacity cursor-pointer"
          >
            {initial}
          </button>
        </div>
      </div>

      {(syncState === 'error' || syncState === 'offline') && (
        <div className="px-4 sm:px-6 lg:px-8 py-2 bg-amber-50 border-t border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-amber-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {syncState === 'offline'
                ? 'You are offline. Your changes are saved locally and will sync automatically when online.'
                : syncError || 'Cloud save failed. Your data is safely queued locally.'}
              {pendingOpsCount > 0 ? ` (${pendingOpsCount} pending)` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={onRetrySync}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry Save
          </button>
        </div>
      )}
    </header>
  );
};
