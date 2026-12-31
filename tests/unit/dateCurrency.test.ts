import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../../src/engine/analyze';

const REF_DATE = new Date('2026-12-31T10:00:00+05:30');

describe('Date, Currency, and Override Parsing', () => {
  it('flags 10/01 as an ambiguous DD/MM vs MM/DD date clash', () => {
    const res = analyzeRequest('Need the store live by 10/01.', { refDate: REF_DATE });
    expect(res.auditLog.dateClashes.length).toBe(1);
    expect(res.auditLog.dateClashes[0].quote).toBe('10/01');
    const timeline = res.items.find((i) => i.fieldKey === 'timeline' && i.smellCategory === 'ambiguous_date');
    expect(timeline?.status).toBe('unclear');
    expect(res.questions.some((q) => q.text.includes('10/01'))).toBe(true);
  });

  it('parses Indian Lakh, Crore, k, Rs., and USD budgets accurately', () => {
    const lakh = analyzeRequest('Python scraper to CSV. Budget is Rs. 1.5L.', { refDate: REF_DATE });
    expect(lakh.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹1,50,000');
    const webLakh = analyzeRequest('Website build. Budget is Rs. 1.5L.', { refDate: REF_DATE });
    expect(webLakh.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹1,50,000');

    const cr = analyzeRequest('Website build. Budget: ₹2 Cr.', { refDate: REF_DATE });
    expect(cr.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹2,00,00,000');

    const usd = analyzeRequest('Need a website. Budget: $4,500.', { refDate: REF_DATE });
    expect(usd.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('$4,500');
  });

  it('resolves mid-thread budget and platform overrides strictly to the latest turn', () => {
    const text = `[10:41 AM] Client: Hi, we need a simple modern e-commerce website ASAP for our clothing brand.
[10:42 AM] Client: Budget is around 25k. Actually switch to WooCommerce and keep budget at 18k. Add payment gateway and user login, we will decide hosting and content later. Need it live by 10/01.`;
    const res = analyzeRequest(text, { refDate: REF_DATE });

    const cms = res.items.find((i) => i.fieldKey === 'cms_platform');
    expect(cms?.status).toBe('confirmed');
    expect(cms?.normalizedValue.toLowerCase()).toBe('woocommerce');

    const budget = res.items.find((i) => i.fieldKey === 'budget');
    expect(budget?.status).toBe('confirmed');
    expect(budget?.normalizedValue).toBe('₹18,000');
    expect(budget?.supersededValue).toBe('₹25,000');

    expect(res.items.find((i) => i.fieldKey === 'domain_hosting')?.status).toBe('unclear');
    expect(res.items.find((i) => i.fieldKey === 'content_copy')?.status).toBe('unclear');
  });

  it('detects launch date occurring before asset handover date', () => {
    const res = analyzeRequest(
      'We need to launch the site this Friday. I will be sending over the final logo and brand colors next Wednesday.',
      { refDate: REF_DATE },
    );
    const conflict = res.items.find((i) => i.smellCategory === 'timeline_conflict');
    expect(conflict).toBeDefined();
    expect(conflict?.status).toBe('unclear');
    expect(res.questions.some((q) => q.reason === 'Conflicting dates')).toBe(true);
  });

  it('suppresses benign performance words near numbers and noun uses of support', () => {
    const res = analyzeRequest(
      'We need a fast < 200ms website with customer support docs and a section titled "Modern Baking Guide".',
      { refDate: REF_DATE },
    );
    expect(res.auditLog.ignoredTermsCount).toBeGreaterThanOrEqual(2);
    expect(res.items.some((i) => i.verbatimQuote === 'fast')).toBe(false);
    expect(res.items.some((i) => i.verbatimQuote === 'support')).toBe(false);
  });
});
