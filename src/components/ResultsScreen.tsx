import React from 'react';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import { ReviewOutcome } from './ReviewScreen';

interface ResultsScreenProps {
  outcome: ReviewOutcome;
  roomName: string;
  missedCleared: boolean;
  onRepeatMissed: () => void;
  onBackToDashboard: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  outcome,
  roomName,
  missedCleared,
  onRepeatMissed,
  onBackToDashboard,
}) => {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (outcome.scorePercent / 100) * circumference;
  const hasMissed = outcome.missedQuestions.length > 0 && !missedCleared;

  return (
    <div className="max-w-md mx-auto">
      <div className="relative rounded-3xl bg-gradient-to-b from-[#111c33] to-[#0c1426] text-white p-8 shadow-2xl overflow-hidden text-center space-y-6">
        {/* Subtle decorative confetti dots */}
        <div className="pointer-events-none absolute inset-0 opacity-40" aria-hidden="true">
          <span className="absolute top-8 left-10 w-2 h-2 rounded-full bg-amber-400" />
          <span className="absolute top-14 right-12 w-2 h-2 rounded-full bg-blue-400" />
          <span className="absolute top-24 left-16 w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span className="absolute bottom-24 right-10 w-2 h-2 rounded-full bg-pink-400" />
          <span className="absolute bottom-16 left-12 w-1.5 h-1.5 rounded-full bg-amber-300" />
        </div>

        {/* Trophy */}
        <div className="relative z-10 w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center mx-auto">
          <Trophy className="w-9 h-9" />
        </div>

        <div className="relative z-10 space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight">
            {missedCleared ? 'All Questions Mastered!' : 'Great Job!'}
          </h1>
          <p className="text-sm text-slate-300">
            {missedCleared
              ? `You repeated and mastered all missed questions in ${roomName}.`
              : `You've completed the review for ${roomName}.`}
          </p>
        </div>

        {/* Circular Progress Ring + Score */}
        <div className="relative z-10 flex items-center justify-center gap-6 py-2">
          <div className="relative w-28 h-28 flex items-center justify-center">
            <svg className="w-28 h-28 -rotate-90" viewBox="0 0 104 104">
              <circle
                cx="52"
                cy="52"
                r={radius}
                fill="none"
                stroke="#1e293b"
                strokeWidth="10"
              />
              <circle
                cx="52"
                cy="52"
                r={radius}
                fill="none"
                stroke={outcome.scorePercent >= 80 ? '#22c55e' : '#f59e0b'}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute text-xl font-extrabold text-white">
              {outcome.scorePercent}%
            </span>
          </div>

          <div className="text-left">
            <div className="text-2xl font-extrabold text-white">
              {outcome.correctFirstAttempts} / {outcome.totalQuestions}
            </div>
            <div className="text-sm font-medium text-slate-300">Correct</div>
            <div className="text-[11px] text-slate-400 mt-1">
              {outcome.scorePercent >= 80
                ? 'Passed (≥ 80%) — interval advanced'
                : 'Below 80% — resets to 1 day'}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="relative z-10 space-y-3 pt-2">
          {hasMissed && (
            <button
              type="button"
              onClick={onRepeatMissed}
              className="w-full py-3.5 rounded-2xl bg-[#2563eb] hover:bg-blue-600 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 cursor-pointer"
            >
              <span>
                Review Missed Questions ({outcome.missedQuestions.length})
              </span>
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onBackToDashboard}
            className="w-full py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </button>
        </div>
      </div>
    </div>
  );
};
