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

// A single command argument: quoted string, URL, flag, key=val, or plain non-Arabic token
// (excludes trailing sentence punctuation like `.` or `,` when followed by space/end)
const CMD_ARG = String.raw`(?:"[^"\n]+"|'[^'\n]+'|(?:https?:\/\/|\/[A-Za-z0-9_.-]|~\/)[^\s\u0600-\u06FF()[\]{}،؛؟]+|--?[A-Za-z0-9][A-Za-z0-9_-]*|[A-Za-z0-9_.-]+(?:[:=](?:"[^"\n]+"|'[^'\n]+'|[^\s\u0600-\u06FF()[\]{}،؛؟]+))?[^\s\u0600-\u06FF()[\]{}،؛؟]*)`;

/**
 * Matches ONLY full commands (including quoted args & URLs), CLI flags,
 * key:value/filter expressions, URLs, or file paths inside Arabic text —
 * never single plain English words, and never surrounding spaces or
 * Arabic-context parentheses.
 */
const COMMAND_OR_CODE_REGEX = new RegExp(
  [
    // 1. Multi-word commands (e.g. curl -b "PHPSESSID=abc123" http://..., nmap -sV, man nc)
    String.raw`[A-Za-z][A-Za-z0-9_.-]*(?:\s+${CMD_ARG})+`,
    // 2. URLs or Unix/home paths
    String.raw`(?:https?:\/\/|\/[A-Za-z0-9_.-]|~\/)[^\s\u0600-\u06FF()[\]{}،؛؟]+`,
    // 3. Key:value or key=value filters (e.g. org:"Amazon.com", port:21, id=1)
    String.raw`[A-Za-z][A-Za-z0-9_.-]*[:=](?:"[^"\n]+"|'[^'\n]+'|[^\s\u0600-\u06FF()[\]{}،؛؟.]+(?:\.[^\s\u0600-\u06FF()[\]{}،؛؟.]+)*)`,
    // 4. Standalone CLI flags (e.g. -b, -v, -p, -l, --help)
    String.raw`(?<![A-Za-z0-9-])--?[A-Za-z0-9][A-Za-z0-9_-]*`,
  ].join('|'),
  'g'
);

export function splitMixedLine(line: string): BidiSegment[] {
  if (!hasArabic(line)) {
    return [{ text: line, isLtrRun: false }];
  }

  const segments: BidiSegment[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(COMMAND_OR_CODE_REGEX)) {
    const idx = match.index ?? 0;
    let token = match[0];

    // Don't include trailing sentence-ending period or comma inside <bdi>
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
