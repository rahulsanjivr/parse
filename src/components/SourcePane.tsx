import { useEffect, useMemo, useRef, useState } from 'react';
import { UI_EXAMPLES } from '../data/samples';
import { useHighlightSync } from '../hooks/useHighlightSync';
import { ExtractedItem } from '../types/brief';
import { EditIcon, GlobeIcon, PlusIcon, ResetIcon, SourceIcon, UploadIcon } from './Icons';
import { LanguagesDialog } from './LanguagesDialog';

interface SourcePaneProps {
  draftText: string;
  normalizedText: string;
  items: ExtractedItem[];
  isEditing: boolean;
  hasReview: boolean;
  activeItemId: string | null;
  validationError: string | null;
  importBusy?: boolean;
  onDraftChange: (value: string) => void;
  onReviewSubmit: () => void;
  onInsertExample: (text: string) => void;
  onEditToggle: (editing: boolean) => void;
  onSelectItem: (itemId: string) => void;
  onClear: () => void;
  onAppendReply: (replyText: string) => void;
  onImportFile: (file: File) => void;
  auditContainerRef: React.RefObject<HTMLPreElement>;
}

interface TextSlice {
  text: string;
  status?: 'confirmed' | 'unclear' | 'active';
  itemId?: string;
}

function buildFallbackSlices(
  text: string,
  items: ExtractedItem[],
  activeItemId: string | null,
): TextSlice[] {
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
  importBusy = false,
  onDraftChange,
  onReviewSubmit,
  onInsertExample,
  onEditToggle,
  onSelectItem,
  onClear,
  onAppendReply,
  onImportFile,
  auditContainerRef,
}: SourcePaneProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const replyRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [languagesOpen, setLanguagesOpen] = useState(false);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [dragging, setDragging] = useState(false);

  const { cssHighlightSupported, resolveItemAtPoint } = useHighlightSync(
    auditContainerRef,
    normalizedText,
    items,
    activeItemId,
    !isEditing && hasReview,
  );

  useEffect(() => {
    if (isEditing && hasReview) {
      textareaRef.current?.focus();
    }
    if (isEditing) {
      setReplyOpen(false);
    }
  }, [isEditing, hasReview]);

  useEffect(() => {
    if (replyOpen) {
      replyRef.current?.focus();
    }
  }, [replyOpen]);

  const fallbackSlices = useMemo(() => {
    if (cssHighlightSupported || isEditing || !hasReview) return [];
    return buildFallbackSlices(normalizedText, items, activeItemId);
  }, [cssHighlightSupported, isEditing, hasReview, normalizedText, items, activeItemId]);

  const handleAuditWrapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    if (!cssHighlightSupported) {
      const target = e.target as HTMLElement;
      if (target.closest('[data-item-id]')) return;
      onEditToggle(true);
      return;
    }
    const hit = resolveItemAtPoint(e.clientX, e.clientY);
    if (hit) {
      onSelectItem(hit.id);
      return;
    }
    onEditToggle(true);
  };

  const submitReply = () => {
    const trimmed = replyDraft.trim();
    if (!trimmed) return;
    onAppendReply(trimmed);
    setReplyDraft('');
    setReplyOpen(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onImportFile(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const clipItems = e.clipboardData?.items;
    if (!clipItems) return;
    for (let i = 0; i < clipItems.length; i++) {
      const ci = clipItems[i];
      if (ci.type.startsWith('image/')) {
        const file = ci.getAsFile();
        if (file) {
          e.preventDefault();
          onImportFile(file);
          return;
        }
      }
    }
  };

  return (
    <section className="section-block" aria-labelledby="source-heading">
      <div className="section-head">
        <h1 className="section-title" id="source-heading">
          <SourceIcon />
          Source
        </h1>
        <div className="section-actions">
          {hasReview && !isEditing && (
            <>
              <button
                type="button"
                className="btn btn-sm btn-quiet"
                data-testid="reply-toggle"
                aria-expanded={replyOpen}
                onClick={() => setReplyOpen((v) => !v)}
                title="Append a client reply and track score delta"
              >
                <PlusIcon />
                Reply
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => onEditToggle(true)}
                aria-label="Edit"
                title="Edit"
              >
                <EditIcon />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={onClear}
                aria-label="Reset"
                title="Reset"
              >
                <ResetIcon />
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

      <div
        className={`source-panel ${dragging ? 'source-panel-drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          accept=".pdf,.txt,.md,.eml,.csv,image/png,image/jpeg,image/webp"
          data-testid="import-file-input"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) onImportFile(file);
          }}
        />

        {isEditing || !hasReview ? (
          <>
            <label htmlFor="project-request-input" className="sr-only">
              Paste a client project request from WhatsApp, Slack, or email
            </label>
            <textarea
              ref={textareaRef}
              id="project-request-input"
              name="projectRequest"
              className="source-textarea"
              value={draftText}
              onChange={(e) => onDraftChange(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  onReviewSubmit();
                }
              }}
              placeholder="Paste source text, or drop a PDF / screenshot…"
              autoComplete="off"
              maxLength={24000}
            />
            <div className="source-footer">
              <div className="source-footer-left">
                <div className="example-row" role="group" aria-label="Examples">
                  <span className="card-meta">Examples</span>
                  {UI_EXAMPLES.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      className="sample-btn"
                      onClick={() => {
                        onInsertExample(ex.text);
                        window.requestAnimationFrame(() => textareaRef.current?.focus());
                      }}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="sample-btn lang-btn"
                  data-testid="import-file-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importBusy}
                  aria-label="Import PDF, screenshot, or text file"
                  title="Import PDF, screenshot, or text file"
                >
                  <UploadIcon />
                  <span>{importBusy ? 'Reading…' : 'Import'}</span>
                </button>
                <button
                  type="button"
                  className="sample-btn lang-btn"
                  onClick={() => setLanguagesOpen(true)}
                  aria-haspopup="dialog"
                  aria-label="Supported languages (16)"
                >
                  <GlobeIcon />
                  <span>Languages</span>
                  <span className="lang-count">16</span>
                </button>
              </div>
              <div className="section-actions">
                <span className="char-hint">{draftText.length.toLocaleString('en-US')} / 24,000</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onReviewSubmit}
                  data-testid="review-submit"
                >
                  Review
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div
              className="source-audit-wrap"
              data-testid="source-audit-wrap"
              onClick={handleAuditWrapClick}
              onDoubleClick={() => onEditToggle(true)}
            >
              {cssHighlightSupported ? (
                <pre
                  ref={auditContainerRef}
                  className="source-text"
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
                        onClick={(ev) => {
                          ev.stopPropagation();
                          onSelectItem(s.itemId!);
                        }}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault();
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

            {replyOpen && (
              <div className="reply-drawer" role="region" aria-label="Append client reply">
                <textarea
                  ref={replyRef}
                  className="reply-textarea"
                  aria-label="Client reply text"
                  placeholder="Paste client reply…"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      submitReply();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setReplyOpen(false);
                    }
                  }}
                />
                <div className="reply-actions">
                  <button
                    type="button"
                    className="btn btn-sm btn-quiet"
                    onClick={() => {
                      setReplyOpen(false);
                      setReplyDraft('');
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    data-testid="reply-apply"
                    disabled={!replyDraft.trim()}
                    onClick={submitReply}
                  >
                    Apply
                  </button>
                </div>
              </div>
            )}

            <div className="legend-row">
              <div className="legend-items">
                <span className="legend-confirmed">Confirmed</span>
                <span className="legend-unclear">Unclear</span>
              </div>
              <div className="source-footer-left">
                <div className="example-row" role="group" aria-label="Examples">
                  {UI_EXAMPLES.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      className="sample-btn"
                      onClick={() => onInsertExample(ex.text)}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="sample-btn lang-btn"
                  onClick={() => setLanguagesOpen(true)}
                  aria-haspopup="dialog"
                  aria-label="Supported languages (16)"
                >
                  <GlobeIcon />
                  <span>Languages</span>
                  <span className="lang-count">16</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {validationError && (
        <div className="inline-error" role="alert">
          {validationError}
        </div>
      )}

      <LanguagesDialog open={languagesOpen} onClose={() => setLanguagesOpen(false)} />
    </section>
  );
}
