import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClientQuestionsPanel } from './components/ClientQuestionsPanel';
import { DeliverablesChecklist } from './components/DeliverablesChecklist';
import { EditableBriefPanel } from './components/EditableBriefPanel';
import { GuideDrawer } from './components/GuideDrawer';
import { NaiveComparisonView } from './components/NaiveComparisonView';
import { PiiConsentDialog } from './components/PiiConsentDialog';
import { ReviewCardsPane } from './components/ReviewCardsPane';
import { RiskMeterBar } from './components/RiskMeterBar';
import { SourcePane } from './components/SourcePane';
import { TopBar } from './components/TopBar';
import { analyzeRequest, buildDerivedState } from './engine/analyze';
import { runCloudPass } from './engine/cloudPass';
import {
  formatFullBriefMarkdown,
  formatFullBriefWhatsApp,
  formatQuestionsMarkdown,
  formatQuestionsWhatsApp,
} from './engine/exporters';
import { redactPii } from './engine/piiRedactor';
import { buildClientQuestions } from './engine/questionBuilder';
import { calculateRisk } from './engine/riskMeter';
import {
  appendConsentRecord,
  clearSavedWorkspace,
  loadSavedWorkspace,
  saveWorkspace,
  useTheme,
} from './hooks/usePersistedWorkspace';
import { DomainId, ExtractedItem, RequirementStatus, ReviewResult } from './types/brief';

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

  const [draftText, setDraftText] = useState<string>(initialSaved.rawInput);
  const [domainOverride, setDomainOverride] = useState<DomainId | null>(initialSaved.domainOverride);
  const [review, setReview] = useState<ReviewResult | null>(() =>
    initialSaved.rawInput.trim()
      ? analyzeRequest(initialSaved.rawInput, {
          overrideDomain: initialSaved.domainOverride ?? undefined,
        })
      : null,
  );
  const [isEditingSource, setIsEditingSource] = useState<boolean>(!initialSaved.rawInput.trim());
  const [validationError, setValidationError] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'strict' | 'compare'>('strict');
  const [cloudOpen, setCloudOpen] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const auditContainerRef = useRef<HTMLPreElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      abortRef.current?.abort();
    };
  }, []);

  const runAnalysis = useCallback(
    (text: string, override?: DomainId | null) => {
      const trimmed = text.trim();
      if (!trimmed) {
        setValidationError('Paste a client request first, or pick one of the sample messages below.');
        return;
      }
      setValidationError(null);
      const nextOverride = override === undefined ? null : override;
      const result = analyzeRequest(text, {
        overrideDomain: nextOverride ?? undefined,
      });
      setDomainOverride(nextOverride);
      setReview(result);
      setDraftText(text);
      setIsEditingSource(false);
      setActiveItemId(null);
      setViewMode('strict');
      saveWorkspace({ rawInput: text, domainOverride: nextOverride });
    },
    [],
  );

  const handleLoadSample = useCallback(
    (sampleText: string) => {
      runAnalysis(sampleText, null);
    },
    [runAnalysis],
  );

  const handleDomainChange = useCallback(
    (nextDomain: DomainId) => {
      if (!review) return;
      const next = analyzeRequest(review.rawInput, { overrideDomain: nextDomain });
      setDomainOverride(nextDomain);
      setReview(next);
      setActiveItemId(null);
      saveWorkspace({ rawInput: review.rawInput, domainOverride: nextDomain });
    },
    [review],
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

  const handleUpdateBriefField = useCallback((fieldId: string, value: string, isTbc: boolean) => {
    setReview((prev) => {
      if (!prev) return prev;
      const briefFields = prev.briefFields.map((f) =>
        f.id === fieldId
          ? {
              ...f,
              value: isTbc ? '' : value,
              isTbc,
              status: isTbc ? ('unclear' as const) : ('confirmed' as const),
              editedByUser: true,
            }
          : f,
      );
      return { ...prev, briefFields };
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
    const el = document.getElementById(`card-${itemId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  const handleSelectFromCard = useCallback((item: ExtractedItem) => {
    setActiveItemId(item.id);
    const container = auditContainerRef.current;
    if (!container || item.startOffset === null || item.endOffset === null) return;
    const textNode = container.firstChild;
    if (textNode && textNode.nodeType === Node.TEXT_NODE) {
      const len = textNode.textContent?.length ?? 0;
      if (item.startOffset >= 0 && item.endOffset <= len && item.endOffset > item.startOffset) {
        try {
          const range = document.createRange();
          range.setStart(textNode, item.startOffset);
          range.setEnd(textNode, item.endOffset);
          const rect = range.getBoundingClientRect();
          if (rect.top < 72 || rect.bottom > window.innerHeight - 40) {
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
      const mergedCloudItems = cloud.verifiedItems.filter(
        (ci) => !existingQuotes.has(`${ci.fieldKey}:${(ci.verbatimQuote ?? '').toLowerCase()}`),
      );
      const nextItems = [...prev.items, ...mergedCloudItems];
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
      const nextNaive = cloud.naiveClaims
        ? {
            source: 'cloud_llm' as const,
            summary: `Zero-shot cloud response returned ${cloud.naiveClaims.filter((c) => c.invented).length} ungrounded claim(s).`,
            claims: cloud.naiveClaims,
            inventionCount: cloud.naiveClaims.filter((c) => c.invented).length,
          }
        : prev.naiveBaseline;
      return {
        ...prev,
        items: nextItems,
        briefFields: nextBriefFields,
        deliverables: nextDeliverables,
        questions: nextQuestions,
        deferredExclusionsCount,
        risk: calculateRisk(prev.domain, nextItems),
        auditLog: nextAudit,
        naiveBaseline: nextNaive,
      };
    });

    showToast(cloud.message);
  }, [review, redaction, showToast]);

  const handleResetAll = useCallback(() => {
    abortRef.current?.abort();
    setReview(null);
    setDraftText('');
    setDomainOverride(null);
    setIsEditingSource(true);
    setValidationError(null);
    setActiveItemId(null);
    setViewMode('strict');
    clearSavedWorkspace();
  }, []);

  const handleCopy = useCallback(
    async (content: string, label: string) => {
      const ok = await copyTextSafely(content);
      showToast(ok ? `Copied ${label}` : 'Clipboard unavailable — select and copy manually.');
    },
    [showToast],
  );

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
        <RiskMeterBar
          risk={review.risk}
          auditLog={review.auditLog}
          isMixedDomain={review.isMixedDomain}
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
        <NaiveComparisonView review={review} />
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
              onDraftChange={(val) => {
                setDraftText(val);
                if (validationError && val.trim()) setValidationError(null);
                saveWorkspace({ rawInput: val, domainOverride });
              }}
              onReviewSubmit={() => runAnalysis(draftText, null)}
              onLoadSample={handleLoadSample}
              onEditToggle={setIsEditingSource}
              onSelectItem={handleSelectFromSource}
              onClear={handleResetAll}
              auditContainerRef={auditContainerRef}
            />

            {review && (
              <>
                <EditableBriefPanel
                  fields={review.briefFields}
                  onUpdateField={handleUpdateBriefField}
                />
                <DeliverablesChecklist
                  items={review.deliverables}
                  onToggle={handleToggleDeliverable}
                  onAdd={handleAddDeliverable}
                  onRemove={handleRemoveDeliverable}
                />
              </>
            )}
          </div>

          <div className="pane-right">
            {!review ? (
              <section className="empty-overview" aria-label="Workspace overview">
                <h2 className="section-title">What PARSE produces</h2>
                <ol className="empty-steps">
                  <li className="empty-step">
                    <span className="step-num">1.</span>
                    <span>
                      <strong>Quote-linked review.</strong> Confirmed facts and unclear wording stay
                      anchored to exact substrings in the client message. Unstated checklist items are
                      marked Missing.
                    </span>
                  </li>
                  <li className="empty-step">
                    <span className="step-num">2.</span>
                    <span>
                      <strong>Editable brief and checklist.</strong> Only confirmed details populate
                      the draft. Unresolved items stay locked as To be confirmed until you enter a
                      verified answer.
                    </span>
                  </li>
                  <li className="empty-step">
                    <span className="step-num">3.</span>
                    <span>
                      <strong>Client questions.</strong> Up to 7 prioritized, option-framed questions
                      ready to edit and copy for WhatsApp or Markdown.
                    </span>
                  </li>
                </ol>
                <span className="card-reason">
                  Runs locally in your browser across 6 project types (67 checklist checks). No login
                  or API key required.
                </span>
              </section>
            ) : (
              <>
                <ClientQuestionsPanel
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
                />

                <ReviewCardsPane
                  items={review.items}
                  activeItemId={activeItemId}
                  onSelectItem={handleSelectFromCard}
                  onOverrideStatus={handleOverrideStatus}
                />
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

      <PiiConsentDialog
        open={cloudOpen}
        redaction={redaction}
        onClose={() => setCloudOpen(false)}
        onConfirmSend={handleConfirmCloudSend}
      />

      <GuideDrawer open={guideOpen} onClose={() => setGuideOpen(false)} />

      <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
        {toast && <div className="toast-msg">{toast}</div>}
      </div>
    </div>
  );
}
