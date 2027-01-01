import { describe, expect, it } from 'vitest';
import { analyzeRequest } from '../../src/engine/analyze';
import { mergeGlossaryEntries, parseGlossaryInput } from '../../src/engine/customGlossary';

const REF_DATE = new Date('2026-12-31T10:00:00+05:30');

describe('Custom Local Searchable Dictionary', () => {
  it('parses single entries and bulk pasted term = meaning dictionaries with deduplication', () => {
    const bulk = parseGlossaryInput(
      `pakka = unclear
amc = confirmed:maintenance
nako = exclude
lavkar = deadline
PAKKA = unclear`,
      'unclear',
    );
    expect(bulk.length).toBe(4);
    expect(bulk.find((e) => e.term.toLowerCase() === 'pakka')?.kind).toBe('unclear');
    expect(bulk.find((e) => e.term === 'amc')).toMatchObject({
      kind: 'confirmed',
      fieldKey: 'maintenance',
    });
    expect(bulk.find((e) => e.term === 'nako')?.kind).toBe('exclude');
    expect(bulk.find((e) => e.term === 'lavkar')?.kind).toBe('deadline');

    const semicolon = parseGlossaryInput('eom = deadline; retainers = confirmed:maintenance', 'unclear');
    expect(semicolon.length).toBe(2);

    const merged = mergeGlossaryEntries(bulk, parseGlossaryInput('amc = unclear', 'unclear'));
    expect(merged.length).toBe(4);
    expect(merged.find((e) => e.term === 'amc')?.kind).toBe('unclear');
  });

  it('applies custom terms live with exact UTF-16 quotes and exclusion negation blocking', () => {
    const customTerms = parseGlossaryInput(
      `pakka = unclear
amc = confirmed:maintenance
customneg = exclude
jaldiwala = deadline`,
      'unclear',
    );

    const input =
      'Need a website with AMC included, pakka scope, jaldiwala delivery, and payment gateway customneg.';
    const res = analyzeRequest(input, { refDate: REF_DATE, customTerms });

    for (const item of res.items) {
      if (item.status === 'confirmed' || item.status === 'unclear') {
        expect(res.normalizedInput.slice(item.startOffset!, item.endOffset!)).toBe(
          item.verbatimQuote,
        );
      }
    }

    const maint = res.items.find((i) => i.fieldKey === 'maintenance');
    expect(maint?.status).toBe('confirmed');
    expect(maint?.customTerm).toBe(true);
    expect(maint?.verbatimQuote).toBe('AMC');

    const pakka = res.items.find((i) => i.verbatimQuote === 'pakka');
    expect(pakka?.status).toBe('unclear');
    expect(pakka?.customTerm).toBe(true);

    const timeline = res.items.find((i) => i.fieldKey === 'timeline');
    expect(timeline?.status).toBe('unclear');
    expect(timeline?.verbatimQuote).toBe('jaldiwala');
    expect(timeline?.customTerm).toBe(true);

    const payItem = res.items.find((i) => i.fieldKey === 'payments');
    expect(payItem?.status).toBe('confirmed');
    expect(payItem?.normalizedValue.toLowerCase()).toContain('explicitly excluded');
    expect(res.deliverables.some((d) => /payment/i.test(d.text))).toBe(false);
    expect(res.questions.some((q) => /payment provider/i.test(q.text))).toBe(false);
  });
});
