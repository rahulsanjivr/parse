import { useMemo } from 'react';
import { BENCHMARK_SAMPLES } from '../data/samples';
import { ExtractedItem } from '../types/brief';
import { useHighlightSync } from '../hooks/useHighlightSync';

interface SourcePaneProps {
  draftText: string;
  normalizedText: string;
  items: ExtractedItem[];
  isEditing: boolean;
  hasReview: boolean;
  activeItemId: string | null;
  validationError: string | null;
  onDraftChange: (value: string) => void;
  onReviewSubmit: () => void;
  onLoadSample: (text: string) => void;
  onEditToggle: (editing: boolean) => void;
  onSelectItem: (itemId: string) => void;
  onClear: () => void;
  auditContainerRef: React.RefObject<HTMLPreElement>;
}

interface TextSlice {
  text: string;
  status?: 'confirmed' | 'unclear' | 'active';
  itemId?: string;
}

function buildFallbackSlices(text: string, items: ExtractedItem[], activeItemId: string | null): TextSlice[] {
  const spans = items
    .filter((i) => i.startOffset !== null && i.endOffset !== null && i.status !== 'missing')
    .map((i) => ({
      start: i.startOffset!,
      end: i.endOffset!,
      status: i.id === activeItemId ? ('active' as const) : (i.status as 'confirmed' | 'unclear'),
      itemId: i.id,
    }))
    .sort((a, b) => a.start - b.start || a.end - a.start - (b.end - b.start));

  const slices: TextSlice[] = [];
  let cursor = 0;
  for (const s of spans) {
    if (s.end <= cursor) continue;
    const start = Math.max(s.start, cursor);
    if (start > cursor) {
      slices.push({ text: text.slice(cursor, start) });
    }
    slices.push({ text: text.slice(start, s.end), status: s.status, itemId: s.itemId });
    cursor = s.end;
  }
  if (cursor < text.length) {
    slices.push({ text: text.slice(cursor) });
  }
  return slices;
}

export function SourcePane({
  draftText,
  normalizedText,
  items,
  isEditing,
  hasReview,
  activeItemId,
  validationError,
  onDraftChange,
  onReviewSubmit,
  onLoadSample,
  onEditToggle,
  onSelectItem,
  onClear,
  auditContainerRef,
}: SourcePaneProps) {
  const { cssHighlightSupported, resolveItemAtPoint } = useHighlightSync(
    auditContainerRef,
    normalizedText,
    items,
    activeItemId,
    !isEditing && hasReview,
  );

  const fallbackSlices = useMemo(() => {
    if (cssHighlightSupported || isEditing || !hasReview) return [];
    return buildFallbackSlices(normalizedText, items, activeItemId);
  }, [cssHighlightSupported, isEditing, hasReview, normalizedText, items, activeItemId]);

  const handleAuditClick = (e: React.MouseEvent<HTMLPreElement>) => {
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    if (!cssHighlightSupported) return;
    const hit = resolveItemAtPoint(e.clientX, e.clientY);
    if (hit) onSelectItem(hit.id);
  };

  const quickSamples = BENCHMARK_SAMPLES.slice(0, 5);

  return (
    <section className="section-block" aria-labelledby="source-heading">
      <div className="section-head">
        <h1 className="section-title" id="source-heading">
          {isEditing || !hasReview ? 'Project Request' : 'Original Request'}
        </h1>
        <div className="section-actions">
          {hasReview && !isEditing && (
            <>
              <button type="button" className="btn btn-sm" onClick={() => onEditToggle(true)}>
                Edit Message
              </button>
              <button type="button" className="btn btn-sm btn-quiet" onClick={onClear}>
                New Request
              </button>
            </>
          )}
          {hasReview && isEditing && (
            <button type="button" className="btn btn-sm btn-quiet" onClick={() => onEditToggle(false)}>
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="source-panel">
        {isEditing || !hasReview ? (
          <>
            <label htmlFor="project-request-input" className="sr-only">
              Paste a client project request from WhatsApp, Slack, or email
            </label>
            <textarea
              id="project-request-input"
              name="projectRequest"
              className="source-textarea"
              value={draftText}
              onChange={(e) => onDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  onReviewSubmit();
                }
              }}
              placeholder="Paste a client WhatsApp message, email, or chat thread…"
              autoComplete="off"
              maxLength={24000}
            />
            <div className="source-footer">
              <span className="char-hint">{draftText.length.toLocaleString('en-US')} / 24,000 chars</span>
              <div className="section-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onReviewSubmit}
                  data-testid="review-submit"
                >
                  Review Brief
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="source-audit-wrap">
              {cssHighlightSupported ? (
                <pre
                  ref={auditContainerRef}
                  className="source-text"
                  onClick={handleAuditClick}
                  data-testid="source-audit-text"
                >
                  {normalizedText}
                </pre>
              ) : (
                <pre ref={auditContainerRef} className="source-text" data-testid="source-audit-text">
                  {fallbackSlices.map((s, idx) =>
                    s.status && s.itemId ? (
                      <span
                        key={`${s.itemId}-${idx}`}
                        role="button"
                        tabIndex={0}
                        data-item-id={s.itemId}
                        className={`span-${s.status}`}
                        onClick={() => onSelectItem(s.itemId!)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectItem(s.itemId!);
                          }
                        }}
                      >
                        {s.text}
                      </span>
                    ) : (
                      <span key={`t-${idx}`}>{s.text}</span>
                    ),
                  )}
                </pre>
              )}
            </div>
            <div className="legend-row">
              <span className="legend-confirmed">Confirmed quote</span>
              <span className="legend-unclear">Unclear phrasing</span>
              <span className="char-hint">Click any underlined phrase to jump to its card</span>
            </div>
          </>
        )}
      </div>

      {validationError && (
        <div className="inline-error" role="alert">
          {validationError}
        </div>
      )}

      <div className="section-block">
        <div className="section-head">
          <span className="card-meta">Try a sample request</span>
        </div>
        <div className="sample-strip">
          {quickSamples.map((s) => (
            <button
              key={s.id}
              type="button"
              className="sample-btn"
              onClick={() => onLoadSample(s.text)}
            >
              {s.shortTitle}
            </button>
          ))}
        </div>
        <details className="samples-details">
          <summary className="samples-summary">All 11 samples</summary>
          <div className="sample-strip">
            {BENCHMARK_SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                className="sample-btn"
                onClick={() => onLoadSample(s.text)}
              >
                {s.id} · {s.shortTitle}
              </button>
            ))}
          </div>
        </details>
      </div>
    </section>
  );
}
