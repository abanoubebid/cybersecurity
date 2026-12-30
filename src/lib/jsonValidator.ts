import { Question } from '../types';

export interface ParsedRoomInput {
  room: string;
  section: string;
  summary: string;
  links: string[];
  questions: Question[];
}

export interface JsonValidationResult {
  valid: boolean;
  errors: string[];
  data: ParsedRoomInput | null;
}

/**
 * Validates pasted room JSON against the required format:
 * {"room":"","section":"","summary":"","links":"","questions":[{"q":"","a":""}]}
 * where "links" may be text (string) or an array of strings.
 */
export function validateRoomJson(raw: string): JsonValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, errors: ['Paste your room JSON to validate.'], data: null };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON syntax';
    return { valid: false, errors: [`JSON syntax error: ${msg}`], data: null };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { valid: false, errors: ['Root value must be a JSON object {...}.'], data: null };
  }

  const obj = parsed as Record<string, unknown>;
  const errors: string[] = [];

  if (typeof obj.room !== 'string' || obj.room.trim().length === 0) {
    errors.push('"room" must be a non-empty string.');
  }

  if (typeof obj.section !== 'string' || obj.section.trim().length === 0) {
    errors.push('"section" must be a non-empty string.');
  }

  if (typeof obj.summary !== 'string' || obj.summary.trim().length === 0) {
    errors.push('"summary" must be a non-empty string.');
  }

  let normalizedLinks: string[] = [];
  if (typeof obj.links === 'string') {
    const linkText = obj.links.trim();
    if (linkText.length > 0) {
      normalizedLinks = [linkText];
    }
  } else if (Array.isArray(obj.links)) {
    const invalidLink = obj.links.some((item) => typeof item !== 'string');
    if (invalidLink) {
      errors.push('"links" array must contain only strings.');
    } else {
      normalizedLinks = (obj.links as string[]).map((s) => s.trim()).filter(Boolean);
    }
  } else if (obj.links === undefined) {
    errors.push('"links" field is required (string or array of strings).');
  } else {
    errors.push('"links" must be a string or an array of strings.');
  }

  const normalizedQuestions: Question[] = [];
  if (!Array.isArray(obj.questions) || obj.questions.length === 0) {
    errors.push('"questions" must be a non-empty array of { "q": "...", "a": "..." } objects.');
  } else {
    obj.questions.forEach((item, index) => {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) {
        errors.push(`Question #${index + 1} must be an object with "q" and "a".`);
        return;
      }
      const qObj = item as Record<string, unknown>;
      const qValid = typeof qObj.q === 'string' && qObj.q.trim().length > 0;
      const aValid = typeof qObj.a === 'string' && qObj.a.trim().length > 0;
      if (!qValid) {
        errors.push(`Question #${index + 1} is missing a non-empty "q" string.`);
      }
      if (!aValid) {
        errors.push(`Question #${index + 1} is missing a non-empty "a" string.`);
      }
      if (qValid && aValid) {
        normalizedQuestions.push({
          q: (qObj.q as string).trim(),
          a: (qObj.a as string).trim(),
        });
      }
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors, data: null };
  }

  return {
    valid: true,
    errors: [],
    data: {
      room: (obj.room as string).trim(),
      section: (obj.section as string).trim(),
      summary: (obj.summary as string).trim(),
      links: normalizedLinks,
      questions: normalizedQuestions,
    },
  };
}
