import { useCallback, useEffect, useState } from 'react';
import { ExtractedItem } from '../types/brief';

interface CssHighlightInstance {
  add: (range: Range) => void;
  clear: () => void;
}

interface CssHighlightRegistry {
  set: (name: string, highlight: CssHighlightInstance) => void;
  delete: (name: string) => void;
}

interface WindowWithHighlight {
  Highlight?: new (...ranges: Range[]) => CssHighlightInstance;
  CSS?: {
    highlights?: CssHighlightRegistry;
  };
}

interface DocumentWithCaret {
  caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
}

export function supportsCssHighlightApi(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as WindowWithHighlight;
  return Boolean(w.Highlight && w.CSS?.highlights);
}

export function useHighlightSync(
  textNodeContainerRef: React.RefObject<HTMLElement>,
  normalizedText: string,
  items: ExtractedItem[],
  activeItemId: string | null,
  isAuditMode: boolean,
) {
  const [cssHighlightSupported] = useState<boolean>(() => supportsCssHighlightApi());

  useEffect(() => {
    if (!cssHighlightSupported || !isAuditMode) return;
    const container = textNodeContainerRef.current;
    const w = window as unknown as WindowWithHighlight;
    const registry = w.CSS?.highlights;
    const HighlightCtor = w.Highlight;
    if (!container || !registry || !HighlightCtor) return;

    const textNode = container.firstChild;
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) {
      registry.delete('parse-confirmed');
      registry.delete('parse-unclear');
      registry.delete('parse-active');
      return;
    }

    const len = textNode.textContent?.length ?? 0;
    const confirmedRanges: Range[] = [];
    const unclearRanges: Range[] = [];
    const activeRanges: Range[] = [];

    for (const item of items) {
      if (item.startOffset === null || item.endOffset === null) continue;
      if (item.startOffset < 0 || item.endOffset > len || item.endOffset <= item.startOffset) {
        continue;
      }
      try {
        const range = document.createRange();
        range.setStart(textNode, item.startOffset);
        range.setEnd(textNode, item.endOffset);
        if (item.id === activeItemId) {
          activeRanges.push(range);
        } else if (item.status === 'confirmed') {
          confirmedRanges.push(range);
        } else if (item.status === 'unclear') {
          unclearRanges.push(range);
        }
      } catch {
        // Ignore invalid range bounds on rapid input switches.
      }
    }

    registry.set('parse-confirmed', new HighlightCtor(...confirmedRanges));
    registry.set('parse-unclear', new HighlightCtor(...unclearRanges));
    registry.set('parse-active', new HighlightCtor(...activeRanges));

    return () => {
      registry.delete('parse-confirmed');
      registry.delete('parse-unclear');
      registry.delete('parse-active');
    };
  }, [cssHighlightSupported, isAuditMode, items, activeItemId, normalizedText, textNodeContainerRef]);

  const resolveItemAtPoint = useCallback(
    (clientX: number, clientY: number): ExtractedItem | null => {
      const container = textNodeContainerRef.current;
      if (!container) return null;
      const doc = document as unknown as DocumentWithCaret;
      let offset: number | null = null;

      if (typeof doc.caretPositionFromPoint === 'function') {
        const pos = doc.caretPositionFromPoint(clientX, clientY);
        if (pos && container.contains(pos.offsetNode)) {
          offset = pos.offset;
        }
      } else if (typeof doc.caretRangeFromPoint === 'function') {
        const range = doc.caretRangeFromPoint(clientX, clientY);
        if (range && container.contains(range.startContainer)) {
          offset = range.startOffset;
        }
      }

      if (offset === null) return null;
      const matches = items.filter(
        (i) =>
          i.startOffset !== null &&
          i.endOffset !== null &&
          offset! >= i.startOffset &&
          offset! <= i.endOffset,
      );
      if (matches.length === 0) return null;
      // Pick the narrowest span when highlights overlap.
      matches.sort((a, b) => a.endOffset! - a.startOffset! - (b.endOffset! - b.startOffset!));
      return matches[0];
    },
    [items, textNodeContainerRef],
  );

  const scrollSourceToItem = useCallback(
    (item: ExtractedItem) => {
      const container = textNodeContainerRef.current;
      if (!container || item.startOffset === null || item.endOffset === null) return;
      const textNode = container.firstChild;
      if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return;
      const len = textNode.textContent?.length ?? 0;
      if (item.startOffset < 0 || item.endOffset > len) return;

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
      } catch {
        // Ignore scrolling errors if node detached mid-transition.
      }
    },
    [textNodeContainerRef],
  );

  return { cssHighlightSupported, resolveItemAtPoint, scrollSourceToItem };
}
