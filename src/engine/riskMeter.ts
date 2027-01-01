import { DOMAIN_MAP } from '../data/checklists';
import { DomainId, ExtractedItem, ImpactTier, RequirementStatus, RiskBreakdown } from '../types/brief';

const TIER_WEIGHT: Record<ImpactTier, number> = {
  blocker: 5,
  high: 3,
  medium: 1,
};

const STATUS_MULTIPLIER: Record<RequirementStatus, number> = {
  missing: 1.0,
  unclear: 0.5,
  confirmed: 0.0,
};

export function calculateRisk(domain: DomainId, items: ExtractedItem[]): RiskBreakdown {
  const domainCfg = DOMAIN_MAP[domain];
  const maxWeight = domainCfg.fields.reduce((sum, f) => sum + TIER_WEIGHT[f.impactTier], 0);

  // Evaluate worst unresolved state per canonical domain field so duplicates never inflate > 100.
  const fieldState = new Map<string, RequirementStatus>();
  for (const field of domainCfg.fields) {
    const fieldItems = items.filter((i) => i.fieldKey === field.key);
    if (fieldItems.length === 0) {
      fieldState.set(field.key, 'missing');
      continue;
    }
    if (fieldItems.some((i) => i.status === 'confirmed')) {
      fieldState.set(field.key, 'confirmed');
    } else if (fieldItems.some((i) => i.status === 'unclear')) {
      fieldState.set(field.key, 'unclear');
    } else {
      fieldState.set(field.key, 'missing');
    }
  }

  let weightedGaps = 0;
  let missingBlockers = 0;
  let unclearBlockers = 0;
  let missingHigh = 0;
  let missingMedium = 0;
  let confirmedCount = 0;
  let unclearCount = 0;
  let missingCount = 0;

  for (const field of domainCfg.fields) {
    const status = fieldState.get(field.key) ?? 'missing';
    const w = TIER_WEIGHT[field.impactTier];
    weightedGaps += w * STATUS_MULTIPLIER[status];
    if (status === 'confirmed') {
      confirmedCount++;
    } else if (status === 'unclear') {
      unclearCount++;
      if (field.impactTier === 'blocker') unclearBlockers++;
    } else {
      missingCount++;
      if (field.impactTier === 'blocker') missingBlockers++;
      else if (field.impactTier === 'high') missingHigh++;
      else missingMedium++;
    }
  }

  // Add modest penalty for unclustered vague phrases (cap total score at 100)
  const extraUnclearSmells = items.filter(
    (i) => i.fieldKey.startsWith('smell_') && i.status === 'unclear',
  ).length;
  weightedGaps += Math.min(extraUnclearSmells * 0.5, 4);

  const rawScore = maxWeight > 0 ? Math.round((weightedGaps / maxWeight) * 100) : 0;
  const score = Math.max(0, Math.min(100, rawScore));

  let band: RiskBreakdown['band'] = 'ready';
  let bandLabel = 'Ready to quote';
  if (score > 60) {
    band = 'high';
    bandLabel = 'High scope risk';
  } else if (score > 20 || missingBlockers > 0 || unclearBlockers > 0) {
    band = 'clarify';
    bandLabel = 'Clarify first';
  }

  return {
    score,
    band,
    bandLabel,
    weightedGaps: Math.round(weightedGaps * 10) / 10,
    maxWeight,
    missingBlockers,
    missingHigh,
    missingMedium,
    unclearCount,
    confirmedCount,
    missingCount,
  };
}
