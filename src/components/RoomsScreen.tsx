import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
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
  onStartReview: (roomId: string, groupId: string) => void;
  onUndoReplace: (roomId: string) => void;
  onDeleteRoom: (roomId: string) => void;
  onNavigate: (screen: Screen) => void;
}

export const RoomsScreen: React.FC<RoomsScreenProps> = ({
  rooms,
  searchQuery,
  onSearchChange,
  onStartReview,
  onUndoReplace,
  onDeleteRoom,
  onNavigate,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [collapsedRooms, setCollapsedRooms] = useState<Record<string, boolean>>({});
  const query = searchQuery.trim().toLowerCase();

  const filteredRooms = rooms.filter(
    (r) =>
      !query ||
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

  // Group rooms by Section (Section > Room > Group > Card)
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111c33] tracking-tight">Rooms</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} organized by Section &gt; Room &gt; Group
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('add-room')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Room
        </button>
      </div>

      {/* Mobile Search */}
      <div className="sm:hidden relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          {...getBidiInputProps(searchQuery)}
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search rooms, groups, or cards..."
          aria-label="Search rooms"
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-full text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
        />
      </div>

      {filteredRooms.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#2563eb] flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#111c33]">
            {rooms.length === 0 ? 'No rooms yet' : 'No matching rooms'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {rooms.length === 0
              ? 'Paste your first room JSON to begin FSRS spaced repetition.'
              : 'Try adjusting your search query.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {Array.from(sectionsMap.entries()).map(([sectionName, sectionRooms]) => (
            <div key={sectionName} className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
                <FolderOpen className="w-4 h-4 text-[#2563eb]" />
                <BidiText text={sectionName} as="span" />
                <span className="text-slate-400">({sectionRooms.length})</span>
              </div>

              <div className="space-y-4">
                {sectionRooms.map((room) => {
                  const isCollapsed = Boolean(collapsedRooms[room.id]);
                  const totalCards = room.groups.reduce(
                    (acc, g) => acc + g.cards.length,
                    0
                  );

                  return (
                    <div
                      key={room.id}
                      className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4"
                    >
                      {/* Room Header */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => toggleRoom(room.id)}
                          className="flex items-center gap-2 text-left cursor-pointer"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-5 h-5 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-5 h-5 text-slate-400" />
                          )}
                          <div>
                            <h3 className="text-lg font-bold text-[#111c33]">
                              <BidiText text={room.name} as="span" />
                            </h3>
                            <p className="text-xs text-slate-400">
                              {room.groups.length}{' '}
                              {room.groups.length === 1 ? 'group' : 'groups'} • {totalCards}{' '}
                              {totalCards === 1 ? 'card' : 'cards'}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2">
                          {room.previousVersion && (
                            <button
                              type="button"
                              onClick={() => onUndoReplace(room.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold cursor-pointer"
                              title="Restore previous version before replace"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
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
                                className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(room.id)}
                              aria-label={`Delete ${room.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Groups inside this Room (never mixed with other rooms) */}
                      {!isCollapsed && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                          {room.groups.map((group) => {
                            const overdue = isGroupOverdue(group);
                            const dueToday = isGroupDueToday(group);
                            const daysOverdue = getGroupDaysOverdue(group);
                            const earliestDue = getGroupEarliestDueDate(group);
                            const lastReviewed = getGroupLastReviewedAt(group);

                            return (
                              <div
                                key={group.id}
                                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <BidiText
                                      text={group.title}
                                      as="span"
                                      className="font-semibold text-sm text-[#111c33] truncate"
                                    />
                                    <span
                                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                        overdue
                                          ? 'bg-red-50 text-red-600'
                                          : dueToday
                                            ? 'bg-blue-50 text-blue-600'
                                            : 'bg-emerald-50 text-emerald-700'
                                      }`}
                                    >
                                      {overdue
                                        ? `${daysOverdue}d overdue`
                                        : dueToday
                                          ? 'Due today'
                                          : `Next: ${formatDisplayDate(earliestDue)}`}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-400 mt-1">
                                    {group.cards.length}{' '}
                                    {group.cards.length === 1 ? 'card' : 'cards'} • Last:{' '}
                                    {formatDisplayDate(lastReviewed)}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={group.cards.length === 0}
                                  onClick={() => onStartReview(room.id, group.id)}
                                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563eb] hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold shadow-2xs cursor-pointer"
                                >
                                  <span>Review</span>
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
