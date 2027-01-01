import { CustomTermEntry, CustomTermKind } from '../types/brief';

export const GLOSSARY_FIELD_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'page_count', label: 'Pages' },
  { key: 'cms_platform', label: 'Platform' },
  { key: 'domain_hosting', label: 'Hosting' },
  { key: 'content_copy', label: 'Copy' },
  { key: 'assets_media', label: 'Assets' },
  { key: 'revisions', label: 'Revisions' },
  { key: 'budget', label: 'Budget' },
  { key: 'timeline', label: 'Deadline' },
  { key: 'payments', label: 'Payments' },
  { key: 'auth_login', label: 'Login' },
  { key: 'seo_setup', label: 'SEO' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'custom_term', label: 'Custom' },
];

const FIELD_ALIAS_MAP: Record<string, string> = {
  page: 'page_count',
  pages: 'page_count',
  page_count: 'page_count',
  platform: 'cms_platform',
  cms: 'cms_platform',
  cms_platform: 'cms_platform',
  hosting: 'domain_hosting',
  domain: 'domain_hosting',
  domain_hosting: 'domain_hosting',
  copy: 'content_copy',
  content: 'content_copy',
  content_copy: 'content_copy',
  assets: 'assets_media',
  asset: 'assets_media',
  photos: 'assets_media',
  logo: 'assets_media',
  assets_media: 'assets_media',
  revision: 'revisions',
  revisions: 'revisions',
  budget: 'budget',
  price: 'budget',
  cost: 'budget',
  deadline: 'timeline',
  timeline: 'timeline',
  date: 'timeline',
  payment: 'payments',
  payments: 'payments',
  checkout: 'payments',
  login: 'auth_login',
  auth: 'auth_login',
  auth_login: 'auth_login',
  seo: 'seo_setup',
  seo_setup: 'seo_setup',
  maintenance: 'maintenance',
  support: 'maintenance',
  amc: 'maintenance',
  custom: 'custom_term',
  custom_term: 'custom_term',
};

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function makeTermId(term: string): string {
  const slug = term
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  return `ct-${slug || 'term'}`;
}

export function fieldLabelForKey(fieldKey?: string): string {
  if (!fieldKey) return 'Custom';
  return GLOSSARY_FIELD_OPTIONS.find((f) => f.key === fieldKey)?.label ?? fieldKey;
}

export function parseGlossaryInput(
  raw: string,
  defaultKind: CustomTermKind,
  defaultField?: string,
  defaultMeaning?: string,
): CustomTermEntry[] {
  const trimmedRaw = raw.trim();
  if (!trimmedRaw) return [];

  const chunks = trimmedRaw
    .split(/\r?\n|;/)
    .map((line) => line.trim())
    .filter(Boolean);

  const byKey = new Map<string, CustomTermEntry>();

  for (const chunk of chunks) {
    const delimMatch = chunk.match(/^(.+?)\s*(?:=|->|:)\s*(.+)$/);
    if (delimMatch) {
      const term = delimMatch[1].trim();
      const spec = delimMatch[2].trim();
      if (term.length < 2) continue;

      let kind: CustomTermKind = defaultKind;
      let fieldKey: string | undefined = defaultKind === 'confirmed' ? defaultField || 'custom_term' : undefined;
      let meaning: string | undefined = defaultMeaning?.trim() || undefined;

      const lowerSpec = spec.toLowerCase();
      if (lowerSpec === 'unclear' || lowerSpec === 'vague' || lowerSpec === 'ambiguous') {
        kind = 'unclear';
        fieldKey = undefined;
      } else if (lowerSpec === 'deadline' || lowerSpec === 'urgent' || lowerSpec === 'timeline') {
        kind = 'deadline';
        fieldKey = 'timeline';
      } else if (
        lowerSpec === 'exclude' ||
        lowerSpec === 'negation' ||
        lowerSpec === 'ignore' ||
        lowerSpec === 'no'
      ) {
        kind = 'exclude';
        fieldKey = undefined;
      } else if (/^confirmed(?::|$)/i.test(spec)) {
        kind = 'confirmed';
        const parts = spec.split(':').map((p) => p.trim());
        const mapped = parts[1] ? FIELD_ALIAS_MAP[parts[1].toLowerCase()] : undefined;
        fieldKey = mapped || (parts[1] ? 'custom_term' : defaultField || 'custom_term');
        if (parts.length >= 3) {
          meaning = parts.slice(2).join(':').trim() || meaning;
        } else if (parts[1] && !mapped) {
          meaning = parts[1];
        }
      } else if (FIELD_ALIAS_MAP[lowerSpec]) {
        kind = 'confirmed';
        fieldKey = FIELD_ALIAS_MAP[lowerSpec];
      } else {
        kind = defaultKind;
        meaning = spec;
      }

      byKey.set(term.toLowerCase(), {
        id: makeTermId(term),
        term,
        kind,
        ...(fieldKey ? { fieldKey } : {}),
        ...(meaning ? { meaning } : {}),
      });
    } else {
      const term = chunk.trim();
      if (term.length < 2) continue;
      byKey.set(term.toLowerCase(), {
        id: makeTermId(term),
        term,
        kind: defaultKind,
        ...(defaultKind === 'confirmed'
          ? { fieldKey: defaultField || 'custom_term' }
          : defaultKind === 'deadline'
            ? { fieldKey: 'timeline' }
            : {}),
        ...(defaultMeaning?.trim() ? { meaning: defaultMeaning.trim() } : {}),
      });
    }
  }

  return Array.from(byKey.values());
}

export function mergeGlossaryEntries(
  existing: CustomTermEntry[],
  incoming: CustomTermEntry[],
): CustomTermEntry[] {
  const result = existing.map((e) => ({ ...e }));
  for (const entry of incoming) {
    const idx = result.findIndex((r) => r.term.toLowerCase() === entry.term.toLowerCase());
    if (idx >= 0) {
      result[idx] = { ...entry };
    } else {
      result.push({ ...entry });
    }
  }
  return result;
}

export function findCustomTermMatches(
  text: string,
  term: string,
): Array<{ start: number; end: number; quote: string }> {
  const clean = term.trim();
  if (clean.length < 2) return [];
  const startBoundary = /^[A-Za-z0-9]/.test(clean) ? '\\b' : '';
  const endBoundary = /[A-Za-z0-9]$/.test(clean) ? '\\b' : '';
  const re = new RegExp(`${startBoundary}${escapeRegExp(clean)}${endBoundary}`, 'gi');
  const matches: Array<{ start: number; end: number; quote: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (end > start) {
      matches.push({ start, end, quote: text.slice(start, end) });
    }
  }
  return matches;
}
