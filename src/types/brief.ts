export type DomainId =
  | 'website'
  | 'webapp'
  | 'design'
  | 'automation'
  | 'content'
  | 'backend';

export type RequirementStatus = 'confirmed' | 'unclear' | 'missing';

export type RequirementCategory =
  | 'Deliverable'
  | 'Feature'
  | 'Constraint'
  | 'Date'
  | 'Responsibility';

export type ImpactTier = 'blocker' | 'high' | 'medium';

export type SmellCategory =
  | 'subjective'
  | 'effort_time'
  | 'weak_quantifier'
  | 'open_scope'
  | 'absolute'
  | 'unquantified_perf'
  | 'hinglish_cue'
  | 'ambiguous_date'
  | 'timeline_conflict'
  | 'deferred_decision'
  | 'prompt_injection';

export type ExtractionSource = 'local' | 'cloud_ai';

export type CustomTermKind = 'unclear' | 'deadline' | 'confirmed' | 'exclude';

export interface CustomTermEntry {
  id: string;
  term: string;
  kind: CustomTermKind;
  fieldKey?: string;
  meaning?: string;
}

export interface ParsedTurn {
  index: number;
  start: number;
  end: number;
  sender: string | null;
  timestamp: string | null;
  isFreelancer: boolean;
  bodyStart: number;
  bodyEnd: number;
  bodyText: string;
}

export interface DomainRouteScore {
  domain: DomainId;
  score: number;
  matchedKeywords: string[];
}

export interface ExtractedItem {
  id: string;
  fieldKey: string;
  category: RequirementCategory;
  label: string;
  status: RequirementStatus;
  impactTier: ImpactTier;
  normalizedValue: string;
  verbatimQuote: string | null;
  startOffset: number | null;
  endOffset: number | null;
  messageIndex: number | null;
  smellCategory?: SmellCategory;
  reason: string;
  source: ExtractionSource;
  suggestedQuestionId?: string;
  supersededQuote?: string | null;
  supersededValue?: string | null;
  manualOverride?: RequirementStatus;
  editedByUser?: boolean;
  customTerm?: boolean;
  cloudUpdated?: boolean;
}

export interface BriefField {
  id: string;
  fieldKey: string;
  label: string;
  category: RequirementCategory;
  impactTier: ImpactTier;
  value: string;
  isTbc: boolean;
  tbcText: string;
  status: RequirementStatus;
  linkedItemId?: string;
  editedByUser: boolean;
  sourceQuote?: string | null;
  cloudUpdated?: boolean;
}

export interface DeliverableItem {
  id: string;
  text: string;
  confirmed: boolean;
  checked: boolean;
  linkedItemId?: string;
  userAdded?: boolean;
}

export interface ClientQuestion {
  id: string;
  fieldKeys: string[];
  priority: number;
  tier: ImpactTier;
  text: string;
  reason: string;
  editedByUser?: boolean;
}

export interface RejectedClaim {
  id: string;
  attemptedSummary: string;
  attemptedQuote: string;
  rejectionReason:
    | 'quote_not_found'
    | 'paraphrased_or_typo_altered'
    | 'missing_negation'
    | 'superseded_turn'
    | 'ungrounded_assumption';
  source: 'local' | 'cloud_ai' | 'baseline_diff';
  detail: string;
}

export interface RiskBreakdown {
  score: number;
  band: 'ready' | 'clarify' | 'high';
  bandLabel: string;
  weightedGaps: number;
  maxWeight: number;
  missingBlockers: number;
  missingHigh: number;
  missingMedium: number;
  unclearCount: number;
  confirmedCount: number;
  missingCount: number;
}

export interface PiiEntity {
  id: string;
  type: 'email' | 'phone' | 'upi' | 'gstin' | 'pan' | 'aadhaar' | 'ifsc' | 'bank_account' | 'token_url';
  label: string;
  original: string;
  placeholder: string;
  start: number;
  end: number;
}

export interface RedactionResult {
  redactedText: string;
  entities: PiiEntity[];
  offsetMap: Array<{
    redactedStart: number;
    redactedEnd: number;
    originalStart: number;
    originalEnd: number;
  }>;
}

export interface AuditLog {
  localDurationMs: number;
  cloudDurationMs: number | null;
  cloudModel: string | null;
  cloudStatus: 'idle' | 'ok' | 'unavailable' | 'rate_limited' | 'error';
  cloudMessage: string | null;
  verifiedQuotes: number;
  rejectedClaims: RejectedClaim[];
  injectionSignals: string[];
  dateClashes: Array<{
    quote: string;
    usInterpretation: string;
    gbInterpretation: string;
  }>;
  supersededOverrides: Array<{
    fieldKey: string;
    label: string;
    previousValue: string;
    previousQuote: string;
    finalValue: string;
    finalQuote: string;
  }>;
  ignoredTermsCount: number;
}

export interface BaselineClaim {
  id: string;
  field: string;
  value: string;
  invented: boolean;
  reason: string;
}

export type NaiveClaim = BaselineClaim;

export interface BaselineDiffResult {
  source: 'local_simulation' | 'cloud_llm';
  summary: string;
  claims: BaselineClaim[];
  inventionCount: number;
}

export interface ReviewResult {
  rawInput: string;
  normalizedInput: string;
  turns: ParsedTurn[];
  domain: DomainId;
  autoDetectedDomain: DomainId;
  domainScores: DomainRouteScore[];
  isMixedDomain: boolean;
  items: ExtractedItem[];
  briefFields: BriefField[];
  deliverables: DeliverableItem[];
  questions: ClientQuestion[];
  deferredExclusionsCount: number;
  risk: RiskBreakdown;
  auditLog: AuditLog;
  baselineDiff: BaselineDiffResult;
  naiveBaseline: BaselineDiffResult;
  analyzedAt: string;
}

export interface ConsentRecord {
  timestamp: string;
  entityCount: number;
  entityTypes: string[];
  payloadChars: number;
}

export interface ChecklistFieldDef {
  key: string;
  label: string;
  category: RequirementCategory;
  impactTier: ImpactTier;
  tbcText: string;
  questionCluster: string;
  questionTemplate: string;
  whyItMatters: string;
  patterns: RegExp[];
  valueExtractor?: (matchText: string, clause: string) => string;
  deliverableTemplate?: (value: string) => string;
}

export interface DomainConfig {
  id: DomainId;
  label: string;
  shortLabel: string;
  standardRef: string;
  routingKeywords: Array<{ pattern: RegExp; term: string; weight: number }>;
  fields: ChecklistFieldDef[];
}

export interface BenchmarkSample {
  id: string;
  shortTitle: string;
  channel: string;
  expectedDomain: DomainId;
  tags: string[];
  text: string;
  description: string;
}
