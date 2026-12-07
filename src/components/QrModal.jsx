import { useEffect, useState } from 'react';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { CONFIG } from '../config';
import {
  buildVietQrUrl,
  formatVND,
  stripAccentsKeepCase,
} from '../utils/formatters';

const QUICK_AMOUNTS = [100000, 200000, 250000, 300000];

export function QrModal({ open, memberName = '', monthIndex = 1, onClose }) {
  const bankId = CONFIG.VIETQR.BANK_ID || 'VCB';
  const accountNo = CONFIG.VIETQR.ACCOUNT_NO || '9779582159';
  const accountName = CONFIG.VIETQR.ACCOUNT_NAME || '';
  const template = CONFIG.VIETQR.TEMPLATE || 'compact2';

  const [amount, setAmount] = useState(String(CONFIG.DEFAULT_FUND_AMOUNT));
  const [addInfo, setAddInfo] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const monthTag = `T${String(monthIndex).padStart(2, '0')}`;
    const cleanMember = memberName ? stripAccentsKeepCase(memberName) : '';
    setAddInfo(cleanMember ? `Quy cau long ${monthTag} - ${cleanMember}` : `Quy cau long ${monthTag}`);
    setAmount(String(CONFIG.DEFAULT_FUND_AMOUNT));
    setCopiedField('');
  }, [open, memberName, monthIndex]);

  if (!open) return null;

  const qrUrl = buildVietQrUrl({
    bankId,
    accountNo,
    accountName,
    template,
    amount: Number(amount) || 0,
    addInfo,
  });

  const handleCopy = async (field, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // fallback
    }
  };

  const handleDownloadQr = async () => {
    if (!qrUrl) return;
    setDownloading(true);
    try {
      const res = await fetch(qrUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${stripAccentsKeepCase(addInfo || 'vietqr-quy-cau-long').replace(/\s+/g, '_')}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(qrUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <span className="icon-badge icon-badge-primary">
              <QrCode size={18} />
            </span>
            <div>
              <h3>Mã QR thu quỹ {memberName ? `— ${memberName}` : ''}</h3>
              <p className="modal-subtitle">
                Tháng {String(monthIndex).padStart(2, '0')} • {bankId} — {accountNo}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body qr-modal-body">
          <div className="qr-controls">
            <label className="field">
              <span>Số tiền (VNĐ)</span>
              <input
                type="number"
                min="0"
                step="10000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <div className="chip-row">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`chip ${Number(amount) === val ? 'chip-active' : ''}`}
                  onClick={() => setAmount(String(val))}
                >
                  {val / 1000}k
                </button>
              ))}
            </div>
            <label className="field">
              <span>Nội dung chuyển khoản</span>
              <input
                type="text"
                value={addInfo}
                onChange={(e) => setAddInfo(e.target.value)}
                placeholder="Quy cau long Txx - Ten"
              />
            </label>
          </div>

          <div className="qr-preview-card">
            <img src={qrUrl} alt="Mã VietQR thu quỹ cầu lông" className="qr-image" />
            <div className="qr-info-summary">
              <div className="qr-info-row">
                <span>Ngân hàng</span>
                <strong>Vietcombank ({bankId})</strong>
              </div>
              <div className="qr-info-row">
                <span>Số tài khoản</span>
                <strong className="mono">{accountNo}</strong>
              </div>
              {accountName && (
                <div className="qr-info-row">
                  <span>Chủ tài khoản</span>
                  <strong>{accountName}</strong>
                </div>
              )}
              <div className="qr-info-row">
                <span>Số tiền</span>
                <strong className="text-emerald">{formatVND(Number(amount) || 0)}</strong>
              </div>
              <div className="qr-info-row">
                <span>Nội dung</span>
                <strong>{stripAccentsKeepCase(addInfo)}</strong>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer qr-footer">
          <div className="qr-footer-left">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleCopy('stk', accountNo)}
            >
              {copiedField === 'stk' ? <Check size={15} /> : <Copy size={15} />}
              {copiedField === 'stk' ? 'Đã copy STK' : 'Copy STK'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!addInfo}
              onClick={() => handleCopy('info', stripAccentsKeepCase(addInfo))}
            >
              {copiedField === 'info' ? <Check size={15} /> : <Copy size={15} />}
              {copiedField === 'info' ? 'Đã copy nội dung' : 'Copy nội dung'}
            </button>
          </div>
          <div className="qr-footer-right">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={downloading}
              onClick={handleDownloadQr}
            >
              <Download size={15} />
              {downloading ? 'Đang tải...' : 'Tải QR'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
