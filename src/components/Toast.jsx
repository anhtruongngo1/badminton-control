import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export function Toast({ toast, onClose }) {
  if (!toast) return null;
  const isError = toast.type === 'error';

  return (
    <div className="toast-container" role="status" aria-live="polite">
      <div className={`toast ${isError ? 'toast-error' : 'toast-success'}`}>
        {isError ? (
          <AlertCircle size={18} className="toast-icon" />
        ) : (
          <CheckCircle2 size={18} className="toast-icon" />
        )}
        <span className="toast-message">{toast.message}</span>
        <button type="button" className="toast-close" onClick={onClose} aria-label="Đóng">
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
