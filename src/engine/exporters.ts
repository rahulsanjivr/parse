import { BriefField, ClientQuestion, DeliverableItem, DomainId } from '../types/brief';
import { DOMAIN_MAP } from '../data/checklists';

export function formatQuestionsWhatsApp(questions: ClientQuestion[]): string {
  if (questions.length === 0) {
    return 'Thanks for the detailed brief. Everything looks clear to quote.';
  }
  const lines = [
    'Hi, thanks for sharing the project details. Before I send a fixed quote, could you confirm these points?',
    '',
    ...questions.map((q, idx) => `${idx + 1}. ${q.text}`),
    '',
    'Once these are confirmed, I will send the exact scope and timeline.',
  ];
  return lines.join('\n');
}

export function formatQuestionsMarkdown(questions: ClientQuestion[]): string {
  if (questions.length === 0) {
    return '## Client Questions\n\nNo open blockers detected.';
  }
  return [
    '## Questions for Client',
    '',
    ...questions.map((q, idx) => `${idx + 1}. ${q.text}`),
  ].join('\n');
}

export function formatFullBriefWhatsApp(
  domain: DomainId,
  briefFields: BriefField[],
  deliverables: DeliverableItem[],
  questions: ClientQuestion[],
  riskScore: number,
  riskLabel: string,
): string {
  const domainLabel = DOMAIN_MAP[domain].label;
  const fieldLines = briefFields.map((f) =>
    f.isTbc ? `- ${f.label}: To be confirmed` : `- ${f.label}: ${f.value}`,
  );
  const delLines = deliverables.map((d) => `${d.checked ? '[x]' : '[ ]'} ${d.text}`);
  const qLines = questions.map((q, idx) => `${idx + 1}. ${q.text}`);

  return [
    `*Project Brief Draft (${domainLabel})*`,
    `Readiness: ${riskScore}/100 (${riskLabel})`,
    '',
    '*Brief Fields*',
    ...fieldLines,
    '',
    '*Deliverables Checklist*',
    ...(delLines.length > 0 ? delLines : ['[ ] To be confirmed']),
    ...(qLines.length > 0 ? ['', '*Questions to Confirm*', ...qLines] : []),
  ].join('\n');
}

export function formatFullBriefMarkdown(
  domain: DomainId,
  briefFields: BriefField[],
  deliverables: DeliverableItem[],
  questions: ClientQuestion[],
  riskScore: number,
  riskLabel: string,
): string {
  const domainLabel = DOMAIN_MAP[domain].label;
  const fieldRows = briefFields.map((f) =>
    `| ${f.label} | ${f.isTbc ? 'To be confirmed' : f.value} | ${f.status === 'confirmed' ? 'Confirmed' : f.status === 'unclear' ? 'Unclear' : 'Missing'} |`,
  );
  const delLines = deliverables.map((d) => `- [${d.checked ? 'x' : ' '}] ${d.text}`);
  const qLines = questions.map((q, idx) => `${idx + 1}. ${q.text}`);

  return [
    `# Project Brief Draft — ${domainLabel}`,
    '',
    `**Scope readiness index:** ${riskScore}/100 (${riskLabel})`,
    '',
    '## Brief Fields',
    '',
    '| Field | Value | Status |',
    '| --- | --- | --- |',
    ...fieldRows,
    '',
    '## Deliverables Checklist',
    '',
    ...(delLines.length > 0 ? delLines : ['- [ ] To be confirmed']),
    '',
    ...(qLines.length > 0 ? ['## Questions for Client', '', ...qLines] : []),
    '',
    '_Drafting and clarification aid only. Not a binding contract._',
  ].join('\n');
}
