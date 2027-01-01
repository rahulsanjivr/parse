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

    const lacs = analyzeRequest('E-commerce website build for 1.5 lacs.', { refDate: REF_DATE });
    expect(lacs.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹1,50,000');

    const lac = analyzeRequest('Website build. Budget is 2 lac.', { refDate: REF_DATE });
    expect(lac.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹2,00,000');

    const costL = analyzeRequest('Website build. Total cost will be 1.5L.', { refDate: REF_DATE });
    expect(costL.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹1,50,000');

    const quoteK = analyzeRequest('Website build. Quote is 25k.', { refDate: REF_DATE });
    expect(quoteK.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹25,000');

    const spendCr = analyzeRequest('Platform build. Spend cap 2 Cr.', { refDate: REF_DATE });
    expect(spendCr.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹2,00,00,000');
  });

  it('ignores non-budget units like 4k video, 2L bottle, and words containing cr', () => {
    const res = analyzeRequest('Need a website to create 10 pages for a 4k video and 2L bottle brand.', {
      refDate: REF_DATE,
    });
    expect(res.items.find((i) => i.fieldKey === 'budget')?.status).toBe('missing');
  });

  it('parses multi-format dates, times, horizons, and relative durations', () => {
    const dmy = analyzeRequest('Website launch on 25/03/2027.', { refDate: REF_DATE });
    expect(dmy.items.find((i) => i.fieldKey === 'timeline')?.status).toBe('confirmed');
    expect(dmy.items.find((i) => i.fieldKey === 'timeline')?.normalizedValue).toContain('25 Mar 2027');

    const dot = analyzeRequest('Website due by 15.02.2027.', { refDate: REF_DATE });
    expect(dot.items.find((i) => i.fieldKey === 'timeline')?.status).toBe('confirmed');

    const dashClash = analyzeRequest('Website live by 10-01-2027.', { refDate: REF_DATE });
    expect(dashClash.auditLog.dateClashes.length).toBe(1);
    expect(dashClash.items.find((i) => i.fieldKey === 'timeline')?.status).toBe('unclear');

    const slashIso = analyzeRequest('Website launch 2027/03/15.', { refDate: REF_DATE });
    expect(slashIso.items.find((i) => i.fieldKey === 'timeline')?.normalizedValue).toContain('15 Mar 2027');

    const withTime = analyzeRequest('Website launch by 15th Jan 5 PM IST.', { refDate: REF_DATE });
    const wtItem = withTime.items.find((i) => i.fieldKey === 'timeline');
    expect(wtItem?.status).toBe('confirmed');
    expect(wtItem?.normalizedValue).toMatch(/5:00\s*PM\s*IST/i);

    const workDays = analyzeRequest('Deliver website within 10 working days.', { refDate: REF_DATE });
    expect(workDays.items.find((i) => i.fieldKey === 'timeline')?.status).toBe('confirmed');

    const eom = analyzeRequest('Website launch by EOM.', { refDate: REF_DATE });
    expect(eom.items.find((i) => i.fieldKey === 'timeline')?.status).toBe('unclear');
  });

  it('parses multi-format page counts, revisions, budgets, and pipe-separated briefs', () => {
    const wordPages = analyzeRequest('Website with five pages and two rounds of revisions.', {
      refDate: REF_DATE,
    });
    expect(wordPages.items.find((i) => i.fieldKey === 'page_count')?.normalizedValue).toBe('5 pages');
    expect(wordPages.items.find((i) => i.fieldKey === 'revisions')?.normalizedValue).toBe(
      '2 revision round(s)',
    );

    const shortPg = analyzeRequest('Build a 5pg website.', { refDate: REF_DATE });
    expect(shortPg.items.find((i) => i.fieldKey === 'page_count')?.normalizedValue).toBe('5 pages');

    const rangePg = analyzeRequest('Need a 5-7 pages website.', { refDate: REF_DATE });
    expect(rangePg.items.find((i) => i.fieldKey === 'page_count')?.status).toBe('unclear');

    const plusPg = analyzeRequest('Need a 5+ pages website.', { refDate: REF_DATE });
    expect(plusPg.items.find((i) => i.fieldKey === 'page_count')?.status).toBe('unclear');

    const listedPg = analyzeRequest('Website with Home, About, Services, Contact.', {
      refDate: REF_DATE,
    });
    expect(listedPg.items.find((i) => i.fieldKey === 'page_count')?.normalizedValue).toContain(
      '4 pages',
    );

    const unlimRev = analyzeRequest('Website with unlimited revisions.', { refDate: REF_DATE });
    expect(unlimRev.items.some((i) => i.verbatimQuote?.toLowerCase() === 'unlimited revisions')).toBe(
      true,
    );

    const eur = analyzeRequest('Website build. Budget: €1,500.', { refDate: REF_DATE });
    expect(eur.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('€1,500');

    const gbp = analyzeRequest('Website build. Budget: £800.', { refDate: REF_DATE });
    expect(gbp.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('£800');

    const inrPrefix = analyzeRequest('Website build. Budget: INR 25,000.', { refDate: REF_DATE });
    expect(inrPrefix.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹25,000');

    const rangeBudget = analyzeRequest('Website build. Budget: ₹15k-20k.', { refDate: REF_DATE });
    const rb = rangeBudget.items.find((i) => i.fieldKey === 'budget');
    expect(rb?.status).toBe('unclear');
    expect(rb?.normalizedValue).toBe('₹15,000–₹20,000');

    const upTo = analyzeRequest('Website build. Budget up to $3,000.', { refDate: REF_DATE });
    expect(upTo.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('$3,000');

    const pipe = analyzeRequest('Pages: 5 | Budget: INR 25,000 | Deadline: 2027-02-20', {
      refDate: REF_DATE,
    });
    expect(pipe.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹25,000');
    expect(pipe.items.find((i) => i.fieldKey === 'timeline')?.normalizedValue).toBe('20 Feb 2027');

    // WhatsApp iOS narrow no-break space timestamp
    const ios = analyzeRequest(
      '[12/10/26, 2:05\u202fPM] Client: Need a website. Budget is ₹18,000.',
      { refDate: REF_DATE },
    );
    expect(ios.turns[0].timestamp).toContain('2:05');
    expect(ios.items.find((i) => i.fieldKey === 'budget')?.normalizedValue).toBe('₹18,000');
  });

  it('flags Hinglish cost and workaround cues jugaad and sasta', () => {
    const res = analyzeRequest('Need a sasta jugaad website for my shop.', { refDate: REF_DATE });
    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'sasta' && i.status === 'unclear')).toBe(true);
    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'jugaad' && i.status === 'unclear')).toBe(true);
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

  it('handles Velvet Roast Coffee multi-turn stress test accurately with zero false confirmations', () => {
    const thread = `[10:14 AM] Arjun (Client): Hey bro, we need a website redesign for Velvet Roast Coffee 🚀 Something clean, modern, and super fast. Around 5 pages — Home, Menu, Our Story, Wholesale, and Contact. Build it on Webflow or Next.js, we already have our GoDaddy domain and Vercel hosting ready.

[10:19 AM] Arjun (Client): Photos and brand copy enga team anupuvanga by Friday, so content is on us. Budget initially I was thinking around 60k, launch asap before Pongal if possible.

[11:02 AM] Arjun (Client): Quick update after talking to my partner — forget 60k, we can stretch budget to 1.2 lac max including 2 rounds of revisions. Also deadline is now fixed to Feb 14, 2027 (hard launch for Valentine's campaign 🦊).

[11:08 AM] Arjun (Client): Important: NO payment gateway or online checkout needed for Phase 1, and please don't add user login or customer accounts yet. We'll do basic SEO "properly" and maybe some small tweaks later, maintenance apram paakalam.

[11:12 AM] Arjun (Client): Send the invoice draft to arjun.mehta@velvetroast.in or ping me at +91 98765 43210. Billing details: GSTIN 33AABCV1234F1Z5, PAN AABCV1234F, and founder KYC Aadhaar 2345 6789 0123.`;

    const res = analyzeRequest(thread, { refDate: REF_DATE });

    for (const item of res.items) {
      if (item.status === 'confirmed' || item.status === 'unclear') {
        expect(item.verbatimQuote).not.toBeNull();
        expect(res.normalizedInput.slice(item.startOffset!, item.endOffset!)).toBe(item.verbatimQuote);
      }
    }

    const platform = res.items.find((i) => i.fieldKey === 'cms_platform');
    expect(platform?.status).toBe('unclear');
    expect(platform?.verbatimQuote).toBe('Webflow or Next.js');

    expect(res.risk.band).toBe('clarify');
    expect(res.risk.bandLabel).toBe('Clarify first');

    const pages = res.items.find((i) => i.fieldKey === 'page_count');
    expect(pages?.verbatimQuote).toContain('Home, Menu, Our Story, Wholesale, and Contact');

    const hosting = res.items.find((i) => i.fieldKey === 'domain_hosting');
    expect(hosting?.normalizedValue).toContain('GoDaddy');
    expect(hosting?.normalizedValue).toContain('Vercel');

    expect(res.items.find((i) => i.fieldKey === 'content_copy')?.status).toBe('confirmed');
    expect(res.items.find((i) => i.fieldKey === 'assets_media')?.status).toBe('confirmed');

    const payments = res.items.find((i) => i.fieldKey === 'payments');
    expect(payments?.status).toBe('confirmed');
    expect(payments?.normalizedValue).toContain('explicitly excluded');
    expect(payments?.verbatimQuote).toBe('NO payment gateway');
    const auth = res.items.find((i) => i.fieldKey === 'auth_login');
    expect(auth?.status).toBe('confirmed');
    expect(auth?.normalizedValue).toContain('explicitly excluded');
    expect(auth?.verbatimQuote).toBe("don't add user login");
    expect(res.deliverables.some((d) => /payment|login/i.test(d.text))).toBe(false);
    expect(res.auditLog.rejectedClaims.length).toBe(0);

    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'properly')).toBe(true);
    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'super fast')).toBe(true);
    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'redesign')).toBe(true);

    const maintenance = res.items.find((i) => i.fieldKey === 'maintenance');
    expect(maintenance?.status).toBe('unclear');
    expect(maintenance?.verbatimQuote).toBe('maintenance apram paakalam');
    expect(res.items.filter((i) => i.verbatimQuote === 'apram paakalam').length).toBe(0);

    const deadlines = res.items.filter((i) => i.fieldKey === 'timeline' && i.status === 'confirmed');
    expect(deadlines.length).toBe(1);
    expect(deadlines[0].normalizedValue).toBe('14 Feb 2027');
    expect(deadlines[0].verbatimQuote).toBe('Feb 14, 2027');

    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'quick')).toBe(false);
    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'around 60k')).toBe(false);
    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'asap')).toBe(false);
    expect(res.items.some((i) => i.verbatimQuote?.toLowerCase() === 'if possible')).toBe(false);

    expect(res.questions.some((q) => /this optional item|include this in Phase 1/i.test(q.text))).toBe(false);
    expect(res.questions.some((q) => /payment provider/i.test(q.text))).toBe(false);
    expect(res.questions.some((q) => /final written copy and photos/i.test(q.text))).toBe(false);
  });
});
