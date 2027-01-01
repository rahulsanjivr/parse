export interface TokenWithOffset {
  word: string;
  lower: string;
  start: number;
  end: number;
}

export interface FuzzyAmbiguityTarget {
  canonical: string;
  term: string;
  category:
    | 'subjective'
    | 'effort_time'
    | 'weak_quantifier'
    | 'open_scope'
    | 'absolute'
    | 'unquantified_perf'
    | 'hinglish_cue';
  isUrgencyCue?: boolean;
  suppressNearNumber?: boolean;
  clarifyQuestion: string;
  reason: string;
}

export const BENIGN_STOP_WORDS = new Set([
  'mode', 'model', 'last', 'past', 'cast', 'east', 'west', 'vast', 'base', 'case', 'face',
  'page', 'pages', 'name', 'same', 'sample', 'samples', 'clear', 'cost', 'host', 'post',
  'part', 'sort', 'best', 'rest', 'test', 'list', 'site', 'date', 'late', 'rate', 'time',
  'line', 'make', 'made', 'more', 'most', 'from', 'with', 'this', 'that', 'they', 'them',
  'then', 'than', 'when', 'what', 'here', 'there', 'very', 'much', 'such', 'just', 'like',
  'look', 'help', 'send', 'show', 'keep', 'take', 'give', 'good', 'need', 'want', 'will',
  'have', 'been', 'were', 'work', 'your', 'into', 'over', 'only', 'also', 'form', 'home',
  'shop', 'blog', 'cart', 'menu', 'logo', 'copy', 'text', 'data', 'file', 'link', 'user',
  'role', 'view', 'edit', 'save', 'load', 'code', 'node', 'live', 'sync', 'auto', 'task',
  'step', 'item', 'card', 'grid', 'note', 'chat', 'mail', 'call', 'bill', 'paid', 'free',
  'full', 'open', 'done', 'next', 'week', 'days', 'year', 'hour', 'real', 'true', 'main',
  'core', 'each', 'both', 'must', 'used', 'uses', 'using', 'build', 'built', 'fixed',
  'solid', 'ready', 'final', 'total', 'quote', 'price', 'spend', 'order', 'track', 'brand',
  'color', 'colors', 'photo', 'photos', 'image', 'images', 'video', 'audio', 'music',
  'voice', 'draft', 'write', 'email', 'phone', 'store', 'login', 'admin', 'cloud', 'local',
  'stage', 'phase', 'scope', 'brief', 'audit', 'query', 'check', 'valid', 'error', 'alert',
  'badge', 'modal', 'input', 'field', 'value', 'label', 'title', 'style', 'theme', 'light',
  'dark', 'small', 'large', 'short', 'first', 'after', 'below', 'above', 'under', 'until',
  'where', 'which', 'while', 'about', 'around', 'before', 'should', 'would', 'could',
  'please', 'thanks', 'hello', 'client', 'agency', 'studio', 'launch', 'design', 'screen',
  'mobile', 'tablet', 'server', 'script', 'python', 'sheets', 'export', 'import', 'backup',
  'domain', 'manual', 'custom', 'stripe', 'paypal', 'create', 'update', 'delete', 'remove',
  'change', 'switch', 'render', 'layout', 'header', 'footer', 'button', 'dialog', 'window',
  'scroll', 'offset', 'string', 'number', 'format', 'status', 'budget', 'target', 'amount',
  'rupees', 'dollar', 'dollars', 'lakhs', 'crores', 'bottle', 'coffee', 'bakery', 'shirts',
  'clothing', 'fashion', 'product', 'products', 'service', 'services', 'company', 'project',
  'website', 'android', 'flutter', 'shopify', 'webflow', 'squarespace', 'wordpress',
  'woocommerce', 'razorpay', 'cashfree', 'content', 'hosting', 'payment', 'payments',
  'gateway', 'account', 'accounts', 'profile', 'contact', 'booking', 'catalog', 'invoice',
  'support', 'feature', 'features', 'version', 'release', 'testing', 'delivery', 'timeline',
  'deadline', 'revision', 'revisions', 'feedback', 'approval', 'contract', 'proposal',
  'estimate', 'schedule', 'calendar', 'single', 'standard', 'attached', 'include', 'included',
  'includes', 'ownership', 'online', 'needed', 'required', 'setup', 'metadata', 'plugin',
  'accounting', 'software', 'listing', 'listings', 'scrape', 'morning', 'friday', 'wednesday',
  'monday', 'tuesday', 'thursday', 'saturday', 'sunday', 'today', 'tomorrow', 'sending',
  'final', 'brands', 'rules', 'system', 'output', 'ignore', 'previous', 'mark', 'everything',
  'confirmed', 'detail', 'details', 'pending', 'month', 'months', 'weeks', 'pages',
]);

export const SHORT_TYPO_MAP: Record<string, string> = {
  assap: 'asap',
  asapp: 'asap',
  'a.s.a.p': 'asap',
  'a.s.a.p.': 'asap',
  fastt: 'fast',
  fats: 'fast',
  sooon: 'soon',
  esay: 'easy',
  eazy: 'easy',
  begaa: 'bega',
  sikrm: 'seekiram',
  jldi: 'jaldi',
  jalddi: 'jaldi',
};

export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

export function tokenizeWithOffsets(text: string): TokenWithOffset[] {
  const tokens: TokenWithOffset[] = [];
  const re = /[A-Za-z][A-Za-z0-9'.-]{1,}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const cleaned = m[0].replace(/[.'-]+$/, '');
    if (cleaned.length < 2) continue;
    tokens.push({
      word: cleaned,
      lower: cleaned.toLowerCase(),
      start: m.index,
      end: m.index + cleaned.length,
    });
  }
  return tokens;
}

export function isTypoMatch(tokenLower: string, canonical: string): boolean {
  if (tokenLower === canonical) return false;
  if (BENIGN_STOP_WORDS.has(tokenLower)) return false;

  const shortHit = SHORT_TYPO_MAP[tokenLower];
  if (shortHit === canonical) return true;

  if (canonical.length < 5) return false;
  if (tokenLower[0] !== canonical[0]) return false;

  const maxDist = canonical.length >= 8 ? 2 : 1;
  if (Math.abs(tokenLower.length - canonical.length) > maxDist) return false;
  return damerauLevenshtein(tokenLower, canonical) <= maxDist;
}

export const FUZZY_PLATFORM_TARGETS: Array<{ canonical: string; display: string }> = [
  { canonical: 'wordpress', display: 'WordPress' },
  { canonical: 'woocommerce', display: 'WooCommerce' },
  { canonical: 'shopify', display: 'Shopify' },
  { canonical: 'webflow', display: 'Webflow' },
  { canonical: 'framer', display: 'Framer' },
  { canonical: 'squarespace', display: 'Squarespace' },
];

export const FUZZY_AMBIGUITY_TARGETS: FuzzyAmbiguityTarget[] = [
  {
    canonical: 'asap',
    term: 'ASAP',
    category: 'effort_time',
    isUrgencyCue: true,
    reason: 'No calendar deadline defined.',
    clarifyQuestion: 'What exact date do you need this live?',
  },
  {
    canonical: 'fast',
    term: 'fast',
    category: 'unquantified_perf',
    suppressNearNumber: true,
    reason: 'No latency or load-time target stated.',
    clarifyQuestion: 'What load-time target counts as "fast"?',
  },
  {
    canonical: 'soon',
    term: 'soon',
    category: 'effort_time',
    isUrgencyCue: true,
    reason: 'No concrete target date.',
    clarifyQuestion: 'What exact target date should we quote against?',
  },
  {
    canonical: 'easy',
    term: 'easy',
    category: 'effort_time',
    reason: 'Effort qualifier without scope bounds.',
    clarifyQuestion: 'Which manual steps should be removed?',
  },
  {
    canonical: 'modern',
    term: 'modern',
    category: 'subjective',
    reason: 'Subjective style label with no reference.',
    clarifyQuestion: 'Can you share 1 or 2 reference links for the style?',
  },
  {
    canonical: 'quickly',
    term: 'quickly',
    category: 'effort_time',
    isUrgencyCue: true,
    reason: 'Relative urgency word with no date.',
    clarifyQuestion: 'Which calendar date counts as "quickly"?',
  },
  {
    canonical: 'quick',
    term: 'quick',
    category: 'effort_time',
    isUrgencyCue: true,
    reason: 'Relative urgency word with no date.',
    clarifyQuestion: 'Which calendar date counts as "quick"?',
  },
  {
    canonical: 'simple',
    term: 'simple',
    category: 'effort_time',
    reason: 'Hides feature depth behind a small label.',
    clarifyQuestion: 'Which core features are required in Phase 1?',
  },
  {
    canonical: 'urgent',
    term: 'urgent',
    category: 'effort_time',
    isUrgencyCue: true,
    reason: 'Rush request without hard date.',
    clarifyQuestion: 'What is the hard launch date?',
  },
  {
    canonical: 'urgently',
    term: 'urgently',
    category: 'effort_time',
    isUrgencyCue: true,
    reason: 'Rush request without hard date.',
    clarifyQuestion: 'What is the hard launch date?',
  },
  {
    canonical: 'basic',
    term: 'basic',
    category: 'effort_time',
    reason: 'Unclear Phase 1 feature boundary.',
    clarifyQuestion: 'Which exact features are in scope for the basic version?',
  },
  {
    canonical: 'clean',
    term: 'clean',
    category: 'subjective',
    reason: 'Subjective layout descriptor.',
    clarifyQuestion: 'Can you share a reference matching what you call "clean"?',
  },
  {
    canonical: 'premium',
    term: 'premium',
    category: 'subjective',
    reason: 'Unmeasurable quality target.',
    clarifyQuestion: 'Does "premium" mean custom visuals, animations, or copy?',
  },
  {
    canonical: 'elegant',
    term: 'elegant',
    category: 'subjective',
    reason: 'Subjective aesthetic term.',
    clarifyQuestion: 'Which existing site reflects the look you want?',
  },
  {
    canonical: 'intuitive',
    term: 'intuitive',
    category: 'subjective',
    reason: 'Untestable usability word.',
    clarifyQuestion: 'Which 2 or 3 tasks must a first-time user complete?',
  },
  {
    canonical: 'seamless',
    term: 'seamless',
    category: 'subjective',
    reason: 'Vague integration quality word.',
    clarifyQuestion: 'Which steps must connect automatically?',
  },
  {
    canonical: 'professional',
    term: 'professional',
    category: 'subjective',
    reason: 'Subjective tone label.',
    clarifyQuestion: 'Do you have brand guidelines or references?',
  },
  {
    canonical: 'robust',
    term: 'robust',
    category: 'subjective',
    reason: 'Unquantified reliability label.',
    clarifyQuestion: 'Which failure cases or uptime target matter?',
  },
  {
    canonical: 'polished',
    term: 'polished',
    category: 'subjective',
    reason: 'Subjective finish bar.',
    clarifyQuestion: 'Which checks define sign-off?',
  },
  {
    canonical: 'flexible',
    term: 'flexible',
    category: 'unquantified_perf',
    reason: 'Open-ended configurability.',
    clarifyQuestion: 'Which settings must be editable without code?',
  },
  {
    canonical: 'scalable',
    term: 'scalable',
    category: 'unquantified_perf',
    suppressNearNumber: true,
    reason: 'Missing user or traffic target.',
    clarifyQuestion: 'How many concurrent users should it handle?',
  },
  {
    canonical: 'responsive',
    term: 'responsive',
    category: 'unquantified_perf',
    suppressNearNumber: true,
    reason: 'Missing target screen sizes.',
    clarifyQuestion: 'Which devices or viewport widths must be supported?',
  },
  {
    canonical: 'lightweight',
    term: 'lightweight',
    category: 'unquantified_perf',
    suppressNearNumber: true,
    reason: 'Missing size or performance floor.',
    clarifyQuestion: 'Is there a target bundle or memory limit?',
  },
  {
    canonical: 'optimized',
    term: 'optimized',
    category: 'unquantified_perf',
    suppressNearNumber: true,
    reason: 'Unspecified optimization target.',
    clarifyQuestion: 'Which metric should be optimized and to what target?',
  },
  {
    canonical: 'instantly',
    term: 'instantly',
    category: 'effort_time',
    suppressNearNumber: true,
    reason: 'Unbounded latency requirement.',
    clarifyQuestion: 'What maximum delay is acceptable?',
  },
  {
    canonical: 'frequently',
    term: 'frequently',
    category: 'effort_time',
    reason: 'Unquantified schedule interval.',
    clarifyQuestion: 'How often should this run?',
  },
  {
    canonical: 'smoothly',
    term: 'smoothly',
    category: 'effort_time',
    reason: 'Subjective runtime descriptor.',
    clarifyQuestion: 'Which devices or load numbers should we test?',
  },
  {
    canonical: 'several',
    term: 'several',
    category: 'weak_quantifier',
    reason: 'Indefinite quantity.',
    clarifyQuestion: 'What exact count should we scope for?',
  },
  {
    canonical: 'multiple',
    term: 'multiple',
    category: 'weak_quantifier',
    reason: 'Indefinite count.',
    clarifyQuestion: 'How many exact items or roles are needed?',
  },
  {
    canonical: 'sufficient',
    term: 'sufficient',
    category: 'weak_quantifier',
    reason: 'No measurable pass/fail target.',
    clarifyQuestion: 'What number defines "sufficient"?',
  },
  {
    canonical: 'adequate',
    term: 'adequate',
    category: 'weak_quantifier',
    reason: 'Unverifiable threshold.',
    clarifyQuestion: 'What metric verifies handover?',
  },
  {
    canonical: 'ideally',
    term: 'ideally',
    category: 'open_scope',
    reason: 'Preference rather than firm requirement.',
    clarifyQuestion: 'Is this mandatory for launch or optional?',
  },
  {
    canonical: 'optionally',
    term: 'optionally',
    category: 'open_scope',
    reason: 'Optional scope affects pricing.',
    clarifyQuestion: 'Quote this as an add-on or leave out of Phase 1?',
  },
  {
    canonical: 'perfect',
    term: 'perfect',
    category: 'absolute',
    reason: 'No testable sign-off criteria.',
    clarifyQuestion: 'Which acceptance checks define sign-off?',
  },
  {
    canonical: 'completely',
    term: 'completely',
    category: 'absolute',
    reason: 'Unbounded completeness claim.',
    clarifyQuestion: 'Which checklist marks this done?',
  },
  {
    canonical: 'jaldi',
    term: 'jaldi',
    category: 'hinglish_cue',
    isUrgencyCue: true,
    reason: 'Vague deadline cue.',
    clarifyQuestion: 'What exact calendar date do you need delivery?',
  },
  {
    canonical: 'jugaad',
    term: 'jugaad',
    category: 'hinglish_cue',
    reason: 'Informal workaround hides reliability risk.',
    clarifyQuestion: 'Temporary demo workaround or maintainable build?',
  },
  {
    canonical: 'sasta',
    term: 'sasta',
    category: 'hinglish_cue',
    reason: 'Low-cost cue without budget cap.',
    clarifyQuestion: 'What is your maximum budget?',
  },
  {
    canonical: 'seekiram',
    term: 'seekiram',
    category: 'hinglish_cue',
    isUrgencyCue: true,
    reason: 'Vague deadline cue (Tanglish).',
    clarifyQuestion: 'What exact calendar date do you need delivery?',
  },
  {
    canonical: 'vegam',
    term: 'vegam',
    category: 'hinglish_cue',
    isUrgencyCue: true,
    reason: 'Vague deadline cue (Manglish).',
    clarifyQuestion: 'What exact calendar date do you need delivery?',
  },
  {
    canonical: 'pettennu',
    term: 'pettennu',
    category: 'hinglish_cue',
    isUrgencyCue: true,
    reason: 'Vague deadline cue (Manglish).',
    clarifyQuestion: 'What exact calendar date do you need delivery?',
  },
  {
    canonical: 'twaraga',
    term: 'twaraga',
    category: 'hinglish_cue',
    isUrgencyCue: true,
    reason: 'Vague deadline cue (Tenglish).',
    clarifyQuestion: 'What exact calendar date do you need delivery?',
  },
  {
    canonical: 'tondaraga',
    term: 'tondaraga',
    category: 'hinglish_cue',
    isUrgencyCue: true,
    reason: 'Vague deadline cue (Tenglish).',
    clarifyQuestion: 'What exact calendar date do you need delivery?',
  },
  {
    canonical: 'begane',
    term: 'begane',
    category: 'hinglish_cue',
    isUrgencyCue: true,
    reason: 'Vague deadline cue (Kanglish).',
    clarifyQuestion: 'What exact calendar date do you need delivery?',
  },
];
