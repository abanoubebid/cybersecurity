import React, { useState } from 'react';
import { BookOpen, Play, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { Room, Screen } from '../types';
import {
  formatDisplayDate,
  getDaysOverdue,
  isRoomDueToday,
  isRoomOverdue,
} from '../lib/spacedRepetition';

interface RoomsScreenProps {
  rooms: Room[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onStartReview: (roomId: string) => void;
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
  const query = searchQuery.trim().toLowerCase();

  const filtered = rooms.filter(
    (r) =>
      !query ||
      r.name.toLowerCase().includes(query) ||
      r.section.toLowerCase().includes(query) ||
      r.summary.toLowerCase().includes(query)
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111c33] tracking-tight">Rooms</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} in your study library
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
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search rooms..."
          aria-label="Search rooms"
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-full text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#2563eb] flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#111c33]">
            {rooms.length === 0 ? 'No rooms yet' : 'No matching rooms'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {rooms.length === 0
              ? 'Paste your first room JSON to begin spaced repetition.'
              : 'Try adjusting your search query.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((room) => {
            const overdue = isRoomOverdue(room);
            const dueToday = isRoomDueToday(room);
            const daysOverdue = getDaysOverdue(room);

            return (
              <div
                key={room.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-0.5 rounded-full">
                        {room.section}
                      </span>
                      <h3 className="text-lg font-bold text-[#111c33] mt-2">{room.name}</h3>
                    </div>

                    <span
                      className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full ${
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
                          : `Next: ${formatDisplayDate(room.schedule.nextReviewDate)}`}
                    </span>
                  </div>

                  <p className="text-sm text-slate-600 mt-2 line-clamp-2">{room.summary}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span>
                      {room.questions.length}{' '}
                      {room.questions.length === 1 ? 'question' : 'questions'}
                    </span>
                    <span>Interval: {room.schedule.intervalDays}d</span>
                    <span>Last: {formatDisplayDate(room.schedule.lastReviewedAt)}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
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

                  <button
                    type="button"
                    onClick={() => onStartReview(room.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs cursor-pointer"
                  >
                    <span>Review</span>
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
