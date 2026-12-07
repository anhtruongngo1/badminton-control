import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CalendarOff, Loader2, X } from 'lucide-react';
import { sendOffNoticePush } from '../firebase/firebaseClient';

const LAST_MEMBER_KEY = 'badminton_off_last_member_v1';

const QUICK_REASONS = [
  'Bận việc đột xuất',
  'Tăng ca không kịp lên sân',
  'Mệt / nghỉ giữ sức',
  'Đổi ý, nay đi đánh bình thường nhé!',
];

export function OffNoticeModal({ open, members = [], onNotify, onClose }) {
  const [selectedName, setSelectedName] = useState('');
  const [message, setMessage] = useState('');
  const [sendingMode, setSendingMode] = useState(''); // '' | 'off' | 'cancel'

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let saved = '';
    try {
      saved = localStorage.getItem(LAST_MEMBER_KEY) || '';
    } catch {
      // ignore
    }
    const foundSaved = members.find((m) => m.name === saved);
    setSelectedName(foundSaved ? foundSaved.name : members[0]?.name || '');
    setMessage('');
    setSendingMode('');
  }, [open, members]);

  const defaultOffText = useMemo(
    () => (selectedName ? `${selectedName} off hôm nay` : 'Thành viên off hôm nay'),
    [selectedName]
  );

  const defaultCancelText = useMemo(
    () =>
      selectedName
        ? `${selectedName} đổi ý huỷ báo off hôm nay`
        : 'Thành viên đổi ý huỷ báo off hôm nay',
    [selectedName]
  );

  if (!open) return null;

  const handleSend = async (mode) => {
    if (!selectedName || sendingMode) return;
    setSendingMode(mode);

    try {
      try {
        localStorage.setItem(LAST_MEMBER_KEY, selectedName);
      } catch {
        // ignore
      }

      const finalMsg = message.trim();
      const res = await sendOffNoticePush({
        mode,
        memberName: selectedName,
        message: finalMsg,
      });

      const sentInfo =
        typeof res.sentCount === 'number' ? ` (đã gửi tới ${res.sentCount} thiết bị)` : '';
      onNotify?.({
        type: 'success',
        message:
          mode === 'cancel'
            ? `Đã gửi thông báo huỷ báo off cho ${selectedName}${sentInfo}.`
            : `Đã gửi thông báo báo off hôm nay cho ${selectedName}${sentInfo}.`,
      });
      onClose();
    } catch (err) {
      onNotify?.({
        type: 'error',
        message: err?.message || 'Không thể gửi thông báo đến các thiết bị.',
      });
    } finally {
      setSendingMode('');
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !sendingMode && onClose()}>
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="icon-badge icon-badge-amber">
              <CalendarOff size={18} />
            </span>
            <div>
              <h3>Báo off hôm nay</h3>
              <p className="modal-subtitle">
                Gửi thông báo đẩy ngay đến tất cả thiết bị đã bật chuông
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={Boolean(sendingMode)}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body form-stack">
          <label className="field">
            <span>Chọn thành viên *</span>
            <select
              value={selectedName}
              onChange={(e) => setSelectedName(e.target.value)}
              disabled={Boolean(sendingMode)}
            >
              {members.length === 0 && <option value="">Chưa có thành viên</option>}
              {members.map((m) => (
                <option key={m.rowNumber} value={m.name}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Nội dung thông báo (để trống sẽ dùng mặc định)</span>
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={Boolean(sendingMode)}
              placeholder={defaultOffText}
            />
          </label>

          <div className="chip-row">
            {QUICK_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                className={`chip ${message === reason ? 'chip-active' : ''}`}
                onClick={() =>
                  setMessage((prev) =>
                    prev === reason ? '' : `${selectedName ? `${selectedName}: ` : ''}${reason}`
                  )
                }
                disabled={Boolean(sendingMode)}
              >
                {reason}
              </button>
            ))}
          </div>

          <div className="off-preview-box">
            <div>
              <strong>Mặc định khi Báo off:</strong> <span>“{defaultOffText}”</span>
            </div>
            <div>
              <strong>Mặc định khi Huỷ báo off:</strong> <span>“{defaultCancelText}”</span>
            </div>
          </div>
        </div>

        <div className="modal-footer off-modal-footer">
          <button
            type="button"
            className="btn btn-outline-primary btn-sm"
            onClick={() => handleSend('cancel')}
            disabled={Boolean(sendingMode) || !selectedName}
          >
            {sendingMode === 'cancel' ? (
              <>
                <Loader2 size={15} className="spin" />
                Đang gửi...
              </>
            ) : (
              <>
                <CalendarCheck size={15} />
                Huỷ báo off
              </>
            )}
          </button>

          <button
            type="button"
            className="btn btn-amber btn-sm"
            onClick={() => handleSend('off')}
            disabled={Boolean(sendingMode) || !selectedName}
          >
            {sendingMode === 'off' ? (
              <>
                <Loader2 size={15} className="spin" />
                Đang gửi...
              </>
            ) : (
              <>
                <CalendarOff size={15} />
                Báo off hôm nay
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
