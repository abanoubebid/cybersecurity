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
 * Splits a single line of Arabic/mixed text into segments, isolating contiguous
 * English terms, commands, flags, URLs, and key:value pairs (e.g. `nmap -sV`,
 * `port:21`, `org:"Amazon.com"`) as `isLtrRun: true` so they can be wrapped in
 * `<bdi dir="ltr">`.
 */
const LTR_RUN_REGEX =
  /[A-Za-z0-9_./~$-](?:[A-Za-z0-9_./~$:=?&%#@+*"'()-]| (?=[A-Za-z0-9_./~$:=?&%#@+*"'(-]))*/g;

export function splitMixedLine(line: string): BidiSegment[] {
  if (!hasArabic(line)) {
    return [{ text: line, isLtrRun: false }];
  }

  const segments: BidiSegment[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(LTR_RUN_REGEX)) {
    const idx = match.index ?? 0;
    let token = match[0];

    // Trim trailing spaces if any
    const trimmed = token.replace(/\s+$/, '');
    const trailingSpaces = token.slice(trimmed.length);
    token = trimmed;

    if (idx > lastIndex) {
      segments.push({ text: line.slice(lastIndex, idx), isLtrRun: false });
    }
    if (token.length > 0) {
      segments.push({ text: token, isLtrRun: true });
    }
    if (trailingSpaces.length > 0) {
      segments.push({ text: trailingSpaces, isLtrRun: false });
    }

    lastIndex = idx + match[0].length;
  }

  if (lastIndex < line.length) {
    segments.push({ text: line.slice(lastIndex), isLtrRun: false });
  }

  return segments.length > 0 ? segments : [{ text: line, isLtrRun: false }];
}
