import { Share, PlusSquare, Smartphone, X } from 'lucide-react';

export function PwaInstallModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="icon-badge icon-badge-primary">
              <Smartphone size={18} />
            </span>
            <div>
              <h3>Cài đặt trên iPhone / iPad</h3>
              <p className="modal-subtitle">Mở toàn màn hình như ứng dụng thật</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <ol className="pwa-steps">
            <li>
              <span className="pwa-step-icon">
                <Share size={16} />
              </span>
              <div>
                <strong>Bước 1:</strong> Bấm vào biểu tượng <strong>Chia sẻ (Share)</strong> ở thanh
                công cụ phía dưới trình duyệt Safari.
              </div>
            </li>
            <li>
              <span className="pwa-step-icon">
                <PlusSquare size={16} />
              </span>
              <div>
                <strong>Bước 2:</strong> Cuộn xuống và chọn{' '}
                <strong>Thêm vào MH chính (Add to Home Screen)</strong> → bấm <strong>Thêm</strong>.
              </div>
            </li>
          </ol>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
