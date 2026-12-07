import { ExternalLink, Image as ImageIcon, X } from 'lucide-react';
import { formatVND } from '../utils/formatters';

export function ReceiptViewerModal({ payment, onClose }) {
  if (!payment) return null;

  const isExternalLink =
    payment.driveUrl && /^https?:\/\//i.test(payment.driveUrl);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="icon-badge icon-badge-primary">
              <ImageIcon size={18} />
            </span>
            <div>
              <h3>Ảnh bill nộp quỹ — {payment.memberName}</h3>
              <p className="modal-subtitle">
                Tháng {String(payment.monthIndex).padStart(2, '0')} •{' '}
                <strong className="text-emerald">{formatVND(payment.amount)}</strong>
                {payment.createdAt ? ` • ${payment.createdAt}` : ''}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body receipt-viewer-body">
          {payment.imageUrl ? (
            <img
              src={payment.imageUrl}
              alt={`Bill nộp quỹ của ${payment.memberName}`}
              className="receipt-full-img"
            />
          ) : (
            <div className="empty-box">
              <ImageIcon size={28} />
              <p>Không có hình ảnh đính kèm cho lượt nộp này.</p>
            </div>
          )}

          {payment.note && (
            <div className="receipt-note-box">
              <strong>Ghi chú:</strong> {payment.note}
            </div>
          )}
        </div>

        <div className="modal-footer">
          {isExternalLink && (
            <a
              href={payment.driveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={14} />
              Mở ảnh gốc trên Drive
            </a>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
