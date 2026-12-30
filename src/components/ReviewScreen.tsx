import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  GitBranch,
  HelpCircle,
  Play,
  RotateCcw,
  Terminal,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { Grade, Rating } from 'ts-fsrs';
import { CardGroup, CardImage, ReviewMode, Room, StudyCard } from '../types';
import { getRatingPreviews, scheduleCardWithRating } from '../lib/fsrs';
import {
  getBidiInputProps,
  hasArabic,
  parseConnectionMapSteps,
  splitMixedLine,
} from '../lib/bidi';
import { BidiText } from './BidiText';
import { ImageZoomModal } from './ImageZoomModal';

export interface ReviewOutcome {
  mode: ReviewMode;
  roomId: string;
  roomName: string;
  groupId: string;
  groupTitle: string;
  totalCards: number;
  retainedFirstAttempts: number;
  retentionPercent: number;
  updatedCards: StudyCard[];
  firstAttemptRatings: Record<string, Grade>;
}

interface ReviewScreenProps {
  mode: ReviewMode;
  room: Room;
  group: CardGroup;
  onComplete: (outcome: ReviewOutcome) => void;
  onBack: () => void;
}

type ReviewPhase = 'map' | 'cards' | 'recall-map';

function renderClozeSegment(text: string, revealed: boolean): React.ReactNode {
  const parts = text.split(/(\{\{(?:c\d+::)?[^}]+\}\})/g);
  return parts.map((part, idx) => {
    const match = part.match(/^\{\{(?:c\d+::)?([^}]+)\}\}$/);
    if (!match) {
      const segs = splitMixedLine(part);
      return (
        <React.Fragment key={idx}>
          {segs.map((s, sIdx) =>
            s.isLtrRun ? (
              <bdi key={sIdx} dir="ltr" className="code-chip">
                {s.text}
              </bdi>
            ) : (
              <React.Fragment key={sIdx}>{s.text}</React.Fragment>
            )
          )}
        </React.Fragment>
      );
    }
    const inner = match[1];
    if (!revealed) {
      return (
        <span
          key={idx}
          dir="ltr"
          className="inline-block px-2 py-0.5 mx-0.5 rounded-md bg-blue-100 text-blue-800 font-mono text-sm font-bold"
        >
          [ ... ]
        </span>
      );
    }
    return (
      <bdi
        key={idx}
        dir={hasArabic(inner) ? 'rtl' : 'ltr'}
        className="inline-block px-2 py-0.5 mx-0.5 rounded-md bg-emerald-100 text-emerald-800 font-semibold"
      >
        {inner}
      </bdi>
    );
  });
}

function renderClozeText(text: string, revealed: boolean): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const rtl = hasArabic(line);
    return (
      <span
        key={lineIdx}
        dir={rtl ? 'rtl' : 'ltr'}
        style={{ textAlign: rtl ? 'right' : 'left' }}
        className="block"
      >
        {renderClozeSegment(line, revealed)}
      </span>
    );
  });
}

export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  mode,
  room,
  group,
  onComplete,
  onBack,
}) => {
  const [phase, setPhase] = useState<ReviewPhase>('map');
  const [queue, setQueue] = useState<StudyCard[]>(() => [...group.cards]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answerVisible, setAnswerVisible] = useState(false);
  const [typedCommand, setTypedCommand] = useState('');

  // Latest FSRS-updated card state by card.id
  const [updatedById, setUpdatedById] = useState<Record<string, StudyCard>>(() => {
    const map: Record<string, StudyCard> = {};
    for (const c of group.cards) map[c.id] = c;
    return map;
  });

  // First-attempt rating per card.id (1=Again, 2=Hard, 3=Good, 4=Easy)
  const [firstRatings, setFirstRatings] = useState<Record<string, Grade>>({});

  // Connection map recall state
  const [userMapRecall, setUserMapRecall] = useState('');
  const [showMapComparison, setShowMapComparison] = useState(false);
  const [zoomImage, setZoomImage] = useState<CardImage | null>(null);

  const activeCard = queue[currentIndex]
    ? updatedById[queue[currentIndex].id] || queue[currentIndex]
    : null;

  const isRepeatTurn = Boolean(activeCard && firstRatings[activeCard.id] !== undefined);

  const ratingPreviews = useMemo(() => {
    if (!activeCard) return [];
    return getRatingPreviews(activeCard.fsrs, new Date());
  }, [activeCard]);

  const progressPct =
    phase === 'map'
      ? 5
      : phase === 'recall-map'
        ? 95
        : queue.length === 0
          ? 100
          : Math.round(((currentIndex + (answerVisible ? 0.5 : 0)) / queue.length) * 90);

  function handleRate(grade: Grade) {
    if (!answerVisible || !activeCard) return;

    const now = new Date();
    const updatedCard: StudyCard =
      mode === 'practice'
        ? activeCard
        : {
            ...activeCard,
            fsrs: scheduleCardWithRating(activeCard.fsrs, grade, now),
          };

    const nextUpdatedById = {
      ...updatedById,
      [activeCard.id]: updatedCard,
    };
    setUpdatedById(nextUpdatedById);

    const nextFirstRatings =
      firstRatings[activeCard.id] === undefined
        ? { ...firstRatings, [activeCard.id]: grade }
        : firstRatings;
    setFirstRatings(nextFirstRatings);

    // Repeat Again cards until recalled
    if (grade === Rating.Again) {
      setQueue((prev) => [...prev, updatedCard]);
      setCurrentIndex((prev) => prev + 1);
      setAnswerVisible(false);
      setTypedCommand('');
      return;
    }

    if (currentIndex + 1 >= queue.length) {
      setPhase('recall-map');
      return;
    }

    setCurrentIndex((prev) => prev + 1);
    setAnswerVisible(false);
    setTypedCommand('');
  }

  function handleFinishGroup() {
    const finalCards = group.cards.map((c) => updatedById[c.id] || c);
    const totalCards = finalCards.length;
    const retainedFirstAttempts = finalCards.filter(
      (c) => firstRatings[c.id] !== undefined && firstRatings[c.id] !== Rating.Again
    ).length;
    const retentionPercent =
      totalCards > 0 ? Math.round((retainedFirstAttempts / totalCards) * 100) : 100;

    onComplete({
      mode,
      roomId: room.id,
      roomName: room.name,
      groupId: group.id,
      groupTitle: group.title,
      totalCards,
      retainedFirstAttempts,
      retentionPercent,
      updatedCards: finalCards,
      firstAttemptRatings: firstRatings,
    });
  }

  const commandExactMatch =
    activeCard?.type === 'type' && typedCommand === activeCard.a;

  const canShowImage = Boolean(
    activeCard?.imageData &&
      (!activeCard.imageData.revealAfterAnswer || answerVisible)
  );

  const buttonStyles: Record<Grade, string> = {
    [Rating.Again]: 'bg-[var(--btn-incorrect)] hover:opacity-95 text-white',
    [Rating.Hard]: 'bg-[var(--btn-replace)] hover:opacity-95 text-white',
    [Rating.Good]: 'bg-[var(--btn-correct)] hover:opacity-95 text-white',
    [Rating.Easy]: 'bg-[var(--blue-primary)] hover:opacity-95 text-white',
  };

  const mapSteps = useMemo(() => parseConnectionMapSteps(group.map), [group.map]);

  return (
    <div className="review-surface rounded-[16px] p-3 sm:p-5 max-w-2xl mx-auto">
      <div className="space-y-5">
        {/* Dark Navy Header Card */}
        <div className="bg-[var(--review-header)] text-white px-5 pt-4 pb-5 rounded-[16px] space-y-3">
          {mode === 'practice' && (
            <div className="text-center">
              <span className="inline-block text-[11px] font-semibold px-3 py-0.5 rounded-full bg-white/15 text-white">
                Practice - does not change your schedule
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>

            <div className="text-sm font-semibold tracking-tight truncate text-center">
              {phase === 'map' ? (
                <BidiText text={group.title} as="span" useCodeChips={false} />
              ) : phase === 'recall-map' ? (
                'Connection Map Recall'
              ) : (
                `Card ${currentIndex + 1} of ${queue.length}`
              )}
            </div>

            <div className="w-16 text-right text-xs text-blue-300 font-semibold shrink-0">
              {phase === 'cards' && isRepeatTurn && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <RotateCcw className="w-3 h-3" />
                  Again
                </span>
              )}
            </div>
          </div>

          {/* Segmented Progress Bar */}
          <div className="flex items-center gap-1.5" aria-label={`Progress ${progressPct}%`}>
            {(phase === 'cards' ? queue : group.cards.length > 0 ? group.cards : [null]).map(
              (_item, segIdx) => {
                const isDone =
                  phase === 'recall-map' ||
                  (phase === 'cards' && segIdx < currentIndex);
                return (
                  <div
                    key={segIdx}
                    style={{
                      backgroundColor: isDone
                        ? 'var(--review-seg-done)'
                        : 'var(--review-seg-rem)',
                    }}
                    className="h-2 flex-1 rounded-full transition-colors duration-300"
                  />
                );
              }
            )}
          </div>
        </div>

        {/* PHASE 1: Connection Map */}
        {phase === 'map' && (
          <div className="space-y-5">
            <div className="review-card space-y-2">
              <span
                style={{ color: 'var(--review-accent)' }}
                className="inline-block text-xs font-bold uppercase tracking-wider"
              >
                <BidiText text={`${room.section} • ${room.name}`} as="span" useCodeChips={false} />
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-[var(--review-text)]">
                <BidiText text={group.title} as="span" useCodeChips={false} />
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Study the connection map first. It will be hidden during active recall.
              </p>
            </div>

            <div className="review-card space-y-4">
              <div
                style={{ color: 'var(--review-accent)' }}
                className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
              >
                <GitBranch className="w-4 h-4" />
                <span>Connection Map</span>
              </div>

              {mapSteps.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No connection map provided for this group.
                </p>
              ) : (
                <ol className="space-y-3">
                  {mapSteps.map((step, idx) => (
                    <li
                      key={idx}
                      dir={hasArabic(step) ? 'rtl' : 'ltr'}
                      className="flex items-start gap-[12px]"
                    >
                      <span className="step-circle mt-0.5">{idx + 1}</span>
                      <div className="flex-1 min-w-0 text-sm sm:text-base text-[var(--review-text)]">
                        <BidiText text={step} />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <button
              type="button"
              disabled={group.cards.length === 0}
              onClick={() => setPhase('cards')}
              style={{ backgroundColor: 'var(--review-accent)' }}
              className="w-full py-3.5 rounded-[16px] hover:opacity-95 disabled:opacity-40 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Start Cards ({group.cards.length})</span>
              <Play className="w-4 h-4 fill-current" />
            </button>
          </div>
        )}

        {/* PHASE 2: Active Recall Cards */}
        {phase === 'cards' && activeCard && (
          <div className="space-y-5">
            {/* Question Card */}
            <div className="review-card space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span
                  style={{ color: 'var(--review-accent)' }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                >
                  {activeCard.type === 'type' ? (
                    <Terminal className="w-3.5 h-3.5" />
                  ) : (
                    <HelpCircle className="w-3.5 h-3.5" />
                  )}
                  {activeCard.type}
                </span>
                <BidiText
                  text={group.title}
                  as="span"
                  useCodeChips={false}
                  className="text-xs text-[var(--text-secondary)] font-medium truncate"
                />
              </div>

              <div className="min-h-[72px] flex items-center justify-center">
                <div className="w-full text-base sm:text-lg font-bold text-[var(--review-text)]">
                  {activeCard.type === 'cloze' ? (
                    renderClozeText(activeCard.q, answerVisible)
                  ) : (
                    <BidiText text={activeCard.q} />
                  )}
                </div>
              </div>

              {/* Card Image */}
              {canShowImage && activeCard.imageData && (
                <div className="rounded-[12px] border border-[var(--review-card-border)] bg-[var(--review-page-bg)] p-3 space-y-2">
                  <button
                    type="button"
                    onClick={() => setZoomImage(activeCard.imageData || null)}
                    className="relative group block mx-auto cursor-pointer"
                    title="Click to zoom"
                  >
                    <img
                      src={activeCard.imageData.url}
                      alt={activeCard.imageData.name || 'Card visual'}
                      className="max-h-56 rounded-lg object-contain mx-auto"
                    />
                    <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-semibold inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                      <ZoomIn className="w-3.5 h-3.5" />
                      Zoom
                    </span>
                  </button>
                  <p className="text-[11px] text-center text-[var(--text-secondary)]">
                    {activeCard.imageData.source} • {activeCard.imageData.license}
                    {activeCard.imageData.author ? ` • ${activeCard.imageData.author}` : ''}
                  </p>
                </div>
              )}

              {/* Type-Command Input (always LTR) */}
              {activeCard.type === 'type' && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[var(--review-accent)]">
                    Type Command (case-sensitive):
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    style={{
                      textAlign: 'left',
                      backgroundColor: 'var(--review-code-bg)',
                      color: 'var(--review-text)',
                      fontFamily: 'Menlo, Consolas, monospace',
                    }}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={typedCommand}
                    onChange={(e) => setTypedCommand(e.target.value)}
                    disabled={answerVisible}
                    placeholder="Enter exact command..."
                    className="w-full px-4 py-3 rounded-[12px] border border-[var(--review-card-border)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--review-accent)]"
                  />
                </div>
              )}
            </div>

            {/* Revealed Answer & Explanation Card */}
            {answerVisible && (
              <div className="review-card space-y-4">
                {activeCard.type === 'type' && (
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${
                      commandExactMatch
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {commandExactMatch ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Exact Match
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        Mismatch (you can still override below)
                      </>
                    )}
                  </div>
                )}

                <div>
                  <div
                    style={{ color: 'var(--review-accent)' }}
                    className="text-xs font-bold uppercase tracking-wider mb-1.5"
                  >
                    Answer
                  </div>
                  <BidiText
                    text={activeCard.a}
                    forceLtr={activeCard.type === 'type'}
                    className={
                      activeCard.type === 'type'
                        ? 'p-3 rounded-[12px] bg-[var(--review-code-bg)] text-sm font-bold break-words'
                        : 'text-sm sm:text-base font-bold text-[var(--review-text)]'
                    }
                  />
                </div>

                {activeCard.explain && (
                  <div className="pt-3 border-t border-[var(--review-card-border)]">
                    <div
                      style={{ color: 'var(--review-accent)' }}
                      className="text-xs font-bold uppercase tracking-wider mb-1.5"
                    >
                      Explanation
                    </div>
                    <BidiText
                      text={activeCard.explain}
                      className="text-sm text-[var(--review-text)]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Show Answer Button */}
            <button
              type="button"
              disabled={answerVisible}
              onClick={() => setAnswerVisible(true)}
              style={
                answerVisible
                  ? undefined
                  : { backgroundColor: 'var(--show-answer-bg)', color: 'var(--review-text)' }
              }
              className={`w-full py-3.5 rounded-[16px] font-bold text-sm flex items-center justify-center gap-2 transition-colors ${
                answerVisible
                  ? 'bg-white text-[var(--text-secondary)] cursor-default border border-[var(--review-card-border)]'
                  : 'hover:opacity-90 cursor-pointer'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>
                {answerVisible
                  ? 'Answer Shown'
                  : activeCard.type === 'type'
                    ? 'Check & Show Answer'
                    : 'Show Answer'}
              </span>
            </button>

            {/* FSRS 4 Rating Buttons */}
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {ratingPreviews.map(({ grade, label, intervalLabel }) => (
                <button
                  key={grade}
                  type="button"
                  disabled={!answerVisible}
                  onClick={() => handleRate(grade)}
                  className={`py-3 px-2 rounded-[16px] font-bold text-xs sm:text-sm flex flex-col items-center justify-center gap-0.5 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs transition-all cursor-pointer ${buttonStyles[grade]}`}
                >
                  <span>{label}</span>
                  {mode === 'today' && (
                    <span className="text-[11px] opacity-90 font-normal">
                      {intervalLabel}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PHASE 3: Explain Connection Map from Memory */}
        {phase === 'recall-map' && (
          <div className="space-y-5">
            <div className="review-card space-y-4">
              <div>
                <span
                  style={{ color: 'var(--review-accent)' }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  Final Step
                </span>
                <h2 className="text-xl font-bold text-[var(--review-text)] mt-1">
                  Explain How Ideas Connect
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                  Write from memory how the concepts in{' '}
                  <strong dir={hasArabic(group.title) ? 'rtl' : 'ltr'}>
                    {group.title}
                  </strong>{' '}
                  connect, then compare with the group map.
                </p>
              </div>

              <textarea
                {...getBidiInputProps(userMapRecall)}
                rows={4}
                value={userMapRecall}
                onChange={(e) => setUserMapRecall(e.target.value)}
                placeholder="Explain the connections from memory..."
                className="w-full px-4 py-3 rounded-[12px] border border-[var(--review-card-border)] text-sm text-[var(--review-text)] focus:outline-none focus:ring-2 focus:ring-[var(--review-accent)]"
              />
            </div>

            {!showMapComparison ? (
              <button
                type="button"
                onClick={() => setShowMapComparison(true)}
                style={{
                  backgroundColor: 'var(--show-answer-bg)',
                  color: 'var(--review-text)',
                }}
                className="w-full py-3.5 rounded-[16px] hover:opacity-90 font-bold text-sm cursor-pointer"
              >
                Compare with Map
              </button>
            ) : (
              <div className="grid grid-cols-1 gap-5">
                <div className="review-card space-y-2">
                  <div
                    style={{ color: 'var(--review-accent)' }}
                    className="text-xs font-bold uppercase tracking-wider"
                  >
                    Your Recall
                  </div>
                  <BidiText
                    text={userMapRecall.trim() || '(Nothing typed)'}
                    className="text-sm text-[var(--review-text)]"
                  />
                </div>
                <div className="review-card space-y-3">
                  <div
                    style={{ color: 'var(--review-accent)' }}
                    className="text-xs font-bold uppercase tracking-wider"
                  >
                    Original Map
                  </div>
                  {mapSteps.length === 0 ? (
                    <p className="text-sm text-[var(--text-secondary)]">
                      No connection map provided.
                    </p>
                  ) : (
                    <ol className="space-y-3">
                      {mapSteps.map((step, idx) => (
                        <li
                          key={idx}
                          dir={hasArabic(step) ? 'rtl' : 'ltr'}
                          className="flex items-start gap-[12px]"
                        >
                          <span className="step-circle mt-0.5">{idx + 1}</span>
                          <div className="flex-1 min-w-0 text-sm text-[var(--review-text)]">
                            <BidiText text={step} />
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleFinishGroup}
              style={{ backgroundColor: 'var(--review-accent)' }}
              className="w-full py-3.5 rounded-[16px] hover:opacity-95 text-white font-bold text-sm shadow-sm cursor-pointer"
            >
              Finish Session
            </button>
          </div>
        )}
      </div>

      <ImageZoomModal image={zoomImage} onClose={() => setZoomImage(null)} />
    </div>
  );
};
