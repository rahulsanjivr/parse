import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuditList } from './components/AuditList';
import { BriefSheet } from './components/BriefSheet';
import { ClientConfirmView } from './components/ClientConfirmView';
import { DiffView } from './components/DiffView';
import { HelpDialog } from './components/HelpDialog';
import {
  ArrowRightIcon,
  AuditIcon,
  BriefIcon,
  QueriesIcon,
  SourceIcon,
} from './components/Icons';
import { ImportOcrDialog } from './components/ImportOcrDialog';
import { PrintReport } from './components/PrintReport';
import { PrivacyDialog } from './components/PrivacyDialog';
import { QueriesPane } from './components/QueriesPane';
import { ReadinessBar, ScoreDelta } from './components/ReadinessBar';
import { SourcePane } from './components/SourcePane';
import { TasksList } from './components/TasksList';
import { TopBar } from './components/TopBar';
import { analyzeRequest, buildDerivedState } from './engine/analyze';
import { runCloudPass } from './engine/cloudPass';
import { mergeGlossaryEntries, parseGlossaryInput } from './engine/customGlossary';
import {
  formatFullBriefJson,
  formatFullBriefMarkdown,
  formatFullBriefWhatsApp,
  formatQuestionsMarkdown,
  formatQuestionsWhatsApp,
} from './engine/exporters';
import { ensurePosEngineLoaded } from './engine/extractLocal';
import {
  classifyImportFile,
  importPdfFile,
  importTextFile,
  PreparedOcrImage,
  prepareImageForOcr,
  requestCloudOcr,
  validateImportSize,
} from './engine/fileImport';
import { redactPii } from './engine/piiRedactor';
import { buildClientQuestions } from './engine/questionBuilder';
import { calculateRisk } from './engine/riskMeter';
import {
  buildConfirmUrl,
  buildSharePayload,
  decodeSharePayload,
  encodeSharePayload,
  SharePayloadV1,
} from './engine/shareLink';
import {
  appendConsentRecord,
  clearSavedWorkspace,
  loadCustomGlossary,
  loadSavedWorkspace,
  saveCustomGlossary,
  saveWorkspace,
  useTheme,
} from './hooks/usePersistedWorkspace';
import {
  BaselineClaim,
  CustomTermEntry,
  CustomTermKind,
  DomainId,
  ExtractedItem,
  RequirementStatus,
  ReviewResult,
} from './types/brief';

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy execCommand copy.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'sr-only';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export default function App() {
  const { dark, toggleTheme } = useTheme();
  const initialSaved = useMemo(() => loadSavedWorkspace(), []);
  const [customTerms, setCustomTerms] = useState<CustomTermEntry[]>(() => loadCustomGlossary());

  const [draftText, setDraftText] = useState<string>(initialSaved.rawInput);
  const [domainOverride, setDomainOverride] = useState<DomainId | null>(initialSaved.domainOverride);
  const [review, setReview] = useState<ReviewResult | null>(() =>
    initialSaved.rawInput.trim()
      ? analyzeRequest(initialSaved.rawInput, {
          overrideDomain: initialSaved.domainOverride ?? undefined,
          customTerms: loadCustomGlossary(),
        })
      : null,
  );
  const [isEditingSource, setIsEditingSource] = useState<boolean>(!initialSaved.rawInput.trim());
  const [validationError, setValidationError] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [activeRightTab, setActiveRightTab] = useState<'audit' | 'brief' | 'questions'>('audit');
  const [viewMode, setViewMode] = useState<'strict' | 'compare'>('strict');
  const [cloudOpen, setCloudOpen] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [scoreDelta, setScoreDelta] = useState<ScoreDelta | null>(null);
  const [confirmPayload, setConfirmPayload] = useState<SharePayloadV1 | null>(null);
  const [pendingOcr, setPendingOcr] = useState<PreparedOcrImage | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [importBusy, setImportBusy] = useState(false);

  const auditContainerRef = useRef<HTMLPreElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);
  const importSeqRef = useRef(0);

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => {
        void ensurePosEngineLoaded();
      }, { timeout: 2000 });
      return () => {
        if (typeof win.cancelIdleCallback === 'function') win.cancelIdleCallback(idleId);
      };
    }
    const timerId = window.setTimeout(() => {
      void ensurePosEngineLoaded();
    }, 600);
    return () => window.clearTimeout(timerId);
  }, []);

  const selectRightTab = useCallback((tab: 'audit' | 'brief' | 'questions') => {
    setActiveRightTab(tab);
    rightScrollRef.current?.scrollTo({ top: 0 });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      abortRef.current?.abort();
      ocrAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const syncHash = () => {
      const hash = window.location.hash || '';
      if (!hash.startsWith('#confirm=')) {
        if (active) setConfirmPayload(null);
        return;
      }
      const token = hash.slice('#confirm='.length);
      void decodeSharePayload(token).then((decoded) => {
        if (!active) return;
        if (decoded) {
          setConfirmPayload(decoded);
        } else {
          setConfirmPayload(null);
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          showToast('Invalid or expired client link.');
        }
      });
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => {
      active = false;
      window.removeEventListener('hashchange', syncHash);
    };
  }, [showToast]);

  const handleExitConfirm = useCallback(() => {
    setConfirmPayload(null);
    if (window.location.hash.startsWith('#confirm=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const runAnalysis = useCallback(
    (text: string, override?: DomainId | null, termsOverride?: CustomTermEntry[]) => {
      const trimmed = text.trim();
      if (!trimmed) {
        setValidationError('Paste source text or pick a sample.');
        return;
      }
      setValidationError(null);
      const nextOverride = override === undefined ? null : override;
      const result = analyzeRequest(text, {
        overrideDomain: nextOverride ?? undefined,
        customTerms: termsOverride ?? customTerms,
      });
      setDomainOverride(nextOverride);
      setReview(result);
      setScoreDelta(null);
      setDraftText(text);
      setIsEditingSource(false);
      setActiveItemId(null);
      setActiveRightTab('audit');
      setViewMode('strict');
      saveWorkspace({ rawInput: text, domainOverride: nextOverride });
    },
    [customTerms],
  );

  const handleInsertExample = useCallback((sampleText: string) => {
    abortRef.current?.abort();
    setReview(null);
    setScoreDelta(null);
    setDraftText(sampleText);
    setDomainOverride(null);
    setValidationError(null);
    setActiveItemId(null);
    setActiveRightTab('audit');
    setViewMode('strict');
    setIsEditingSource(true);
    saveWorkspace({ rawInput: sampleText, domainOverride: null });
  }, []);

  const handleAddCustomTerms = useCallback(
    (raw: string, kind: CustomTermKind, fieldKey?: string) => {
      const parsed = parseGlossaryInput(raw, kind, fieldKey);
      if (parsed.length === 0) return;
      const next = mergeGlossaryEntries(customTerms, parsed);
      setCustomTerms(next);
      saveCustomGlossary(next);
      showToast(`Saved ${parsed.length} term${parsed.length === 1 ? '' : 's'}`);
      if (review) {
        setReview(
          analyzeRequest(review.rawInput, {
            overrideDomain: domainOverride ?? undefined,
            customTerms: next,
          }),
        );
      }
    },
    [customTerms, domainOverride, review, showToast],
  );

  const handleRemoveCustomTerm = useCallback(
    (id: string) => {
      const next = customTerms.filter((t) => t.id !== id);
      setCustomTerms(next);
      saveCustomGlossary(next);
      if (review) {
        setReview(
          analyzeRequest(review.rawInput, {
            overrideDomain: domainOverride ?? undefined,
            customTerms: next,
          }),
        );
      }
    },
    [customTerms, domainOverride, review],
  );

  const handleDomainChange = useCallback(
    (nextDomain: DomainId) => {
      if (!review) return;
      const next = analyzeRequest(review.rawInput, {
        overrideDomain: nextDomain,
        customTerms,
      });
      setDomainOverride(nextDomain);
      setReview(next);
      setScoreDelta(null);
      setActiveItemId(null);
      setActiveRightTab('audit');
      saveWorkspace({ rawInput: review.rawInput, domainOverride: nextDomain });
    },
    [review, customTerms],
  );

  const handleOverrideStatus = useCallback((itemId: string, nextStatus: RequirementStatus) => {
    setReview((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((it) =>
        it.id === itemId ? { ...it, status: nextStatus, manualOverride: nextStatus } : it,
      );
      const { briefFields, deliverables } = buildDerivedState(prev.domain, items);
      const risk = calculateRisk(prev.domain, items);
      const { questions, deferredExclusionsCount } = buildClientQuestions(
        prev.domain,
        items,
        prev.auditLog.dateClashes,
      );
      return {
        ...prev,
        items,
        briefFields,
        deliverables,
        risk,
        questions,
        deferredExclusionsCount,
      };
    });
  }, []);

  const handleEditAuditItem = useCallback((itemId: string, value: string) => {
    setReview((prev) => {
      if (!prev) return prev;
      const target = prev.items.find((it) => it.id === itemId);
      if (!target) return prev;
      const isCanonicalField = prev.briefFields.some((f) => f.fieldKey === target.fieldKey);
      const trimmed = value.trim();
      const isTbcEdit = !trimmed || /^to be confirmed\b/i.test(trimmed) || /^tbc$/i.test(trimmed);
      let nextStatus: RequirementStatus = target.status;
      let nextManualOverride = target.manualOverride;
      if (isCanonicalField && !isTbcEdit && (target.status === 'missing' || target.status === 'unclear')) {
        nextStatus = 'confirmed';
        nextManualOverride = 'confirmed';
      } else if (isCanonicalField && isTbcEdit && target.status !== 'missing') {
        nextStatus = 'unclear';
        nextManualOverride = 'unclear';
      }
      const items = prev.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              normalizedValue: isCanonicalField ? (isTbcEdit ? it.normalizedValue : trimmed) : value,
              status: nextStatus,
              editedByUser: true,
              manualOverride: nextManualOverride,
            }
          : it,
      );
      const { briefFields: freshFields, deliverables: freshDeliverables } = buildDerivedState(
        prev.domain,
        items,
      );
      const editedMap = new Map(
        prev.briefFields
          .filter((f) => f.editedByUser && f.fieldKey !== target.fieldKey)
          .map((f) => [f.id, f]),
      );
      const briefFields = freshFields.map((f) =>
        f.fieldKey === target.fieldKey
          ? isCanonicalField
            ? {
                ...f,
                value: isTbcEdit ? '' : trimmed,
                isTbc: isTbcEdit,
                status: nextStatus,
                editedByUser: true,
              }
            : { ...f, editedByUser: true }
          : editedMap.get(f.id) ?? f,
      );
      const checkedMap = new Map(prev.deliverables.map((d) => [d.id, d.checked]));
      const userAdded = prev.deliverables.filter((d) => d.userAdded);
      const deliverables = [
        ...freshDeliverables.map((d) =>
          checkedMap.has(d.id) ? { ...d, checked: checkedMap.get(d.id)! } : d,
        ),
        ...userAdded,
      ];
      const risk = calculateRisk(prev.domain, items);
      const { questions: freshQuestions, deferredExclusionsCount } = buildClientQuestions(
        prev.domain,
        items,
        prev.auditLog.dateClashes,
      );
      const editedQMap = new Map(prev.questions.filter((q) => q.editedByUser).map((q) => [q.id, q]));
      const questions = freshQuestions.map((q) => editedQMap.get(q.id) ?? q);
      return {
        ...prev,
        items,
        briefFields,
        deliverables,
        risk,
        questions,
        deferredExclusionsCount,
      };
    });
  }, []);

  const handleUpdateBriefField = useCallback((fieldId: string, value: string, isTbc: boolean) => {
    setReview((prev) => {
      if (!prev) return prev;
      const targetField = prev.briefFields.find((f) => f.id === fieldId);
      if (!targetField) return prev;
      const nextStatus: RequirementStatus = isTbc ? 'unclear' : 'confirmed';
      const briefFields = prev.briefFields.map((f) =>
        f.id === fieldId
          ? {
              ...f,
              value: isTbc ? '' : value,
              isTbc,
              status: nextStatus,
              editedByUser: true,
            }
          : f,
      );
      let synced = false;
      const items = prev.items.map((it) => {
        if (synced) return it;
        const matches = targetField.linkedItemId
          ? it.id === targetField.linkedItemId
          : it.fieldKey === targetField.fieldKey;
        if (!matches) return it;
        synced = true;
        return {
          ...it,
          normalizedValue: isTbc ? targetField.tbcText : value,
          status: nextStatus,
          manualOverride: nextStatus,
          editedByUser: true,
        };
      });
      const { deliverables: freshDeliverables } = buildDerivedState(prev.domain, items);
      const checkedMap = new Map(prev.deliverables.map((d) => [d.id, d.checked]));
      const userAdded = prev.deliverables.filter((d) => d.userAdded);
      const deliverables = [
        ...freshDeliverables.map((d) =>
          checkedMap.has(d.id) ? { ...d, checked: checkedMap.get(d.id)! } : d,
        ),
        ...userAdded,
      ];
      const risk = calculateRisk(prev.domain, items);
      const { questions: freshQuestions, deferredExclusionsCount } = buildClientQuestions(
        prev.domain,
        items,
        prev.auditLog.dateClashes,
      );
      const editedQMap = new Map(prev.questions.filter((q) => q.editedByUser).map((q) => [q.id, q]));
      const questions = freshQuestions.map((q) => editedQMap.get(q.id) ?? q);
      return {
        ...prev,
        items,
        briefFields,
        deliverables,
        risk,
        questions,
        deferredExclusionsCount,
      };
    });
  }, []);

  const handleToggleDeliverable = useCallback((id: string) => {
    setReview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: prev.deliverables.map((d) =>
          d.id === id ? { ...d, checked: !d.checked } : d,
        ),
      };
    });
  }, []);

  const handleAddDeliverable = useCallback((text: string) => {
    setReview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: [
          ...prev.deliverables,
          {
            id: `del-user-${Date.now()}`,
            text,
            confirmed: true,
            checked: true,
            userAdded: true,
          },
        ],
      };
    });
  }, []);

  const handleRemoveDeliverable = useCallback((id: string) => {
    setReview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        deliverables: prev.deliverables.filter((d) => d.id !== id),
      };
    });
  }, []);

  const handleUpdateQuestion = useCallback((id: string, text: string) => {
    setReview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        questions: prev.questions.map((q) =>
          q.id === id ? { ...q, text, editedByUser: true } : q,
        ),
      };
    });
  }, []);

  const handleSelectFromSource = useCallback((itemId: string) => {
    setActiveItemId(itemId);
    setActiveRightTab('audit');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(`card-${itemId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    });
  }, []);

  const handleSelectFromCard = useCallback((item: ExtractedItem) => {
    setActiveItemId(item.id);
    const container = auditContainerRef.current;
    if (!container || item.startOffset === null || item.endOffset === null) return;
    const scrollHost = container.closest('.pane-left') as HTMLElement | null;
    const textNode = container.firstChild;
    if (textNode && textNode.nodeType === Node.TEXT_NODE) {
      const len = textNode.textContent?.length ?? 0;
      if (item.startOffset >= 0 && item.endOffset <= len && item.endOffset > item.startOffset) {
        try {
          const range = document.createRange();
          range.setStart(textNode, item.startOffset);
          range.setEnd(textNode, item.endOffset);
          const rect = range.getBoundingClientRect();
          if (scrollHost && scrollHost.scrollHeight > scrollHost.clientHeight + 2) {
            const hostRect = scrollHost.getBoundingClientRect();
            if (rect.top < hostRect.top + 24 || rect.bottom > hostRect.bottom - 24) {
              scrollHost.scrollBy({
                top: rect.top - hostRect.top - hostRect.height * 0.3,
                behavior: 'smooth',
              });
            }
          } else if (rect.top < 72 || rect.bottom > window.innerHeight - 40) {
            window.scrollBy({
              top: rect.top - window.innerHeight * 0.32,
              behavior: 'smooth',
            });
          }
          return;
        } catch {
          // Fall back to element scroll below.
        }
      }
    }
    const target = container.querySelector<HTMLElement>(`[data-item-id="${item.id}"]`);
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const redaction = useMemo(
    () => redactPii(review?.normalizedInput ?? ''),
    [review?.normalizedInput],
  );

  const handleConfirmCloudSend = useCallback(async () => {
    if (!review) return;
    setCloudOpen(false);
    setCloudLoading(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    appendConsentRecord({
      timestamp: new Date().toISOString(),
      entityCount: redaction.entities.length,
      entityTypes: Array.from(new Set(redaction.entities.map((e) => e.type))),
      payloadChars: redaction.redactedText.length,
    });

    const cloud = await runCloudPass(
      review.normalizedInput,
      redaction,
      review.domain,
      controller.signal,
    );
    setCloudLoading(false);

    setReview((prev) => {
      if (!prev) return prev;
      const existingQuotes = new Set(
        prev.items.map((i) => `${i.fieldKey}:${(i.verbatimQuote ?? '').toLowerCase()}`),
      );
      const existingSpans = prev.items.filter(
        (i): i is ExtractedItem & { startOffset: number; endOffset: number } =>
          i.startOffset !== null && i.endOffset !== null,
      );
      const mergedCloudItems = cloud.verifiedItems
        .filter((ci) => {
          if (existingQuotes.has(`${ci.fieldKey}:${(ci.verbatimQuote ?? '').toLowerCase()}`)) {
            return false;
          }
          if (ci.startOffset !== null && ci.endOffset !== null) {
            const overlaps = existingSpans.some(
              (es) => ci.startOffset! < es.endOffset && ci.endOffset! > es.startOffset,
            );
            if (overlaps) return false;
          }
          return true;
        })
        .map((ci) => ({ ...ci, cloudUpdated: true }));
      const upgradedFieldKeys = new Set(
        mergedCloudItems
          .filter((ci) => ci.status === 'confirmed' || ci.status === 'unclear')
          .map((ci) => ci.fieldKey),
      );
      const retainedLocalItems = prev.items.filter(
        (li) => !(li.status === 'missing' && upgradedFieldKeys.has(li.fieldKey)),
      );
      const nextItems = [...retainedLocalItems, ...mergedCloudItems];
      const { briefFields: freshFields, deliverables: freshDeliverables } = buildDerivedState(
        prev.domain,
        nextItems,
      );
      const { questions: freshQuestions, deferredExclusionsCount } = buildClientQuestions(
        prev.domain,
        nextItems,
        prev.auditLog.dateClashes,
      );
      const editedFieldMap = new Map(
        prev.briefFields.filter((f) => f.editedByUser).map((f) => [f.id, f]),
      );
      const nextBriefFields = freshFields.map((f) => editedFieldMap.get(f.id) ?? f);
      const checkedMap = new Map(prev.deliverables.map((d) => [d.id, d.checked]));
      const userAddedDeliverables = prev.deliverables.filter((d) => d.userAdded);
      const nextDeliverables = [
        ...freshDeliverables.map((d) =>
          checkedMap.has(d.id) ? { ...d, checked: checkedMap.get(d.id)! } : d,
        ),
        ...userAddedDeliverables,
      ];
      const editedQuestionMap = new Map(
        prev.questions.filter((q) => q.editedByUser).map((q) => [q.id, q]),
      );
      const nextQuestions = freshQuestions.map((q) => editedQuestionMap.get(q.id) ?? q);
      const nextAudit = {
        ...prev.auditLog,
        cloudDurationMs: cloud.durationMs,
        cloudModel: cloud.model,
        cloudStatus: cloud.status,
        cloudMessage: cloud.message,
        verifiedQuotes: nextItems.filter((i) => i.verbatimQuote !== null).length,
        rejectedClaims: [...prev.auditLog.rejectedClaims, ...cloud.rejectedClaims],
      };
      const cloudCompat = cloud as {
        baselineClaims?: BaselineClaim[] | null;
        naiveClaims?: BaselineClaim[] | null;
      };
      const cloudBaselineClaims: BaselineClaim[] | null =
        cloudCompat.baselineClaims ?? cloudCompat.naiveClaims ?? null;
      const nextBaseline = cloudBaselineClaims
        ? (() => {
            const invented = cloudBaselineClaims.filter((c) => c.invented).length;
            return {
              source: 'cloud_llm' as const,
              summary: `Standard unverified response returned ${invented} ungrounded claim${invented === 1 ? '' : 's'}.`,
              claims: cloudBaselineClaims,
              inventionCount: invented,
            };
          })()
        : prev.baselineDiff;
      return {
        ...prev,
        items: nextItems,
        briefFields: nextBriefFields,
        deliverables: nextDeliverables,
        questions: nextQuestions,
        deferredExclusionsCount,
        risk: calculateRisk(prev.domain, nextItems),
        auditLog: nextAudit,
        baselineDiff: nextBaseline,
      };
    });

    showToast(cloud.message);
  }, [review, redaction, showToast]);

  const handleResetAll = useCallback(() => {
    abortRef.current?.abort();
    ocrAbortRef.current?.abort();
    setReview(null);
    setScoreDelta(null);
    setDraftText('');
    setDomainOverride(null);
    setIsEditingSource(true);
    setValidationError(null);
    setActiveItemId(null);
    setActiveRightTab('audit');
    setViewMode('strict');
    setPendingOcr(null);
    setOcrError(null);
    clearSavedWorkspace();
  }, []);

  const handleCopy = useCallback(
    async (content: string, label: string) => {
      const ok = await copyTextSafely(content);
      showToast(ok ? `Copied ${label}` : 'Clipboard unavailable — select and copy manually.');
    },
    [showToast],
  );

  const handleAppendReply = useCallback(
    (replyText: string) => {
      if (!review) return;
      const trimmed = replyText.trim();
      if (!trimmed) return;
      const firstLine = trimmed.split('\n')[0] ?? '';
      const hasHeader =
        /^(?:\[|\d{1,4}[/.-]|From:|Sender:|Client:|Me:|You:|Freelancer:|Builder:|Update:|Follow[- ]?up:)/i.test(
          firstLine.trim(),
        );
      const block = hasHeader ? trimmed : `Client: ${trimmed}`;
      const nextRaw = `${review.rawInput.trimEnd()}\n\n${block}`;
      const next = analyzeRequest(nextRaw, {
        overrideDomain: domainOverride ?? undefined,
        customTerms,
      });
      const resolvedCount = review.briefFields.filter(
        (f) => f.isTbc && next.briefFields.some((nf) => nf.fieldKey === f.fieldKey && !nf.isTbc),
      ).length;
      setScoreDelta({
        prevScore: review.risk.score,
        nextScore: next.risk.score,
        resolvedCount,
      });
      setReview(next);
      setDraftText(nextRaw);
      setActiveItemId(null);
      setViewMode('strict');
      saveWorkspace({ rawInput: nextRaw, domainOverride });
      showToast(`Reply applied (${review.risk.score} → ${next.risk.score})`);
    },
    [review, domainOverride, customTerms, showToast],
  );

  const handleShareLink = useCallback(async () => {
    if (!review) return;
    try {
      const payload = buildSharePayload(review);
      const token = await encodeSharePayload(payload);
      const url = buildConfirmUrl(token);
      const ok = await copyTextSafely(url);
      showToast(ok ? 'Copied client link (PII redacted)' : 'Clipboard unavailable — copy link manually.');
    } catch {
      showToast('Could not generate client link.');
    }
  }, [review, showToast]);

  const applyImportedText = useCallback(
    (text: string, message: string) => {
      abortRef.current?.abort();
      setReview(null);
      setScoreDelta(null);
      setDraftText(text);
      setDomainOverride(null);
      setValidationError(null);
      setActiveItemId(null);
      setActiveRightTab('audit');
      setViewMode('strict');
      setIsEditingSource(true);
      saveWorkspace({ rawInput: text, domainOverride: null });
      showToast(message);
    },
    [showToast],
  );

  const handleImportFile = useCallback(
    async (file: File) => {
      const sizeErr = validateImportSize(file);
      if (sizeErr) {
        showToast(sizeErr);
        return;
      }
      const kind = classifyImportFile(file);
      if (kind === 'unsupported') {
        showToast('Unsupported file type. Use PDF, PNG, JPG, WebP, TXT, MD, EML, or CSV.');
        return;
      }
      const seq = ++importSeqRef.current;
      setImportBusy(true);
      setValidationError(null);
      try {
        if (kind === 'text') {
          const text = await importTextFile(file);
          if (seq !== importSeqRef.current) return;
          if (!text.trim()) {
            showToast('Imported file contains no readable text.');
            return;
          }
          applyImportedText(
            text,
            `Imported ${text.length.toLocaleString('en-US')} chars from ${file.name} (local)`,
          );
          return;
        }
        if (kind === 'pdf') {
          const res = await importPdfFile(file);
          if (seq !== importSeqRef.current) return;
          if (res.kind === 'text') {
            applyImportedText(
              res.text,
              `Imported ${res.text.length.toLocaleString('en-US')} chars from ${file.name} (${res.pageCount}p PDF, local)`,
            );
          } else {
            setOcrError(null);
            setPendingOcr({
              previewDataUrl: res.previewDataUrl,
              width: res.width,
              height: res.height,
              fileName: file.name,
              isScannedPdf: true,
              pageCount: res.pageCount,
            });
          }
          return;
        }
        const prepared = await prepareImageForOcr(file);
        if (seq !== importSeqRef.current) return;
        setOcrError(null);
        setPendingOcr(prepared);
      } catch (err) {
        if (seq !== importSeqRef.current) return;
        showToast(err instanceof Error ? err.message : 'Could not import file.');
      } finally {
        if (seq === importSeqRef.current) setImportBusy(false);
      }
    },
    [applyImportedText, showToast],
  );

  const handleConfirmOcr = useCallback(async () => {
    if (!pendingOcr) return;
    setOcrLoading(true);
    setOcrError(null);
    ocrAbortRef.current?.abort();
    const controller = new AbortController();
    ocrAbortRef.current = controller;
    try {
      const result = await requestCloudOcr(
        pendingOcr.previewDataUrl,
        pendingOcr.fileName,
        controller.signal,
      );
      const name = pendingOcr.fileName;
      setPendingOcr(null);
      applyImportedText(
        result.text,
        `Transcribed ${result.text.length.toLocaleString('en-US')} chars from ${name}`,
      );
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setOcrError(err instanceof Error ? err.message : 'OCR extraction failed.');
    } finally {
      setOcrLoading(false);
    }
  }, [pendingOcr, applyImportedText]);

  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  if (confirmPayload) {
    return (
      <>
        <ClientConfirmView
          payload={confirmPayload}
          dark={dark}
          onToggleTheme={toggleTheme}
          onCopyReply={(text) => void handleCopy(text, 'confirmation reply')}
          onOpenWorkspace={handleExitConfirm}
        />
        <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
          {toast && <div className="toast-msg">{toast}</div>}
        </div>
      </>
    );
  }

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to workspace
      </a>

      <TopBar
        hasReview={Boolean(review)}
        domain={review?.domain ?? 'website'}
        autoDetectedDomain={review?.autoDetectedDomain ?? 'website'}
        isDomainOverridden={Boolean(domainOverride)}
        viewMode={viewMode}
        cloudLoading={cloudLoading}
        dark={dark}
        onDomainChange={handleDomainChange}
        onViewModeChange={setViewMode}
        onOpenCloud={() => setCloudOpen(true)}
        onOpenGuide={() => setGuideOpen(true)}
        onToggleTheme={toggleTheme}
        onResetAll={handleResetAll}
      />

      {review && (
        <ReadinessBar
          risk={review.risk}
          items={review.items}
          auditLog={review.auditLog}
          isMixedDomain={review.isMixedDomain}
          scoreDelta={scoreDelta}
        />
      )}

      {review && review.auditLog.cloudMessage && review.auditLog.cloudStatus !== 'idle' && (
        <div className="cloud-notice" role="status" aria-live="polite">
          <span>{review.auditLog.cloudMessage}</span>
          {review.auditLog.cloudModel && (
            <span className="pass-indicator">{review.auditLog.cloudModel}</span>
          )}
        </div>
      )}

      {review && viewMode === 'compare' ? (
        <DiffView review={review} />
      ) : (
        <main id="main-content" className="workspace">
          <div className="pane-left">
            <SourcePane
              draftText={draftText}
              normalizedText={review?.normalizedInput ?? ''}
              items={review?.items ?? []}
              isEditing={isEditingSource}
              hasReview={Boolean(review)}
              activeItemId={activeItemId}
              validationError={validationError}
              importBusy={importBusy}
              onDraftChange={(val) => {
                setDraftText(val);
                if (validationError && val.trim()) setValidationError(null);
                saveWorkspace({ rawInput: val, domainOverride });
              }}
              onReviewSubmit={() => runAnalysis(draftText, null)}
              onInsertExample={handleInsertExample}
              onEditToggle={setIsEditingSource}
              onSelectItem={handleSelectFromSource}
              onClear={handleResetAll}
              onAppendReply={handleAppendReply}
              onImportFile={(file) => void handleImportFile(file)}
              auditContainerRef={auditContainerRef}
            />
          </div>

          <div className={`pane-right ${review ? 'pane-right-tabbed' : ''}`}>
            {!review ? (
              <section className="empty-dropzone" aria-label="Workspace ready">
                <h2 className="empty-ready">
                  <SourceIcon />
                  Ready
                </h2>
                <div className="empty-flow" aria-hidden="true">
                  <span className="empty-flow-step">
                    <SourceIcon />
                    Source
                  </span>
                  <ArrowRightIcon />
                  <span className="empty-flow-step">
                    <AuditIcon />
                    Audit
                  </span>
                  <ArrowRightIcon />
                  <span className="empty-flow-step">
                    <BriefIcon />
                    Brief
                  </span>
                </div>
              </section>
            ) : (
              <>
                <div className="workspace-tabs" role="tablist" aria-label="Review sections">
                  <button
                    type="button"
                    role="tab"
                    id="tab-audit"
                    aria-selected={activeRightTab === 'audit'}
                    aria-controls="panel-audit"
                    className="workspace-tab"
                    data-testid="tab-audit"
                    onClick={() => selectRightTab('audit')}
                  >
                    <AuditIcon />
                    Audit
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="tab-brief"
                    aria-selected={activeRightTab === 'brief'}
                    aria-controls="panel-brief"
                    className="workspace-tab"
                    data-testid="tab-brief"
                    onClick={() => selectRightTab('brief')}
                  >
                    <BriefIcon />
                    Brief
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="tab-questions"
                    aria-selected={activeRightTab === 'questions'}
                    aria-controls="panel-questions"
                    className="workspace-tab"
                    data-testid="tab-questions"
                    onClick={() => selectRightTab('questions')}
                  >
                    <QueriesIcon />
                    Queries
                  </button>
                </div>

                <div className="pane-right-scroll" ref={rightScrollRef}>
                  {activeRightTab === 'audit' && (
                    <div id="panel-audit" role="tabpanel" aria-labelledby="tab-audit">
                      <AuditList
                        items={review.items}
                        activeItemId={activeItemId}
                        customTerms={customTerms}
                        onSelectItem={handleSelectFromCard}
                        onOverrideStatus={handleOverrideStatus}
                        onEditItem={handleEditAuditItem}
                        onAddCustomTerms={handleAddCustomTerms}
                        onRemoveCustomTerm={handleRemoveCustomTerm}
                      />
                    </div>
                  )}

                  {activeRightTab === 'brief' && (
                    <div
                      id="panel-brief"
                      role="tabpanel"
                      aria-labelledby="tab-brief"
                      className="tab-panel-stack"
                    >
                      <BriefSheet
                        fields={review.briefFields}
                        onUpdateField={handleUpdateBriefField}
                        onPrint={handlePrint}
                        onShare={() => void handleShareLink()}
                      />
                      <TasksList
                        items={review.deliverables}
                        onToggle={handleToggleDeliverable}
                        onAdd={handleAddDeliverable}
                        onRemove={handleRemoveDeliverable}
                      />
                    </div>
                  )}

                  {activeRightTab === 'questions' && (
                    <div id="panel-questions" role="tabpanel" aria-labelledby="tab-questions">
                      <QueriesPane
                        questions={review.questions}
                        deferredExclusionsCount={review.deferredExclusionsCount}
                        onUpdateQuestion={handleUpdateQuestion}
                        onCopyQuestionsWhatsApp={() =>
                          handleCopy(formatQuestionsWhatsApp(review.questions), 'WhatsApp questions')
                        }
                        onCopyQuestionsMarkdown={() =>
                          handleCopy(formatQuestionsMarkdown(review.questions), 'Markdown questions')
                        }
                        onCopyFullBriefWhatsApp={() =>
                          handleCopy(
                            formatFullBriefWhatsApp(
                              review.domain,
                              review.briefFields,
                              review.deliverables,
                              review.questions,
                              review.risk.score,
                              review.risk.bandLabel,
                            ),
                            'WhatsApp brief',
                          )
                        }
                        onCopyFullBriefMarkdown={() =>
                          handleCopy(
                            formatFullBriefMarkdown(
                              review.domain,
                              review.briefFields,
                              review.deliverables,
                              review.questions,
                              review.risk.score,
                              review.risk.bandLabel,
                            ),
                            'Markdown brief',
                          )
                        }
                        onCopyFullBriefJson={() =>
                          handleCopy(formatFullBriefJson(review), 'JSON brief')
                        }
                        onShareLink={() => void handleShareLink()}
                      />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </main>
      )}

      <footer className="disclaimer-foot">
        <span>
          Drafting and clarification aid only. Briefs and readiness scores are not legal advice or
          binding contracts.
        </span>
        <span className="card-meta">
          <a href="https://github.com/rahulsanjivr/parse" target="_blank" rel="noreferrer">
            Source
          </a>{' '}
          · Team DREAM
        </span>
      </footer>

      <PrivacyDialog
        open={cloudOpen}
        redaction={redaction}
        onClose={() => setCloudOpen(false)}
        onConfirmSend={handleConfirmCloudSend}
      />

      <HelpDialog open={guideOpen} onClose={() => setGuideOpen(false)} />

      <ImportOcrDialog
        image={pendingOcr}
        loading={ocrLoading}
        error={ocrError}
        onCancel={() => {
          ocrAbortRef.current?.abort();
          setPendingOcr(null);
          setOcrError(null);
        }}
        onConfirm={() => void handleConfirmOcr()}
      />

      {review && <PrintReport review={review} />}

      <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
        {toast && <div className="toast-msg">{toast}</div>}
      </div>
    </div>
  );
}
