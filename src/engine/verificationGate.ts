import { NEGATION_WORDS } from '../data/lexicons';
import { RejectedClaim } from '../types/brief';

export interface GateSpan {
  start: number;
  end: number;
  quote: string;
}

export type GateVerdict =
  | {
      ok: true;
      span: GateSpan;
      matchKind: 'exact_offset' | 'exact_search' | 'lossless_remap';
      hasLeadingNegation: boolean;
      negationWord: string | null;
    }
  | {
      ok: false;
      reason: RejectedClaim['rejectionReason'];
      detail: string;
    };

function isLowSurrogate(code: number): boolean {
  return code >= 0xdc00 && code <= 0xdfff;
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}

function safeSurrogateBounds(rawText: string, start: number, end: number): { start: number; end: number } {
  let s = Math.max(0, Math.min(start, rawText.length));
  let e = Math.max(s, Math.min(end, rawText.length));
  if (s > 0 && isLowSurrogate(rawText.charCodeAt(s)) && isHighSurrogate(rawText.charCodeAt(s - 1))) {
    s -= 1;
  }
  if (e < rawText.length && isLowSurrogate(rawText.charCodeAt(e)) && isHighSurrogate(rawText.charCodeAt(e - 1))) {
    e += 1;
  }
  return { start: s, end: e };
}

function normalizeTypographicChar(ch: string): string {
  switch (ch) {
    case '\u201C':
    case '\u201D':
      return '"';
    case '\u2018':
    case '\u2019':
      return "'";
    case '\u00A0':
      return ' ';
    default:
      return ch;
  }
}

function buildLosslessMap(input: string): { norm: string; indexMap: number[] } {
  const indexMap: number[] = [];
  let norm = '';
  let prevWasSpace = false;

  for (let i = 0; i < input.length; i++) {
    const ch = normalizeTypographicChar(input[i]);
    if (ch === '\r') continue;
    const isWs = ch === ' ' || ch === '\t' || ch === '\n';
    if (isWs) {
      if (!prevWasSpace && norm.length > 0) {
        norm += ' ';
        indexMap.push(i);
        prevWasSpace = true;
      }
      continue;
    }
    prevWasSpace = false;
    norm += ch;
    indexMap.push(i);
  }

  if (norm.endsWith(' ')) {
    norm = norm.slice(0, -1);
    indexMap.pop();
  }
  return { norm, indexMap };
}

function detectLeadingNegation(rawText: string, start: number, end: number): { has: boolean; word: string | null } {
  const quoteLower = rawText.slice(start, end).toLowerCase();
  const sentenceStart = Math.max(
    rawText.lastIndexOf('\n', start - 1),
    rawText.lastIndexOf('.', start - 1),
    rawText.lastIndexOf(';', start - 1),
  );
  const lookbackStart = sentenceStart === -1 ? Math.max(0, start - 36) : Math.max(sentenceStart + 1, start - 36);
  const prefix = rawText.slice(lookbackStart, start);
  const words = prefix
    .toLowerCase()
    .split(/[\s,()]+/)
    .filter(Boolean)
    .slice(-4);

  for (const w of words) {
    if (NEGATION_WORDS.has(w) && !quoteLower.includes(w)) {
      return { has: true, word: w };
    }
  }
  return { has: false, word: null };
}

function findBestExactIndex(
  rawText: string,
  quote: string,
  hintStart?: number | null,
  preferLatest = false,
): number {
  const matches: number[] = [];
  let pos = 0;
  while (pos <= rawText.length) {
    const idx = rawText.indexOf(quote, pos);
    if (idx === -1) break;
    matches.push(idx);
    pos = idx + 1;
  }
  if (matches.length === 0) return -1;
  if (typeof hintStart === 'number') {
    let best = matches[0];
    let bestDist = Math.abs(best - hintStart);
    for (const m of matches) {
      const d = Math.abs(m - hintStart);
      if (d < bestDist) {
        best = m;
        bestDist = d;
      }
    }
    return best;
  }
  return preferLatest ? matches[matches.length - 1] : matches[0];
}

export function verifyCandidateSpan(
  rawText: string,
  candidateQuote: string | null | undefined,
  hintStart?: number | null,
  hintEnd?: number | null,
  options?: { preferLatest?: boolean; requirePositivePolarity?: boolean },
): GateVerdict {
  if (!candidateQuote || candidateQuote.trim().length === 0) {
    return {
      ok: false,
      reason: 'ungrounded_assumption',
      detail: 'Candidate did not supply a verbatim quote from the client text.',
    };
  }

  const preferLatest = options?.preferLatest ?? false;

  // 1. Direct UTF-16 offset verification
  if (
    typeof hintStart === 'number' &&
    typeof hintEnd === 'number' &&
    hintStart >= 0 &&
    hintEnd <= rawText.length &&
    hintEnd > hintStart
  ) {
    const bounds = safeSurrogateBounds(rawText, hintStart, hintEnd);
    const sliced = rawText.slice(bounds.start, bounds.end);
    if (sliced === candidateQuote) {
      const neg = detectLeadingNegation(rawText, bounds.start, bounds.end);
      if (options?.requirePositivePolarity && neg.has) {
        return {
          ok: false,
          reason: 'missing_negation',
          detail: `Quote omitted preceding negation word "${neg.word}".`,
        };
      }
      return {
        ok: true,
        span: { start: bounds.start, end: bounds.end, quote: sliced },
        matchKind: 'exact_offset',
        hasLeadingNegation: neg.has,
        negationWord: neg.word,
      };
    }
  }

  // 2. Exact UTF-16 substring search (handles LLM offset drift without modifying text)
  const exactIdx = findBestExactIndex(rawText, candidateQuote, hintStart, preferLatest);
  if (exactIdx !== -1) {
    const bounds = safeSurrogateBounds(rawText, exactIdx, exactIdx + candidateQuote.length);
    const sliced = rawText.slice(bounds.start, bounds.end);
    const neg = detectLeadingNegation(rawText, bounds.start, bounds.end);
    if (options?.requirePositivePolarity && neg.has) {
      return {
        ok: false,
        reason: 'missing_negation',
        detail: `Quote omitted preceding negation word "${neg.word}".`,
      };
    }
    return {
      ok: true,
      span: { start: bounds.start, end: bounds.end, quote: sliced },
      matchKind: 'exact_search',
      hasLeadingNegation: neg.has,
      negationWord: neg.word,
    };
  }

  // 3. Lossless whitespace + smart-quote remap ONLY (zero Levenshtein typo-fixing)
  const rawMap = buildLosslessMap(rawText);
  const quoteMap = buildLosslessMap(candidateQuote);
  if (quoteMap.norm.length >= 2) {
    const mappedHits: number[] = [];
    let searchPos = 0;
    while (searchPos <= rawMap.norm.length) {
      const hit = rawMap.norm.indexOf(quoteMap.norm, searchPos);
      if (hit === -1) break;
      mappedHits.push(hit);
      searchPos = hit + 1;
    }

    if (mappedHits.length > 0) {
      const chosen = preferLatest ? mappedHits[mappedHits.length - 1] : mappedHits[0];
      const origStart = rawMap.indexMap[chosen];
      const origEndChar = rawMap.indexMap[chosen + quoteMap.norm.length - 1];
      const origEnd = origEndChar + (isHighSurrogate(rawText.charCodeAt(origEndChar)) ? 2 : 1);
      const bounds = safeSurrogateBounds(rawText, origStart, origEnd);
      const sliced = rawText.slice(bounds.start, bounds.end);
      const neg = detectLeadingNegation(rawText, bounds.start, bounds.end);
      if (options?.requirePositivePolarity && neg.has) {
        return {
          ok: false,
          reason: 'missing_negation',
          detail: `Remapped quote omitted preceding negation word "${neg.word}".`,
        };
      }
      return {
        ok: true,
        span: { start: bounds.start, end: bounds.end, quote: sliced },
        matchKind: 'lossless_remap',
        hasLeadingNegation: neg.has,
        negationWord: neg.word,
      };
    }
  }

  return {
    ok: false,
    reason: 'paraphrased_or_typo_altered',
    detail: `"${candidateQuote}" does not appear verbatim in the client request.`,
  };
}
