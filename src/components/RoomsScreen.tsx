import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Flame,
  FolderOpen,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { Room, Screen } from '../types';
import {
  formatDisplayDate,
  getGroupDaysOverdue,
  getGroupEarliestDueDate,
  getGroupLastReviewedAt,
  isGroupDueToday,
  isGroupOverdue,
} from '../lib/fsrs';
import { getBidiInputProps } from '../lib/bidi';
import { BidiText } from './BidiText';

interface RoomsScreenProps {
  rooms: Room[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onPracticeGroup: (roomId: string, groupId: string) => void;
  onPracticeRoom: (roomId: string) => void;
  onPracticeWeakCards: (roomId: string) => void;
  onUndoReplace: (roomId: string) => void;
  onDeleteRoom: (roomId: string) => void;
  onNavigate: (screen: Screen) => void;
}

export const RoomsScreen: React.FC<RoomsScreenProps> = ({
  rooms,
  searchQuery,
  onSearchChange,
  onPracticeGroup,
  onPracticeRoom,
  onPracticeWeakCards,
  onUndoReplace,
  onDeleteRoom,
  onNavigate,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [collapsedRooms, setCollapsedRooms] = useState<Record<string, boolean>>({});
  const [selectedSection, setSelectedSection] = useState<string>('ALL');
  const query = searchQuery.trim().toLowerCase();

  const allSections = useMemo(() => {
    const set = new Set<string>();
    for (const r of rooms) {
      if (r.section) set.add(r.section);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rooms]);

  const filteredRooms = rooms.filter((r) => {
    if (selectedSection !== 'ALL' && r.section !== selectedSection) return false;
    if (!query) return true;
    return (
      r.name.toLowerCase().includes(query) ||
      r.section.toLowerCase().includes(query) ||
      r.groups.some(
        (g) =>
          g.title.toLowerCase().includes(query) ||
          g.cards.some(
            (c) => c.q.toLowerCase().includes(query) || c.a.toLowerCase().includes(query)
          )
      )
    );
  });

  const sectionsMap = new Map<string, Room[]>();
  for (const room of filteredRooms) {
    const sec = room.section || 'General';
    const list = sectionsMap.get(sec) || [];
    list.push(room);
    sectionsMap.set(sec, list);
  }

  function toggleRoom(roomId: string) {
    setCollapsedRooms((prev) => ({ ...prev, [roomId]: !prev[roomId] }));
  }

  return (
    <div className="space-y-6">
      {/* Header with Practice Mode Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-[var(--text-main)] tracking-tight">
              Practice
            </h1>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--pill-due-bg)] text-[var(--pill-due-text)]">
              Practice - does not change your schedule
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} • Practice a whole room, one group, or only weak cards anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('add-room')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-[var(--blue-primary)] hover:opacity-95 text-white text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Room
        </button>
      </div>

      {/* Search + Section Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            {...getBidiInputProps(searchQuery)}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search rooms, groups, or cards..."
            aria-label="Search rooms"
            className="w-full pl-10 pr-4 py-2.5 bg-[var(--bg-card)] border border-[var(--border-card)] rounded-full text-sm text-[var(--text-main)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:ring-2 focus:ring-[var(--blue-primary)]/25"
          />
        </div>

        <select
          value={selectedSection}
          onChange={(e) => setSelectedSection(e.target.value)}
          aria-label="Filter by section"
          className="px-4 py-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-card)] text-sm font-semibold text-[var(--text-main)] focus:outline-none focus:ring-2 focus:ring-[var(--blue-primary)]/25"
        >
          <option value="ALL">All Sections ({rooms.length})</option>
          {allSections.map((sec) => (
            <option key={sec} value={sec}>
              {sec}
            </option>
          ))}
        </select>
      </div>

      {filteredRooms.length === 0 ? (
        <div className="app-card p-10 text-center">
          <div className="w-12 h-12 rounded-[10px] bg-[var(--pill-due-bg)] text-[var(--blue-primary)] flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[var(--text-main)]">
            {rooms.length === 0 ? 'No rooms yet' : 'No matching rooms'}
          </h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {rooms.length === 0
              ? 'Paste your first room JSON to begin FSRS spaced repetition.'
              : 'Try adjusting your search query or section filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {Array.from(sectionsMap.entries()).map(([sectionName, sectionRooms]) => (
            <div key={sectionName} className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] px-1">
                <FolderOpen className="w-4 h-4 text-[var(--blue-primary)]" />
                <BidiText text={sectionName} as="span" />
                <span className="opacity-70">({sectionRooms.length})</span>
              </div>

              <div className="space-y-4">
                {sectionRooms.map((room) => {
                  const isCollapsed = Boolean(collapsedRooms[room.id]);
                  const totalCards = room.groups.reduce(
                    (acc, g) => acc + g.cards.length,
                    0
                  );
                  const weakCount = room.groups.reduce(
                    (acc, g) =>
                      acc + g.cards.filter((c) => (c.fsrs.lapses ?? 0) > 0).length,
                    0
                  );

                  return (
                    <div key={room.id} className="app-card p-5 space-y-4">
                      {/* Room Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => toggleRoom(room.id)}
                          className="flex items-center gap-2 text-left cursor-pointer"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-5 h-5 text-[var(--text-secondary)]" />
                          ) : (
                            <ChevronDown className="w-5 h-5 text-[var(--text-secondary)]" />
                          )}
                          <div>
                            <h3 className="text-lg font-bold text-[var(--text-main)]">
                              <BidiText text={room.name} as="span" />
                            </h3>
                            <p className="text-xs text-[var(--text-secondary)]">
                              {room.groups.length}{' '}
                              {room.groups.length === 1 ? 'group' : 'groups'} • {totalCards}{' '}
                              {totalCards === 1 ? 'card' : 'cards'}
                            </p>
                          </div>
                        </button>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={totalCards === 0}
                            onClick={() => onPracticeRoom(room.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--blue-primary)] hover:opacity-95 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Practice Room</span>
                          </button>

                          {weakCount > 0 && (
                            <button
                              type="button"
                              onClick={() => onPracticeWeakCards(room.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[var(--stat-overdue-bg)] text-[var(--text-main)] border border-[var(--border-card)] text-xs font-semibold cursor-pointer"
                            >
                              <Flame className="w-3.5 h-3.5 text-[var(--stat-overdue-icon)]" />
                              <span>Practice Weak ({weakCount})</span>
                            </button>
                          )}

                          {room.previousVersion && (
                            <button
                              type="button"
                              onClick={() => onUndoReplace(room.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-[var(--stat-overdue-bg)] text-[var(--text-main)] text-xs font-semibold cursor-pointer"
                              title="Restore previous version before replace"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-[var(--stat-overdue-icon)]" />
                              Undo Replace
                            </button>
                          )}

                          {confirmDeleteId === room.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteRoom(room.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-[6px] bg-[var(--btn-incorrect)] text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-[6px] bg-[var(--bg-page)] border border-[var(--border-card)] text-[var(--text-secondary)] text-xs font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(room.id)}
                              aria-label={`Delete ${room.name}`}
                              className="p-1.5 rounded-[6px] text-[var(--text-secondary)] hover:text-[var(--btn-incorrect)] hover:bg-[var(--pill-overdue-bg)]/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Groups inside this Room */}
                      {!isCollapsed && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-card)]">
                          {room.groups.map((group) => {
                            const overdue = isGroupOverdue(group);
                            const dueToday = isGroupDueToday(group);
                            const daysOverdue = getGroupDaysOverdue(group);
                            const earliestDue = getGroupEarliestDueDate(group);
                            const lastReviewed = getGroupLastReviewedAt(group);

                            return (
                              <div
                                key={group.id}
                                className="rounded-[10px] border border-[var(--border-card)] bg-[var(--bg-page)] p-3.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <BidiText
                                      text={group.title}
                                      as="span"
                                      className="font-semibold text-sm text-[var(--text-main)] truncate"
                                    />
                                    <span
                                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                        overdue
                                          ? 'bg-[var(--pill-overdue-bg)] text-[var(--pill-overdue-text)]'
                                          : dueToday
                                            ? 'bg-[var(--pill-due-bg)] text-[var(--pill-due-text)]'
                                            : 'bg-[var(--stat-studied-bg)] text-[var(--stat-studied-icon)]'
                                      }`}
                                    >
                                      {overdue
                                        ? `${daysOverdue}d overdue`
                                        : dueToday
                                          ? 'Due today'
                                          : `Next: ${formatDisplayDate(earliestDue)}`}
                                    </span>
                                  </div>
                                  <div className="text-xs text-[var(--text-secondary)] mt-1">
                                    {group.cards.length}{' '}
                                    {group.cards.length === 1 ? 'card' : 'cards'} • Last:{' '}
                                    {formatDisplayDate(lastReviewed)}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={group.cards.length === 0}
                                  onClick={() => onPracticeGroup(room.id, group.id)}
                                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[var(--blue-primary)] hover:opacity-95 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <span>Practice</span>
                                  <Play className="w-3 h-3 fill-current" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
