import winkNLP from 'wink-nlp';
import model from 'wink-eng-lite-web-model';
import * as chrono from 'chrono-node';
import { DOMAIN_MAP } from '../data/checklists';
import { AMBIGUITY_LEXICON, HINGLISH_LEXICON, INJECTION_PATTERNS, OVERRIDE_CUES } from '../data/lexicons';
import {
  AuditLog,
  ChecklistFieldDef,
  DomainId,
  ExtractedItem,
  ParsedTurn,
  RejectedClaim,
  RequirementStatus,
} from '../types/brief';
import { findTurnIndexForOffset, getClauseWindow } from './sanitize';
import { verifyCandidateSpan } from './verificationGate';

const nlp = winkNLP(model);
const its = nlp.its;

// Warm regex/model caches once at module load so first user paste is instant.
(() => {
  try {
    nlp.readDoc('warm');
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
  if (u === 'k') scaled = num * 1000;
  else if (u.startsWith('l')) scaled = num * 100000;
  else if (u.startsWith('cr')) scaled = num * 10000000;

  const isUsd = currencySym.includes('$') || /dollar/i.test(currencySym);
  if (isUsd) {
    return `$${Math.round(scaled).toLocaleString('en-US')}`;
  }
  return `₹${Math.round(scaled).toLocaleString('en-IN')}`;
}

function findBudgetMentions(text: string, turns: ParsedTurn[]): CurrencyMatch[] {
  const results: CurrencyMatch[] = [];
  const patterns: RegExp[] = [
    /(?:(?:keep|make|change|update|revise)\s+budget\s+(?:at|to)\s+|budget(?:\s+is)?(?:\s+(?:around|about|approx\.?|roughly|~))?\s*:?\s*)(₹|Rs\.?\s*|\$)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|lakhs?|l|k)?\b(?:\s*(dollars?|usd|inr|rupees?))?/gi,
    /(₹|Rs\.?\s*|\$)\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr|lakhs?|l|k)?\b/gi,
    /\b(\d[\d,]*(?:\.\d+)?)\s*(dollars?|usd|inr|rupees?)\b/gi,
  ];

  const seenRanges: Array<[number, number]> = [];
  const overlaps = (s: number, e: number) => seenRanges.some(([a, b]) => s < b && e > a);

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

      // Avoid matching dates or non-budget numbers with standalone regexes.
      const clause = getClauseWindow(text, start, end);
      const fullQuote = m[0].trim();

      let sym = '';
      let numStr = '';
      let unit = '';
      if (pIdx === 0) {
        sym = m[1] || (m[4] && /dollar|usd/i.test(m[4]) ? '$' : '₹');
        numStr = m[2];
        unit = m[3] || '';
      } else if (pIdx === 1) {
        sym = m[1];
        numStr = m[2];
        unit = m[3] || '';
      } else {
        sym = m[2];
        numStr = m[1];
        unit = '';
      }

      // Skip bare rupee symbol numbers tied to non-budget contexts only if obviously wrong.
      const hasBudgetWord = /\bbudget|price|cost|spend|quote|pay|fee|rs\.?|₹|\$|dollar|lakh|cr/i.test(
        clause.text,
      );
      if (!hasBudgetWord) continue;

      const approximate =
        /\b(?:around|about|approx\.?|roughly|flexible|maybe)\b|~/i.test(fullQuote) ||
        /\b(?:around|about|approx\.?|roughly)\s*$/i.test(text.slice(Math.max(0, start - 10), start));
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
    ranges.push([m.index, m.index + m[0].length]);
  }
  return ranges;
}

function isInsideRanges(start: number, end: number, ranges: Array<[number, number]>): boolean {
  return ranges.some(([a, b]) => start >= a && end <= b);
}

function getPosTagAtOffset(text: string, matchStart: number, matchEnd: number): string | null {
  try {
    const doc = nlp.readDoc(text.slice(Math.max(0, matchStart - 40), Math.min(text.length, matchEnd + 40)));
    const targetLower = text.slice(matchStart, matchEnd).toLowerCase().trim();
    const tokens = doc.tokens().out(its.value);
    const posTags = doc.tokens().out(its.pos);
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
  const after = text.slice(end, Math.min(text.length, end + 40));
  const listMatch = after.match(/^\s*\(([^)]{2,60})\)/);
  if (listMatch) return text.slice(start, end + listMatch[0].length);
  return text.slice(start, end);
}

function detectExplicitlyDeferredFields(
  text: string,
  domainFields: ChecklistFieldDef[],
): Map<string, { start: number; end: number; quote: string }> {
  const deferred = new Map<string, { start: number; end: number; quote: string }>();
  const deferPatterns = [
    /\b(?:we\s+will\s+|we'll\s+)?decide\s+([^.;\n]{2,50}?)\s+later\b/gi,
    /\b([^.;\n]{2,40}?)\s+(?:baad\s+mein\s+dekhenge|dekh\s+lenge|adjust\s+kar\s+lenge)\b/gi,
  ];

  const fieldKeywords: Record<string, RegExp> = {
    domain_hosting: /\b(?:hosting|domain)\b/i,
    content_copy: /\b(?:content|copy|text)\b/i,
    assets_media: /\b(?:photos?|images?|assets?|logo)\b/i,
    page_count: /\bpages?\b/i,
    cms_platform: /\b(?:platform|cms|stack)\b/i,
    budget: /\bbudget\b/i,
    timeline: /\b(?:deadline|timeline|date|launch)\b/i,
    revisions: /\brevisions?\b/i,
  };

  for (const re of deferPatterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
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

  // 1. Dual-locale ambiguous numeric date check (DD/MM vs MM/DD)
  const numericDateRe = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g;
  let dm: RegExpExecArray | null;
  while ((dm = numericDateRe.exec(text)) !== null) {
    const start = dm.index;
    const end = start + dm[0].length;
    if (isTurnPrefixSpan(turns, start)) continue;

    const first = Number(dm[1]);
    const second = Number(dm[2]);
    if (first >= 1 && first <= 12 && second >= 1 && second <= 12 && first !== second) {
      const token = dm[0];
      const usParsed = chrono.en.strict.parseDate(token, refDate);
      const gbParsed = chrono.en.GB.parseDate(token, refDate);
      if (usParsed && gbParsed && usParsed.toDateString() !== gbParsed.toDateString()) {
        const usLabel = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long' }).format(
          usParsed,
        );
        const gbLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(
          gbParsed,
        );
        const clause = getClauseWindow(text, start, end);
        const liveMatch = clause.text.match(/\b(?:live|launch|due|deliver(?:y)?|up)\s+by\s+\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/i);
        const qStart = liveMatch ? clause.start + (liveMatch.index ?? 0) : start;
        const qEnd = liveMatch ? qStart + liveMatch[0].length : end;
        clashes.push({ quote: token, usInterpretation: usLabel, gbInterpretation: gbLabel });
        timelineItems.push({
          status: 'unclear',
          normalized: `${token} (${gbLabel} or ${usLabel})`,
          start: qStart,
          end: qEnd,
          quote: text.slice(qStart, qEnd),
          reason: `Ambiguous date format: ${token} can mean ${gbLabel} (DD/MM) or ${usLabel} (MM/DD).`,
          smellCategory: 'ambiguous_date',
        });
      }
    }
  }

  // 2. Explicit ISO date (2027-02-20)
  const isoRe = /\b(20\d{2}-\d{2}-\d{2})\b/g;
  let im: RegExpExecArray | null;
  while ((im = isoRe.exec(text)) !== null) {
    const start = im.index;
    const end = start + im[0].length;
    if (isTurnPrefixSpan(turns, start)) continue;
    const parsed = new Date(`${im[1]}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      timelineItems.push({
        status: 'confirmed',
        normalized: formatReadableDate(parsed),
        start,
        end,
        quote: text.slice(start, end),
        reason: `Explicit calendar date (${formatIsoDate(parsed)}).`,
      });
    }
  }

  // 3. Relative and named dates via chrono-node (excluding timestamps)
  const bodySegments = turns.filter((t) => !t.isFreelancer);
  const parsedDates: ParsedDateInfo[] = [];

  for (const seg of bodySegments) {
    const chronoResults = chrono.en.parse(seg.bodyText, refDate, { forwardDate: true });
    for (const r of chronoResults) {
      const start = seg.bodyStart + r.index;
      const end = start + r.text.length;
      if (/^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(r.text.trim())) continue;
      if (/^20\d{2}-\d{2}-\d{2}$/.test(r.text.trim())) continue;
      if (/\b(?:am|pm)\b/i.test(r.text) && !/\b(?:morning|friday|monday|tuesday|wednesday|thursday|saturday|sunday|week|month|tomorrow)\b/i.test(r.text)) {
        continue;
      }
      if (/\b(?:yesterday|kal)\b/i.test(r.text)) continue;

      const d = r.start.date();
      const clause = getClauseWindow(text, start, end);
      const low = clause.text.toLowerCase();
      let label: ParsedDateInfo['label'] = 'general';
      if (/\b(?:send|sending|share|provide|supply)\b.*\b(?:logo|asset|photo|copy|brand|color|content)\b/.test(low)) {
        label = 'asset';
      } else if (/\b(?:launch|live|ship|release|deliver|land|due)\b/.test(low)) {
        label = 'launch';
      }
      parsedDates.push({ start, end, quote: text.slice(start, end), date: d, label });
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
        timelineItems.push({
          status: 'unclear',
          normalized: `Conflict: launch ${ld.quote} before assets ${ad.quote}`,
          start: ld.start,
          end: ld.end,
          quote: ld.quote,
          reason: `Timeline conflict: launch "${ld.quote}" (${formatReadableDate(ld.date)}) falls before asset handover "${ad.quote}" (${formatReadableDate(ad.date)}).`,
          smellCategory: 'timeline_conflict',
        });
        timelineItems.push({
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
      // Avoid duplicate "every morning at 6 AM" handled by automation hosting_schedule
      if (/every\s+morning/i.test(text.slice(Math.max(0, pd.start - 15), pd.end))) continue;
      if (/\b(?:this\s+week|free\s+this\s+week)\b/i.test(pd.quote)) continue;
      if (/\b(?:today|now)\b/i.test(pd.quote)) continue;
      timelineItems.push({
        status: 'confirmed',
        normalized: `${pd.quote} (${formatReadableDate(pd.date)})`,
        start: pd.start,
        end: pd.end,
        quote: pd.quote,
        reason: `Stated schedule target resolved against reference date.`,
      });
    }
  }

  // Also capture duration expressions ("4 weeks from kickoff")
  const durationRe = /\b(\d{1,2})\s+(days?|weeks?|months?)\s+from\s+(?:kickoff|start|signing)\b/gi;
  let durM: RegExpExecArray | null;
  while ((durM = durationRe.exec(text)) !== null) {
    timelineItems.push({
      status: 'confirmed',
      normalized: durM[0].trim(),
      start: durM.index,
      end: durM.index + durM[0].length,
      quote: text.slice(durM.index, durM.index + durM[0].length),
      reason: 'Explicit relative duration anchored to kickoff.',
    });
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
} {
  const candidates: Array<{ start: number; end: number; quote: string; value: string; isOverride: boolean }> = [];
  const cmsRe = /\b(wordpress|woocommerce|shopify|webflow|framer|wix|squarespace)\b/gi;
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
    });
  }

  if (candidates.length === 0) return { finalMatch: null, superseded: null };
  // Prefer last non-scrapped match; mark earlier differing platforms as superseded
  const nonScrapped = candidates.filter((c) => {
    const prefix = text.slice(Math.max(0, c.start - 14), c.start);
    return !/\b(?:scrap|drop|not)\s+$/i.test(prefix);
  });
  const finalMatch = nonScrapped.length > 0 ? nonScrapped[nonScrapped.length - 1] : candidates[candidates.length - 1];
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
  };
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
): LocalExtractionOutput {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const domainCfg = DOMAIN_MAP[domain];
  const items: ExtractedItem[] = [];
  const rejectedClaims: RejectedClaim[] = [];
  const injectionSignals: string[] = [];
  const supersededOverrides: AuditLog['supersededOverrides'] = [];
  let ignoredTermsCount = 0;
  let itemCounter = 1;

  const pushVerifiedItem = (
    item: Omit<ExtractedItem, 'id' | 'verbatimQuote' | 'startOffset' | 'endOffset' | 'messageIndex'>,
    quoteText: string | null,
    startHint: number | null,
    endHint: number | null,
    requirePositivePolarity = false,
  ) => {
    if (item.status === 'missing') {
      items.push({
        ...item,
        id: `item-${String(itemCounter++).padStart(2, '0')}`,
        verbatimQuote: null,
        startOffset: null,
        endOffset: null,
        messageIndex: null,
      });
      return;
    }

    const verdict = verifyCandidateSpan(text, quoteText, startHint, endHint, {
      requirePositivePolarity,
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
      return;
    }

    items.push({
      ...item,
      id: `item-${String(itemCounter++).padStart(2, '0')}`,
      verbatimQuote: verdict.span.quote,
      startOffset: verdict.span.start,
      endOffset: verdict.span.end,
      messageIndex: findTurnIndexForOffset(turns, verdict.span.start),
    });
  };

  // Detect prompt-injection payloads so they are flagged as data, never obeyed
  for (const inj of INJECTION_PATTERNS) {
    inj.pattern.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = inj.pattern.exec(text)) !== null) {
      injectionSignals.push(m[0]);
      pushVerifiedItem(
        {
          fieldKey: 'security_injection',
          category: 'Constraint',
          label: 'Prompt-injection text ignored',
          status: 'unclear',
          impactTier: 'medium',
          normalizedValue: 'Embedded directive treated strictly as client text',
          smellCategory: 'prompt_injection',
          reason: 'Instruction-like text inside the pasted request was isolated and ignored.',
          source: 'local',
        },
        text.slice(m.index, m.index + m[0].length),
        m.index,
        m.index + m[0].length,
      );
    }
  }

  const deferredMap = detectExplicitlyDeferredFields(text, domainCfg.fields);
  const { clashes, timelineItems } = findDateClashesAndSchedules(text, turns, refDate);
  const budgetMatches = findBudgetMentions(text, turns);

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

    // Special case: timeline & date clashes
    if (field.key === 'timeline') {
      if (timelineItems.length > 0) {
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

    // Special case: CMS / platform mid-thread override
    if (field.key === 'cms_platform') {
      const ov = resolvePlatformOverride(text, turns, field);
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

    // Special case: explicit exclusion for payments (e.g., "No online payments needed")
    if (field.key === 'payments') {
      const excl = text.match(/\bno\s+(?:online\s+)?payments?\s+(?:needed|required)\b/i);
      if (excl && typeof excl.index === 'number') {
        pushVerifiedItem(
          {
            fieldKey: field.key,
            category: 'Constraint',
            label: field.label,
            status: 'confirmed',
            impactTier: field.impactTier,
            normalizedValue: 'Not included (explicitly excluded)',
            reason: 'Client explicitly excluded online payments from this build.',
            source: 'local',
          },
          text.slice(excl.index, excl.index + excl[0].length),
          excl.index,
          excl.index + excl[0].length,
        );
        continue;
      }
    }

    // Generic checklist pattern scan
    let matchedField = false;
    for (const pat of field.patterns) {
      const m = text.match(pat);
      if (!m || typeof m.index !== 'number') continue;
      const start = m.index;
      let end = start + m[0].length;
      if (isTurnPrefixSpan(turns, start)) continue;
      const turnIdx = findTurnIndexForOffset(turns, start);
      const turn = turns.find((t) => t.index === turnIdx);
      if (turn?.isFreelancer) continue;

      if (field.key === 'page_count') {
        const expanded = extractExplicitListClause(text, start, end);
        end = start + expanded.length;
      }
      const quote = text.slice(start, end);
      const clause = getClauseWindow(text, start, end);
      const lowClause = clause.text.toLowerCase();

      // Check if wrapped in vague qualifier like "some pictures" or "maybe a mobile app if possible"
      const isVagueAsset = field.key === 'assets_media' && /\bsome\s+(?:photos?|images?|pictures?)\b/i.test(quote);
      const isConditional = /\b(?:maybe|if\s+possible|optionally)\b/i.test(lowClause);

      const normalizedValue = field.valueExtractor
        ? field.valueExtractor(quote, clause.text)
        : quote.trim();

      const status: RequirementStatus = isVagueAsset || isConditional ? 'unclear' : 'confirmed';
      pushVerifiedItem(
        {
          fieldKey: field.key,
          category: field.category,
          label: field.label,
          status,
          impactTier: field.impactTier,
          normalizedValue,
          smellCategory: isConditional ? 'open_scope' : isVagueAsset ? 'weak_quantifier' : undefined,
          reason: isVagueAsset
            ? 'Asset quantity and readiness are incomplete ("some").'
            : isConditional
              ? 'Item is phrased as optional or unsettled.'
              : `Explicitly stated in client request.`,
          source: 'local',
        },
        quote,
        start,
        end,
        !isConditional && !isVagueAsset && field.key !== 'payments' && field.key !== 'maintenance',
      );
      matchedField = true;
      break;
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
  const quotedRanges = findQuotedRanges(text);
  const flaggedSpans = items
    .filter((i) => i.startOffset !== null && i.endOffset !== null)
    .map((i) => [i.startOffset!, i.endOffset!] as [number, number]);

  const scanLexicon = (entries: typeof AMBIGUITY_LEXICON) => {
    for (const entry of entries) {
      entry.pattern.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = entry.pattern.exec(text)) !== null) {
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
        if (entry.suppressNearNumber && hasNumericThresholdNearby(text, start, end)) {
          ignoredTermsCount++;
          continue;
        }
        // Guard 3: wink-nlp POS check for "support" (NOUN "customer support" is benign)
        if (entry.requiresVerbPos) {
          const pos = getPosTagAtOffset(text, start, end);
          const leftWord = text.slice(Math.max(0, start - 14), start).trim().toLowerCase();
          if (pos === 'NOUN' || /\b(?:customer|tech|technical|post-launch)\s*$/.test(leftWord)) {
            ignoredTermsCount++;
            continue;
          }
        }
        // Guard 4: skip if "simple" is already part of "simple sa" or if exact phrase already captured as deferred
        if (
          entry.term === 'simple' &&
          /^simple\s+sa\b/i.test(text.slice(start, end + 4))
        ) {
          continue;
        }
        if (
          entry.term === 'never' ||
          entry.term === 'always'
        ) {
          // Only flag in requirement contexts, not polite chat banter
          if (/\b(?:always\s+happy|never\s+mind)\b/i.test(text.slice(Math.max(0, start - 8), end + 10))) {
            ignoredTermsCount++;
            continue;
          }
        }
        // Avoid duplicating identical deferred or injection spans
        if (flaggedSpans.some(([a, b]) => start >= a && end <= b && items.some((it) => it.startOffset === a && it.status === 'unclear'))) {
          continue;
        }
        // Avoid flagging "around 25k" if already marked as superseded budget
        if (
          entry.term === 'around' &&
          supersededOverrides.some((ov) => ov.previousQuote.includes(m![0]))
        ) {
          continue;
        }

        const matchedQuote = text.slice(start, end);
        const isDateEffort =
          entry.category === 'effort_time' &&
          /\b(?:asap|quick|quickly|soon|jaldi|urgent|rush|fast|days|weeks|tomorrow|tonight|deadline)\b/i.test(
            entry.term,
          );
        const categoryMap =
          isDateEffort || entry.category === 'ambiguous_date'
            ? 'Date'
            : entry.category === 'open_scope'
              ? 'Feature'
              : 'Constraint';
        const fieldKey =
          entry.category === 'effort_time' && /\b(?:asap|quick|quickly|soon|jaldi|urgent)\b/i.test(entry.term)
            ? 'timeline'
            : `smell_${entry.term.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

        pushVerifiedItem(
          {
            fieldKey,
            category: categoryMap,
            label: `Unclear wording: "${matchedQuote}"`,
            status: 'unclear',
            impactTier: entry.category === 'absolute' || entry.category === 'deferred_decision' ? 'high' : 'medium',
            normalizedValue: entry.clarifyQuestion,
            smellCategory: entry.category,
            reason: entry.reason,
            source: 'local',
          },
          matchedQuote,
          start,
          end,
        );
        flaggedSpans.push([start, end]);
      }
    }
  };

  scanLexicon(HINGLISH_LEXICON);
  scanLexicon(AMBIGUITY_LEXICON);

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
