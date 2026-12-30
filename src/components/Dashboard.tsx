import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  ChevronRight,
  Flame,
  Globe,
  Layers,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Terminal,
  Trophy,
} from 'lucide-react';
import { ReviewHistoryEntry, Room, Screen } from '../types';
import { computeDashboardStats } from '../lib/stats';
import {
  formatDisplayDate,
  getGroupDaysOverdue,
  getGroupLastReviewedAt,
} from '../lib/fsrs';
import { getBidiInputProps } from '../lib/bidi';
import { BidiText } from './BidiText';

interface DashboardProps {
  displayName: string;
  rooms: Room[];
  history: ReviewHistoryEntry[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onStartReview: (roomId: string, groupId: string) => void;
  onNavigate: (screen: Screen) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function getSectionIcon(section: string, index: number) {
  const lower = section.toLowerCase();
  if (lower.includes('web') || lower.includes('http')) return Globe;
  if (lower.includes('linux') || lower.includes('bash') || lower.includes('shell')) return Terminal;
  if (lower.includes('net') || lower.includes('sec') || lower.includes('def')) return ShieldCheck;
  const icons = [Globe, Terminal, ShieldCheck];
  return icons[index % icons.length];
}

export const Dashboard: React.FC<DashboardProps> = ({
  displayName,
  rooms,
  history,
  searchQuery,
  onSearchChange,
  onStartReview,
  onNavigate,
}) => {
  const stats = computeDashboardStats(rooms, history);
  const query = searchQuery.trim().toLowerCase();

  const dueQueue = stats.dueGroups.filter(
    (item) =>
      !query ||
      item.roomName.toLowerCase().includes(query) ||
      item.section.toLowerCase().includes(query) ||
      item.group.title.toLowerCase().includes(query)
  );

  const filteredWeakCards = stats.weakCards
    .filter(
      (item) =>
        !query ||
        item.roomName.toLowerCase().includes(query) ||
        item.groupTitle.toLowerCase().includes(query) ||
        item.card.q.toLowerCase().includes(query)
    )
    .slice(0, 6);

  const nextGroupToReview = dueQueue[0] || null;
  const latestScoredPoint = [...stats.weeklyProgress]
    .reverse()
    .find((p) => p.score !== null);

  return (
    <div className="space-y-6">
      {/* Mobile search bar */}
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

      {/* Greeting + Illustration */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111c33] tracking-tight">
            {getGreeting()}, {displayName} <span aria-hidden="true">👋</span>
          </h1>
          <p className="text-sm sm:text-base text-slate-500 mt-1">
            {dueQueue.length > 0
              ? 'Your next group review is ready.'
              : rooms.length === 0
                ? 'Add your first TryHackMe room to start FSRS spaced repetition.'
                : "You're all caught up for today!"}
          </p>
        </div>

        <div className="hidden md:flex items-center gap-4 pr-2 select-none">
          <svg
            viewBox="0 0 96 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-20 h-14 text-slate-400"
            aria-hidden="true"
          >
            <rect
              x="22"
              y="8"
              width="52"
              height="34"
              rx="4"
              fill="#ffffff"
              stroke="#64748b"
              strokeWidth="2"
            />
            <path d="M32 20L38 25L32 30" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M42 30H54" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
            <path
              d="M14 44H82L88 54H8L14 44Z"
              fill="#e2e8f0"
              stroke="#64748b"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <p className="font-handwritten text-slate-600 text-xl leading-tight -rotate-3 max-w-[140px]">
            Cybersecurity is a journey...
          </p>
        </div>
      </div>

      {/* Stat Cards + Continue Reviewing Button */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 items-stretch">
        <div className="rounded-2xl bg-[#eaf2ff] border border-blue-100 p-4 flex items-center gap-3.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-white/80 text-[#2563eb] flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-600">Due Today</div>
            <div className="text-2xl font-extrabold text-[#111c33] leading-tight">
              {stats.dueTodayCount}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#fff1e6] border border-orange-100 p-4 flex items-center gap-3.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-white/80 text-[#ea580c] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-600">Overdue</div>
            <div className="text-2xl font-extrabold text-[#111c33] leading-tight">
              {stats.overdueCount}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#eafaf0] border border-emerald-100 p-4 flex items-center gap-3.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-white/80 text-[#16a34a] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-600">Rooms Studied</div>
            <div className="text-2xl font-extrabold text-[#111c33] leading-tight">
              {stats.roomsStudiedCount}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#f3ecff] border border-purple-100 p-4 flex items-center gap-3.5 shadow-2xs">
          <div className="w-10 h-10 rounded-xl bg-white/80 text-[#7c3aed] flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-600">Retention (30d)</div>
            <div className="text-2xl font-extrabold text-[#111c33] leading-tight">
              {stats.retentionPercent}%
            </div>
          </div>
        </div>

        <div className="col-span-2 lg:col-span-1 flex">
          <button
            type="button"
            onClick={() => {
              if (nextGroupToReview) {
                onStartReview(nextGroupToReview.roomId, nextGroupToReview.group.id);
              } else if (rooms.length > 0) {
                onNavigate('rooms');
              } else {
                onNavigate('add-room');
              }
            }}
            className="w-full py-3.5 px-4 rounded-2xl bg-[#2563eb] hover:bg-blue-700 active:scale-[0.99] text-white font-semibold text-sm shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>
              {nextGroupToReview
                ? 'Continue Reviewing'
                : rooms.length > 0
                  ? 'Browse Rooms'
                  : 'Add First Room'}
            </span>
            <Play className="w-4 h-4 fill-current" />
          </button>
        </div>
      </div>

      {/* Lower Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Due & Overdue Groups Queue */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563eb] flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-[#111c33]">
                Today&apos;s Queue
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('rooms')}
              className="text-xs sm:text-sm font-semibold text-[#2563eb] hover:text-blue-800 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>See all</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {dueQueue.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-xl bg-slate-50/70 border border-dashed border-slate-200">
              <p className="text-sm font-medium text-slate-600">
                {rooms.length === 0
                  ? 'No rooms added yet.'
                  : query
                    ? 'No due groups match your search.'
                    : 'No groups due today. Great work!'}
              </p>
              {rooms.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('add-room')}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Room
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {dueQueue.map((item, idx) => {
                const daysOverdue = getGroupDaysOverdue(item.group);
                const lastReviewed = getGroupLastReviewedAt(item.group);
                const Icon = getSectionIcon(item.section, idx);
                return (
                  <li
                    key={`${item.roomId}-${item.group.id}`}
                    className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#111c33] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <BidiText
                            text={item.group.title}
                            as="span"
                            className="font-semibold text-sm text-[#111c33] truncate"
                          />
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                              item.isOverdue
                                ? 'bg-red-50 text-red-600'
                                : 'bg-blue-50 text-blue-600'
                            }`}
                          >
                            {item.isOverdue ? `${daysOverdue}d overdue` : 'due today'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5 truncate">
                          <BidiText text={item.roomName} as="span" /> • {item.group.cards.length} cards • Last:{' '}
                          {formatDisplayDate(lastReviewed)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartReview(item.roomId, item.group.id)}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                    >
                      <span>Review</span>
                      <Play className="w-3 h-3 fill-current" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Your Progress This Week */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563eb] flex items-center justify-center">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#111c33]">
                  Your Progress This Week
                </h2>
              </div>
              {latestScoredPoint && (
                <span className="px-2.5 py-0.5 rounded-full border border-blue-200 bg-blue-50 text-[#2563eb] text-xs font-bold">
                  {latestScoredPoint.score}%
                </span>
              )}
            </div>

            <div className="relative h-40 flex items-end justify-between gap-2 pt-6 pb-2 border-b border-slate-100">
              <div className="absolute inset-x-0 top-6 border-t border-dashed border-slate-200/80 pointer-events-none" />
              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200/80 pointer-events-none" />

              {stats.weeklyProgress.map((day) => {
                const heightPct = day.score !== null ? Math.max(10, day.score) : 6;
                const hasData = day.score !== null;
                return (
                  <div
                    key={day.dateStr}
                    className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end relative z-10"
                    title={
                      hasData
                        ? `${day.dayLabel}: ${day.score}% (${day.reviewsCount} session${day.reviewsCount > 1 ? 's' : ''})`
                        : `${day.dayLabel}: No reviews`
                    }
                  >
                    <div className="w-full max-w-[28px] flex-1 flex items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-lg transition-all duration-300 ${
                          hasData
                            ? 'bg-gradient-to-t from-[#2563eb] to-[#60a5fa]'
                            : 'bg-slate-100'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-between gap-2 mt-2">
              {stats.weeklyProgress.map((day) => (
                <span
                  key={day.dayLabel}
                  className="flex-1 text-center text-[11px] font-medium text-slate-500"
                >
                  {day.dayLabel}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs font-semibold mb-2">
              <span className="text-slate-600">Consistency</span>
              <span className="text-[#111c33]">{stats.consistencyDays}/7 days</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.round((stats.consistencyDays / 7) * 100)}%` }}
                className="h-full bg-[#22c55e] rounded-full transition-all duration-300"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Weak Cards List */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#ea580c] flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-[#111c33]">Weak Cards</h2>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Cards rated Again
          </span>
        </div>

        {filteredWeakCards.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">
            No weak cards right now. Keep reviewing!
          </p>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredWeakCards.map((item) => (
              <li
                key={item.card.id}
                className="rounded-xl border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 bg-slate-50/50"
              >
                <div className="min-w-0">
                  <BidiText
                    text={item.card.q}
                    className="text-sm font-semibold text-[#111c33] truncate"
                  />
                  <div className="text-xs text-slate-500 mt-0.5 truncate">
                    <BidiText text={`${item.roomName} • ${item.groupTitle}`} as="span" />
                  </div>
                  <span className="inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700">
                    {item.card.fsrs.lapses} {item.card.fsrs.lapses === 1 ? 'lapse' : 'lapses'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onStartReview(item.roomId, item.groupId)}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-[#2563eb] hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Review Group
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
