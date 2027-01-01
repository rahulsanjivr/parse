import { DOMAIN_MAP } from '../data/checklists';
import {
  BriefField,
  CustomTermEntry,
  DeliverableItem,
  DomainId,
  ExtractedItem,
  ReviewResult,
} from '../types/brief';
import { detectDomain } from './domainRouter';
import { extractLocal } from './extractLocal';
import { buildBaselineDiff } from './baselineDiff';
import { buildClientQuestions } from './questionBuilder';
import { calculateRisk } from './riskMeter';
import { sanitizePlainText, segmentTurns } from './sanitize';

export function buildDerivedState(
  domain: DomainId,
  items: ExtractedItem[],
): { briefFields: BriefField[]; deliverables: DeliverableItem[] } {
  const domainCfg = DOMAIN_MAP[domain];

  const briefFields: BriefField[] = domainCfg.fields.map((field) => {
    const fieldItems = items.filter((i) => i.fieldKey === field.key);
    const confirmedItem = fieldItems.find((i) => i.status === 'confirmed');
    const unclearItem = fieldItems.find((i) => i.status === 'unclear');

    if (confirmedItem) {
      return {
        id: `bf-${field.key}`,
        fieldKey: field.key,
        label: field.label,
        category: field.category,
        impactTier: field.impactTier,
        value: confirmedItem.normalizedValue,
        isTbc: false,
        tbcText: field.tbcText,
        status: 'confirmed',
        linkedItemId: confirmedItem.id,
        editedByUser: false,
        sourceQuote: confirmedItem.verbatimQuote,
        cloudUpdated: Boolean(confirmedItem.cloudUpdated || confirmedItem.source === 'cloud_ai'),
      };
    }

    if (unclearItem) {
      return {
        id: `bf-${field.key}`,
        fieldKey: field.key,
        label: field.label,
        category: field.category,
        impactTier: field.impactTier,
        value: '',
        isTbc: true,
        tbcText: field.tbcText,
        status: 'unclear',
        linkedItemId: unclearItem.id,
        editedByUser: false,
        sourceQuote: unclearItem.verbatimQuote,
        cloudUpdated: Boolean(unclearItem.cloudUpdated || unclearItem.source === 'cloud_ai'),
      };
    }

    return {
      id: `bf-${field.key}`,
      fieldKey: field.key,
      label: field.label,
      category: field.category,
      impactTier: field.impactTier,
      value: '',
      isTbc: true,
      tbcText: field.tbcText,
      status: 'missing',
      linkedItemId: fieldItems[0]?.id,
      editedByUser: false,
      sourceQuote: null,
    };
  });

  const deliverables: DeliverableItem[] = [];
  for (const field of domainCfg.fields) {
    const bf = briefFields.find((b) => b.fieldKey === field.key);
    if (!bf) continue;

    if (bf.status === 'confirmed' && !bf.isTbc) {
      if (bf.value.toLowerCase().includes('explicitly excluded')) continue;
      if (field.deliverableTemplate) {
        deliverables.push({
          id: `del-${field.key}`,
          text: field.deliverableTemplate(bf.value),
          confirmed: true,
          checked: true,
          linkedItemId: bf.linkedItemId,
        });
      } else if (field.category === 'Deliverable') {
        deliverables.push({
          id: `del-${field.key}`,
          text: `${field.label}: ${bf.value}`,
          confirmed: true,
          checked: true,
          linkedItemId: bf.linkedItemId,
        });
      }
    } else if (field.impactTier === 'blocker' || field.category === 'Deliverable') {
      deliverables.push({
        id: `del-${field.key}`,
        text: `${field.label} (To be confirmed)`,
        confirmed: false,
        checked: false,
        linkedItemId: bf.linkedItemId,
      });
    }
  }

  return { briefFields, deliverables };
}

export function analyzeRequest(
  rawInput: string,
  options?: { overrideDomain?: DomainId; refDate?: Date; customTerms?: CustomTermEntry[] },
): ReviewResult {
  const normalizedInput = sanitizePlainText(rawInput);
  const turns = segmentTurns(normalizedInput);
  const detection = detectDomain(normalizedInput);
  const domain = options?.overrideDomain ?? detection.domain;

  const { items, auditPatch } = extractLocal(
    normalizedInput,
    domain,
    turns,
    options?.refDate,
    options?.customTerms,
  );
  const { briefFields, deliverables } = buildDerivedState(domain, items);
  const risk = calculateRisk(domain, items);
  const { questions, deferredExclusionsCount } = buildClientQuestions(
    domain,
    items,
    auditPatch.dateClashes,
  );

  const auditLog = {
    ...auditPatch,
    cloudDurationMs: null,
    cloudModel: null,
    cloudStatus: 'idle' as const,
    cloudMessage: null,
  };

  const baselineDiff = buildBaselineDiff(normalizedInput, domain, items, auditLog);

  return {
    rawInput,
    normalizedInput,
    turns,
    domain,
    autoDetectedDomain: detection.domain,
    domainScores: detection.scores,
    isMixedDomain: detection.isMixed,
    items,
    briefFields,
    deliverables,
    questions,
    deferredExclusionsCount,
    risk,
    auditLog,
    baselineDiff,
    naiveBaseline: baselineDiff,
    analyzedAt: new Date().toISOString(),
  };
}
