import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Save, XCircle } from 'lucide-react';
import { Room } from '../types';
import { ParsedRoomInput, validateRoomJson } from '../lib/jsonValidator';

interface AddRoomScreenProps {
  existingRooms: Room[];
  onSaveRoom: (parsed: ParsedRoomInput, replaceExistingId: string | null) => void;
  onCancel: () => void;
}

const PLACEHOLDER_JSON = `{
  "room": "Web Attacks",
  "section": "Web Fundamentals",
  "summary": "Common web vulnerabilities including IDOR, XSS, and SQL Injection.",
  "links": "IDOR occurs when authorization is missing on object IDs; XSS executes scripts in the victim's browser.",
  "questions": [
    {
      "q": "Which vulnerability allows an attacker to access another user's object by changing an identifier?",
      "a": "IDOR (Insecure Direct Object Reference), e.g. /user/profile?id=123"
    }
  ]
}`;

export const AddRoomScreen: React.FC<AddRoomScreenProps> = ({
  existingRooms,
  onSaveRoom,
  onCancel,
}) => {
  const [jsonText, setJsonText] = useState('');
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [pendingDuplicate, setPendingDuplicate] = useState<Room | null>(null);

  const validation = useMemo(() => validateRoomJson(jsonText), [jsonText]);
  const lineCount = Math.max(8, jsonText.split('\n').length);

  function handleSaveClick() {
    if (!validation.valid || !validation.data) return;
    const normalizedName = validation.data.room.trim().toLowerCase();
    const existing = existingRooms.find(
      (r) => r.name.trim().toLowerCase() === normalizedName
    );
    if (existing) {
      setPendingDuplicate(existing);
      setShowReplaceModal(true);
    } else {
      onSaveRoom(validation.data, null);
    }
  }

  function handleConfirmReplace() {
    if (!validation.valid || !validation.data || !pendingDuplicate) return;
    setShowReplaceModal(false);
    onSaveRoom(validation.data, pendingDuplicate.id);
    setPendingDuplicate(null);
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-7 shadow-2xs space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#2563eb] text-white flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-extrabold text-[#111c33]">Add Room</h1>
          </div>

          <button
            type="button"
            onClick={() => setJsonText(PLACEHOLDER_JSON)}
            className="text-xs font-semibold text-[#2563eb] hover:text-blue-800 cursor-pointer"
          >
            Insert Example JSON
          </button>
        </div>

        <p className="text-sm font-medium text-slate-600">Paste your room JSON below:</p>

        {/* Dark Code Editor with Line Numbers */}
        <div className="rounded-2xl bg-[#111c33] border border-slate-800 overflow-hidden flex font-mono text-xs sm:text-sm">
          <div
            aria-hidden="true"
            className="py-4 px-3 bg-[#0c1527] text-slate-500 text-right select-none leading-6 min-w-[2.5rem]"
          >
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i + 1}>{i + 1}</div>
            ))}
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            spellCheck={false}
            rows={12}
            placeholder={PLACEHOLDER_JSON}
            aria-label="Room JSON input"
            className="w-full py-4 px-4 bg-transparent text-emerald-300 placeholder:text-slate-600 focus:outline-none resize-y leading-6 font-mono whitespace-pre overflow-x-auto"
          />
        </div>

        {/* Validation Feedback */}
        {jsonText.trim().length > 0 && (
          <div
            className={`rounded-xl px-4 py-3 border text-sm ${
              validation.valid
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {validation.valid ? (
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  JSON is valid! ({validation.data?.questions.length}{' '}
                  {validation.data?.questions.length === 1 ? 'question' : 'questions'} ready)
                </span>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  <XCircle className="w-4 h-4 text-red-600 shrink-0" />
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

        {/* Footer Buttons */}
        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!validation.valid}
            onClick={handleSaveClick}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563eb] hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <span>Save Room</span>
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
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h2 id="replace-modal-title" className="text-lg font-bold text-[#111c33]">
                Replace Room?
              </h2>
            </div>

            <p className="text-sm text-slate-600">
              A room named <span className="font-semibold text-[#111c33]">{pendingDuplicate.name}</span>{' '}
              already exists. Do you want to replace it? The previous version will be kept
              automatically so you can undo anytime.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowReplaceModal(false);
                  setPendingDuplicate(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReplace}
                className="px-4 py-2 rounded-xl bg-[#f97316] hover:bg-orange-600 text-white text-sm font-semibold cursor-pointer"
              >
                Replace
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
