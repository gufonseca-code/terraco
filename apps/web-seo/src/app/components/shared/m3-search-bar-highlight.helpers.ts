import { normalizeSearchText } from '../../core';

export interface HighlightSegments {
  readonly prefix: string;
  readonly match: string;
  readonly suffix: string;
}

export interface HighlightIndex {
  readonly chars: readonly string[];
  readonly normalized: string;
  readonly indexMap: readonly number[];
}

export function buildHighlightIndex(text: string): HighlightIndex {
  const chars = Array.from(text);
  let normalized = '';
  const indexMap: number[] = [];

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if (char === undefined) continue;
    const stripped = normalizeSearchText(char);
    for (const ch of stripped) {
      normalized += ch;
      indexMap.push(i);
    }
  }

  return { chars, normalized, indexMap };
}

export function buildPhraseHighlightIndex(text: string): HighlightIndex {
  const chars = Array.from(text);
  let normalized = '';
  const indexMap: number[] = [];

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if (char === undefined) continue;
    const stripped = char
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (const ch of stripped) {
      normalized += ch;
      indexMap.push(i);
    }
  }

  return { chars, normalized, indexMap };
}

export function splitHighlightFromIndex(
  text: string,
  index: HighlightIndex,
  normalizedQuery: string,
): HighlightSegments {
  if (!normalizedQuery) {
    return { prefix: text, match: '', suffix: '' };
  }

  const matchStart = index.normalized.indexOf(normalizedQuery);
  if (matchStart === -1) {
    return { prefix: text, match: '', suffix: '' };
  }

  const origStart = index.indexMap[matchStart];
  const origEndIndex = index.indexMap[matchStart + normalizedQuery.length - 1];
  if (origStart === undefined || origEndIndex === undefined) {
    return { prefix: text, match: '', suffix: '' };
  }
  const origEnd = origEndIndex + 1;

  return {
    prefix: index.chars.slice(0, origStart).join(''),
    match: index.chars.slice(origStart, origEnd).join(''),
    suffix: index.chars.slice(origEnd).join(''),
  };
}

export function splitHighlight(text: string, normalizedQuery: string): HighlightSegments {
  if (!normalizedQuery) {
    return { prefix: text, match: '', suffix: '' };
  }

  return splitHighlightFromIndex(text, buildHighlightIndex(text), normalizedQuery);
}
