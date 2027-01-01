import { DOMAIN_MAP } from '../data/checklists';
import { ClientQuestion, DomainId, ExtractedItem, ImpactTier } from '../types/brief';

const TIER_SCORE: Record<ImpactTier, number> = {
  blocker: 5,
  high: 3,
  medium: 1,
};

const BARE_PRONOUN_RE =
  /\b(?:is\s+this\s+mandatory|this\s+optional\s+item|include\s+this|quote\s+this|this\s+pending\s+item|this\s+decision|this\s+item|keep\s+this\s+out|list\s+this\s+under|should\s+this\s+stay|revisit\s+this\s+pending\s+decision|agree\s+on\s+this\s+boundary|confirm\s+this\s+pending\s+item|do\s+you\s+want\s+this\s+quoted)\b/i;

function normalizeQuestionText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function buildClientQuestions(
  domain: DomainId,
  items: ExtractedItem[],
  dateClashes: Array<{ quote: string; usInterpretation: string; gbInterpretation: string }>,
): { questions: ClientQuestion[]; deferredExclusionsCount: number } {
  const domainCfg = DOMAIN_MAP[domain];
  const fieldDefMap = new Map(domainCfg.fields.map((f) => [f.key, f]));
  const clusters = new Map<
    string,
    { fieldKeys: string[]; priority: number; tier: ImpactTier; text: string; reason: string }
  >();

  // 1. Date clashes always rise to the top.
  for (const clash of dateClashes) {
    clusters.set(`clash_${clash.quote}`, {
      fieldKeys: ['timeline'],
      priority: 12,
      tier: 'blocker',
      text: `Does "${clash.quote}" mean ${clash.gbInterpretation} or ${clash.usInterpretation}?`,
      reason: 'Date format conflict',
    });
  }

  // 2. Timeline conflict (launch before asset delivery)
  const conflictItem = items.find((i) => i.smellCategory === 'timeline_conflict' && i.status === 'unclear');
  if (conflictItem) {
    clusters.set('timeline_conflict', {
      fieldKeys: ['timeline', 'assets_media'],
      priority: 11,
      tier: 'blocker',
      text: 'The launch date comes before your asset handover date. Should we shift launch after final files arrive, or share assets earlier?',
      reason: 'Conflicting dates',
    });
  }

  // 3. Domain checklist gaps (Missing + Unclear) grouped by questionCluster
  for (const field of domainCfg.fields) {
    const fieldItems = items.filter((i) => i.fieldKey === field.key);
    if (fieldItems.some((i) => i.status === 'confirmed')) continue;

    const status = fieldItems.some((i) => i.status === 'unclear') ? 'unclear' : 'missing';
    const isDeferred = fieldItems.some((i) => i.smellCategory === 'deferred_decision');
    const mult = status === 'missing' ? 1.0 : isDeferred ? 0.95 : 0.8;
    const score = TIER_SCORE[field.impactTier] * mult + (field.impactTier === 'blocker' ? 2 : 0);

    // Avoid duplicate timeline question when clash already covers it
    if (field.key === 'timeline' && (dateClashes.length > 0 || conflictItem)) {
      continue;
    }

    const existing = clusters.get(field.questionCluster);
    if (existing) {
      if (!existing.fieldKeys.includes(field.key)) existing.fieldKeys.push(field.key);
      existing.priority = Math.max(existing.priority, score) + 0.4;
      if (field.questionCluster === 'content_assets') {
        existing.text =
          'Will your team send final written copy and photos/logos, or should copywriting and stock sourcing be quoted?';
        existing.reason = 'Copy and asset ownership';
      }
      continue;
    }

    clusters.set(field.questionCluster, {
      fieldKeys: [field.key],
      priority: score,
      tier: field.impactTier,
      text: field.questionTemplate,
      reason: status === 'unclear' ? `${field.label} unclear` : `${field.label} missing`,
    });
  }

  // 4. High-risk standalone ambiguity smells (absolutes, open scope, subjective aesthetic)
  const smellBuckets = items.filter((i) => i.fieldKey.startsWith('smell_') && i.status === 'unclear');
  const seenSmellQuestions = new Set<string>();
  for (const smell of smellBuckets) {
    if (BARE_PRONOUN_RE.test(smell.normalizedValue)) continue;
    const normalizedQ = normalizeQuestionText(smell.normalizedValue);
    if (seenSmellQuestions.has(normalizedQ)) continue;
    seenSmellQuestions.add(normalizedQ);
    const weight =
      smell.smellCategory === 'absolute'
        ? 4.2
        : smell.smellCategory === 'open_scope'
          ? 3.8
          : smell.smellCategory === 'subjective'
            ? 2.8
            : smell.smellCategory === 'hinglish_cue'
              ? 3.1
              : 2.2;
    const key = `smell_${smell.id}`;
    if (!clusters.has(key)) {
      clusters.set(key, {
        fieldKeys: [smell.fieldKey],
        priority: weight,
        tier: smell.impactTier,
        text: normalizedQ,
        reason: smell.label,
      });
    }
  }

  const ranked = Array.from(clusters.values()).sort((a, b) => b.priority - a.priority);
  const maxQuestions = 7;
  const selected = ranked.slice(0, maxQuestions);
  const deferredExclusionsCount = Math.max(0, ranked.length - maxQuestions);

  // Back-reference first matching checklist field definition for deterministic ordering if tied
  const questions: ClientQuestion[] = selected.map((entry, idx) => {
    const def = fieldDefMap.get(entry.fieldKeys[0]);
    return {
      id: `q-${idx + 1}`,
      fieldKeys: entry.fieldKeys,
      priority: idx + 1,
      tier: entry.tier ?? def?.impactTier ?? 'medium',
      text: normalizeQuestionText(entry.text),
      reason: entry.reason,
    };
  });

  return { questions, deferredExclusionsCount };
}
