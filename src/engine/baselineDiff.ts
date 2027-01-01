import { DOMAIN_MAP } from '../data/checklists';
import {
  AuditLog,
  BaselineClaim,
  BaselineDiffResult,
  DomainId,
  ExtractedItem,
} from '../types/brief';

export function buildBaselineDiff(
  rawText: string,
  domain: DomainId,
  items: ExtractedItem[],
  auditLog: AuditLog,
): BaselineDiffResult {
  const low = rawText.toLowerCase();
  const claims: BaselineClaim[] = [];
  const confirmed = new Set(
    items.filter((i) => i.status === 'confirmed').map((i) => i.fieldKey),
  );

  // Typical unverified wrapper behavior: fills unstated fields with plausible defaults.
  if (domain === 'website') {
    if (confirmed.has('cms_platform')) {
      const cms = items.find((i) => i.fieldKey === 'cms_platform' && i.status === 'confirmed');
      const override = auditLog.supersededOverrides.find((o) => o.fieldKey === 'cms_platform');
      if (override) {
        claims.push({
          id: 'bl-cms',
          field: 'Platform',
          value: override.previousValue,
          invented: true,
          reason: `Missed mid-thread override to ${override.finalValue}.`,
        });
      } else {
        claims.push({
          id: 'bl-cms',
          field: 'Platform',
          value: cms?.normalizedValue ?? 'WordPress',
          invented: false,
          reason: 'Stated in client request.',
        });
      }
    } else {
      claims.push({
        id: 'bl-cms',
        field: 'Platform',
        value: low.includes('shop') || low.includes('e-commerce') ? 'Shopify' : 'WordPress',
        invented: true,
        reason: 'Silent invention — no platform named in client text.',
      });
    }

    if (!confirmed.has('page_count')) {
      claims.push({
        id: 'bl-pages',
        field: 'Pages',
        value: low.includes('e-commerce')
          ? '5-page store (Home, Shop, Product, Cart, Contact) + Blog'
          : '5-page site (Home, About, Services, Blog, Contact)',
        invented: true,
        reason: 'Silent invention — client did not specify page count.',
      });
    } else {
      const pc = items.find((i) => i.fieldKey === 'page_count' && i.status === 'confirmed');
      claims.push({
        id: 'bl-pages',
        field: 'Pages',
        value: pc?.normalizedValue ?? 'Specified',
        invented: false,
        reason: 'Stated in client request.',
      });
    }

    if (!confirmed.has('timeline')) {
      claims.push({
        id: 'bl-time',
        field: 'Timeline',
        value: /\basap|quick|quickly|jaldi\b/.test(low) ? '2-week delivery sprint' : '3-week standard build',
        invented: true,
        reason: 'Silent invention — converts vague or missing deadline into assumed dates.',
      });
    }

    if (!confirmed.has('revisions')) {
      claims.push({
        id: 'bl-rev',
        field: 'Revisions',
        value: '3 rounds of revisions included',
        invented: true,
        reason: 'Silent invention — no revision cap stated.',
      });
    }

    if (!confirmed.has('domain_hosting')) {
      claims.push({
        id: 'bl-host',
        field: 'Hosting',
        value: 'Includes domain setup, SSL, and deployment',
        invented: true,
        reason: 'Silent invention — hosting ownership is unresolved.',
      });
    }

    if (!confirmed.has('seo_setup')) {
      claims.push({
        id: 'bl-seo',
        field: 'SEO',
        value: 'Full on-page SEO and speed optimization',
        invented: true,
        reason: 'Silent invention — SEO was not requested.',
      });
    }

    const budgetOv = auditLog.supersededOverrides.find((o) => o.fieldKey === 'budget');
    if (budgetOv) {
      claims.push({
        id: 'bl-budget',
        field: 'Budget',
        value: budgetOv.previousValue,
        invented: true,
        reason: `Used earlier superseded budget (${budgetOv.previousValue}) instead of ${budgetOv.finalValue}.`,
      });
    }
  } else {
    const fields = DOMAIN_MAP[domain].fields;
    for (const f of fields.slice(0, 5)) {
      const hit = items.find((i) => i.fieldKey === f.key && i.status === 'confirmed');
      if (hit) {
        claims.push({
          id: `bl-${f.key}`,
          field: f.label,
          value: hit.normalizedValue,
          invented: false,
          reason: 'Stated in client request.',
        });
      } else {
        claims.push({
          id: `bl-${f.key}`,
          field: f.label,
          value: `Standard industry default (${f.label.toLowerCase()})`,
          invented: true,
          reason: `Silent invention — ${f.label.toLowerCase()} was not stated.`,
        });
      }
    }
  }

  const inventionCount = claims.filter((c) => c.invented).length;
  const summary =
    inventionCount > 0
      ? `Standard unverified output fills ${inventionCount} unresolved field${inventionCount === 1 ? '' : 's'} with defaults instead of marking To be confirmed.`
      : 'This request is explicit enough that standard unverified output matches stated fields.';

  return {
    source: 'local_simulation',
    summary,
    claims,
    inventionCount,
  };
}
