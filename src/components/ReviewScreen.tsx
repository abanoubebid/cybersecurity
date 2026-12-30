import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Eye,
  Link2,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { Question, Room } from '../types';

export interface ReviewOutcome {
  roomId: string;
  totalQuestions: number;
  correctFirstAttempts: number;
  scorePercent: number;
  missedQuestions: Question[];
}

interface ReviewScreenProps {
  room: Room;
  /** When repeating missed questions after initial results */
  repeatQuestions?: Question[] | null;
  onCompleteInitial: (outcome: ReviewOutcome) => void;
  onCompleteRepeat: () => void;
  onBack: () => void;
}

export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  room,
  repeatQuestions = null,
  onCompleteInitial,
  onCompleteRepeat,
  onBack,
}) => {
  const isRepeatMode = Boolean(repeatQuestions && repeatQuestions.length > 0);
  const [showBriefing, setShowBriefing] = useState(!isRepeatMode);
  const [queue, setQueue] = useState<Question[]>(
    isRepeatMode ? [...(repeatQuestions || [])] : [...room.questions]
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerVisible, setAnswerVisible] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [missedList, setMissedList] = useState<Question[]>([]);

  const totalCount = queue.length;
  const currentQuestion = queue[currentIndex];
  const progressPct =
    showBriefing || totalCount === 0
      ? 0
      : Math.round(((currentIndex + (answerVisible ? 0.5 : 0)) / totalCount) * 100);

  function handleMark(isCorrect: boolean) {
    if (!answerVisible || !currentQuestion) return;

    if (isRepeatMode) {
      if (isCorrect) {
        if (currentIndex + 1 >= queue.length) {
          onCompleteRepeat();
          return;
        }
        setCurrentIndex((prev) => prev + 1);
        setAnswerVisible(false);
      } else {
        // Repeat until correct: push missed question to the end of the queue
        const nextQueue = [...queue, currentQuestion];
        setQueue(nextQueue);
        setCurrentIndex((prev) => prev + 1);
        setAnswerVisible(false);
      }
      return;
    }

    // Initial scored round (questions in original order)
    const nextCorrectCount = isCorrect ? correctCount + 1 : correctCount;
    const nextMissed = isCorrect ? missedList : [...missedList, currentQuestion];

    if (currentIndex + 1 >= totalCount) {
      const scorePercent =
        totalCount > 0 ? Math.round((nextCorrectCount / totalCount) * 100) : 0;
      onCompleteInitial({
        roomId: room.id,
        totalQuestions: totalCount,
        correctFirstAttempts: nextCorrectCount,
        scorePercent,
        missedQuestions: nextMissed,
      });
      return;
    }

    setCorrectCount(nextCorrectCount);
    setMissedList(nextMissed);
    setCurrentIndex((prev) => prev + 1);
    setAnswerVisible(false);
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white rounded-3xl shadow-lg border border-slate-200/80 overflow-hidden">
        {/* Dark Navy Top Bar */}
        <div className="bg-[#111c33] text-white px-5 pt-4 pb-5 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <div className="text-sm font-semibold tracking-tight">
              {showBriefing
                ? room.name
                : isRepeatMode
                  ? `Repeat Missed (${currentIndex + 1} of ${totalCount})`
                  : `Question ${currentIndex + 1} of ${totalCount}`}
            </div>

            <div className="w-12 text-right text-xs text-blue-300 font-semibold">
              {isRepeatMode ? (
                <span className="inline-flex items-center gap-1">
                  <RotateCcw className="w-3 h-3" />
                  Drill
                </span>
              ) : null}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2 bg-white/15 rounded-full overflow-hidden">
            <div
              style={{ width: `${Math.max(showBriefing ? 0 : 8, progressPct)}%` }}
              className="h-full bg-[#3b82f6] rounded-full transition-all duration-300"
            />
          </div>
        </div>

        {/* Body */}
        {showBriefing ? (
          <div className="p-6 sm:p-8 space-y-6">
            <div>
              <span className="inline-block text-xs font-semibold uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full">
                {room.section}
              </span>
              <h2 className="text-2xl font-extrabold text-[#111c33] mt-3">{room.name}</h2>
              <p className="text-xs text-slate-500 mt-1">
                Read the summary and concept links first. They will be hidden during active recall.
              </p>
            </div>

            {/* Summary */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <BookOpen className="w-4 h-4 text-[#2563eb]" />
                <span>Summary</span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {room.summary}
              </p>
            </div>

            {/* Links */}
            {room.links.length > 0 && (
              <div className="rounded-2xl bg-blue-50/60 border border-blue-100 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
                  <Link2 className="w-4 h-4" />
                  <span>How Ideas Connect</span>
                </div>
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {room.links.map((link, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-blue-500 font-bold mt-0.5">•</span>
                      <span className="leading-relaxed">{link}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowBriefing(false)}
              className="w-full py-3.5 rounded-2xl bg-[#2563eb] hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Start Questions ({room.questions.length})</span>
              <Play className="w-4 h-4 fill-current" />
            </button>
          </div>
        ) : (
          <div className="p-6 sm:p-8 space-y-6">
            {/* Question */}
            <div className="min-h-[96px] flex items-center justify-center text-center px-2">
              <h2 className="text-lg sm:text-xl font-bold text-[#111c33] leading-snug">
                {currentQuestion?.q}
              </h2>
            </div>

            {/* Revealed Answer Box */}
            {answerVisible && currentQuestion && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 px-5 py-4 text-center">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Answer
                </div>
                <p className="text-sm sm:text-base font-semibold text-[#111c33] whitespace-pre-line">
                  {currentQuestion.a}
                </p>
              </div>
            )}

            {/* Show Answer Button */}
            <button
              type="button"
              disabled={answerVisible}
              onClick={() => setAnswerVisible(true)}
              className={`w-full py-3.5 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors ${
                answerVisible
                  ? 'bg-slate-100 text-slate-400 cursor-default'
                  : 'bg-[#dbeafe] hover:bg-blue-200 text-[#1d4ed8] cursor-pointer'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>{answerVisible ? 'Answer Shown' : 'Show Answer'}</span>
            </button>

            {/* Correct / Incorrect Buttons (disabled until answer is shown) */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!answerVisible}
                onClick={() => handleMark(true)}
                className="py-3.5 rounded-2xl bg-[#22c55e] hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>Correct</span>
              </button>

              <button
                type="button"
                disabled={!answerVisible}
                onClick={() => handleMark(false)}
                className="py-3.5 rounded-2xl bg-[#ef4444] hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
                <span>Incorrect</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
