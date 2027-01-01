import { sanitizePlainText } from './sanitize';

export const MAX_FILE_BYTES = 12 * 1024 * 1024;
const MAX_PDF_PAGES = 15;
const MAX_OCR_EDGE = 1600;
const OCR_FETCH_TIMEOUT_MS = 25000;

export type PdfImportResult =
  | { kind: 'text'; text: string; pageCount: number }
  | { kind: 'scanned'; previewDataUrl: string; width: number; height: number; pageCount: number };

export interface PreparedOcrImage {
  previewDataUrl: string;
  width: number;
  height: number;
  fileName: string;
  isScannedPdf?: boolean;
  pageCount?: number;
}

export function validateImportSize(file: File): string | null {
  if (file.size === 0) return 'Selected file is empty.';
  if (file.size > MAX_FILE_BYTES) {
    return 'File exceeds the 12 MB import limit.';
  }
  return null;
}

export function classifyImportFile(file: File): 'pdf' | 'image' | 'text' | 'unsupported' {
  const lower = file.name.toLowerCase();
  if (file.type === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/webp' ||
    /\.(png|jpe?g|webp)$/i.test(lower)
  ) {
    return 'image';
  }
  if (
    file.type.startsWith('text/') ||
    /\.(txt|md|eml|csv)$/i.test(lower)
  ) {
    return 'text';
  }
  return 'unsupported';
}

export async function importTextFile(file: File): Promise<string> {
  const raw = await file.text();
  return sanitizePlainText(raw);
}

export async function importPdfFile(file: File): Promise<PdfImportResult> {
  const buffer = await file.arrayBuffer();
  const data = new Uint8Array(buffer);

  // Lazy-load pdfjs-dist and its same-origin worker so initial JS stays untouched.
  const [pdfjs, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;

  const loadingTask = pdfjs.getDocument({ data });
  const doc = await loadingTask.promise;

  try {
    const pagesToRead = Math.min(doc.numPages, MAX_PDF_PAGES);
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= pagesToRead; pageNum++) {
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();
      let lastY: number | null = null;
      let line = '';
      const lines: string[] = [];

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const textItem = item as { str: string; hasEOL?: boolean; transform?: number[] };
        const y = Array.isArray(textItem.transform) ? Math.round(textItem.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 3 && line.trim()) {
          lines.push(line.trim());
          line = '';
        }
        if (textItem.str) {
          line += line && !line.endsWith(' ') && !textItem.str.startsWith(' ') ? ` ${textItem.str}` : textItem.str;
        }
        if (textItem.hasEOL && line.trim()) {
          lines.push(line.trim());
          line = '';
        }
        if (y !== null) lastY = y;
      }
      if (line.trim()) lines.push(line.trim());
      if (lines.length > 0) pageTexts.push(lines.join('\n'));
    }

    const joined = pageTexts.join('\n\n').trim();
    if (joined.replace(/\s+/g, '').length >= 20) {
      return {
        kind: 'text',
        text: sanitizePlainText(joined),
        pageCount: doc.numPages,
      };
    }

    // Scanned PDF fallback: render page 1 onto canvas for privacy-gated Vision OCR.
    const firstPage = await doc.getPage(1);
    const baseViewport = firstPage.getViewport({ scale: 1 });
    const scale = Math.min(2, MAX_OCR_EDGE / Math.max(baseViewport.width, baseViewport.height, 1));
    const viewport = firstPage.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas is unavailable for rendering scanned PDF pages.');
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await firstPage.render({ canvasContext: ctx, viewport, canvas }).promise;
    return {
      kind: 'scanned',
      previewDataUrl: canvas.toDataURL('image/jpeg', 0.85),
      width: canvas.width,
      height: canvas.height,
      pageCount: doc.numPages,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

export async function prepareImageForOcr(file: File): Promise<PreparedOcrImage> {
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  const naturalW = img.naturalWidth || img.width || 1;
  const naturalH = img.naturalHeight || img.height || 1;
  const ratio = Math.min(1, MAX_OCR_EDGE / Math.max(naturalW, naturalH));
  const width = Math.max(1, Math.round(naturalW * ratio));
  const height = Math.max(1, Math.round(naturalH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas is unavailable for image resizing.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return {
    previewDataUrl: canvas.toDataURL('image/jpeg', 0.85),
    width,
    height,
    fileName: file.name || 'screenshot.jpg',
  };
}

function mergeAbortSignals(timeoutMs: number, external?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  if (!external) return timeout;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([external, timeout]);
  }
  return external;
}

export async function requestCloudOcr(
  imageDataUrl: string,
  fileName: string,
  signal?: AbortSignal,
): Promise<{ text: string; model: string; durationMs: number }> {
  const res = await fetch('/api/ocr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl, fileName }),
    signal: mergeAbortSignals(OCR_FETCH_TIMEOUT_MS, signal),
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    throw new Error(`OCR request failed (HTTP ${res.status}).`);
  }

  if (!res.ok) {
    const errMsg =
      payload && typeof payload === 'object' && typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `OCR request failed (HTTP ${res.status}).`;
    throw new Error(errMsg);
  }

  const obj = payload as { text?: unknown; model?: unknown; durationMs?: unknown };
  const text = typeof obj.text === 'string' ? sanitizePlainText(obj.text) : '';
  if (!text.trim()) {
    throw new Error('No readable text returned from image.');
  }

  return {
    text,
    model: typeof obj.model === 'string' ? obj.model : 'adaption:gemma-4-26b-a4b-it',
    durationMs: typeof obj.durationMs === 'number' ? obj.durationMs : 0,
  };
}
