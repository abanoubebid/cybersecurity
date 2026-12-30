import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { CardImage, CardType, Room } from '../types';
import {
  ParsedCardInput,
  ParsedGroupInput,
  ParsedRoomInput,
  validateRoomJson,
} from '../lib/jsonValidator';
import { compressUploadedImage, searchFreeImages } from '../lib/images';
import { getBidiInputProps } from '../lib/bidi';
import { BidiText } from './BidiText';
import { ImageZoomModal } from './ImageZoomModal';

export interface EditableCard extends ParsedCardInput {
  imageData?: CardImage | null;
  revealAfterAnswer?: boolean;
}

export interface EditableGroup extends Omit<ParsedGroupInput, 'cards'> {
  cards: EditableCard[];
}

export interface EditableRoomDraft extends Omit<ParsedRoomInput, 'groups'> {
  groups: EditableGroup[];
}

interface AddRoomScreenProps {
  existingRooms: Room[];
  onSaveRoom: (
    draft: EditableRoomDraft,
    replaceExistingId: string | null
  ) => Promise<{ ok: boolean; error?: string }>;
  onCancel: () => void;
}

const EXAMPLE_JSON = `{
  "room": "Web Attacks",
  "section": "Web Fundamentals",
  "groups": [
    {
      "title": "IDOR & Access Control",
      "map": "Broken Access Control -> IDOR lets attackers change object IDs (/profile?id=123) -> Always verify ownership server-side.",
      "cards": [
        {
          "type": "basic",
          "q": "Which vulnerability allows an attacker to access another user's object by changing an identifier?",
          "a": "IDOR (Insecure Direct Object Reference)",
          "explain": "Occurs when the server trusts a user-supplied ID without checking if the current user owns that resource.",
          "image": "",
          "image_query": "cybersecurity access control diagram"
        },
        {
          "type": "type",
          "q": "Type the curl command to test user ID 124 on http://10.10.10.5/api/user/124",
          "a": "curl http://10.10.10.5/api/user/124",
          "explain": "Commands are case-sensitive.",
          "image": "",
          "image_query": ""
        }
      ]
    }
  ]
}`;

export const AddRoomScreen: React.FC<AddRoomScreenProps> = ({
  existingRooms,
  onSaveRoom,
  onCancel,
}) => {
  const [jsonText, setJsonText] = useState('');
  const [draft, setDraft] = useState<EditableRoomDraft | null>(null);
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [pendingDuplicate, setPendingDuplicate] = useState<Room | null>(null);
  const [zoomImage, setZoomImage] = useState<CardImage | null>(null);

  // Per-card image search state: key = `${gIdx}-${cIdx}`
  const [searchingMap, setSearchingMap] = useState<Record<string, boolean>>({});
  const [suggestionsMap, setSuggestionsMap] = useState<Record<string, CardImage[]>>({});
  const [searchDoneMap, setSearchDoneMap] = useState<Record<string, boolean>>({});
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const validation = useMemo(() => validateRoomJson(jsonText), [jsonText]);
  const lineCount = Math.max(8, jsonText.split('\n').length);

  function loadDraftFromJson(parsed: ParsedRoomInput) {
    const nextDraft: EditableRoomDraft = {
      room: parsed.room,
      section: parsed.section,
      groups: parsed.groups.map((g) => ({
        title: g.title,
        map: g.map,
        cards: g.cards.map((c) => ({
          ...c,
          imageData: null,
          revealAfterAnswer: Boolean(c.image_query || c.image),
        })),
      })),
    };
    setDraft(nextDraft);
    setSuggestionsMap({});
    setSearchDoneMap({});
    setUploadStatus(null);
  }

  function handleJsonChange(text: string) {
    setJsonText(text);
    const res = validateRoomJson(text);
    if (res.valid && res.data) {
      loadDraftFromJson(res.data);
    } else {
      setDraft(null);
    }
  }

  async function handleBulkImageUpload(files: FileList | null) {
    if (!files || !draft) return;
    let matchedCount = 0;
    const compressedList: CardImage[] = [];

    for (const file of Array.from(files)) {
      try {
        const compressed = await compressUploadedImage(file);
        compressedList.push(compressed);
      } catch {
        // Ignore invalid files
      }
    }

    if (compressedList.length === 0) return;

    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        groups: prev.groups.map((g) => ({
          ...g,
          cards: g.cards.map((c) => {
            if (!c.image) return c;
            const target = c.image.trim().toLowerCase();
            const match = compressedList.find((img) => {
              const fname = (img.name || '').trim().toLowerCase();
              const fnameNoExt = fname.replace(/\.[^.]+$/, '');
              const targetNoExt = target.replace(/\.[^.]+$/, '');
              return fname === target || fnameNoExt === targetNoExt;
            });
            if (match) {
              matchedCount++;
              return {
                ...c,
                imageData: { ...match, revealAfterAnswer: c.revealAfterAnswer ?? false },
              };
            }
            return c;
          }),
        })),
      };
    });

    setUploadStatus(
      `Compressed ${compressedList.length} image(s); matched ${matchedCount} card(s) by filename.`
    );
  }

  async function handleSingleCardUpload(
    gIdx: number,
    cIdx: number,
    files: FileList | null
  ) {
    const file = files?.[0];
    if (!file) return;
    try {
      const compressed = await compressUploadedImage(file);
      updateCard(gIdx, cIdx, {
        image: file.name,
        imageData: {
          ...compressed,
          revealAfterAnswer: draft?.groups[gIdx]?.cards[cIdx]?.revealAfterAnswer ?? false,
        },
      });
    } catch {
      // Ignore invalid image
    }
  }

  async function handleSearchCardImage(gIdx: number, cIdx: number, query: string) {
    const key = `${gIdx}-${cIdx}`;
    if (!query.trim()) return;
    setSearchingMap((prev) => ({ ...prev, [key]: true }));
    const results = await searchFreeImages(query);
    setSuggestionsMap((prev) => ({ ...prev, [key]: results }));
    setSearchDoneMap((prev) => ({ ...prev, [key]: true }));
    setSearchingMap((prev) => ({ ...prev, [key]: false }));
  }

  async function handleSearchAllQueries() {
    if (!draft) return;
    const tasks: Promise<void>[] = [];
    draft.groups.forEach((g, gIdx) => {
      g.cards.forEach((c, cIdx) => {
        if (c.image_query.trim() && !c.imageData) {
          tasks.push(handleSearchCardImage(gIdx, cIdx, c.image_query));
        }
      });
    });
    await Promise.all(tasks);
  }

  function updateGroup(gIdx: number, patch: Partial<EditableGroup>) {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        groups: prev.groups.map((g, idx) => (idx === gIdx ? { ...g, ...patch } : g)),
      };
    });
  }

  function updateCard(gIdx: number, cIdx: number, patch: Partial<EditableCard>) {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        groups: prev.groups.map((g, idx) => {
          if (idx !== gIdx) return g;
          return {
            ...g,
            cards: g.cards.map((c, k) => (k === cIdx ? { ...c, ...patch } : c)),
          };
        }),
      };
    });
  }

  async function handleSaveClick() {
    if (!draft || !draft.room.trim() || !draft.section.trim() || saving) return;
    setSaveError(null);
    const normalizedName = draft.room.trim().toLowerCase();
    const existing = existingRooms.find(
      (r) => r.name.trim().toLowerCase() === normalizedName
    );
    if (existing) {
      setPendingDuplicate(existing);
      setShowReplaceModal(true);
    } else {
      setSaving(true);
      const res = await onSaveRoom(draft, null);
      setSaving(false);
      if (!res.ok) {
        setSaveError(res.error || 'Failed to save room.');
      }
    }
  }

  async function handleConfirmReplace() {
    if (!draft || !pendingDuplicate || saving) return;
    setShowReplaceModal(false);
    setSaveError(null);
    setSaving(true);
    const res = await onSaveRoom(draft, pendingDuplicate.id);
    setSaving(false);
    setPendingDuplicate(null);
    if (!res.ok) {
      setSaveError(res.error || 'Failed to replace room.');
    }
  }

  const totalCards = draft
    ? draft.groups.reduce((sum, g) => sum + g.cards.length, 0)
    : 0;
  const hasImageQueries = Boolean(
    draft?.groups.some((g) => g.cards.some((c) => c.image_query.trim().length > 0))
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="app-card p-5 sm:p-7 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[var(--blue-primary)] text-white flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-extrabold text-[var(--text-main)]">Add Room</h1>
          </div>

          <button
            type="button"
            onClick={() => handleJsonChange(EXAMPLE_JSON)}
            className="text-xs font-semibold text-[var(--blue-primary)] hover:opacity-80 cursor-pointer"
          >
            Insert Example JSON
          </button>
        </div>

        <p className="text-sm font-medium text-[var(--text-secondary)]">
          Paste your room JSON below (Section &gt; Room &gt; Groups up to 10 cards):
        </p>

        {/* Dark Code Editor with Line Numbers */}
        <div className="rounded-[10px] bg-[var(--editor-bg)] border border-[var(--border-card)] overflow-hidden flex font-mono text-xs sm:text-sm">
          <div
            aria-hidden="true"
            className="py-4 px-3 bg-black/20 text-slate-400 text-right select-none leading-6 min-w-[2.5rem]"
          >
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i + 1}>{i + 1}</div>
            ))}
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => handleJsonChange(e.target.value)}
            spellCheck={false}
            rows={10}
            placeholder={EXAMPLE_JSON}
            aria-label="Room JSON input"
            className="w-full py-4 px-4 bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none resize-y leading-6 font-mono whitespace-pre overflow-x-auto"
          />
        </div>

        {/* Validation Feedback */}
        {jsonText.trim().length > 0 && (
          <div
            style={
              validation.valid
                ? {
                    backgroundColor: 'var(--valid-bg)',
                    color: 'var(--valid-text)',
                    borderColor: 'var(--valid-text)',
                  }
                : {
                    backgroundColor: 'var(--pill-overdue-bg)',
                    color: 'var(--pill-overdue-text)',
                    borderColor: 'var(--pill-overdue-text)',
                  }
            }
            className="rounded-[10px] px-4 py-3 border text-sm"
          >
            {validation.valid && draft ? (
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  JSON is valid! ({draft.groups.length}{' '}
                  {draft.groups.length === 1 ? 'group' : 'groups'}, {totalCards}{' '}
                  {totalCards === 1 ? 'card' : 'cards'})
                </span>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>Please fix the following errors:</span>
                </div>
                <ul className="list-disc list-inside text-xs space-y-0.5 pl-1">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Preview & Edit Panel */}
        {draft && (
          <div className="pt-3 border-t border-slate-200 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-[#2563eb]" />
                <h2 className="text-base font-bold text-[#111c33]">
                  Preview &amp; Edit Before Saving
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload &amp; Match Images</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleBulkImageUpload(e.target.files)}
                  />
                </label>

                {hasImageQueries && (
                  <button
                    type="button"
                    onClick={handleSearchAllQueries}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563eb] text-xs font-semibold cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Search All image_query</span>
                  </button>
                )}
              </div>
            </div>

            {uploadStatus && (
              <div className="text-xs font-medium text-blue-700 bg-blue-50 border border-blue-100 rounded-xl px-3 py-2">
                {uploadStatus}
              </div>
            )}

            {/* Room & Section fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Room Name
                </label>
                <input
                  type="text"
                  {...getBidiInputProps(draft.room)}
                  value={draft.room}
                  onChange={(e) => setDraft({ ...draft, room: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-[#111c33]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Section
                </label>
                <input
                  type="text"
                  {...getBidiInputProps(draft.section)}
                  value={draft.section}
                  onChange={(e) => setDraft({ ...draft, section: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-[#111c33]"
                />
              </div>
            </div>

            {/* Groups */}
            <div className="space-y-4">
              {draft.groups.map((group, gIdx) => (
                <div
                  key={gIdx}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                        Group #{gIdx + 1} Title ({group.cards.length}/10 cards)
                      </label>
                      <input
                        type="text"
                        {...getBidiInputProps(group.title)}
                        value={group.title}
                        onChange={(e) => updateGroup(gIdx, { title: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold text-[#111c33]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Connection Map
                    </label>
                    <textarea
                      {...getBidiInputProps(group.map)}
                      rows={2}
                      value={group.map}
                      onChange={(e) => updateGroup(gIdx, { map: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-700"
                    />
                    {group.map.trim() && (
                      <div className="mt-1.5 px-3 py-2 rounded-xl bg-blue-50/70 border border-blue-100">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600 mb-0.5">
                          Preview
                        </div>
                        <BidiText text={group.map} className="text-xs text-slate-800" />
                      </div>
                    )}
                  </div>

                  {/* Cards inside Group */}
                  <div className="space-y-3">
                    {group.cards.map((card, cIdx) => {
                      const key = `${gIdx}-${cIdx}`;
                      const isSearching = Boolean(searchingMap[key]);
                      const suggestions = suggestionsMap[key] || [];
                      const searchDone = Boolean(searchDoneMap[key]);

                      return (
                        <div
                          key={cIdx}
                          className="rounded-xl bg-white border border-slate-200 p-3.5 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-500">
                              Card #{cIdx + 1}
                            </span>
                            <select
                              value={card.type}
                              onChange={(e) =>
                                updateCard(gIdx, cIdx, { type: e.target.value as CardType })
                              }
                              aria-label={`Card ${cIdx + 1} type`}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-[#111c33] bg-slate-50"
                            >
                              <option value="basic">basic</option>
                              <option value="type">type (command)</option>
                              <option value="cloze">cloze</option>
                              <option value="scenario">scenario</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Question (q)
                              </label>
                              <textarea
                                {...getBidiInputProps(card.q)}
                                rows={2}
                                value={card.q}
                                onChange={(e) =>
                                  updateCard(gIdx, cIdx, { q: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-[#111c33]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                                Answer (a)
                              </label>
                              <textarea
                                {...(card.type === 'type'
                                  ? { dir: 'ltr' as const, style: { textAlign: 'left' as const } }
                                  : getBidiInputProps(card.a))}
                                rows={2}
                                value={card.a}
                                onChange={(e) =>
                                  updateCard(gIdx, cIdx, { a: e.target.value })
                                }
                                className={`w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-[#111c33] ${
                                  card.type === 'type' ? 'font-mono' : ''
                                }`}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                              Explanation (optional)
                            </label>
                            <input
                              type="text"
                              {...getBidiInputProps(card.explain)}
                              value={card.explain}
                              onChange={(e) =>
                                updateCard(gIdx, cIdx, { explain: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700"
                            />
                          </div>

                          {/* Card Image Controls */}
                          <div className="pt-2 border-t border-slate-100 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>Upload Image</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) =>
                                    handleSingleCardUpload(gIdx, cIdx, e.target.files)
                                  }
                                />
                              </label>

                              <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                                <input
                                  type="text"
                                  value={card.image_query}
                                  onChange={(e) =>
                                    updateCard(gIdx, cIdx, { image_query: e.target.value })
                                  }
                                  placeholder="Search Wikimedia / Openverse..."
                                  className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={isSearching || !card.image_query.trim()}
                                  onClick={() =>
                                    handleSearchCardImage(gIdx, cIdx, card.image_query)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 disabled:opacity-40 text-[#2563eb] text-xs font-semibold cursor-pointer"
                                >
                                  {isSearching ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Search className="w-3.5 h-3.5" />
                                  )}
                                  <span>Search</span>
                                </button>
                              </div>
                            </div>

                            {/* Selected Image Preview */}
                            {card.imageData && (
                              <div className="flex items-center justify-between gap-3 p-2 rounded-xl bg-slate-50 border border-slate-200">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => setZoomImage(card.imageData || null)}
                                    className="relative group shrink-0 cursor-pointer"
                                    title="Zoom image"
                                  >
                                    <img
                                      src={card.imageData.url}
                                      alt={card.imageData.name || 'Selected'}
                                      className="w-14 h-14 object-cover rounded-lg border border-slate-200"
                                    />
                                    <span className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 rounded-lg flex items-center justify-center text-white transition-opacity">
                                      <ZoomIn className="w-4 h-4" />
                                    </span>
                                  </button>
                                  <div className="min-w-0 text-xs">
                                    <p className="font-semibold text-[#111c33] truncate">
                                      {card.imageData.name || 'Selected image'}
                                    </p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {card.imageData.source} • {card.imageData.license}
                                    </p>
                                    <label className="inline-flex items-center gap-1.5 mt-1 text-[11px] text-slate-600 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(card.revealAfterAnswer)}
                                        onChange={(e) =>
                                          updateCard(gIdx, cIdx, {
                                            revealAfterAnswer: e.target.checked,
                                            imageData: card.imageData
                                              ? {
                                                  ...card.imageData,
                                                  revealAfterAnswer: e.target.checked,
                                                }
                                              : null,
                                          })
                                        }
                                      />
                                      <EyeOff className="w-3 h-3" />
                                      <span>Show image after answer</span>
                                    </label>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => updateCard(gIdx, cIdx, { imageData: null })}
                                  aria-label="Remove image"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            )}

                            {/* Suggestions from Wikimedia & Openverse */}
                            {searchDone && !card.imageData && (
                              <div className="space-y-1.5">
                                {suggestions.length === 0 ? (
                                  <p className="text-xs text-slate-500 italic">
                                    No images found on Wikimedia Commons or Openverse — will save without an image.
                                  </p>
                                ) : (
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    {suggestions.map((sug, sIdx) => (
                                      <button
                                        key={sIdx}
                                        type="button"
                                        onClick={() =>
                                          updateCard(gIdx, cIdx, {
                                            imageData: {
                                              ...sug,
                                              revealAfterAnswer: Boolean(
                                                card.revealAfterAnswer
                                              ),
                                            },
                                          })
                                        }
                                        className="text-left rounded-xl border border-slate-200 hover:border-blue-500 p-2 bg-slate-50 hover:bg-blue-50/40 transition-colors cursor-pointer"
                                      >
                                        <img
                                          src={sug.url}
                                          alt={sug.name || 'Suggestion'}
                                          className="w-full h-24 object-cover rounded-lg mb-1.5"
                                        />
                                        <div className="text-[11px] font-semibold text-[#111c33] truncate">
                                          {sug.source}
                                        </div>
                                        <div className="text-[10px] text-slate-500 truncate">
                                          {sug.license}
                                        </div>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {saveError && (
          <div className="rounded-[10px] px-4 py-3 border text-sm bg-[var(--pill-overdue-bg)] text-[var(--pill-overdue-text)] border-[var(--pill-overdue-text)] font-medium">
            {saveError}
          </div>
        )}

        {/* Footer Buttons */}
        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="px-5 py-2.5 rounded-[10px] bg-[var(--bg-page)] border border-[var(--border-card)] text-[var(--text-secondary)] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!draft || saving}
            onClick={handleSaveClick}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--blue-primary)] hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-opacity cursor-pointer"
          >
            <span>{saving ? 'Saving...' : 'Save Room'}</span>
            <Save className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Replace Room Confirmation Modal */}
      {showReplaceModal && pendingDuplicate && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="replace-modal-title"
        >
          <div className="app-card max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[10px] bg-[var(--stat-overdue-bg)] text-[var(--stat-overdue-icon)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h2 id="replace-modal-title" className="text-lg font-bold text-[var(--text-main)]">
                Replace Room?
              </h2>
            </div>

            <p className="text-sm text-[var(--text-secondary)]">
              A room named{' '}
              <span className="font-semibold text-[var(--text-main)]">{pendingDuplicate.name}</span>{' '}
              already exists. Replacing it will preserve FSRS progress on all unchanged
              cards and keep the previous version for undo.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowReplaceModal(false);
                  setPendingDuplicate(null);
                }}
                className="px-4 py-2 rounded-[10px] bg-[var(--bg-page)] border border-[var(--border-card)] text-[var(--text-secondary)] text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReplace}
                className="px-4 py-2 rounded-[10px] bg-[var(--btn-replace)] hover:opacity-95 text-white text-sm font-semibold cursor-pointer"
              >
                Replace
              </button>
            </div>
          </div>
        </div>
      )}

      <ImageZoomModal image={zoomImage} onClose={() => setZoomImage(null)} />
    </div>
  );
};
