const ARABIC_CHAR_REGEX =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/**
 * Returns true if the text contains any Arabic character.
 */
export function hasArabic(text: string): boolean {
  return ARABIC_CHAR_REGEX.test(text);
}

/**
 * Returns 'rtl' if the text contains any Arabic letter, otherwise 'ltr'.
 */
export function getTextDir(text: string): 'rtl' | 'ltr' {
  return hasArabic(text) ? 'rtl' : 'ltr';
}

/**
 * Returns inline style for direction and text alignment based on Arabic presence.
 */
export function getBidiInputProps(text: string): {
  dir: 'rtl' | 'ltr';
  style: { textAlign: 'right' | 'left' };
} {
  const rtl = hasArabic(text);
  return {
    dir: rtl ? 'rtl' : 'ltr',
    style: { textAlign: rtl ? 'right' : 'left' },
  };
}

export interface BidiSegment {
  text: string;
  isLtrRun: boolean;
}

/**
 * Splits a connection map string on the "→" separator into trimmed steps.
 */
export function parseConnectionMapSteps(mapText: string): string[] {
  const trimmed = mapText.trim();
  if (!trimmed) return [];
  if (!trimmed.includes('→')) return [trimmed];
  return trimmed
    .split('→')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Returns true when text should be rendered in a <pre> LTR block
 * (multi-line code/commands or a long single-line command without Arabic).
 */
export function isLongOrMultiLineCommand(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || hasArabic(trimmed)) return false;
  if (trimmed.includes('\n')) return true;
  if (trimmed.length >= 60 && /[/-=:]/.test(trimmed)) return true;
  return false;
}

// Matches any contiguous English term, command, flag, path, URL, or quoted arg
// inside Arabic text, keeping tokens like /api/user?id=X, --cookie, profile.php?id=6,
// and curl -b together while excluding Arabic characters and surrounding brackets.
const TOKEN_CHAR = String.raw`[^\s\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF،؛؟()[\]{}]`;
const QUOTED_ARG = String.raw`(?:"[^"\n]+"|'[^'\n]+')`;
const SINGLE_TOKEN = String.raw`(?:${QUOTED_ARG}|(?:https?:\/\/|\/|~\/|--?|[A-Za-z0-9])${TOKEN_CHAR}*)`;
const INLINE_CODE_REGEX = new RegExp(
  `${SINGLE_TOKEN}(?:\\s+${SINGLE_TOKEN})*`,
  'g'
);

export function splitMixedLine(line: string): BidiSegment[] {
  if (!hasArabic(line)) {
    return [{ text: line, isLtrRun: false }];
  }

  const segments: BidiSegment[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(INLINE_CODE_REGEX)) {
    const idx = match.index ?? 0;
    let token = match[0];

    // Strip trailing sentence punctuation (e.g. "." or "," at end of Arabic clause)
    while (token.endsWith('.') || token.endsWith(',')) {
      token = token.slice(0, -1);
    }

    if (idx > lastIndex) {
      segments.push({ text: line.slice(lastIndex, idx), isLtrRun: false });
    }
    if (token.length > 0) {
      segments.push({ text: token, isLtrRun: true });
    }

    lastIndex = idx + token.length;
  }

  if (lastIndex < line.length) {
    segments.push({ text: line.slice(lastIndex), isLtrRun: false });
  }

  return segments.length > 0 ? segments : [{ text: line, isLtrRun: false }];
}
