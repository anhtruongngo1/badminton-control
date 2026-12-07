import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  Loader2,
  QrCode,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CONFIG, MONTHS } from '../config';
import {
  buildVietQrUrl,
  formatVND,
  getCurrentMonthIndex,
  normalizeText,
  stripAccentsKeepCase,
} from '../utils/formatters';
import { compressImageFile } from '../utils/imageUtils';

const QUICK_AMOUNTS = [100000, 200000, 250000, 300000];

export function PaymentModal({
  open,
  members = [],
  initialMemberName = '',
  initialMonthIndex = null,
  onSubmit,
  onOpenQr,
  onClose,
}) {
  const [selectedMemberKey, setSelectedMemberKey] = useState('');
  const [monthIndex, setMonthIndex] = useState(getCurrentMonthIndex);
  const [amount, setAmount] = useState(String(CONFIG.DEFAULT_FUND_AMOUNT));
  const [note, setNote] = useState('');
  const [imageInfo, setImageInfo] = useState(null); // { dataUrl, base64, mimeType, fileName, approxSizeKB }
  const [imageError, setImageError] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showInlineQr, setShowInlineQr] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  const bankId = CONFIG.VIETQR.BANK_ID || 'VCB';
  const accountNo = CONFIG.VIETQR.ACCOUNT_NO || '9779582159';
  const accountName = CONFIG.VIETQR.ACCOUNT_NAME || '';

  const galleryInputId = 'payment-receipt-gallery-input';
  const cameraInputId = 'payment-receipt-camera-input';

  // Khoá cuộn trang nền khi mở modal trên mobile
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

    const targetMonth = initialMonthIndex || getCurrentMonthIndex();
    setMonthIndex(targetMonth);

    let chosen = null;
    if (initialMemberName) {
      chosen = members.find(
        (m) => normalizeText(m.name) === normalizeText(initialMemberName)
      );
    }
    if (!chosen) {
      // Ưu tiên chọn thành viên đầu tiên chưa đóng tháng đang chọn
      chosen =
        members.find((m) => {
          const v = m.months[targetMonth];
          return v === null || v === undefined || v === '';
        }) || members[0];
    }

    setSelectedMemberKey(chosen ? String(chosen.rowNumber) : '');
    setAmount(String(CONFIG.DEFAULT_FUND_AMOUNT));
    setNote('');
    setImageInfo(null);
    setImageError('');
    setDragOver(false);
    setShowInlineQr(false);
    setCopiedField('');
  }, [open, initialMemberName, initialMonthIndex, members]);

  const selectedMember = useMemo(() => {
    return members.find((m) => String(m.rowNumber) === String(selectedMemberKey)) || null;
  }, [members, selectedMemberKey]);

  const transferContent = useMemo(() => {
    const monthTag = `T${String(monthIndex).padStart(2, '0')}`;
    const cleanName = selectedMember ? stripAccentsKeepCase(selectedMember.name) : '';
    return cleanName ? `Quy cau long ${monthTag} - ${cleanName}` : `Quy cau long ${monthTag}`;
  }, [selectedMember, monthIndex]);

  const inlineQrUrl = useMemo(() => {
    return buildVietQrUrl({
      bankId,
      accountNo,
      accountName,
      template: CONFIG.VIETQR.TEMPLATE || 'compact2',
      amount: Number(amount) || 0,
      addInfo: transferContent,
    });
  }, [bankId, accountNo, accountName, amount, transferContent]);

  const handleCopyText = async (field, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // ignore
    }
  };

  const currentCellStatus = useMemo(() => {
    if (!selectedMember) return null;
    const val = selectedMember.months[monthIndex];
    if (val === null || val === undefined || val === '') {
      return { type: 'unpaid', text: `Tháng ${String(monthIndex).padStart(2, '0')}: Chưa đóng` };
    }
    if (Number(val) === 0) {
      return {
        type: 'rest',
        text: `Tháng ${String(monthIndex).padStart(2, '0')}: Đang đánh dấu Nghỉ (0đ)`,
      };
    }
    return {
      type: 'paid',
      text: `Tháng ${String(monthIndex).padStart(2, '0')}: Đã đóng ${formatVND(
        val
      )} — không thể nộp trùng`,
    };
  }, [selectedMember, monthIndex]);

  const isAlreadyPaid = currentCellStatus?.type === 'paid';

  const processFile = async (file) => {
    if (!file) return;
    setImageError('');
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 1200,
        quality: 0.78,
      });
      setImageInfo(compressed);
    } catch (err) {
      setImageError(err?.message || 'Không thể xử lý hình ảnh.');
    } finally {
      setCompressing(false);
    }
  };

  // Hỗ trợ dán ảnh trực tiếp (Ctrl+V) khi modal đang mở
  useEffect(() => {
    if (!open) return;
    const onPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        if (items[i].type?.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            processFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open]);

  if (!open) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) processFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedMember || isAlreadyPaid) return;
    const numAmount = Number(amount);
    if (Number.isNaN(numAmount) || numAmount < 0) return;

    setSubmitting(true);
    try {
      await onSubmit({
        rowNumber: selectedMember.rowNumber,
        memberName: selectedMember.name,
        monthIndex: Number(monthIndex),
        amount: numAmount,
        note: note.trim(),
        imageBase64: imageInfo?.base64 || '',
        imageMimeType: imageInfo?.mimeType || '',
        imageDataUrl: imageInfo?.dataUrl || '',
      });
      onClose();
    } catch {
      // Lỗi đã được hiển thị bằng Toast
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !submitting && onClose()}>
      <div className="modal modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="icon-badge icon-badge-primary">
              <Banknote size={19} />
            </span>
            <div>
              <h3>Nộp tiền quỹ cầu lông</h3>
              <p className="modal-subtitle">
                Cập nhật thẳng vào bảng Tiền Quỹ &amp; lưu hình ảnh bill chuyển khoản
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body form-stack">
            {/* Chọn người nộp & tháng nộp */}
            <div className="form-grid-2">
              <label className="field">
                <span>Người nộp *</span>
                <select
                  required
                  value={selectedMemberKey}
                  onChange={(e) => setSelectedMemberKey(e.target.value)}
                  disabled={submitting}
                >
                  {members.length === 0 && <option value="">Chưa có thành viên</option>}
                  {members.map((m) => (
                    <option key={m.rowNumber} value={m.rowNumber}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Tháng nộp *</span>
                <select
                  required
                  value={monthIndex}
                  onChange={(e) => setMonthIndex(Number(e.target.value))}
                  disabled={submitting}
                >
                  {MONTHS.map((m) => (
                    <option key={m.index} value={m.index}>
                      {m.fullLabel} ({m.label})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {currentCellStatus && (
              <div className={`payment-status-bar status-${currentCellStatus.type}`}>
                <span>{currentCellStatus.text}</span>
                {!isAlreadyPaid && onOpenQr && selectedMember && (
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() =>
                      onOpenQr({
                        memberName: selectedMember.name,
                        monthIndex: Number(monthIndex),
                      })
                    }
                  >
                    <QrCode size={13} />
                    Xem mã QR
                  </button>
                )}
              </div>
            )}

            {/* Số tiền nộp */}
            <label className="field">
              <span>Số tiền nộp (VNĐ) *</span>
              <input
                type="number"
                min="0"
                step="1000"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={submitting}
                placeholder="VD: 250000"
              />
              <div className="chip-row">
                {QUICK_AMOUNTS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`chip ${Number(amount) === val ? 'chip-active' : ''}`}
                    onClick={() => setAmount(String(val))}
                    disabled={submitting}
                  >
                    {val / 1000}k
                  </button>
                ))}
              </div>
              {amount !== '' && !Number.isNaN(Number(amount)) && (
                <span className="field-preview">
                  Số tiền: <strong className="text-emerald">{formatVND(Number(amount))}</strong>
                </span>
              )}
            </label>

            {/* Thông tin chuyển khoản cố định VCB - 9779582159 */}
            <div className="payment-bank-box">
              <div className="payment-bank-top">
                <div className="payment-bank-details">
                  <span className="payment-bank-badge">Vietcombank ({bankId})</span>
                  <strong className="payment-bank-stk mono">{accountNo}</strong>
                  {accountName && <span className="payment-bank-owner">{accountName}</span>}
                </div>
                <div className="payment-bank-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-xs"
                    onClick={() => handleCopyText('stk', accountNo)}
                  >
                    {copiedField === 'stk' ? <Check size={13} /> : <Copy size={13} />}
                    {copiedField === 'stk' ? 'Đã copy' : 'Copy STK'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-xs"
                    onClick={() => setShowInlineQr((v) => !v)}
                  >
                    <QrCode size={13} />
                    {showInlineQr ? 'Ẩn QR' : 'Hiện QR'}
                  </button>
                </div>
              </div>

              <div className="payment-bank-note-row">
                <span>
                  Nội dung CK: <strong>{transferContent}</strong>
                </span>
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => handleCopyText('note', transferContent)}
                >
                  {copiedField === 'note' ? 'Đã copy' : 'Copy nội dung'}
                </button>
              </div>

              {showInlineQr && (
                <div className="payment-inline-qr">
                  <img
                    src={inlineQrUrl}
                    alt={`Mã VietQR ${bankId} ${accountNo}`}
                    className="payment-inline-qr-img"
                  />
                  {onOpenQr && selectedMember && (
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() =>
                        onOpenQr({
                          memberName: selectedMember.name,
                          monthIndex: Number(monthIndex),
                        })
                      }
                    >
                      Mở lớn / Tải ảnh QR
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Hình ảnh nộp (Bill chuyển khoản) */}
            <div className="field">
              <span>Hình ảnh nộp (bill chuyển khoản)</span>
              <input
                id={galleryInputId}
                type="file"
                accept="image/*"
                className="sr-only-input"
                onChange={handleFileChange}
                disabled={submitting || compressing}
              />
              <input
                id={cameraInputId}
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only-input"
                onChange={handleFileChange}
                disabled={submitting || compressing}
              />

              {imageInfo ? (
                <div className="upload-preview-card">
                  <img
                    src={imageInfo.dataUrl}
                    alt="Xem trước ảnh bill nộp quỹ"
                    className="upload-preview-img"
                  />
                  <div className="upload-preview-meta">
                    <div className="upload-preview-name">
                      <ImageIcon size={14} />
                      <span>{imageInfo.fileName}</span>
                    </div>
                    <span className="hint-text">
                      Đã tối ưu dung lượng (~{imageInfo.approxSizeKB} KB)
                    </span>
                    <div className="upload-preview-actions">
                      <label
                        htmlFor={galleryInputId}
                        className={`btn btn-secondary btn-xs ${submitting ? 'btn-disabled' : ''}`}
                      >
                        <Upload size={13} />
                        Đổi ảnh
                      </label>
                      <label
                        htmlFor={cameraInputId}
                        className={`btn btn-secondary btn-xs ${submitting ? 'btn-disabled' : ''}`}
                      >
                        <Camera size={13} />
                        Chụp lại
                      </label>
                      <button
                        type="button"
                        className="btn btn-outline-danger btn-xs"
                        onClick={() => setImageInfo(null)}
                        disabled={submitting}
                      >
                        <Trash2 size={13} />
                        Xoá
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className={`upload-dropzone ${dragOver ? 'upload-dropzone-active' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                >
                  {compressing ? (
                    <>
                      <Loader2 size={24} className="spin text-emerald" />
                      <strong>Đang xử lý &amp; nén hình ảnh...</strong>
                    </>
                  ) : (
                    <>
                      <span className="upload-icon-circle">
                        <Upload size={20} />
                      </span>
                      <strong>Đính kèm ảnh bill chuyển khoản</strong>
                      <span className="hide-xs">Kéo thả, chọn ảnh hoặc dán ảnh (Ctrl+V)</span>
                      <div className="upload-btn-row">
                        <label
                          htmlFor={galleryInputId}
                          className="btn btn-outline-primary btn-sm"
                        >
                          <ImageIcon size={15} />
                          Chọn từ máy
                        </label>
                        <label
                          htmlFor={cameraInputId}
                          className="btn btn-secondary btn-sm"
                        >
                          <Camera size={15} />
                          Chụp ảnh
                        </label>
                      </div>
                    </>
                  )}
                </div>
              )}

              {imageError && <span className="field-error">{imageError}</span>}
            </div>

            {/* Ghi chú tuỳ chọn */}
            <label className="field">
              <span>Ghi chú (tuỳ chọn)</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={submitting}
                placeholder="VD: Chuyển khoản MB Bank, đóng gộp..."
              />
            </label>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Huỷ
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || compressing || !selectedMember || isAlreadyPaid}
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="spin" />
                  Đang gửi phiếu nộp...
                </>
              ) : isAlreadyPaid ? (
                <>
                  <CheckCircle2 size={15} />
                  Đã đóng tháng này
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} />
                  Xác nhận nộp tiền
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
