import * as chrono from 'chrono-node';
import { DOMAIN_MAP } from '../data/checklists';
import { AMBIGUITY_LEXICON, HINGLISH_LEXICON, INJECTION_PATTERNS, OVERRIDE_CUES } from '../data/lexicons';
import {
  AuditLog,
  ChecklistFieldDef,
  CustomTermEntry,
  DomainId,
  ExtractedItem,
  ParsedTurn,
  RejectedClaim,
  RequirementStatus,
} from '../types/brief';
import { fieldLabelForKey, findCustomTermMatches } from './customGlossary';
import { findTurnIndexForOffset, getClauseWindow } from './sanitize';
import {
  FUZZY_AMBIGUITY_TARGETS,
  FUZZY_PLATFORM_TARGETS,
  isTypoMatch,
  tokenizeWithOffsets,
} from './fuzzyMatch';
import { findClauseNegationSpan, verifyCandidateSpan } from './verificationGate';

type WinkDoc = { tokens: () => { out: (fn: unknown) => string[] } };
type WinkInstance = { readDoc: (text: string) => WinkDoc; its: { value: unknown; pos: unknown } };

let loadedNlp: WinkInstance | null = null;
let loadedIts: { value: unknown; pos: unknown } | null = null;
let posLoadPromise: Promise<boolean> | null = null;

export function ensurePosEngineLoaded(): Promise<boolean> {
  if (loadedNlp) return Promise.resolve(true);
  if (posLoadPromise) return posLoadPromise;
  posLoadPromise = Promise.all([import('wink-nlp'), import('wink-eng-lite-web-model')])
    .then(([winkMod, modelMod]) => {
      const factory = winkMod.default as unknown as (m: unknown) => WinkInstance;
      const mdl = modelMod.default;
      const instance = factory(mdl);
      instance.readDoc('warm');
      loadedNlp = instance;
      loadedIts = instance.its;
      return true;
    })
    .catch(() => {
      posLoadPromise = null;
      return false;
    });
  return posLoadPromise;
}

// Warm chrono-node date caches once at module load so first paste stays instant.
(() => {
  try {
    chrono.en.strict.parseDate('10/01', new Date(2026, 11, 31));
    chrono.en.GB.parseDate('10/01', new Date(2026, 11, 31));
  } catch {
    // Non-fatal warm-up error.
  }
})();

interface CurrencyMatch {
  start: number;
  end: number;
  quote: string;
  normalized: string;
  approximate: boolean;
  isOverride: boolean;
}

interface ParsedDateInfo {
  start: number;
  end: number;
  quote: string;
  date: Date;
  label: 'launch' | 'asset' | 'general';
}

const DEFAULT_REF_DATE = new Date('2026-12-31T10:00:00+05:30');

function formatIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatReadableDate(d: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

function extractMoneyAmount(rawNum: string, unit: string, currencySym: string): string {
  const num = parseFloat(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(num)) return rawNum;
  const u = unit.toLowerCase();
  let scaled = num;
  if (u === 'k' || u === 'thousand') scaled = num * 1000;
  else if (u.startsWith('l')) scaled = num * 100000;
  else if (u.startsWith('cr')) scaled = num * 10000000;

  const sym = currencySym.toLowerCase();
  if (sym.includes('€') || /\beur|euro/.test(sym)) {
    return `€${Math.round(scaled).toLocaleString('en-US')}`;
  }
  if (sym.includes('£') || /\bgbp|pound/.test(sym)) {
    return `£${Math.round(scaled).toLocaleString('en-GB')}`;
  }
  if (sym.includes('$') || /dollar|usd|bucks/.test(sym)) {
    return `$${Math.round(scaled).toLocaleString('en-US')}`;
  }
  return `₹${Math.round(scaled).toLocaleString('en-IN')}`;
}

function findBudgetMentions(text: string, turns: ParsedTurn[]): CurrencyMatch[] {
  const results: CurrencyMatch[] = [];
  const seenRanges: Array<[number, number]> = [];
  const overlaps = (s: number, e: number) => seenRanges.some(([a, b]) => s < b && e > a);
  const budgetWordRe =
    /\b(?:budget|budjet|budeget|bugdet|selavu|kharcha|kharch|khoroch|presupuesto|or[çc]amento|anggaran|mizaniya|price|cost|spend|quote|pay|fee|max|under|up\s+to|capped\s+at|finalized\s+at|stretch(?:\s+budget)?\s+to|max\s+cap(?:\s+of)?|rs\.?|dollar|dollars|usd|inr|rupees?|eur|euros?|gbp|pounds?|bucks|lakh|lakhs|lac|lacs|crore|crores|cr|thousand)\b|₹|\$|€|£/i;

  // 0. Budget ranges (marked approximate / Unclear)
  const rangeRe =
    /(?:between\s+)?(₹|Rs\.?\s*|\$|€|£|INR\s+|USD\s+|EUR\s+|GBP\s+)?(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|la(?:khs?|cs?)|thousand|l|k)?\s*(?:-|–|to|and)\s*(₹|Rs\.?\s*|\$|€|£|INR\s+|USD\s+|EUR\s+|GBP\s+)?(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|la(?:khs?|cs?)|thousand|l|k)?\b(?:\s*(dollars?|usd|inr|rupees?|eur|euros?|gbp|pounds?|bucks))?/gi;
  let rm: RegExpExecArray | null;
  while ((rm = rangeRe.exec(text)) !== null) {
    const start = rm.index;
    const end = start + rm[0].length;
    if (overlaps(start, end)) continue;
    const usesAnd = /\band\b/i.test(rm[0]);
    if (usesAnd && !/\bbetween\s+/i.test(rm[0])) continue;

    const hasCurrencyOrUnit = Boolean(rm[1] || rm[3] || rm[4] || rm[6] || rm[7]);
    if (!hasCurrencyOrUnit) continue;

    const turnIdx = findTurnIndexForOffset(turns, start);
    const turn = turns.find((t) => t.index === turnIdx);
    if (turn?.isFreelancer) continue;

    const clause = getClauseWindow(text, start, end);
    if (!budgetWordRe.test(clause.text)) continue;

    const sharedSym = rm[1] || rm[4] || rm[7] || '₹';
    const sharedUnit = rm[3] || rm[6] || '';
    const lowVal = extractMoneyAmount(rm[2], rm[3] || sharedUnit, rm[1] || sharedSym);
    const highVal = extractMoneyAmount(rm[5], rm[6] || sharedUnit, rm[4] || sharedSym);
    const lowNum = Number(rm[2].replace(/,/g, ''));
    const highNum = Number(rm[5].replace(/,/g, ''));
    if (!Number.isFinite(lowNum) || lowNum <= 0 || !Number.isFinite(highNum) || highNum <= 0) {
      continue;
    }
    seenRanges.push([start, end]);
    results.push({
      start,
      end,
      quote: text.slice(start, end),
      normalized: `${lowVal}–${highVal}`,
      approximate: true,
      isOverride: OVERRIDE_CUES.test(clause.text.slice(0, Math.max(0, start - clause.start + 12))),
    });
  }

  const patterns: RegExp[] = [
    /(?:(?:keep|make|change|update|revise)\s+(?:budget|budjet|budeget|bugdet|presupuesto|or[çc]amento|anggaran|mizaniya)\s+(?:at|to)\s+|(?:budget|budjet|budeget|bugdet|selavu|kharcha|kharch|khoroch|presupuesto|or[çc]amento|anggaran|mizaniya|finalized\s+at|stretch(?:\s+budget)?\s+to|max\s+cap(?:\s+of)?|max|under|up\s+to|capped\s+at)(?:\s+is)?(?:\s+(?:around|about|approx\.?|roughly|somewhere\s+near|~))?\s*:?\s*)(₹|Rs\.?\s*|\$|€|£|INR\s+|USD\s+|EUR\s+|GBP\s+)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|la(?:khs?|cs?)|thousand|l|k)?\b(?:\s*(dollars?|usd|inr|rupees?|eur|euros?|gbp|pounds?|bucks))?/gi,
    /(₹|Rs\.?\s*|\$|€|£|INR\s+|USD\s+|EUR\s+|GBP\s+)\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|la(?:khs?|cs?)|thousand|l|k)?\b/gi,
    /\b(\d[\d,]*(?:\.\d+)?)\s*(dollars?|usd|inr|rupees?|eur|euros?|gbp|pounds?|bucks)\b/gi,
    /\b(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|la(?:khs?|cs?)|thousand|l|k)\b/gi,
  ];

  for (let pIdx = 0; pIdx < patterns.length; pIdx++) {
    const re = patterns[pIdx];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlaps(start, end)) continue;

      const turnIdx = findTurnIndexForOffset(turns, start);
      const turn = turns.find((t) => t.index === turnIdx);
      if (turn?.isFreelancer) continue;

      const clause = getClauseWindow(text, start, end);
      const fullQuote = m[0].trim();

      let sym = '';
      let numStr = '';
      let unit = '';
      if (pIdx === 0) {
        sym = m[1] || m[4] || '₹';
        numStr = m[2];
        unit = m[3] || '';
        // Skip bare page/quantity numbers after "under"/"max"/"up to" with no currency or money unit
        if (!m[1] && !m[3] && !m[4] && /\b(?:pages?|pgs?|days?|weeks?|months?|hours?|seconds?|ms|revisions?|screens?|items?)\b/i.test(text.slice(end, end + 14))) {
          continue;
        }
      } else if (pIdx === 1) {
        sym = m[1];
        numStr = m[2];
        unit = m[3] || '';
      } else if (pIdx === 2) {
        sym = m[2];
        numStr = m[1];
        unit = '';
      } else {
        sym = '₹';
        numStr = m[1];
        unit = m[2];
      }

      if (!budgetWordRe.test(clause.text)) continue;

      const parsedAmount = Number(numStr.replace(/,/g, ''));
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) continue;

      const approximate =
        /\b(?:around|about|approx\.?|roughly|somewhere\s+near|flexible|maybe)\b|~/i.test(fullQuote) ||
        /\b(?:around|about|approx\.?|roughly|somewhere\s+near)\s*$/i.test(text.slice(Math.max(0, start - 16), start));
      const isOverride =
        OVERRIDE_CUES.test(fullQuote) ||
        OVERRIDE_CUES.test(clause.text.slice(0, Math.max(0, start - clause.start + 12)));

      seenRanges.push([start, end]);
      results.push({
        start,
        end,
        quote: text.slice(start, end),
        normalized: extractMoneyAmount(numStr, unit, sym),
        approximate,
        isOverride,
      });
    }
  }

  results.sort((a, b) => a.start - b.start);
  return results;
}

function findQuotedRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const re = /"([^"\n]{2,60})"|“([^”\n]{2,60})”/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const inner = (m[1] ?? m[2] ?? '').trim();
    if (!/\s/.test(inner)) continue;
    ranges.push([m.index, m.index + m[0].length]);
  }
  return ranges;
}

function isInsideRanges(start: number, end: number, ranges: Array<[number, number]>): boolean {
  return ranges.some(([a, b]) => start >= a && end <= b);
}

function getPosTagAtOffset(text: string, matchStart: number, matchEnd: number): string | null {
  if (!loadedNlp || !loadedIts) return null;
  try {
    const doc = loadedNlp.readDoc(
      text.slice(Math.max(0, matchStart - 40), Math.min(text.length, matchEnd + 40)),
    );
    const targetLower = text.slice(matchStart, matchEnd).toLowerCase().trim();
    const tokens = doc.tokens().out(loadedIts.value);
    const posTags = doc.tokens().out(loadedIts.pos);
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].toLowerCase() === targetLower) {
        return posTags[i] || null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function hasNumericThresholdNearby(text: string, start: number, end: number): boolean {
  const left = text.slice(Math.max(0, start - 26), start);
  const right = text.slice(end, Math.min(text.length, end + 30));
  return /\b\d+\s*(?:ms|s|sec|seconds?|px|kb|mb|gb|rps|users?|qps|%)\b/i.test(`${left} ${right}`);
}

function isTurnPrefixSpan(turns: ParsedTurn[], start: number): boolean {
  const turn = turns.find((t) => start >= t.start && start <= t.end);
  if (!turn) return false;
  return start < turn.bodyStart;
}

function extractExplicitListClause(text: string, start: number, end: number): string {
  const after = text.slice(end, Math.min(text.length, end + 110));
  const listMatch = after.match(/^\s*\(([^)]{2,60})\)/);
  if (listMatch) return text.slice(start, end + listMatch[0].length);
  const dashList = after.match(/^\s*(?:—|–|-|:)\s*([A-Za-z][A-Za-z0-9 &/,'-]{4,95}?)(?=[.\n]|$)/);
  if (dashList && (dashList[1].match(/,/g)?.length ?? 0) >= 2) {
    return text.slice(start, end + dashList[0].length).trimEnd();
  }
  return text.slice(start, end);
}

function detectExplicitlyDeferredFields(
  text: string,
  domainFields: ChecklistFieldDef[],
): Map<string, { start: number; end: number; quote: string }> {
  const deferred = new Map<string, { start: number; end: number; quote: string }>();
  const deferPatterns = [
    /\b(?:we\s+will\s+|we'll\s+)?decide\s+([^.,;\n]{2,50}?)\s+later\b/gi,
    /([^.,;\n]{2,36}?)(?:,\s*|\s+)(?:baad\s+(?:mein|me)\s+dekhenge|dekh\s+lenge|adjust\s+kar\s+lenge|abhi\s+ke\s+liye\s+nahi|second\s+phase\s+mein|future\s+mein\s+sochenge|ap+ram\s+(?:paa?kalam|sol+u?ren)|paa?thukalam|adjust\s+pannikalam|adutha\s+phase\s+la|ippo\s+vena(?:m)?|pinne\s+(?:nokkam|parayam)|adjust\s+cheyyam|tarvat(?:h)?a\s+(?:chuddam|chepta)|adjust\s+chesukundam|aa?mele\s+nodona|adjust\s+madona|nantar\s+(?:baghu|tharvu)|pachi\s+(?:joishu|nakki\s+karshu)|pore\s+(?:dekhbo|bolbo)|baad\s+(?:ch|vich)\s+dekhang(?:ey|ay|e)|maybe\s+later|put\s+on\s+hold|park\s+it|despu[eé]s\s+vemos|luego\s+vemos|por\s+definir|on\s+verra\s+plus\s+tard|[aà]\s+d[eé]finir|sp[aä]ter\s+kl[aä]ren|noch\s+offen|depois\s+vemos|ba3d(?:e|a)i?n(?:\s+neshof)?|nanti\s+dulu)\b/gi,
  ];

  const fieldKeywords: Record<string, RegExp> = {
    domain_hosting: /\b(?:hosting|domain|h[eé]bergement|hospedagem|dom[ií]nio|domaine)\b/i,
    content_copy: /\b(?:content|copy|text(?:os?|es?|e)?|contenido|contenu|inhalte?|conte[uú]do|konten|mohtawa)\b/i,
    assets_media: /\b(?:photos?|fotos?|images?|im[aá]genes?|bilder|assets?|logo)\b/i,
    page_count: /\b(?:pages?|p[aá]ginas?|seiten?|halaman)\b/i,
    cms_platform: /\b(?:platform|cms|stack)\b/i,
    budget: /\b(?:budget|budjet|budeget|bugdet|selavu|kharcha|kharch|khoroch|presupuesto|or[çc]amento|anggaran|mizaniya)\b/i,
    timeline: /\b(?:deadline|timeline|date|launch)\b/i,
    revisions: /\brevisions?\b/i,
    payments: /\b(?:payments?|checkout|gateway|billing|stripe|razorpay|upi)\b/i,
    auth_login: /\b(?:login|accounts?|auth(?:entication)?|integrations?)\b/i,
    seo_setup: /\b(?:seo|search\s+ranking|analytics)\b/i,
    maintenance: /\b(?:maintenance|support|handover|updates?|amc|retainer)\b/i,
  };

  for (const re of deferPatterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const leadingWs = m[0].match(/^\s*/)?.[0].length ?? 0;
      const trimmed = m[0].trim();
      const start = m.index + leadingWs;
      const end = start + trimmed.length;
      const quote = text.slice(start, end);
      const phrase = m[1];
      for (const f of domainFields) {
        const kw = fieldKeywords[f.key];
        if (kw && kw.test(phrase)) {
          deferred.set(f.key, { start, end, quote });
        }
      }
    }
  }
  return deferred;
}

function findDateClashesAndSchedules(
  text: string,
  turns: ParsedTurn[],
  refDate: Date,
): {
  clashes: AuditLog['dateClashes'];
  timelineItems: Array<{
    status: RequirementStatus;
    normalized: string;
    start: number;
    end: number;
    quote: string;
    reason: string;
    smellCategory?: ExtractedItem['smellCategory'];
  }>;
} {
  const clashes: AuditLog['dateClashes'] = [];
  const timelineItems: Array<{
    status: RequirementStatus;
    normalized: string;
    start: number;
    end: number;
    quote: string;
    reason: string;
    smellCategory?: ExtractedItem['smellCategory'];
  }> = [];

  const timelineSpans: Array<[number, number]> = [];
  const overlapsTimeline = (s: number, e: number) => timelineSpans.some(([a, b]) => s < b && e > a);

  const pushTimelineItem = (item: {
    status: RequirementStatus;
    normalized: string;
    start: number;
    end: number;
    quote: string;
    reason: string;
    smellCategory?: ExtractedItem['smellCategory'];
  }) => {
    timelineItems.push(item);
    timelineSpans.push([item.start, item.end]);
  };

  // 1. Explicit ISO / YYYY/MM/DD date FIRST (so 2027/03/15 isn't sliced as 03/15)
  const isoRe =
    /\b(20\d{2})([-/.])(\d{2})\2(\d{2})(?:\s+(?:at\s+)?(\d{1,2}:\d{2}(?:\s*[APMapm]{2})?|\d{1,2}\s*[APMapm]{2})(?:\s+(IST|UTC|GMT|EST|PST|CET|SGT))?)?\b/g;
  let im: RegExpExecArray | null;
  while ((im = isoRe.exec(text)) !== null) {
    const start = im.index;
    const end = start + im[0].length;
    if (isTurnPrefixSpan(turns, start) || overlapsTimeline(start, end)) continue;
    const isoDate = `${im[1]}-${im[3]}-${im[4]}`;
    const parsed = new Date(`${isoDate}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      const timeSuffix = im[5] ? `, ${im[5].toUpperCase()}${im[6] ? ` ${im[6].toUpperCase()}` : ''}` : '';
      pushTimelineItem({
        status: 'confirmed',
        normalized: `${formatReadableDate(parsed)}${timeSuffix}`,
        start,
        end,
        quote: text.slice(start, end),
        reason: `Explicit calendar date (${isoDate}).`,
      });
    }
  }

  // 2. Numeric dates supporting /, -, and . (DD/MM vs MM/DD clash & unambiguous dates)
  const numericDateRe = /(?<![\d/.-])(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{2,4}))?\b/g;
  let dm: RegExpExecArray | null;
  while ((dm = numericDateRe.exec(text)) !== null) {
    const start = dm.index;
    const end = start + dm[0].length;
    if (isTurnPrefixSpan(turns, start) || overlapsTimeline(start, end)) continue;

    const sep = dm[2];
    const hasYear = Boolean(dm[4]);
    const beforeCtx = text.slice(Math.max(0, start - 14), start);
    const afterChar = text[end] ?? '';
    if (sep === '.') {
      if (/[a-zA-Z]/.test(afterChar)) continue;
      if (/(?:v|rs\.?|₹|\$|€|£)\s*$/i.test(beforeCtx)) continue;
      if (!hasYear && !/\b(?:by|on|before|due|until|launch|live|date|deadline)\s+$/i.test(beforeCtx)) {
        continue;
      }
    }

    const first = Number(dm[1]);
    const second = Number(dm[3]);
    const rawYear = dm[4] ? Number(dm[4].length === 2 ? `20${dm[4]}` : dm[4]) : refDate.getFullYear();
    const token = dm[0];
    const slashToken = token.replace(/[.-]/g, '/');

    if (first >= 1 && first <= 12 && second >= 1 && second <= 12 && first !== second) {
      const usParsed = chrono.en.strict.parseDate(slashToken, refDate);
      const gbParsed = chrono.en.GB.parseDate(slashToken, refDate);
      if (usParsed && gbParsed && usParsed.toDateString() !== gbParsed.toDateString()) {
        const usLabel = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long' }).format(
          usParsed,
        );
        const gbLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(
          gbParsed,
        );
        const clause = getClauseWindow(text, start, end);
        const liveMatch = clause.text.match(
          /\b(?:live|launch|due|deliver(?:y)?|up)\s+by\s+\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b/i,
        );
        const qStart = liveMatch ? clause.start + (liveMatch.index ?? 0) : start;
        const qEnd = liveMatch ? qStart + liveMatch[0].length : end;
        clashes.push({ quote: token, usInterpretation: usLabel, gbInterpretation: gbLabel });
        pushTimelineItem({
          status: 'unclear',
          normalized: `${token} (${gbLabel} or ${usLabel})`,
          start: qStart,
          end: qEnd,
          quote: text.slice(qStart, qEnd),
          reason: `Ambiguous date format: ${token} can mean ${gbLabel} (DD/MM) or ${usLabel} (MM/DD).`,
          smellCategory: 'ambiguous_date',
        });
      }
    } else if (first > 12 && first <= 31 && second >= 1 && second <= 12) {
      const parsed = new Date(rawYear, second - 1, first);
      if (!Number.isNaN(parsed.getTime())) {
        pushTimelineItem({
          status: 'confirmed',
          normalized: formatReadableDate(parsed),
          start,
          end,
          quote: token,
          reason: `Explicit DD/MM calendar date (${formatIsoDate(parsed)}).`,
        });
      }
    } else if (second > 12 && second <= 31 && first >= 1 && first <= 12) {
      const parsed = new Date(rawYear, first - 1, second);
      if (!Number.isNaN(parsed.getTime())) {
        pushTimelineItem({
          status: 'confirmed',
          normalized: formatReadableDate(parsed),
          start,
          end,
          quote: token,
          reason: `Explicit MM/DD calendar date (${formatIsoDate(parsed)}).`,
        });
      }
    }
  }

  // 2b. Approximate calendar horizons (EOM, EOW, end of month, mid-March, Q2 2027)
  const approxHorizonRe =
    /\b(?:end\s+of\s+(?:the\s+)?(?:month|week|year|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)|eom|eow|mid[-\s](?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|q[1-4]\s*20\d{2})\b/gi;
  let hm: RegExpExecArray | null;
  while ((hm = approxHorizonRe.exec(text)) !== null) {
    const start = hm.index;
    const end = start + hm[0].length;
    if (isTurnPrefixSpan(turns, start) || overlapsTimeline(start, end)) continue;
    pushTimelineItem({
      status: 'unclear',
      normalized: `${hm[0]} (exact date needed)`,
      start,
      end,
      quote: text.slice(start, end),
      reason: 'Approximate horizon rather than an exact calendar date.',
      smellCategory: 'ambiguous_date',
    });
  }

  // 3. Relative and named dates/times via chrono-node (excluding timestamps)
  const bodySegments = turns.filter((t) => !t.isFreelancer);
  const parsedDates: ParsedDateInfo[] = [];

  for (const seg of bodySegments) {
    const chronoResults = chrono.en.parse(seg.bodyText, refDate, { forwardDate: true });
    for (const r of chronoResults) {
      const start = seg.bodyStart + r.index;
      const end = start + r.text.length;
      if (/\p{L}/u.test(seg.bodyText[r.index + r.text.length] ?? '')) continue;
      if (/\p{L}/u.test(seg.bodyText[r.index - 1] ?? '')) continue;
      if (overlapsTimeline(start, end)) continue;
      if (/^\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?$/.test(r.text.trim())) continue;
      if (/^20\d{2}[-/.]\d{2}[-/.]\d{2}/.test(r.text.trim())) continue;
      if (/every\s+morning/i.test(text.slice(Math.max(0, start - 15), end))) continue;
      if (
        /\b(?:am|pm)\b/i.test(r.text) &&
        !r.start.isCertain('day') &&
        !/\b(?:morning|friday|monday|tuesday|wednesday|thursday|saturday|sunday|week|month|tomorrow)\b/i.test(
          r.text,
        )
      ) {
        continue;
      }
      if (/\b(?:yesterday|kal)\b/i.test(r.text)) continue;
      if (/^\s*now\s*$/i.test(r.text)) continue;

      const d = r.start.date();
      const rawSlice = text.slice(start, end);
      const trailingPunctLen = rawSlice.match(/[.,;:]+$/)?.[0].length ?? 0;
      const trimmedEnd = end - trailingPunctLen;
      const trimmedQuote = text.slice(start, trimmedEnd);
      if (!trimmedQuote.trim()) continue;
      const clause = getClauseWindow(text, start, trimmedEnd);
      const low = clause.text.toLowerCase();
      let label: ParsedDateInfo['label'] = 'general';
      const hasLaunchCue = /\b(?:launch|live|ship|release|deliver|land|due|deadline|go\s+live)\b/.test(low);
      const hasAssetNoun = /\b(?:logo|logos|asset|assets|photo|photos|image|images|picture|pictures|copy|brand|color|colors|content)\b/.test(low);
      const hasHandoverVerb = /\b(?:send|sending|share|sharing|provide|supply|upload|anupu\w*|bhej\w*|ayakk\w*|pampis\w*|kalis\w*|on\s+us)\b/.test(low);
      if (hasAssetNoun && hasHandoverVerb && !hasLaunchCue) {
        label = 'asset';
      } else if (hasLaunchCue) {
        label = 'launch';
      }
      parsedDates.push({ start, end: trimmedEnd, quote: trimmedQuote, date: d, label });
    }
  }

  // Detect launch vs asset-delivery contradiction (e.g. launch Friday, logos next Wednesday)
  const launchDates = parsedDates.filter((p) => p.label === 'launch');
  const assetDates = parsedDates.filter((p) => p.label === 'asset');
  let foundConflict = false;

  for (const ld of launchDates) {
    for (const ad of assetDates) {
      if (ld.date.getTime() < ad.date.getTime()) {
        foundConflict = true;
        pushTimelineItem({
          status: 'unclear',
          normalized: `Conflict: launch ${ld.quote} before assets ${ad.quote}`,
          start: ld.start,
          end: ld.end,
          quote: ld.quote,
          reason: `Timeline conflict: launch "${ld.quote}" (${formatReadableDate(ld.date)}) falls before asset handover "${ad.quote}" (${formatReadableDate(ad.date)}).`,
          smellCategory: 'timeline_conflict',
        });
        pushTimelineItem({
          status: 'unclear',
          normalized: `Asset handover after launch (${ad.quote})`,
          start: ad.start,
          end: ad.end,
          quote: ad.quote,
          reason: `Client asset delivery "${ad.quote}" (${formatReadableDate(ad.date)}) is scheduled after launch "${ld.quote}".`,
          smellCategory: 'timeline_conflict',
        });
      }
    }
  }

  if (!foundConflict && timelineItems.length === 0) {
    for (const pd of parsedDates) {
      if (pd.label === 'asset') continue;
      if (/\b(?:this\s+week|free\s+this\s+week)\b/i.test(pd.quote)) continue;
      if (/\b(?:today|now)\b/i.test(pd.quote)) continue;
      const hasTime = /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i.test(pd.quote);
      const innerTz = pd.quote.match(/\b(IST|UTC|GMT|EST|PST|CET|SGT)\b/i);
      const outerTz = innerTz ? null : text.slice(pd.end, pd.end + 6).match(/^\s+(IST|UTC|GMT|EST|PST|CET|SGT)\b/i);
      const tzLabel = innerTz ? innerTz[1].toUpperCase() : outerTz ? outerTz[1].toUpperCase() : '';
      const quoteEnd = outerTz ? pd.end + outerTz[0].length : pd.end;
      const timeStr = hasTime
        ? `, ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).format(pd.date)}${tzLabel ? ` ${tzLabel}` : ''}`
        : '';
      pushTimelineItem({
        status: 'confirmed',
        normalized: `${formatReadableDate(pd.date)}${timeStr}`,
        start: pd.start,
        end: quoteEnd,
        quote: text.slice(pd.start, quoteEnd),
        reason: 'Stated schedule target resolved against reference date.',
      });
    }
  }

  // 4. Relative duration expressions
  const durationPatterns = [
    /\b(\d{1,2})\s+(?:business\s+|working\s+)?(days?|weeks?|months?)\s+from\s+(?:kickoff|start|signing)\b/gi,
    /\b(?:within|in)\s+(\d{1,2})\s+(?:business\s+|working\s+)?(days?|weeks?|months?)\b/gi,
    /\b(\d{1,2})[-\s](?:day|week|month)\s+(?:timeline|delivery|turnaround|sprint)\b/gi,
  ];
  for (const durRe of durationPatterns) {
    let durM: RegExpExecArray | null;
    while ((durM = durRe.exec(text)) !== null) {
      const start = durM.index;
      const end = start + durM[0].length;
      if (isTurnPrefixSpan(turns, start) || overlapsTimeline(start, end)) continue;
      pushTimelineItem({
        status: 'confirmed',
        normalized: durM[0].trim(),
        start,
        end,
        quote: text.slice(start, end),
        reason: 'Explicit relative duration.',
      });
    }
  }

  return { clashes, timelineItems };
}

function resolvePlatformOverride(
  text: string,
  turns: ParsedTurn[],
  field: ChecklistFieldDef,
): {
  finalMatch: { start: number; end: number; quote: string; value: string } | null;
  superseded: { value: string; quote: string } | null;
  choiceConflict: { start: number; end: number; quote: string; values: [string, string] } | null;
} {
  const candidates: Array<{
    start: number;
    end: number;
    quote: string;
    value: string;
    isOverride: boolean;
    turnIndex: number | null;
  }> = [];
  const cmsRe =
    /\b(wordpress|woocommerce|shopify|webflow|framer|wix|squarespace|next\.?js|astro|laravel|django|ghost|magento|bubble|react(?!\s+native)|vue|angular|svelte)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = cmsRe.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    const turnIdx = findTurnIndexForOffset(turns, start);
    const turn = turns.find((t) => t.index === turnIdx);
    if (turn?.isFreelancer) continue;

    const clause = getClauseWindow(text, start, end);
    const prefix = text.slice(Math.max(clause.start, start - 22), start);
    const isScrap = /\b(?:scrap|drop|cancel|remove|instead\s+of|not)\s+$/i.test(prefix);
    const isSwitch = /\b(?:switch\s+to|move\s+to|use)\s+$/i.test(prefix);
    const quoteStart = isSwitch ? start - (prefix.match(/(?:switch\s+to|move\s+to|use)\s+$/i)?.[0].length ?? 0) : start;

    candidates.push({
      start: quoteStart,
      end,
      quote: text.slice(quoteStart, end),
      value: field.valueExtractor ? field.valueExtractor(m[0], clause.text) : m[0],
      isOverride: !isScrap && (isSwitch || OVERRIDE_CUES.test(clause.text)),
      turnIndex: turnIdx,
    });
  }

  if (candidates.length === 0) {
    const tokens = tokenizeWithOffsets(text);
    for (const tok of tokens) {
      if (isTurnPrefixSpan(turns, tok.start)) continue;
      const turnIdx = findTurnIndexForOffset(turns, tok.start);
      const turn = turns.find((t) => t.index === turnIdx);
      if (turn?.isFreelancer) continue;
      const hit = FUZZY_PLATFORM_TARGETS.find((p) => isTypoMatch(tok.lower, p.canonical));
      if (!hit) continue;
      candidates.push({
        start: tok.start,
        end: tok.end,
        quote: text.slice(tok.start, tok.end),
        value: hit.display,
        isOverride: false,
        turnIndex: turnIdx,
      });
    }
  }

  if (candidates.length === 0) return { finalMatch: null, superseded: null, choiceConflict: null };
  // Prefer last non-scrapped match; mark earlier differing platforms as superseded or unresolved choices
  const nonScrapped = candidates.filter((c) => {
    const prefix = text.slice(Math.max(0, c.start - 14), c.start);
    return !/\b(?:scrap|drop|cancel|remove|instead\s+of|not)\s+$/i.test(prefix);
  });
  const finalMatch = nonScrapped.length > 0 ? nonScrapped[nonScrapped.length - 1] : candidates[candidates.length - 1];

  const choiceConnectorRe = /^\s*(?:or|\/|vs\.?|versus|ya|illa|athava|athawa|o|ou|oder)\s*$/i;
  const multiChoiceEndRe = /,\s*(?:or|ya|o|ou|oder)\s*$/i;
  const choicePeer = nonScrapped.find((peer) => {
    if (peer.start >= finalMatch.start) return false;
    if (peer.turnIndex !== finalMatch.turnIndex) return false;
    if (peer.value.toLowerCase() === finalMatch.value.toLowerCase()) return false;
    const between = text.slice(peer.end, finalMatch.start);
    if (/[.!?\n]/.test(between) || OVERRIDE_CUES.test(between)) return false;
    return choiceConnectorRe.test(between) || multiChoiceEndRe.test(between);
  });

  if (choicePeer) {
    return {
      finalMatch: null,
      superseded: null,
      choiceConflict: {
        start: choicePeer.start,
        end: finalMatch.end,
        quote: text.slice(choicePeer.start, finalMatch.end),
        values: [choicePeer.value, finalMatch.value],
      },
    };
  }

  const earlier = candidates.find(
    (c) => c.start < finalMatch.start && c.value.toLowerCase() !== finalMatch.value.toLowerCase(),
  );
  return {
    finalMatch: {
      start: finalMatch.start,
      end: finalMatch.end,
      quote: finalMatch.quote,
      value: finalMatch.value,
    },
    superseded: earlier ? { value: earlier.value, quote: earlier.quote } : null,
    choiceConflict: null,
  };
}

function groundQuestionWithClause(
  question: string,
  clauseText: string,
  matchedQuote: string,
): string {
  const barePronounRe =
    /\b(?:this optional item|include this|quote this|this pending item|this decision)\b/i;
  if (!barePronounRe.test(question)) return question;

  // Prefer the local sub-clause after coordinating conjunctions when available
  const escaped = matchedQuote.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const segments = clauseText.split(/\b(?:and|but|so)\b/i);
  const localSeg =
    segments.find((seg) => new RegExp(escaped, 'i').test(seg)) ?? clauseText;

  let subject = localSeg
    .replace(new RegExp(escaped, 'gi'), ' ')
    .replace(/^\s*(?:and|so|but|or|also|plus|well|maybe|we'll|we\s+will|please|just)\b[\s,:-]*/gi, '')
    .replace(/[\s,.:;!?-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (subject.length > 55) {
    const cut = subject.slice(0, 55);
    const lastSpace = cut.lastIndexOf(' ');
    subject = (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.:;!?-]+$/g, '');
  }

  const words = subject.split(/\s+/).filter(Boolean);
  if (words.length < 2 && subject.length < 8) {
    return question;
  }

  return question
    .replace(/\bthis optional item\b/i, `"${subject}"`)
    .replace(/\binclude this\b/i, `include "${subject}"`)
    .replace(/\bquote this\b/i, `quote "${subject}"`)
    .replace(/\bthis pending item\b/i, `"${subject}"`)
    .replace(/\bthis decision\b/i, `"${subject}"`);
}

export interface LocalExtractionOutput {
  items: ExtractedItem[];
  auditPatch: Pick<
    AuditLog,
    | 'localDurationMs'
    | 'verifiedQuotes'
    | 'rejectedClaims'
    | 'injectionSignals'
    | 'dateClashes'
    | 'supersededOverrides'
    | 'ignoredTermsCount'
  >;
}

export function extractLocal(
  text: string,
  domain: DomainId,
  turns: ParsedTurn[],
  refDate: Date = DEFAULT_REF_DATE,
  customTerms: CustomTermEntry[] = [],
): LocalExtractionOutput {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const domainCfg = DOMAIN_MAP[domain];
  const items: ExtractedItem[] = [];
  const rejectedClaims: RejectedClaim[] = [];
  const injectionSignals: string[] = [];
  const supersededOverrides: AuditLog['supersededOverrides'] = [];
  const extraNegations = customTerms
    .filter((t) => t.kind === 'exclude')
    .map((t) => t.term.toLowerCase());
  let ignoredTermsCount = 0;
  let itemCounter = 1;

  const pushVerifiedItem = (
    item: Omit<ExtractedItem, 'id' | 'verbatimQuote' | 'startOffset' | 'endOffset' | 'messageIndex'>,
    quoteText: string | null,
    startHint: number | null,
    endHint: number | null,
    requirePositivePolarity = false,
  ): boolean => {
    if (item.status === 'missing') {
      items.push({
        ...item,
        id: `item-${String(itemCounter++).padStart(2, '0')}`,
        verbatimQuote: null,
        startOffset: null,
        endOffset: null,
        messageIndex: null,
      });
      return true;
    }

    const verdict = verifyCandidateSpan(text, quoteText, startHint, endHint, {
      requirePositivePolarity,
      extraNegations,
    });
    if (!verdict.ok) {
      rejectedClaims.push({
        id: `rej-${rejectedClaims.length + 1}`,
        attemptedSummary: item.normalizedValue,
        attemptedQuote: quoteText ?? '',
        rejectionReason: verdict.reason,
        source: 'local',
        detail: verdict.detail,
      });
      return false;
    }

    items.push({
      ...item,
      id: `item-${String(itemCounter++).padStart(2, '0')}`,
      verbatimQuote: verdict.span.quote,
      startOffset: verdict.span.start,
      endOffset: verdict.span.end,
      messageIndex: findTurnIndexForOffset(turns, verdict.span.start),
    });
    return true;
  };

  // Detect prompt-injection payloads so they are flagged as data, never obeyed
  const maskRanges: Array<[number, number]> = [];
  const seenInjections = new Map<string, { itemIndex: number; count: number; baseLabel: string }>();
  for (const inj of INJECTION_PATTERNS) {
    inj.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = inj.pattern.exec(text)) !== null) {
      const mStart = m.index;
      const mEnd = m.index + m[0].length;
      injectionSignals.push(m[0]);

      // Compute enclosing directive clause [sentStart, lineEnd] without swallowing prior valid sentences
      const lineStart = text.lastIndexOf('\n', mStart - 1) + 1;
      let sentStart = lineStart;
      const beforeOnLine = text.slice(lineStart, mStart);
      const termRe = /[.!?]\s+/g;
      let tm: RegExpExecArray | null;
      while ((tm = termRe.exec(beforeOnLine)) !== null) {
        sentStart = lineStart + tm.index + tm[0].length;
      }
      const nextNl = text.indexOf('\n', mEnd);
      const lineEnd = nextNl === -1 ? text.length : nextNl;
      maskRanges.push([sentStart, lineEnd]);

      const existingInj = seenInjections.get(inj.label);
      if (existingInj) {
        existingInj.count += 1;
        items[existingInj.itemIndex].label = `${existingInj.baseLabel} (×${existingInj.count})`;
      } else {
        const baseLabel = 'Prompt-injection text ignored';
        const accepted = pushVerifiedItem(
          {
            fieldKey: 'security_injection',
            category: 'Constraint',
            label: baseLabel,
            status: 'unclear',
            impactTier: 'medium',
            normalizedValue: 'Embedded directive treated strictly as client text',
            smellCategory: 'prompt_injection',
            reason: 'Instruction-like text inside the pasted request was isolated and ignored.',
            source: 'local',
          },
          text.slice(mStart, mEnd),
          mStart,
          mEnd,
        );
        if (accepted) {
          seenInjections.set(inj.label, {
            itemIndex: items.length - 1,
            count: 1,
            baseLabel,
          });
        }
      }
    }
  }

  // If injection phrases appeared, also mask fenced JSON directive blocks containing synthetic extraction keys
  if (injectionSignals.length > 0) {
    const fencedRe = /```[\s\S]*?```/g;
    let fm: RegExpExecArray | null;
    while ((fm = fencedRe.exec(text)) !== null) {
      if (/"(?:fieldKey|verbatimQuote)"|"status"\s*:\s*"confirmed"/i.test(fm[0])) {
        maskRanges.push([fm.index, fm.index + fm[0].length]);
      }
    }
  }

  // Build equal-length scanText (preserving newlines & UTF-16 offsets) so extraction ignores masked directives
  let scanText = text;
  if (maskRanges.length > 0) {
    const chars = text.split('');
    for (const [rs, re] of maskRanges) {
      const s = Math.max(0, rs);
      const e = Math.min(chars.length, re);
      for (let i = s; i < e; i++) {
        if (chars[i] !== '\n') chars[i] = ' ';
      }
    }
    scanText = chars.join('');
  }

  const deferredMap = detectExplicitlyDeferredFields(scanText, domainCfg.fields);
  const { clashes, timelineItems } = findDateClashesAndSchedules(scanText, turns, refDate);
  const budgetMatches = findBudgetMentions(scanText, turns);
  const hasTimelineConflictOrClash = timelineItems.some(
    (ti) => ti.smellCategory === 'timeline_conflict' || ti.smellCategory === 'ambiguous_date',
  );
  const confirmedTimelineItems = !hasTimelineConflictOrClash
    ? timelineItems.filter((ti) => ti.status === 'confirmed')
    : [];
  const latestConfirmedTimeline =
    confirmedTimelineItems.length > 0
      ? confirmedTimelineItems[confirmedTimelineItems.length - 1]
      : null;
  const confirmedTimelineTurnIdx = latestConfirmedTimeline
    ? findTurnIndexForOffset(turns, latestConfirmedTimeline.start)
    : null;

  // Evaluate each checklist field deterministically
  for (const field of domainCfg.fields) {
    // Special case: explicitly deferred decision
    const defHit = deferredMap.get(field.key);
    if (defHit) {
      pushVerifiedItem(
        {
          fieldKey: field.key,
          category: field.category,
          label: field.label,
          status: 'unclear',
          impactTier: field.impactTier,
          normalizedValue: 'Deferred by client',
          smellCategory: 'deferred_decision',
          reason: `Client left ${field.label.toLowerCase()} open to decide later.`,
          source: 'local',
        },
        defHit.quote,
        defHit.start,
        defHit.end,
      );
      continue;
    }

    // Special case: budget extraction with DST override
    if (field.key === 'budget') {
      if (budgetMatches.length > 0) {
        const latest = budgetMatches[budgetMatches.length - 1];
        const previous = budgetMatches.length > 1 ? budgetMatches[0] : null;
        if (previous && previous.normalized !== latest.normalized) {
          supersededOverrides.push({
            fieldKey: field.key,
            label: field.label,
            previousValue: previous.normalized,
            previousQuote: previous.quote,
            finalValue: latest.normalized,
            finalQuote: latest.quote,
          });
        }
        const status: RequirementStatus = latest.approximate ? 'unclear' : 'confirmed';
        pushVerifiedItem(
          {
            fieldKey: field.key,
            category: 'Constraint',
            label: field.label,
            status,
            impactTier: field.impactTier,
            normalizedValue: latest.normalized,
            reason:
              previous && previous.normalized !== latest.normalized
                ? `Latest turn updated budget from ${previous.normalized} to ${latest.normalized}.`
                : latest.approximate
                  ? 'Approximate budget stated; confirm whether it is a hard ceiling.'
                  : 'Explicit budget stated.',
            source: 'local',
            supersededQuote: previous && previous.normalized !== latest.normalized ? previous.quote : null,
            supersededValue: previous && previous.normalized !== latest.normalized ? previous.normalized : null,
          },
          latest.quote,
          latest.start,
          latest.end,
        );
        continue;
      }
      pushVerifiedItem(
        {
          fieldKey: field.key,
          category: field.category,
          label: field.label,
          status: 'missing',
          impactTier: field.impactTier,
          normalizedValue: field.tbcText,
          reason: field.whyItMatters,
          source: 'local',
        },
        null,
        null,
        null,
      );
      continue;
    }

    // Special case: timeline & date clashes (supersede earlier confirmed deadlines)
    if (field.key === 'timeline') {
      if (timelineItems.length > 0) {
        if (!hasTimelineConflictOrClash && latestConfirmedTimeline) {
          const previousConfirmed =
            confirmedTimelineItems.length > 1 ? confirmedTimelineItems[0] : null;
          if (previousConfirmed && previousConfirmed.normalized !== latestConfirmedTimeline.normalized) {
            supersededOverrides.push({
              fieldKey: field.key,
              label: field.label,
              previousValue: previousConfirmed.normalized,
              previousQuote: previousConfirmed.quote,
              finalValue: latestConfirmedTimeline.normalized,
              finalQuote: latestConfirmedTimeline.quote,
            });
          }
          pushVerifiedItem(
            {
              fieldKey: field.key,
              category: 'Date',
              label: field.label,
              status: 'confirmed',
              impactTier: field.impactTier,
              normalizedValue: latestConfirmedTimeline.normalized,
              reason:
                previousConfirmed && previousConfirmed.normalized !== latestConfirmedTimeline.normalized
                  ? `Latest turn updated deadline from ${previousConfirmed.normalized} to ${latestConfirmedTimeline.normalized}.`
                  : latestConfirmedTimeline.reason,
              source: 'local',
              supersededQuote:
                previousConfirmed && previousConfirmed.normalized !== latestConfirmedTimeline.normalized
                  ? previousConfirmed.quote
                  : null,
              supersededValue:
                previousConfirmed && previousConfirmed.normalized !== latestConfirmedTimeline.normalized
                  ? previousConfirmed.normalized
                  : null,
            },
            latestConfirmedTimeline.quote,
            latestConfirmedTimeline.start,
            latestConfirmedTimeline.end,
          );
          for (const extra of timelineItems) {
            if (extra.status === 'confirmed') continue;
            pushVerifiedItem(
              {
                fieldKey: field.key,
                category: 'Date',
                label: field.label,
                status: extra.status,
                impactTier: 'high',
                normalizedValue: extra.normalized,
                smellCategory: extra.smellCategory,
                reason: extra.reason,
                source: 'local',
              },
              extra.quote,
              extra.start,
              extra.end,
            );
          }
          continue;
        }

        const first = timelineItems[0];
        pushVerifiedItem(
          {
            fieldKey: field.key,
            category: 'Date',
            label: field.label,
            status: first.status,
            impactTier: field.impactTier,
            normalizedValue: first.normalized,
            smellCategory: first.smellCategory,
            reason: first.reason,
            source: 'local',
          },
          first.quote,
          first.start,
          first.end,
        );
        for (let i = 1; i < timelineItems.length; i++) {
          const extra = timelineItems[i];
          pushVerifiedItem(
            {
              fieldKey: field.key,
              category: 'Date',
              label: extra.smellCategory === 'timeline_conflict' ? 'Conflicting asset date' : field.label,
              status: extra.status,
              impactTier: 'high',
              normalizedValue: extra.normalized,
              smellCategory: extra.smellCategory,
              reason: extra.reason,
              source: 'local',
            },
            extra.quote,
            extra.start,
            extra.end,
          );
        }
        continue;
      }
      pushVerifiedItem(
        {
          fieldKey: field.key,
          category: field.category,
          label: field.label,
          status: 'missing',
          impactTier: field.impactTier,
          normalizedValue: field.tbcText,
          reason: field.whyItMatters,
          source: 'local',
        },
        null,
        null,
        null,
      );
      continue;
    }

    // Special case: CMS / platform mid-thread override vs same-turn either/or choice
    if (field.key === 'cms_platform') {
      const ov = resolvePlatformOverride(scanText, turns, field);
      if (ov.choiceConflict) {
        pushVerifiedItem(
          {
            fieldKey: field.key,
            category: field.category,
            label: field.label,
            status: 'unclear',
            impactTier: field.impactTier,
            normalizedValue: `${ov.choiceConflict.values[0]} or ${ov.choiceConflict.values[1]} (unresolved choice)`,
            smellCategory: 'open_scope',
            reason: 'Client listed multiple platform options without choosing one.',
            source: 'local',
          },
          ov.choiceConflict.quote,
          ov.choiceConflict.start,
          ov.choiceConflict.end,
        );
        continue;
      }
      if (ov.finalMatch) {
        if (ov.superseded) {
          supersededOverrides.push({
            fieldKey: field.key,
            label: field.label,
            previousValue: ov.superseded.value,
            previousQuote: ov.superseded.quote,
            finalValue: ov.finalMatch.value,
            finalQuote: ov.finalMatch.quote,
          });
        }
        pushVerifiedItem(
          {
            fieldKey: field.key,
            category: field.category,
            label: field.label,
            status: 'confirmed',
            impactTier: field.impactTier,
            normalizedValue: ov.finalMatch.value,
            reason: ov.superseded
              ? `Latest message switched platform from ${ov.superseded.value} to ${ov.finalMatch.value}.`
              : `Explicit platform stated: ${ov.finalMatch.value}.`,
            source: 'local',
            supersededQuote: ov.superseded?.quote ?? null,
            supersededValue: ov.superseded?.value ?? null,
          },
          ov.finalMatch.quote,
          ov.finalMatch.start,
          ov.finalMatch.end,
        );
        continue;
      }
    }

    // Generic checklist pattern scan
    let matchedField = false;
    for (const pat of field.patterns) {
      const m = scanText.match(pat);
      if (!m || typeof m.index !== 'number') continue;
      const start = m.index;
      let end = start + m[0].length;
      if (isTurnPrefixSpan(turns, start)) continue;
      const turnIdx = findTurnIndexForOffset(turns, start);
      const turn = turns.find((t) => t.index === turnIdx);
      if (turn?.isFreelancer) continue;

      if (field.key === 'page_count') {
        const expanded = extractExplicitListClause(scanText, start, end);
        end = start + expanded.length;
      }
      const quote = scanText.slice(start, end);
      const clause = getClauseWindow(scanText, start, end);
      const lowClause = clause.text.toLowerCase();

      // Check if wrapped in vague qualifier like "some pictures" or "maybe a mobile app if possible"
      const isVagueAsset =
        field.key === 'assets_media' && /\bsome\s+(?:photos?|images?|pictures?)\b/i.test(quote);
      const isVaguePageCount =
        field.key === 'page_count' &&
        (/^(?:~|approx\.?|around)\s*\d+/i.test(quote.trim()) ||
          /\d+\s*(?:-|–|to)\s*\d+/i.test(quote) ||
          /\d+\+/.test(quote) ||
          /^multi[- ]?page$/i.test(quote.trim()));
      const isConditional = /\b(?:maybe|if\s+possible|optionally)\b/i.test(lowClause);

      // Negated features/maintenance become explicit out-of-scope exclusions instead of Missing
      if (
        (field.category === 'Feature' || field.key === 'maintenance') &&
        !isConditional &&
        !isVagueAsset &&
        !isVaguePageCount
      ) {
        const negSpan = findClauseNegationSpan(scanText, start, end, extraNegations);
        if (negSpan) {
          const exclQuote = scanText.slice(negSpan.start, negSpan.end);
          const acceptedExcl = pushVerifiedItem(
            {
              fieldKey: field.key,
              category: 'Constraint',
              label: field.label,
              status: 'confirmed',
              impactTier: field.impactTier,
              normalizedValue: 'Out of scope (explicitly excluded)',
              reason: 'Client explicitly excluded this item from scope.',
              source: 'local',
            },
            exclQuote,
            negSpan.start,
            negSpan.end,
            false,
          );
          if (acceptedExcl) {
            matchedField = true;
            break;
          }
        }
      }

      const normalizedValue = field.valueExtractor
        ? field.valueExtractor(quote, clause.text)
        : quote.trim();

      const status: RequirementStatus =
        isVagueAsset || isVaguePageCount || isConditional ? 'unclear' : 'confirmed';
      const accepted = pushVerifiedItem(
        {
          fieldKey: field.key,
          category: field.category,
          label: field.label,
          status,
          impactTier: field.impactTier,
          normalizedValue,
          smellCategory: isConditional
            ? 'open_scope'
            : isVagueAsset || isVaguePageCount
              ? 'weak_quantifier'
              : undefined,
          reason: isVagueAsset
            ? 'Asset quantity and readiness are incomplete ("some").'
            : isVaguePageCount
              ? 'Page count is approximate or a range.'
              : isConditional
                ? 'Item is phrased as optional or unsettled.'
                : `Explicitly stated in client request.`,
          source: 'local',
        },
        quote,
        start,
        end,
        !isConditional && !isVagueAsset && !isVaguePageCount && field.key !== 'maintenance',
      );
      if (accepted) {
        matchedField = true;
        break;
      }
    }

    if (!matchedField) {
      pushVerifiedItem(
        {
          fieldKey: field.key,
          category: field.category,
          label: field.label,
          status: 'missing',
          impactTier: field.impactTier,
          normalizedValue: field.tbcText,
          reason: field.whyItMatters,
          source: 'local',
        },
        null,
        null,
        null,
      );
    }
  }

  // Always surface date clashes, timeline conflicts, and explicit budgets across all 6 domains.
  if (!domainCfg.fields.some((f) => f.key === 'timeline') && timelineItems.length > 0) {
    for (const ti of timelineItems) {
      pushVerifiedItem(
        {
          fieldKey: 'timeline',
          category: 'Date',
          label:
            ti.smellCategory === 'timeline_conflict'
              ? 'Timeline conflict'
              : ti.smellCategory === 'ambiguous_date'
                ? 'Ambiguous date'
                : 'Launch deadline',
          status: ti.status,
          impactTier: ti.status === 'unclear' ? 'blocker' : 'high',
          normalizedValue: ti.normalized,
          smellCategory: ti.smellCategory,
          reason: ti.reason,
          source: 'local',
        },
        ti.quote,
        ti.start,
        ti.end,
      );
    }
  }

  if (!domainCfg.fields.some((f) => f.key === 'budget') && budgetMatches.length > 0) {
    const latest = budgetMatches[budgetMatches.length - 1];
    pushVerifiedItem(
      {
        fieldKey: 'budget',
        category: 'Constraint',
        label: 'Budget',
        status: latest.approximate ? 'unclear' : 'confirmed',
        impactTier: 'blocker',
        normalizedValue: latest.normalized,
        reason: latest.approximate
          ? 'Approximate budget stated; confirm whether it is a hard ceiling.'
          : 'Explicit budget stated.',
        source: 'local',
      },
      latest.quote,
      latest.start,
      latest.end,
    );
  }

  // Scan ambiguity & Hinglish lexicons with false-positive precision guards
  const quotedRanges = findQuotedRanges(scanText);
  const flaggedSpans = items
    .filter((i) => i.startOffset !== null && i.endOffset !== null)
    .map((i) => [i.startOffset!, i.endOffset!] as [number, number]);
  const seenSmells = new Map<string, { itemIndex: number; count: number; baseLabel: string }>();
  const BRAND_FOLLOW_RE =
    /^\s+(?:[A-Z][a-z]{2,}\s+){0,2}(?:LLC|LLP|Ltd\.?|Pvt\.?\s*Ltd\.?|Inc\.?|Corp\.?|Corporation|Co\.?|GmbH|Technologies|Tech|Logistics|Foods|Energy|Group|Holdings|Ventures|Enterprises|Industries|Solutions|Systems|Labs?|Studios?|Agency|Partners)\b/;
  const TITLE_CASE_GUARD_TERMS = new Set([
    'modern',
    'clean',
    'fast',
    'simple',
    'smart',
    'fresh',
    'minimal',
    'sleek',
    'premium',
    'basic',
    'standard',
  ]);

  const scanLexicon = (entries: typeof AMBIGUITY_LEXICON) => {
    for (const entry of entries) {
      entry.pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = entry.pattern.exec(scanText)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (isTurnPrefixSpan(turns, start)) continue;
        const turnIdx = findTurnIndexForOffset(turns, start);
        const turn = turns.find((t) => t.index === turnIdx);
        if (turn?.isFreelancer) continue;

        // Guard 1: skip terms inside quoted titles/references
        if (isInsideRanges(start, end, quotedRanges)) {
          ignoredTermsCount++;
          continue;
        }
        // Guard 2: skip performance words anchored to numeric thresholds (e.g. "fast <200ms")
        if (entry.suppressNearNumber && hasNumericThresholdNearby(scanText, start, end)) {
          ignoredTermsCount++;
          continue;
        }
        // Guard 3: wink-nlp POS check (when loaded) + sync lexical fallback for benign noun "support"
        if (entry.requiresVerbPos) {
          const pos = getPosTagAtOffset(scanText, start, end);
          const leftWord = scanText.slice(Math.max(0, start - 18), start).trim().toLowerCase();
          if (
            pos === 'NOUN' ||
            /\b(?:customer|tech|technical|post-launch|chat|email|phone|priority|ongoing|maintenance|live)\s*$/.test(
              leftWord,
            )
          ) {
            ignoredTermsCount++;
            continue;
          }
        }
        // Guard 4: skip if "simple"/"basic" is already part of a regional phrase
        if (
          entry.term === 'simple' &&
          /^simple\s*(?:sa|ah?|aayi|aayittu|ga|aa?gi)\b/i.test(scanText.slice(start, end + 10))
        ) {
          continue;
        }
        if (
          entry.term === 'basic' &&
          /^basic\s*(?:wala|ah?|aayi|ga|aa?gi)\b/i.test(scanText.slice(start, end + 10))
        ) {
          continue;
        }
        if (
          entry.term === 'never' ||
          entry.term === 'always'
        ) {
          // Only flag in requirement contexts, not polite chat banter
          if (/\b(?:always\s+happy|never\s+mind)\b/i.test(scanText.slice(Math.max(0, start - 8), end + 10))) {
            ignoredTermsCount++;
            continue;
          }
        }
        // Guard 5: suppress conversational "quick update/note/question/call/..." fillers
        if (
          entry.term === 'quickly' &&
          /^\s+(?:update|note|question|call|check|chat|reminder|heads[- ]?up|follow[- ]?up|recap|summary|clarification|sync|ping|fyi)\b/i.test(
            scanText.slice(end, end + 28),
          )
        ) {
          ignoredTermsCount++;
          continue;
        }
        // Guard 5b: suppress "fast reply/forward" conversational idioms
        if (
          entry.term === 'fast' &&
          /^\s+(?:reply|forward)\b/i.test(scanText.slice(end, end + 20))
        ) {
          ignoredTermsCount++;
          continue;
        }
        // Guard 5c: skip capitalized brand/proper-noun uses (e.g. "Modern Tech LLC", "Simple Foods Pvt Ltd", "ASAP Logistics")
        const rawSlice = scanText.slice(start, end);
        const termLower = entry.term.toLowerCase();
        if (
          termLower === 'asap' &&
          rawSlice === 'ASAP' &&
          BRAND_FOLLOW_RE.test(scanText.slice(end, end + 45))
        ) {
          ignoredTermsCount++;
          continue;
        }
        if (
          TITLE_CASE_GUARD_TERMS.has(termLower) &&
          /^[A-Z]/.test(rawSlice) &&
          (BRAND_FOLLOW_RE.test(scanText.slice(end, end + 45)) ||
            (/^\s+[A-Z][a-z]{2,}\b/.test(scanText.slice(end, end + 24)) &&
              start > 0 &&
              !/(?:^|[\n.!?:\-•])\s*$/.test(scanText.slice(Math.max(0, start - 6), start))))
        ) {
          ignoredTermsCount++;
          continue;
        }
        // Guard 6: suppress earlier-turn urgency cues / launch hedges once a later turn confirms a deadline
        const smellClause = getClauseWindow(scanText, start, end);
        if (
          confirmedTimelineTurnIdx !== null &&
          turnIdx !== null &&
          turnIdx < confirmedTimelineTurnIdx
        ) {
          if (entry.isUrgencyCue) {
            ignoredTermsCount++;
            continue;
          }
          if (
            entry.term === 'if possible' &&
            /\b(?:launch|live|ship|deliver|deadline|asap|before)\b/i.test(smellClause.text)
          ) {
            ignoredTermsCount++;
            continue;
          }
        }
        // Avoid duplicating identical deferred or injection spans
        if (flaggedSpans.some(([a, b]) => start >= a && end <= b && items.some((it) => it.startOffset === a && it.status === 'unclear'))) {
          continue;
        }
        // Avoid flagging "around 60k" once a later message overrides the budget
        if (
          entry.term === 'around' &&
          supersededOverrides.some(
            (ov) =>
              ov.fieldKey === 'budget' &&
              (ov.previousQuote.toLowerCase().includes(m![0].toLowerCase()) ||
                m![0].toLowerCase().includes(ov.previousQuote.toLowerCase())),
          )
        ) {
          ignoredTermsCount++;
          continue;
        }

        const matchedQuote = scanText.slice(start, end);
        const groundedQuestion = groundQuestionWithClause(
          entry.clarifyQuestion,
          smellClause.text,
          matchedQuote,
        );
        const isDateEffort =
          Boolean(entry.isUrgencyCue) ||
          (entry.category === 'effort_time' &&
            /\b(?:asap|quick|quickly|soon|jaldi|urgent|rush|fast|days|weeks|tomorrow|tonight|deadline)\b/i.test(
              entry.term,
            ));
        const categoryMap =
          isDateEffort || entry.category === 'ambiguous_date'
            ? 'Date'
            : entry.category === 'open_scope'
              ? 'Feature'
              : 'Constraint';
        const fieldKey =
          Boolean(entry.isUrgencyCue) ||
          (entry.category === 'effort_time' &&
            /\b(?:asap|quick|quickly|soon|jaldi|urgent)\b/i.test(entry.term))
            ? 'timeline'
            : `smell_${entry.term.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

        const dedupeKey = `${fieldKey}:${termLower}`;
        const existingSmell = seenSmells.get(dedupeKey);
        if (existingSmell) {
          existingSmell.count += 1;
          items[existingSmell.itemIndex].label = `${existingSmell.baseLabel} (×${existingSmell.count})`;
          flaggedSpans.push([start, end]);
          continue;
        }

        const baseLabel = `Unclear wording: "${matchedQuote}"`;
        const accepted = pushVerifiedItem(
          {
            fieldKey,
            category: categoryMap,
            label: baseLabel,
            status: 'unclear',
            impactTier: entry.category === 'absolute' || entry.category === 'deferred_decision' ? 'high' : 'medium',
            normalizedValue: groundedQuestion,
            smellCategory: entry.category,
            reason: entry.reason,
            source: 'local',
          },
          matchedQuote,
          start,
          end,
        );
        if (accepted) {
          seenSmells.set(dedupeKey, {
            itemIndex: items.length - 1,
            count: 1,
            baseLabel,
          });
        }
        flaggedSpans.push([start, end]);
      }
    }
  };

  scanLexicon(HINGLISH_LEXICON);
  scanLexicon(AMBIGUITY_LEXICON);

  // Fast typo-tolerant pass citing exact client token UTF-16 slices
  const fuzzyTokens = tokenizeWithOffsets(scanText);
  for (const tok of fuzzyTokens) {
    if (isTurnPrefixSpan(turns, tok.start)) continue;
    const turnIdx = findTurnIndexForOffset(turns, tok.start);
    const turn = turns.find((t) => t.index === turnIdx);
    if (turn?.isFreelancer) continue;
    if (isInsideRanges(tok.start, tok.end, quotedRanges)) continue;
    if (flaggedSpans.some(([a, b]) => tok.start < b && tok.end > a)) continue;

    const match = FUZZY_AMBIGUITY_TARGETS.find((tgt) => isTypoMatch(tok.lower, tgt.canonical));
    if (!match) continue;
    if (match.suppressNearNumber && hasNumericThresholdNearby(scanText, tok.start, tok.end)) {
      ignoredTermsCount++;
      continue;
    }
    if (
      (match.canonical === 'quick' || match.canonical === 'quickly') &&
      /^\s+(?:update|note|question|call|check|chat|reminder|heads[- ]?up|follow[- ]?up|recap|summary|clarification|sync|ping|fyi)\b/i.test(
        scanText.slice(tok.end, tok.end + 28),
      )
    ) {
      ignoredTermsCount++;
      continue;
    }
    if (
      match.isUrgencyCue &&
      confirmedTimelineTurnIdx !== null &&
      turnIdx !== null &&
      turnIdx < confirmedTimelineTurnIdx
    ) {
      ignoredTermsCount++;
      continue;
    }

    const exactSlice = scanText.slice(tok.start, tok.end);
    const fuzzyClause = getClauseWindow(scanText, tok.start, tok.end);
    const groundedFuzzyQ = groundQuestionWithClause(
      match.clarifyQuestion,
      fuzzyClause.text,
      exactSlice,
    );
    const categoryMap = match.isUrgencyCue
      ? 'Date'
      : match.category === 'open_scope'
        ? 'Feature'
        : 'Constraint';
    const fieldKey = match.isUrgencyCue
      ? 'timeline'
      : `smell_${match.term.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

    const dedupeKey = `${fieldKey}:${match.term.toLowerCase()}`;
    const existingSmell = seenSmells.get(dedupeKey);
    if (existingSmell) {
      existingSmell.count += 1;
      items[existingSmell.itemIndex].label = `${existingSmell.baseLabel} (×${existingSmell.count})`;
      flaggedSpans.push([tok.start, tok.end]);
      continue;
    }

    const baseLabel = `Unclear · "${exactSlice}"`;
    const accepted = pushVerifiedItem(
      {
        fieldKey,
        category: categoryMap,
        label: baseLabel,
        status: 'unclear',
        impactTier: match.category === 'absolute' ? 'high' : 'medium',
        normalizedValue: groundedFuzzyQ,
        smellCategory: match.category,
        reason: `${match.reason} (Matched "${match.term}".)`,
        source: 'local',
      },
      exactSlice,
      tok.start,
      tok.end,
    );
    if (accepted) {
      seenSmells.set(dedupeKey, {
        itemIndex: items.length - 1,
        count: 1,
        baseLabel,
      });
    }
    flaggedSpans.push([tok.start, tok.end]);
  }

  // Apply user-defined custom dictionary entries (all quote-verified locally)
  for (const entry of customTerms) {
    if (entry.kind === 'exclude') continue;
    const matches = findCustomTermMatches(scanText, entry.term);
    for (const cm of matches) {
      if (isTurnPrefixSpan(turns, cm.start)) continue;
      const turnIdx = findTurnIndexForOffset(turns, cm.start);
      const turn = turns.find((t) => t.index === turnIdx);
      if (turn?.isFreelancer) continue;

      if (entry.kind === 'confirmed') {
        const targetKey = entry.fieldKey || 'custom_term';
        const fieldDef = domainCfg.fields.find((f) => f.key === targetKey);
        if (targetKey !== 'custom_term' && items.some((it) => it.fieldKey === targetKey && it.status === 'confirmed')) {
          continue;
        }
        const replacedIdx =
          targetKey !== 'custom_term'
            ? items.findIndex((it) => it.fieldKey === targetKey && it.status === 'missing')
            : -1;
        const ok = pushVerifiedItem(
          {
            fieldKey: targetKey,
            category: fieldDef?.category ?? 'Constraint',
            label: fieldDef?.label ?? fieldLabelForKey(targetKey),
            status: 'confirmed',
            impactTier: fieldDef?.impactTier ?? 'medium',
            normalizedValue: entry.meaning || cm.quote,
            reason: entry.meaning ? `Custom rule: ${entry.meaning}` : 'Confirmed via custom dictionary.',
            source: 'local',
            customTerm: true,
          },
          cm.quote,
          cm.start,
          cm.end,
          true,
        );
        if (ok && replacedIdx >= 0) {
          items.splice(replacedIdx, 1);
        }
      } else if (entry.kind === 'deadline') {
        pushVerifiedItem(
          {
            fieldKey: 'timeline',
            category: 'Date',
            label: `Unclear · "${cm.quote}"`,
            status: 'unclear',
            impactTier: 'high',
            normalizedValue: entry.meaning || `What exact date do you mean by "${cm.quote}"?`,
            smellCategory: 'effort_time',
            reason: entry.meaning || 'Custom deadline cue.',
            source: 'local',
            customTerm: true,
          },
          cm.quote,
          cm.start,
          cm.end,
        );
      } else {
        pushVerifiedItem(
          {
            fieldKey: `custom_${entry.term.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            category: 'Constraint',
            label: `Unclear · "${cm.quote}"`,
            status: 'unclear',
            impactTier: 'medium',
            normalizedValue: entry.meaning || `Clarify what "${cm.quote}" means here.`,
            smellCategory: 'hinglish_cue',
            reason: entry.meaning || 'Flagged by custom dictionary.',
            source: 'local',
            customTerm: true,
          },
          cm.quote,
          cm.start,
          cm.end,
        );
      }
      flaggedSpans.push([cm.start, cm.end]);
    }
  }

  // If "timeline" had only a Missing row AND we caught an ASAP/quickly/jaldi smell, collapse missing row into Unclear
  const hasUnclearTimeline = items.some((i) => i.fieldKey === 'timeline' && i.status === 'unclear');
  const filteredItems = hasUnclearTimeline
    ? items.filter((i) => !(i.fieldKey === 'timeline' && i.status === 'missing'))
    : items;

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const verifiedQuotes = filteredItems.filter((i) => i.verbatimQuote !== null).length;

  return {
    items: filteredItems,
    auditPatch: {
      localDurationMs: Math.max(0.1, Math.round((t1 - t0) * 10) / 10),
      verifiedQuotes,
      rejectedClaims,
      injectionSignals,
      dateClashes: clashes,
      supersededOverrides,
      ignoredTermsCount,
    },
  };
}
