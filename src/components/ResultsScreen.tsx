import React from 'react';
import { BookOpen, Home, Play, Trophy } from 'lucide-react';
import { ReviewOutcome } from './ReviewScreen';
import { BidiText } from './BidiText';

interface ResultsScreenProps {
  outcome: ReviewOutcome;
  nextSessionTitle?: string | null;
  onNextSession?: () => void;
  onBackToDashboard: () => void;
  onBrowseRooms: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  outcome,
  nextSessionTitle,
  onNextSession,
  onBackToDashboard,
  onBrowseRooms,
}) => {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (outcome.retentionPercent / 100) * circumference;

  return (
    <div className="max-w-md mx-auto">
      <div
        style={{ backgroundColor: 'var(--results-bg)' }}
        className="relative rounded-[10px] text-white p-8 shadow-2xl overflow-hidden text-center space-y-6"
      >
        {/* Decorative confetti dots */}
        <div className="pointer-events-none absolute inset-0 opacity-40" aria-hidden="true">
          <span style={{ backgroundColor: 'var(--results-trophy)' }} className="absolute top-8 left-10 w-2 h-2 rounded-full" />
          <span style={{ backgroundColor: 'var(--chart-bar)' }} className="absolute top-14 right-12 w-2 h-2 rounded-full" />
          <span style={{ backgroundColor: 'var(--results-ring)' }} className="absolute top-24 left-16 w-1.5 h-1.5 rounded-full" />
          <span style={{ backgroundColor: 'var(--btn-incorrect)' }} className="absolute bottom-24 right-10 w-2 h-2 rounded-full" />
          <span style={{ backgroundColor: 'var(--note-gold)' }} className="absolute bottom-16 left-12 w-1.5 h-1.5 rounded-full" />
        </div>

        {/* Trophy */}
        <div
          style={{ color: 'var(--results-trophy)' }}
          className="relative z-10 w-16 h-16 rounded-[10px] bg-white/10 border border-white/15 flex items-center justify-center mx-auto"
        >
          <Trophy className="w-9 h-9" />
        </div>

        <div className="relative z-10 space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight">
            {outcome.mode === 'practice' ? 'Practice Complete!' : 'Group Complete!'}
          </h1>
          <BidiText
            text={`${outcome.roomName} — ${outcome.groupTitle}`}
            className="text-sm text-slate-300"
          />
          {outcome.mode === 'practice' && (
            <p className="text-xs font-semibold text-blue-300 pt-1">
              Practice - does not change your schedule
            </p>
          )}
        </div>

        {/* Circular Progress Ring + Retention */}
        <div className="relative z-10 flex items-center justify-center gap-6 py-2">
          <div className="relative w-28 h-28 flex items-center justify-center">
            <svg className="w-28 h-28 -rotate-90" viewBox="0 0 104 104">
              <circle
                cx="52"
                cy="52"
                r={radius}
                fill="none"
                stroke="#23314D"
                strokeWidth="10"
              />
              <circle
                cx="52"
                cy="52"
                r={radius}
                fill="none"
                stroke="var(--results-ring)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute text-xl font-extrabold text-white">
              {outcome.retentionPercent}%
            </span>
          </div>

          <div className="text-left">
            <div className="text-2xl font-extrabold text-white">
              {outcome.retainedFirstAttempts} / {outcome.totalCards}
            </div>
            <div className="text-sm font-medium text-slate-300">First-Attempt Recall</div>
            <div className="text-[11px] text-slate-400 mt-1">
              {outcome.mode === 'practice'
                ? 'Schedule & retention unchanged'
                : 'Scheduled automatically with FSRS'}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="relative z-10 space-y-3 pt-2">
          {nextSessionTitle && onNextSession && (
            <button
              type="button"
              onClick={onNextSession}
              className="w-full py-3.5 rounded-[10px] bg-[var(--btn-correct)] hover:opacity-95 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span className="truncate">Next: {nextSessionTitle}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBackToDashboard}
            className="w-full py-3.5 rounded-[10px] bg-[var(--blue-primary)] hover:opacity-95 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </button>

          <button
            type="button"
            onClick={onBrowseRooms}
            className="w-full py-3 rounded-[10px] bg-white/10 hover:bg-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>Practice Rooms</span>
          </button>
        </div>
      </div>
    </div>
  );
};
