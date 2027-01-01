import { describe, expect, it } from 'vitest';
import {
  formatFullBriefJson,
  formatFullBriefMarkdown,
  formatFullBriefWhatsApp,
} from '../../src/engine/exporters';
import { analyzeRequest } from '../../src/engine/analyze';
import { BriefField, ClientQuestion, DeliverableItem } from '../../src/types/brief';

const FIELDS: BriefField[] = [
  {
    id: 'bf-1',
    fieldKey: 'cms_platform',
    label: 'Platform / CMS',
    category: 'Constraint',
    impactTier: 'high',
    value: 'WooCommerce',
    isTbc: false,
    tbcText: 'To be confirmed',
    status: 'confirmed',
    editedByUser: false,
  },
  {
    id: 'bf-2',
    fieldKey: 'page_count',
    label: 'Page count',
    category: 'Deliverable',
    impactTier: 'blocker',
    value: '',
    isTbc: true,
    tbcText: 'To be confirmed',
    status: 'missing',
    editedByUser: false,
  },
];

const DELIVERABLES: DeliverableItem[] = [
  { id: 'd1', text: 'WooCommerce setup', confirmed: true, checked: true },
  { id: 'd2', text: 'Copywriting (To be confirmed)', confirmed: false, checked: false },
];

const QUESTIONS: ClientQuestion[] = [
  {
    id: 'q1',
    fieldKeys: ['page_count'],
    priority: 1,
    tier: 'blocker',
    text: 'Are you looking for a 5-page setup or a custom list?',
    reason: 'Page count missing',
  },
];

describe('WhatsApp vs Markdown Export Formatting', () => {
  it('uses native emojis in WhatsApp brief exports and keeps ASCII checkboxes in Markdown', () => {
    const wa = formatFullBriefWhatsApp('website', FIELDS, DELIVERABLES, QUESTIONS, 51, 'Clarify first');
    expect(wa).toContain('*Project Brief Draft (Website)*');
    expect(wa).toContain('✅ WooCommerce setup');
    expect(wa).toContain('⬜ Copywriting (To be confirmed)');
    expect(wa).not.toContain('[x]');
    expect(wa).not.toContain('[ ]');

    const waEmpty = formatFullBriefWhatsApp('website', FIELDS, [], QUESTIONS, 51, 'Clarify first');
    expect(waEmpty).toContain('⬜ To be confirmed');

    const md = formatFullBriefMarkdown('website', FIELDS, DELIVERABLES, QUESTIONS, 51, 'Clarify first');
    expect(md).toContain('# Project Brief Draft — Website');
    expect(md).toContain('**Scope readiness index:**');
    expect(md).toContain('- [x] WooCommerce setup');
    expect(md).toContain('- [ ] Copywriting (To be confirmed)');
    expect(md).not.toContain('✅');
    expect(md).not.toContain('⬜');
  });

  it('exports schema-sanitized JSON without internal IDs', () => {
    const review = analyzeRequest(
      'Build a WooCommerce store. Budget is ₹18,000. Need payment gateway.',
      { refDate: new Date('2026-12-31T10:00:00+05:30') },
    );
    const jsonStr = formatFullBriefJson(review);
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;

    expect(parsed.project_domain).toBe('website');
    expect(typeof parsed.readiness_score).toBe('number');
    expect(typeof parsed.readiness_band).toBe('string');
    expect(Array.isArray(parsed.brief_fields)).toBe(true);
    expect(Array.isArray(parsed.deliverables)).toBe(true);
    expect(Array.isArray(parsed.client_questions)).toBe(true);
    expect(parsed.audit_summary).toEqual({
      verified_quotes: review.auditLog.verifiedQuotes,
      rejected_claims: review.auditLog.rejectedClaims.length,
      date_clashes: review.auditLog.dateClashes.length,
    });
    expect(jsonStr).not.toMatch(/"id"\s*:/);
    expect(jsonStr).not.toMatch(/\b(?:bf-|item-|del-|q-)/);
  });
});
