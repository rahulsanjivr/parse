import { useEffect, useRef } from 'react';
import { PreparedOcrImage } from '../engine/fileImport';
import { CloseIcon, UploadIcon } from './Icons';

interface ImportOcrDialogProps {
  image: PreparedOcrImage | null;
  loading: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ImportOcrDialog({
  image,
  loading,
  error,
  onCancel,
  onConfirm,
}: ImportOcrDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (image && !dialog.open) dialog.showModal();
    else if (!image && dialog.open) dialog.close();
  }, [image]);

  return (
    <dialog
      ref={ref}
      className="modal-dialog ocr-dialog"
      aria-labelledby="ocr-dialog-title"
      onCancel={(e) => {
        if (loading) e.preventDefault();
        else onCancel();
      }}
    >
      <div className="modal-header">
        <h2 className="modal-title" id="ocr-dialog-title">
          Extract Text
        </h2>
        <button
          type="button"
          className="icon-btn"
          onClick={onCancel}
          disabled={loading}
          aria-label="Close OCR dialog"
        >
          <CloseIcon />
        </button>
      </div>

      {image && (
        <>
          <div className="ocr-meta-row">
            <span className="ocr-file-name">{image.fileName}</span>
            <span className="card-meta tabular">
              {image.width}×{image.height}
              {image.isScannedPdf ? ` · Scanned PDF (p.1/${image.pageCount ?? 1})` : ''}
            </span>
          </div>

          <div className="ocr-preview-wrap">
            <img
              src={image.previewDataUrl}
              alt={`Preview of ${image.fileName}`}
              className="ocr-preview-img"
            />
          </div>

          <p className="card-reason">
            Image OCR sends this resized image to Adaption AI (<code>gemma-4-26b-a4b-it</code>,{' '}
            <code>store: false</code>, zero storage) to transcribe visible text verbatim into Source.
          </p>

          {error && (
            <div className="inline-error" role="alert">
              {error}
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onCancel} disabled={loading}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="ocr-confirm-btn"
              onClick={onConfirm}
              disabled={loading}
            >
              <UploadIcon />
              {loading ? 'Extracting…' : 'Extract Text'}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
