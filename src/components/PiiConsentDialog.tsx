import { useEffect, useRef } from 'react';
import { getCloudWorkerUrl } from '../engine/cloudPass';
import { RedactionResult } from '../types/brief';
import { CloseIcon } from './Icons';

interface PiiConsentDialogProps {
  open: boolean;
  redaction: RedactionResult;
  onClose: () => void;
  onConfirmSend: () => void;
}

export function PiiConsentDialog({
  open,
  redaction,
  onClose,
  onConfirmSend,
}: PiiConsentDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const workerConfigured = Boolean(getCloudWorkerUrl());

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="modal-dialog"
      aria-labelledby="pii-dialog-title"
      onCancel={onClose}
    >
      <div className="modal-header">
        <h2 className="modal-title" id="pii-dialog-title">
          Optional Cloud Check & PII Redaction Preview
        </h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
          <CloseIcon />
        </button>
      </div>

      <p className="card-reason">
        Local verification runs on your device and sends 0 bytes. Before any optional Cloudflare
        Workers AI pass runs, detected contact and tax identifiers are replaced locally. Returned
        quotes must still pass the exact UTF-16 substring gate before appearing as Confirmed.
      </p>

      {redaction.entities.length > 0 ? (
        <table className="pii-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Detected value</th>
              <th>Sent as</th>
            </tr>
          </thead>
          <tbody>
            {redaction.entities.map((ent) => (
              <tr key={ent.id}>
                <td>{ent.label}</td>
                <td className="tabular">{ent.original}</td>
                <td className="tabular">{ent.placeholder}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="card-meta">No phone, email, UPI, GSTIN, or tokenized URL detected.</p>
      )}

      <div className="card-meta">Payload preview sent to stateless edge proxy</div>
      <div className="redacted-preview">{redaction.redactedText || '(Empty)'}</div>

      {!workerConfigured && (
        <div className="inline-error">
          No cloud Worker URL is set in this build. Set VITE_CLOUD_WORKER_URL to enable live edge
          checks. Local parsing remains fully functional.
        </div>
      )}

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          Stay Local
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onConfirmSend}
          disabled={!workerConfigured}
        >
          Send Redacted Copy
        </button>
      </div>
    </dialog>
  );
}
