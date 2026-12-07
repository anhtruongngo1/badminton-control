import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ArrowUpDown,
  Pencil,
  Trash2,
  X,
  Users,
  ReceiptText,
  Coins,
} from 'lucide-react';
import { CONFIG, MONTHS } from '../config';
import {
  ddMmYyyyToIso,
  formatVND,
  getMonthFromDateStr,
  getTodayIso,
  isoToDdMmYyyy,
  normalizeText,
  parseDdMmYyyy,
  parsePeopleCount,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';

export function IncomeTab({ data, syncing, onAdd, onUpdate, onDelete }) {
  const [monthFilter, setMonthFilter] = useState('all');
  const [qtyFilter, setQtyFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('desc'); // 'desc' | 'asc'

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [dateIso, setDateIso] = useState(getTodayIso());
  const [quantity, setQuantity] = useState('1 người');
  const [amount, setAmount] = useState(String(CONFIG.DROPIN_UNIT_PRICE));
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [deletingItem, setDeletingItem] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const items = data.income.items;
  const quantityOptions = data.income.quantityOptions;

  const filteredItems = useMemo(() => {
    const q = normalizeText(search);
    const list = items.filter((item) => {
      if (monthFilter !== 'all' && getMonthFromDateStr(item.date) !== Number(monthFilter)) {
        return false;
      }
      if (qtyFilter !== 'all' && normalizeText(item.quantity) !== normalizeText(qtyFilter)) {
        return false;
      }
      if (q) {
        const matchNote = normalizeText(item.note).includes(q);
        const matchDate = normalizeText(item.date).includes(q);
        const matchQty = normalizeText(item.quantity).includes(q);
        if (!matchNote && !matchDate && !matchQty) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const ta = parseDdMmYyyy(a.date)?.timestamp || 0;
      const tb = parseDdMmYyyy(b.date)?.timestamp || 0;
      if (ta !== tb) return sortOrder === 'desc' ? tb - ta : ta - tb;
      return sortOrder === 'desc' ? b.rowNumber - a.rowNumber : a.rowNumber - b.rowNumber;
    });
  }, [items, monthFilter, qtyFilter, search, sortOrder]);

  const stats = useMemo(() => {
    const count = filteredItems.length;
    const totalPeople = filteredItems.reduce(
      (sum, item) => sum + parsePeopleCount(item.quantity),
      0
    );
    const totalAmount = filteredItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    return { count, totalPeople, totalAmount };
  }, [filteredItems]);

  const openAddModal = () => {
    const defaultQty = quantityOptions[0] || '1 người';
    const people = parsePeopleCount(defaultQty);
    setEditingItem(null);
    setDateIso(getTodayIso());
    setQuantity(defaultQty);
    setAmount(people > 0 ? String(people * CONFIG.DROPIN_UNIT_PRICE) : '');
    setNote('');
    setFormOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setDateIso(ddMmYyyyToIso(item.date) || getTodayIso());
    setQuantity(item.quantity || quantityOptions[0] || '1 người');
    setAmount(String(item.amount ?? ''));
    setNote(item.note || '');
    setFormOpen(true);
  };

  const handleQuantityChange = (nextQty) => {
    setQuantity(nextQty);
    const people = parsePeopleCount(nextQty);
    if (people > 0) {
      setAmount(String(people * CONFIG.DROPIN_UNIT_PRICE));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const formattedDate = isoToDdMmYyyy(dateIso);
    const numAmount = Number(amount);
    if (!formattedDate || Number.isNaN(numAmount) || numAmount < 0) return;

    setSubmitting(true);
    try {
      const payload = {
        date: formattedDate,
        note: note.trim(),
        quantity: quantity.trim(),
        amount: numAmount,
      };
      if (editingItem) {
        await onUpdate({
          rowNumber: editingItem.rowNumber,
          expected: { date: editingItem.date, amount: editingItem.amount },
          data: payload,
        });
      } else {
        await onAdd(payload);
      }
      setFormOpen(false);
    } catch {
      // handled by toast
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeletingBusy(true);
    try {
      await onDelete({
        rowNumber: deletingItem.rowNumber,
        expected: { date: deletingItem.date, amount: deletingItem.amount },
      });
      setDeletingItem(null);
    } catch {
      // handled by toast
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="page-stack">
      {/* Thẻ thống kê theo bộ lọc hiện tại */}
      <section className="kpi-grid-3 kpi-mobile-2col">
        <div className="kpi-card kpi-mobile-span2">
          <div className="kpi-head">
            <span className="kpi-label">Tổng tiền thu</span>
            <span className="kpi-icon kpi-icon-emerald">
              <Coins size={18} />
            </span>
          </div>
          <div className="kpi-value text-emerald">{formatVND(stats.totalAmount)}</div>
          <div className="kpi-sub">Vãng lai &amp; pass cầu</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Tổng lượt thu</span>
            <span className="kpi-icon kpi-icon-slate">
              <ReceiptText size={18} />
            </span>
          </div>
          <div className="kpi-value">{stats.count} lượt</div>
          <div className="kpi-sub">Theo bộ lọc đang chọn</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Lượt người vãng lai</span>
            <span className="kpi-icon kpi-icon-blue">
              <Users size={18} />
            </span>
          </div>
          <div className="kpi-value text-blue">{stats.totalPeople} người</div>
          <div className="kpi-sub">{formatVND(CONFIG.DROPIN_UNIT_PRICE)}/người</div>
        </div>
      </section>

      {/* Bộ lọc & nút thêm */}
      <section className="card toolbar-card">
        <div className="toolbar-row">
          <div className="toolbar-left toolbar-filters">
            <div className="filter-select-pair">
              <select
                className="select select-sm"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                aria-label="Lọc theo tháng"
              >
                <option value="all">Tất cả các tháng</option>
                {MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.fullLabel}
                  </option>
                ))}
              </select>

              <select
                className="select select-sm"
                value={qtyFilter}
                onChange={(e) => setQtyFilter(e.target.value)}
                aria-label="Lọc theo số lượng"
              >
                <option value="all">Tất cả số lượng</option>
                {quantityOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="search-input">
              <Search size={15} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo ghi chú..."
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearch('')}
                  aria-label="Xoá tìm kiếm"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))}
            >
              <ArrowUpDown size={14} />
              <span>{sortOrder === 'desc' ? 'Mới nhất' : 'Cũ nhất'}</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm toolbar-primary-btn"
            onClick={openAddModal}
            disabled={syncing}
          >
            <Plus size={16} />
            <span>Thêm khoản thu</span>
          </button>
        </div>
      </section>

      {/* Danh sách Tiền Thu: bảng cho desktop + dạng thẻ cho mobile */}
      <section className="card table-card">
        <div className="table-scroll desktop-only-table">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 120 }}>Thời gian</th>
                <th style={{ width: 130 }}>Số lượng</th>
                <th>Ghi chú</th>
                <th className="num" style={{ width: 140 }}>
                  Số tiền
                </th>
                <th className="actions-col" style={{ width: 96 }}>
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-table-cell">
                    Chưa có khoản thu nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isOther = normalizeText(item.quantity) === 'khac';
                  return (
                    <tr key={`${item.rowNumber}-${item.date}-${item.amount}`}>
                      <td className="mono">{item.date}</td>
                      <td>
                        <span className={`badge ${isOther ? 'badge-amber' : 'badge-blue'}`}>
                          {item.quantity || '—'}
                        </span>
                      </td>
                      <td>{item.note || <span className="text-muted">—</span>}</td>
                      <td className="num text-emerald fw-600">{formatVND(item.amount)}</td>
                      <td className="actions-col">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            title="Sửa khoản thu"
                            onClick={() => openEditModal(item)}
                            disabled={syncing}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            title="Xoá khoản thu"
                            onClick={() => setDeletingItem(item)}
                            disabled={syncing}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Giao diện dạng thẻ gọn đẹp cho Mobile */}
        <div className="mobile-record-list">
          {filteredItems.length === 0 ? (
            <div className="empty-box">
              <p>Chưa có khoản thu nào phù hợp với bộ lọc hiện tại.</p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const isOther = normalizeText(item.quantity) === 'khac';
              return (
                <div
                  key={`m-${item.rowNumber}-${item.date}-${item.amount}`}
                  className="mobile-record-card"
                >
                  <div className="mobile-record-top">
                    <div className="mobile-record-tags">
                      <span className={`badge ${isOther ? 'badge-amber' : 'badge-blue'}`}>
                        {item.quantity || '—'}
                      </span>
                      <span className="mobile-record-date mono">{item.date}</span>
                    </div>
                    <strong className="mobile-record-amount text-emerald">
                      {formatVND(item.amount)}
                    </strong>
                  </div>
                  <div className="mobile-record-bottom">
                    <p className="mobile-record-note">
                      {item.note || <span className="text-muted">Không có ghi chú</span>}
                    </p>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        title="Sửa khoản thu"
                        onClick={() => openEditModal(item)}
                        disabled={syncing}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        title="Xoá khoản thu"
                        onClick={() => setDeletingItem(item)}
                        disabled={syncing}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Modal thêm / sửa khoản thu */}
      {formOpen && (
        <div className="modal-backdrop" onClick={() => !submitting && setFormOpen(false)}>
          <div className="modal modal-md" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{editingItem ? 'Sửa khoản thu' : 'Thêm khoản thu mới'}</h3>
                <p className="modal-subtitle">
                  Chọn số người sẽ tự tính {formatVND(CONFIG.DROPIN_UNIT_PRICE)}/người (vẫn sửa tay được)
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setFormOpen(false)}
                disabled={submitting}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="modal-body form-stack">
                <label className="field">
                  <span>Thời gian</span>
                  <input
                    type="date"
                    required
                    value={dateIso}
                    onChange={(e) => setDateIso(e.target.value)}
                  />
                </label>

                <div className="field">
                  <span>Số lượng</span>
                  <div className="chip-row">
                    {quantityOptions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`chip ${quantity === opt ? 'chip-active' : ''}`}
                        onClick={() => handleQuantityChange(opt)}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="field">
                  <span>Số tiền (VNĐ)</span>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="VD: 90000"
                  />
                  {amount !== '' && !Number.isNaN(Number(amount)) && (
                    <span className="field-preview">
                      Số tiền: <strong className="text-emerald">{formatVND(Number(amount))}</strong>
                    </span>
                  )}
                </label>

                <label className="field">
                  <span>Ghi chú (Note)</span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: 1 vãng lai chuyển 15k, Pass 2 trái cầu, sơn..."
                  />
                </label>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setFormOpen(false)}
                  disabled={submitting}
                >
                  Huỷ
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting
                    ? 'Đang lưu...'
                    : editingItem
                    ? 'Cập nhật khoản thu'
                    : 'Lưu khoản thu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal xác nhận xoá */}
      <ConfirmModal
        open={Boolean(deletingItem)}
        title="Xoá khoản thu?"
        message={
          deletingItem
            ? `Bạn chắc chắn muốn xoá khoản thu ngày ${deletingItem.date} (${
                deletingItem.quantity || 'Không rõ'
              } — ${formatVND(deletingItem.amount)})? Thao tác này sẽ đồng bộ trực tiếp lên Google Sheet.`
            : ''
        }
        confirmLabel="Xoá khoản thu"
        busy={deletingBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deletingBusy && setDeletingItem(null)}
      />
    </div>
  );
}
