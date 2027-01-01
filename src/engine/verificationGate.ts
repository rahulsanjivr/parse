import { NEGATION_WORDS, TRAILING_NEGATION_RE } from '../data/lexicons';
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

const PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;

function buildLosslessMap(input: string): { norm: string; indexMap: number[] } {
  const indexMap: number[] = [];
  let norm = '';
  let prevWasSpace = false;

  for (let i = 0; i < input.length; ) {
    const cp = input.codePointAt(i);
    if (cp === undefined) break;
    const step = cp > 0xffff ? 2 : 1;
    const rawCh = input.slice(i, i + step);
    const ch = normalizeTypographicChar(rawCh);
    i += step;

    if (ch === '\r' || ch === '\u200D' || ch === '\uFE0E' || ch === '\uFE0F') continue;
    if (PICTOGRAPHIC_RE.test(ch)) continue;

    const isWs = ch === ' ' || ch === '\t' || ch === '\n';
    if (isWs) {
      if (!prevWasSpace && norm.length > 0) {
        norm += ' ';
        indexMap.push(i - step);
        prevWasSpace = true;
      }
      continue;
    }
    prevWasSpace = false;
    norm += ch;
    indexMap.push(i - step);
  }

  if (norm.endsWith(' ')) {
    norm = norm.slice(0, -1);
    indexMap.pop();
  }
  return { norm, indexMap };
}

function isFillerNegation(
  rawWordLower: string,
  activeClause: string,
  tokenEndOffsetInClause: number,
  mode: 'polarity' | 'exclusion',
): boolean {
  const after = activeClause.slice(tokenEndOffsetInClause);
  if (rawWordLower === 'no') {
    return /^\s+(?:worries|problem|problems|issue|issues|rush|hurry|big\s+deal|need\s+to\s+apologize)\b/i.test(
      after,
    );
  }
  if (rawWordLower === 'not') {
    if (/^\s+bad\b/i.test(after)) return true;
    if (mode === 'exclusion' && /^\s+sure\b/i.test(after)) return true;
  }
  return false;
}

export function findClauseNegationSpan(
  rawText: string,
  start: number,
  end: number,
  extraNegations?: string[],
): { start: number; end: number; word: string } | null {
  const quoteLower = rawText.slice(start, end).toLowerCase();
  const prefixBase = Math.max(0, start - 150);
  const prefix = rawText.slice(prefixBase, start);
  const leadBoundaryRe =
    /(?:[.!?;:\n]|,\s+(?:and|also|plus)\b|(?:\b(?:but|except|although|however|though|whereas|lekin|par|magar|kintu|aana|pakshe|kaani|aadre)\b))/gi;
  let lastBoundaryEnd = 0;
  let bm: RegExpExecArray | null;
  while ((bm = leadBoundaryRe.exec(prefix)) !== null) {
    lastBoundaryEnd = bm.index + bm[0].length;
  }

  const activeClause = prefix.slice(lastBoundaryEnd);
  const activeClauseStart = prefixBase + lastBoundaryEnd;
  const wordRe = /[^\s,()"]+/g;
  let wm: RegExpExecArray | null;
  let nearestNeg: { start: number; end: number; word: string } | null = null;
  while ((wm = wordRe.exec(activeClause)) !== null) {
    const rawWord = wm[0].replace(/^'+|'+$/g, '');
    const leadTrim = wm[0].length - wm[0].replace(/^'+/, '').length;
    const wLower = rawWord.toLowerCase();
    if (
      NEGATION_WORDS.has(wLower) &&
      !quoteLower.includes(wLower) &&
      !isFillerNegation(wLower, activeClause, wm.index + leadTrim + rawWord.length, 'exclusion')
    ) {
      let negStart = activeClauseStart + wm.index + leadTrim;
      if (wLower === 'not') {
        const beforeNot = rawText.slice(Math.max(activeClauseStart, negStart - 8), negStart);
        const aux = beforeNot.match(/\b(?:do|does|will)\s+$/i);
        if (aux) negStart -= aux[0].length;
      }
      nearestNeg = { start: negStart, end, word: rawWord };
    }
  }
  if (nearestNeg) return nearestNeg;

  const activeLower = activeClause.toLowerCase();
  const leadPhraseHit = TRAILING_NEGATION_RE.exec(activeLower);
  if (leadPhraseHit && !quoteLower.includes(leadPhraseHit[0].toLowerCase())) {
    return {
      start: activeClauseStart + leadPhraseHit.index,
      end,
      word: activeClause.slice(leadPhraseHit.index, leadPhraseHit.index + leadPhraseHit[0].length),
    };
  }

  if (extraNegations) {
    for (const neg of extraNegations) {
      const clean = neg.trim().toLowerCase();
      if (!clean || quoteLower.includes(clean)) continue;
      const re = new RegExp(`\\b${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      const nh = re.exec(activeClause);
      if (nh) return { start: activeClauseStart + nh.index, end, word: nh[0] };
    }
  }

  const suffix = rawText.slice(end, Math.min(rawText.length, end + 45));
  const trailBoundaryRe =
    /(?:[.!?;:,\n]|(?:\b(?:but|except|although|however|though|whereas|lekin|par|magar|kintu|aana|pakshe|kaani|aadre)\b))/i;
  const trailBound = trailBoundaryRe.exec(suffix);
  const trailClause = trailBound ? suffix.slice(0, trailBound.index) : suffix;
  const trailHit = TRAILING_NEGATION_RE.exec(trailClause);
  if (trailHit && !quoteLower.includes(trailHit[0].toLowerCase())) {
    return {
      start,
      end: end + trailHit.index + trailHit[0].length,
      word: trailHit[0],
    };
  }

  if (extraNegations) {
    for (const neg of extraNegations) {
      const clean = neg.trim().toLowerCase();
      if (!clean || quoteLower.includes(clean)) continue;
      const re = new RegExp(`\\b${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      const nh = re.exec(trailClause);
      if (nh) return { start, end: end + nh.index + nh[0].length, word: nh[0] };
    }
  }

  return null;
}

function detectLeadingNegation(
  rawText: string,
  start: number,
  end: number,
  extraNegations?: string[],
): { has: boolean; word: string | null } {
  const quoteLower = rawText.slice(start, end).toLowerCase();
  const prefix = rawText.slice(Math.max(0, start - 150), start);
  const boundaryRe =
    /(?:[.!?;:\n]|(?:\b(?:but|except|although|however|though|whereas|lekin|par|magar|kintu|aana|pakshe|kaani|aadre)\b))/gi;
  let lastBoundaryEnd = 0;
  let m: RegExpExecArray | null;
  while ((m = boundaryRe.exec(prefix)) !== null) {
    lastBoundaryEnd = m.index + m[0].length;
  }

  const activeClause = prefix.slice(lastBoundaryEnd);
  const activeLower = activeClause.toLowerCase();
  const wordRe = /[^\s,()"]+/g;
  let wm: RegExpExecArray | null;
  while ((wm = wordRe.exec(activeClause)) !== null) {
    const rawWord = wm[0].replace(/^'+|'+$/g, '');
    const leadTrim = wm[0].length - wm[0].replace(/^'+/, '').length;
    const wLower = rawWord.toLowerCase();
    if (
      NEGATION_WORDS.has(wLower) &&
      !quoteLower.includes(wLower) &&
      !isFillerNegation(wLower, activeClause, wm.index + leadTrim + rawWord.length, 'polarity')
    ) {
      return { has: true, word: wLower };
    }
  }
  const phraseHit = TRAILING_NEGATION_RE.exec(activeLower);
  if (phraseHit && !quoteLower.includes(phraseHit[0].toLowerCase())) {
    return { has: true, word: phraseHit[0] };
  }
  if (extraNegations) {
    for (const neg of extraNegations) {
      const clean = neg.trim().toLowerCase();
      if (!clean || quoteLower.includes(clean)) continue;
      if (new RegExp(`\\b${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(activeLower)) {
        return { has: true, word: neg };
      }
    }
  }
  return { has: false, word: null };
}

function detectTrailingNegation(
  rawText: string,
  start: number,
  end: number,
  extraNegations?: string[],
): { has: boolean; word: string | null } {
  const quoteLower = rawText.slice(start, end).toLowerCase();
  const suffix = rawText.slice(end, Math.min(rawText.length, end + 45));
  const boundaryRe =
    /(?:[.!?;:,\n]|(?:\b(?:but|except|although|however|though|whereas|lekin|par|magar|kintu|aana|pakshe|kaani|aadre)\b))/i;
  const bMatch = boundaryRe.exec(suffix);
  const activeClause = bMatch ? suffix.slice(0, bMatch.index) : suffix;
  const hit = TRAILING_NEGATION_RE.exec(activeClause);
  if (hit && !quoteLower.includes(hit[0].toLowerCase())) {
    return { has: true, word: hit[0] };
  }
  if (extraNegations) {
    const activeLower = activeClause.toLowerCase();
    for (const neg of extraNegations) {
      const clean = neg.trim().toLowerCase();
      if (!clean || quoteLower.includes(clean)) continue;
      if (new RegExp(`\\b${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(activeLower)) {
        return { has: true, word: neg };
      }
    }
  }
  return { has: false, word: null };
}

function detectClauseNegation(
  rawText: string,
  start: number,
  end: number,
  extraNegations?: string[],
): { has: boolean; word: string | null } {
  const lead = detectLeadingNegation(rawText, start, end, extraNegations);
  if (lead.has) return lead;
  return detectTrailingNegation(rawText, start, end, extraNegations);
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
  options?: { preferLatest?: boolean; requirePositivePolarity?: boolean; extraNegations?: string[] },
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
      const neg = detectClauseNegation(rawText, bounds.start, bounds.end, options?.extraNegations);
      if (options?.requirePositivePolarity && neg.has) {
        return {
          ok: false,
          reason: 'missing_negation',
          detail: `Quote omitted clause negation "${neg.word}".`,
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
    const neg = detectClauseNegation(rawText, bounds.start, bounds.end, options?.extraNegations);
    if (options?.requirePositivePolarity && neg.has) {
      return {
        ok: false,
        reason: 'missing_negation',
        detail: `Quote omitted clause negation "${neg.word}".`,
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
      const endCp = rawText.codePointAt(origEndChar);
      const origEnd = origEndChar + (endCp !== undefined && endCp > 0xffff ? 2 : 1);
      const bounds = safeSurrogateBounds(rawText, origStart, origEnd);
      const sliced = rawText.slice(bounds.start, bounds.end);
      const neg = detectClauseNegation(rawText, bounds.start, bounds.end, options?.extraNegations);
      if (options?.requirePositivePolarity && neg.has) {
        return {
          ok: false,
          reason: 'missing_negation',
          detail: `Remapped quote omitted clause negation "${neg.word}".`,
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
