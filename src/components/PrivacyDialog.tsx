import { useEffect, useRef } from 'react';
import { getCloudWorkerUrl } from '../engine/cloudPass';
import { RedactionResult } from '../types/brief';
import { CloseIcon, CloudUploadIcon, LocalIcon } from './Icons';

interface PrivacyDialogProps {
  open: boolean;
  redaction: RedactionResult;
  onClose: () => void;
  onConfirmSend: () => void;
}

export function PrivacyDialog({
  open,
  redaction,
  onClose,
  onConfirmSend,
}: PrivacyDialogProps) {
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
          Verify
        </h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
          <CloseIcon />
        </button>
      </div>

      <p className="card-reason">
        Local checks send 0 bytes. Optional edge verification sends only the redacted preview below
        and re-checks returned quotes against your original text.
      </p>

      {redaction.entities.length > 0 ? (
        <table className="pii-table pii-table-mono">
          <thead>
            <tr>
              <th>Type</th>
              <th>Detected</th>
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
        <p className="card-meta">
          No email, phone, GSTIN, PAN, Aadhaar, IFSC, bank account, UPI, or tokenized URL detected.
        </p>
      )}

      <div className="card-meta">Redacted payload</div>
      <div className="redacted-preview">{redaction.redactedText || '(Empty)'}</div>

      {!workerConfigured && (
        <div className="inline-error">
          VITE_CLOUD_WORKER_URL is unset. Local verification remains active.
        </div>
      )}

      <div className="modal-footer">
        <button type="button" className="btn" onClick={onClose}>
          <LocalIcon />
          Local
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={onConfirmSend}
          disabled={!workerConfigured}
        >
          <CloudUploadIcon />
          Send Redacted
        </button>
      </div>
    </dialog>
  );
}
