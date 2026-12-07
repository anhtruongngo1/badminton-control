import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Loader2,
  Send,
  Smartphone,
  AlertTriangle,
  X,
} from 'lucide-react';

export function NotificationModal({ open, push, onClose }) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="icon-badge icon-badge-primary">
              {push.isSubscribed ? <BellRing size={18} /> : <Bell size={18} />}
            </span>
            <div>
              <h3>Thông báo đẩy (Push)</h3>
              <p className="modal-subtitle">Nhận tin ngay khi có thành viên nộp tiền quỹ</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body form-stack">
          {!push.isFcmConfigured ? (
            <div className="notif-alert notif-alert-amber">
              <AlertTriangle size={18} />
              <div>
                <strong>Chưa cấu hình Firebase FCM</strong>
                <p>
                  Hãy điền các biến <code>VITE_FIREBASE_*</code> và{' '}
                  <code>VITE_FIREBASE_VAPID_KEY</code> trong file <code>.env</code>, sau đó thêm
                  Service Account (<code>FIREBASE_CLIENT_EMAIL</code> &amp;{' '}
                  <code>FIREBASE_PRIVATE_KEY</code>) để gửi Push miễn phí trên gói Spark.
                </p>
              </div>
            </div>
          ) : (
            <>
              {push.needsIosInstallFirst && (
                <div className="notif-alert notif-alert-amber">
                  <Smartphone size={18} />
                  <div>
                    <strong>Lưu ý trên iPhone / iPad</strong>
                    <p>
                      Apple yêu cầu bạn cài ứng dụng ra <strong>Màn hình chính</strong> (Safari →
                      Chia sẻ → Thêm vào MH chính) rồi mở từ icon ngoài màn hình mới bật được thông
                      báo đẩy.
                    </p>
                  </div>
                </div>
              )}

              {push.permission === 'denied' && (
                <div className="notif-alert notif-alert-rose">
                  <BellOff size={18} />
                  <div>
                    <strong>Trình duyệt đang chặn thông báo</strong>
                    <p>
                      Vào Cài đặt trang web (biểu tượng ổ khoá cạnh thanh địa chỉ) → cho phép quyền{' '}
                      <strong>Thông báo (Notifications)</strong> rồi tải lại trang.
                    </p>
                  </div>
                </div>
              )}

              <div
                className={`notif-status-card ${
                  push.isSubscribed ? 'notif-status-on' : 'notif-status-off'
                }`}
              >
                {push.isSubscribed ? (
                  <>
                    <CheckCircle2 size={20} className="text-emerald" />
                    <div>
                      <strong>Đang bật thông báo đẩy</strong>
                      <span>Thiết bị này sẽ tự động nhận tin khi có người nộp quỹ.</span>
                    </div>
                  </>
                ) : (
                  <>
                    <BellOff size={20} className="text-muted" />
                    <div>
                      <strong>Chưa bật thông báo</strong>
                      <span>Bấm nút bên dưới để đăng ký nhận Push Notification.</span>
                    </div>
                  </>
                )}
              </div>

              <label className="field">
                <span>Tên thiết bị / Ghi chú (tuỳ chọn)</span>
                <input
                  type="text"
                  value={push.deviceLabel}
                  onChange={(e) => push.setDeviceLabel(e.target.value)}
                  disabled={push.busy}
                  placeholder="VD: iPhone Thủ quỹ - Hoàng"
                />
              </label>

              {push.isSubscribed && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm w-full"
                  onClick={push.sendTestPush}
                  disabled={push.testing || push.busy}
                >
                  {push.testing ? (
                    <>
                      <Loader2 size={15} className="spin" />
                      Đang gửi thông báo thử...
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      Gửi thông báo thử về máy này
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>

        <div className="modal-footer">
          {push.isFcmConfigured ? (
            push.isSubscribed ? (
              <>
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm"
                  onClick={push.disablePush}
                  disabled={push.busy}
                >
                  <BellOff size={15} />
                  {push.busy ? 'Đang tắt...' : 'Tắt thông báo'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => push.enablePush(push.deviceLabel)}
                  disabled={push.busy}
                >
                  {push.busy ? 'Đang lưu...' : 'Cập nhật thiết bị'}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onClose}
                  disabled={push.busy}
                >
                  Đóng
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => push.enablePush(push.deviceLabel)}
                  disabled={push.busy || push.permission === 'denied'}
                >
                  {push.busy ? (
                    <>
                      <Loader2 size={15} className="spin" />
                      Đang đăng ký...
                    </>
                  ) : (
                    <>
                      <BellRing size={15} />
                      Bật thông báo đẩy
                    </>
                  )}
                </button>
              </>
            )
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
              Đã hiểu
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
