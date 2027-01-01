import DOMPurify from 'dompurify';
import { ParsedTurn } from '../types/brief';

const MAX_INPUT_CHARS = 24000;

export function sanitizePlainText(raw: string): string {
  if (!raw) return '';
  const clipped = raw.slice(0, MAX_INPUT_CHARS);
  // Normalize CRLF/CR first so line breaks remain intact during sanitization.
  const lineNormalized = clipped.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // Preserve explicit comparisons like "<5" or "< 200ms" and neutralize raw inline event
  // handler attributes before DOMPurify parses HTML so strict CSP logs zero console errors.
  const eventNeutralized = lineNormalized.replace(/<(?![\s\d])([^>]*)>/g, (full, inner: string) =>
    inner.replace(/\bon[a-z]+\s*=/gi, 'data-stripped=') === inner
      ? full
      : `<${inner.replace(/\bon[a-z]+\s*=/gi, 'data-stripped=')}>`,
  );
  const shielded = eventNeutralized.replace(/<(\s*\d)/g, '&lt;$1');
  const purified = DOMPurify.sanitize(shielded, {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
    KEEP_CONTENT: true,
  });
  return purified
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

const TURN_HEADER_RE =
  /^(?:\[(\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{2,4})?,?\s*\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u202f]*[APMapm]{2})?|\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u202f]*[APMapm]{2})?)\]\s*(?:-\s*)?(?:([^:\n]{1,64}):\s*)?|(\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{2,4})?,\s*\d{1,2}:\d{2}(?::\d{2})?(?:[\s\u202f]*[APMapm]{2})?)\s*-\s*([^:\n]{1,64}):\s*|([A-Za-z][A-Za-z0-9 ._]{1,24})\s{2,}(\d{1,2}:\d{2}(?:[\s\u202f]*[APMapm]{2})?)\s+|(?:From|Sender):\s*([^\n]+)$|(First\s+message|Update|Follow[- ]?up|Client|Me|You|Freelancer|Builder):\s*)/i;

const FREELANCER_SENDERS = /^(?:me|you|freelancer|builder|developer|designer)$/i;

export function segmentTurns(text: string): ParsedTurn[] {
  if (!text) return [];
  const lines = text.split('\n');
  const turns: ParsedTurn[] = [];
  let cursor = 0;

  let currentSender: string | null = null;
  let currentTimestamp: string | null = null;
  let currentStart = 0;
  let currentBodyStart = 0;

  const flush = (endOffset: number) => {
    const bodyStart = Math.min(currentBodyStart, endOffset);
    const bodyText = text.slice(bodyStart, endOffset);
    if (bodyText.trim().length === 0 && turns.length > 0) return;
    const isFreelancer = currentSender ? FREELANCER_SENDERS.test(currentSender.trim()) : false;
    turns.push({
      index: turns.length + 1,
      start: currentStart,
      end: endOffset,
      sender: currentSender,
      timestamp: currentTimestamp,
      isFreelancer,
      bodyStart,
      bodyEnd: endOffset,
      bodyText,
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineStart = cursor;
    const lineEnd = lineStart + line.length;
    const match = line.match(TURN_HEADER_RE);

    if (match) {
      if (i > 0 && lineStart > currentStart) {
        flush(lineStart - 1);
      }
      currentStart = lineStart;
      currentTimestamp = (match[1] || match[3] || match[6] || '').trim() || null;
      const rawSender = (match[2] || match[4] || match[5] || match[7] || match[8] || '').trim();
      currentSender = rawSender || null;
      currentBodyStart = lineStart + match[0].length;
    }

    cursor = lineEnd + 1;
  }

  flush(text.length);
  return turns.length > 0
    ? turns
    : [
        {
          index: 1,
          start: 0,
          end: text.length,
          sender: null,
          timestamp: null,
          isFreelancer: false,
          bodyStart: 0,
          bodyEnd: text.length,
          bodyText: text,
        },
      ];
}

export function findTurnIndexForOffset(turns: ParsedTurn[], offset: number): number | null {
  for (const t of turns) {
    if (offset >= t.start && offset <= t.end) return t.index;
  }
  return turns.length > 0 ? turns[0].index : null;
}

export function getClauseWindow(
  text: string,
  start: number,
  end: number,
): { start: number; end: number; text: string } {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const prevBreak = Math.max(
    before.lastIndexOf('\n'),
    before.lastIndexOf('. '),
    before.lastIndexOf('! '),
    before.lastIndexOf('? '),
    before.lastIndexOf('; '),
    before.lastIndexOf(' | '),
  );
  const clauseStart =
    prevBreak === -1
      ? 0
      : prevBreak + (text[prevBreak] === '\n' ? 1 : text.slice(prevBreak, prevBreak + 3) === ' | ' ? 3 : 2);
  const nextMatches = [
    after.indexOf('\n'),
    after.indexOf('. '),
    after.indexOf('! '),
    after.indexOf('? '),
    after.indexOf('; '),
    after.indexOf(' | '),
  ].filter((idx) => idx !== -1);
  const clauseEnd = nextMatches.length > 0 ? end + Math.min(...nextMatches) : text.length;
  return {
    start: clauseStart,
    end: clauseEnd,
    text: text.slice(clauseStart, clauseEnd),
  };
}
