import { CardType } from '../types';

export interface ParsedCardInput {
  type: CardType;
  q: string;
  a: string;
  explain: string;
  image: string;
  image_query: string;
}

export interface ParsedGroupInput {
  title: string;
  map: string;
  cards: ParsedCardInput[];
}

export interface ParsedRoomInput {
  room: string;
  section: string;
  groups: ParsedGroupInput[];
}

export interface JsonValidationResult {
  valid: boolean;
  errors: string[];
  data: ParsedRoomInput | null;
}

const VALID_TYPES: CardType[] = ['basic', 'type', 'cloze', 'scenario'];

function extractClozeAnswer(q: string): string {
  const matches = [...q.matchAll(/\{\{(?:c\d+::)?([^}]+)\}\}/g)];
  return matches.map((m) => m[1].trim()).filter(Boolean).join(', ');
}

/**
 * Validates pasted room JSON against:
 * {"room":"","section":"","groups":[{"title":"","map":"","cards":[{"type":"basic","q":"","a":"","explain":"","image":"","image_query":""}]}]}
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

  const parsedGroups: ParsedGroupInput[] = [];

  if (!Array.isArray(obj.groups) || obj.groups.length === 0) {
    errors.push('"groups" must be a non-empty array of group objects.');
  } else {
    obj.groups.forEach((gRaw, gIdx) => {
      if (typeof gRaw !== 'object' || gRaw === null || Array.isArray(gRaw)) {
        errors.push(`Group #${gIdx + 1} must be an object.`);
        return;
      }
      const g = gRaw as Record<string, unknown>;
      const titleValid = typeof g.title === 'string' && g.title.trim().length > 0;
      const gTitle = titleValid ? (g.title as string).trim() : `Group #${gIdx + 1}`;
      if (!titleValid) {
        errors.push(`Group #${gIdx + 1} is missing a non-empty "title" string.`);
      }

      if (g.map !== undefined && typeof g.map !== 'string') {
        errors.push(`Group "${gTitle}" has a non-string "map" field.`);
      }
      const mapStr = typeof g.map === 'string' ? g.map.trim() : '';

      const parsedCards: ParsedCardInput[] = [];
      if (!Array.isArray(g.cards) || g.cards.length === 0) {
        errors.push(`Group "${gTitle}" must have a non-empty "cards" array.`);
      } else {
        if (g.cards.length > 10) {
          errors.push(
            `Group "${gTitle}" has ${g.cards.length} cards (maximum 10 connected cards per group).`
          );
        }

        g.cards.forEach((cRaw, cIdx) => {
          if (typeof cRaw !== 'object' || cRaw === null || Array.isArray(cRaw)) {
            errors.push(`Group "${gTitle}" card #${cIdx + 1} must be an object.`);
            return;
          }
          const c = cRaw as Record<string, unknown>;

          let cardType: CardType = 'basic';
          if (c.type !== undefined) {
            if (typeof c.type === 'string' && VALID_TYPES.includes(c.type as CardType)) {
              cardType = c.type as CardType;
            } else {
              errors.push(
                `Group "${gTitle}" card #${cIdx + 1} has invalid "type" (${String(c.type)}). Allowed: basic, type, cloze, scenario.`
              );
            }
          }

          const qValid = typeof c.q === 'string' && c.q.trim().length > 0;
          if (!qValid) {
            errors.push(`Group "${gTitle}" card #${cIdx + 1} is missing a non-empty "q".`);
          }
          const qStr = qValid ? (c.q as string).trim() : '';

          let aStr = typeof c.a === 'string' ? c.a.trim() : '';
          if (!aStr && cardType === 'cloze' && qStr) {
            aStr = extractClozeAnswer(qStr);
          }
          if (!aStr) {
            errors.push(`Group "${gTitle}" card #${cIdx + 1} is missing a non-empty "a".`);
          }

          if (c.explain !== undefined && typeof c.explain !== 'string') {
            errors.push(`Group "${gTitle}" card #${cIdx + 1} "explain" must be a string.`);
          }
          if (c.image !== undefined && typeof c.image !== 'string') {
            errors.push(`Group "${gTitle}" card #${cIdx + 1} "image" must be a string.`);
          }
          if (c.image_query !== undefined && typeof c.image_query !== 'string') {
            errors.push(`Group "${gTitle}" card #${cIdx + 1} "image_query" must be a string.`);
          }

          if (qValid && aStr) {
            parsedCards.push({
              type: cardType,
              q: qStr,
              a: aStr,
              explain: typeof c.explain === 'string' ? c.explain.trim() : '',
              image: typeof c.image === 'string' ? c.image.trim() : '',
              image_query: typeof c.image_query === 'string' ? c.image_query.trim() : '',
            });
          }
        });
      }

      if (titleValid && parsedCards.length > 0) {
        parsedGroups.push({
          title: (g.title as string).trim(),
          map: mapStr,
          cards: parsedCards,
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
      groups: parsedGroups,
    },
  };
}
