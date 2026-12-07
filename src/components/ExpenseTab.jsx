import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  ArrowUpDown,
  Pencil,
  Trash2,
  X,
  Receipt,
  Building2,
  Feather,
  Layers,
  Sparkles,
} from 'lucide-react';
import { MONTHS } from '../config';
import {
  ddMmYyyyToIso,
  formatVND,
  getMonthFromDateStr,
  getTodayIso,
  isoToDdMmYyyy,
  normalizeText,
  parseDdMmYyyy,
} from '../utils/formatters';
import { ConfirmModal } from './ConfirmModal';

export function ExpenseTab({ data, syncing, onAdd, onUpdate, onDelete }) {
  const [monthFilter, setMonthFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [dateIso, setDateIso] = useState(getTodayIso());
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [suggestedAmount, setSuggestedAmount] = useState(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [deletingItem, setDeletingItem] = useState(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const items = data.expense.items;
  const categoryOptions = data.expense.categoryOptions;

  // Bản đồ gợi ý số tiền gần nhất theo từng Nội Dung chi
  const latestAmountByCategory = useMemo(() => {
    const sorted = [...items].sort((a, b) => {
      const ta = parseDdMmYyyy(a.date)?.timestamp || 0;
      const tb = parseDdMmYyyy(b.date)?.timestamp || 0;
      if (ta !== tb) return tb - ta;
      return b.rowNumber - a.rowNumber;
    });

    const map = {};
    sorted.forEach((item) => {
      const key = normalizeText(item.category);
      if (key && map[key] === undefined && Number(item.amount) > 0) {
        map[key] = Number(item.amount);
      }
    });
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = normalizeText(search);
    const list = items.filter((item) => {
      if (monthFilter !== 'all' && getMonthFromDateStr(item.date) !== Number(monthFilter)) {
        return false;
      }
      if (catFilter !== 'all' && normalizeText(item.category) !== normalizeText(catFilter)) {
        return false;
      }
      if (q) {
        const matchNote = normalizeText(item.note).includes(q);
        const matchDate = normalizeText(item.date).includes(q);
        const matchCat = normalizeText(item.category).includes(q);
        if (!matchNote && !matchDate && !matchCat) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const ta = parseDdMmYyyy(a.date)?.timestamp || 0;
      const tb = parseDdMmYyyy(b.date)?.timestamp || 0;
      if (ta !== tb) return sortOrder === 'desc' ? tb - ta : ta - tb;
      return sortOrder === 'desc' ? b.rowNumber - a.rowNumber : a.rowNumber - b.rowNumber;
    });
  }, [items, monthFilter, catFilter, search, sortOrder]);

  const stats = useMemo(() => {
    let total = 0;
    let court = 0;
    let shuttle = 0;
    let other = 0;

    filteredItems.forEach((item) => {
      const amt = Number(item.amount) || 0;
      total += amt;
      const norm = normalizeText(item.category);
      if (norm.includes('san')) court += amt;
      else if (norm.includes('cau')) shuttle += amt;
      else other += amt;
    });

    return { total, court, shuttle, other };
  }, [filteredItems]);

  const getSuggestedForCategory = (cat) => {
    const norm = normalizeText(cat);
    if (latestAmountByCategory[norm] !== undefined) {
      return latestAmountByCategory[norm];
    }
    if (norm.includes('san')) return 2080000;
    if (norm.includes('cau')) return 300000;
    return null;
  };

  const openAddModal = () => {
    const defaultCat = categoryOptions[0] || 'Tiền sân';
    const suggested = getSuggestedForCategory(defaultCat);
    setEditingItem(null);
    setDateIso(getTodayIso());
    setCategory(defaultCat);
    setSuggestedAmount(suggested);
    setAmount(suggested ? String(suggested) : '');
    setNote('');
    setFormOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setDateIso(ddMmYyyyToIso(item.date) || getTodayIso());
    setCategory(item.category || categoryOptions[0] || 'Tiền sân');
    setSuggestedAmount(getSuggestedForCategory(item.category));
    setAmount(String(item.amount ?? ''));
    setNote(item.note || '');
    setFormOpen(true);
  };

  const handleCategorySelect = (nextCat) => {
    setCategory(nextCat);
    const suggested = getSuggestedForCategory(nextCat);
    setSuggestedAmount(suggested);
    if (!editingItem && suggested) {
      setAmount(String(suggested));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const formattedDate = isoToDdMmYyyy(dateIso);
    const numAmount = Number(amount);
    if (!formattedDate || !category.trim() || Number.isNaN(numAmount) || numAmount < 0) return;

    setSubmitting(true);
    try {
      const payload = {
        date: formattedDate,
        note: note.trim(),
        category: category.trim(),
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

  const getCategoryBadgeClass = (cat) => {
    const norm = normalizeText(cat);
    if (norm.includes('san')) return 'badge-rose';
    if (norm.includes('cau')) return 'badge-amber';
    return 'badge-slate';
  };

  return (
    <div className="page-stack">
      {/* Thẻ thống kê theo bộ lọc hiện tại */}
      <section className={`${stats.other > 0 ? 'kpi-grid-4' : 'kpi-grid-3'} kpi-mobile-2col`}>
        <div className={`kpi-card ${stats.other > 0 ? '' : 'kpi-mobile-span2'}`}>
          <div className="kpi-head">
            <span className="kpi-label">Tổng chi</span>
            <span className="kpi-icon kpi-icon-rose">
              <Receipt size={18} />
            </span>
          </div>
          <div className="kpi-value text-rose">{formatVND(stats.total)}</div>
          <div className="kpi-sub">{filteredItems.length} khoản chi theo bộ lọc</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Tổng tiền sân</span>
            <span className="kpi-icon kpi-icon-slate">
              <Building2 size={18} />
            </span>
          </div>
          <div className="kpi-value">{formatVND(stats.court)}</div>
          <div className="kpi-sub">
            {stats.total > 0 ? `${Math.round((stats.court / stats.total) * 100)}% tổng chi` : '0%'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Tiền mua cầu</span>
            <span className="kpi-icon kpi-icon-amber">
              <Feather size={18} />
            </span>
          </div>
          <div className="kpi-value">{formatVND(stats.shuttle)}</div>
          <div className="kpi-sub">
            {stats.total > 0
              ? `${Math.round((stats.shuttle / stats.total) * 100)}% tổng chi`
              : '0%'}
          </div>
        </div>

        {stats.other > 0 && (
          <div className="kpi-card">
            <div className="kpi-head">
              <span className="kpi-label">Chi khác</span>
              <span className="kpi-icon kpi-icon-slate">
                <Layers size={18} />
              </span>
            </div>
            <div className="kpi-value">{formatVND(stats.other)}</div>
            <div className="kpi-sub">
              {stats.total > 0
                ? `${Math.round((stats.other / stats.total) * 100)}% tổng chi`
                : '0%'}
            </div>
          </div>
        )}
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
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                aria-label="Lọc theo nội dung chi"
              >
                <option value="all">Tất cả nội dung chi</option>
                {categoryOptions.map((opt) => (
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
            <span>Thêm khoản chi</span>
          </button>
        </div>
      </section>

      {/* Danh sách Tiền Chi: bảng cho desktop + dạng thẻ cho mobile */}
      <section className="card table-card">
        <div className="table-scroll desktop-only-table">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 120 }}>Thời gian</th>
                <th style={{ width: 155 }}>Nội Dung chi</th>
                <th>Ghi chú</th>
                <th className="num" style={{ width: 145 }}>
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
                    Chưa có khoản chi nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={`${item.rowNumber}-${item.date}-${item.amount}`}>
                    <td className="mono">{item.date}</td>
                    <td>
                      <span className={`badge ${getCategoryBadgeClass(item.category)}`}>
                        {item.category || '—'}
                      </span>
                    </td>
                    <td>{item.note || <span className="text-muted">—</span>}</td>
                    <td className="num text-rose fw-600">{formatVND(item.amount)}</td>
                    <td className="actions-col">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Sửa khoản chi"
                          onClick={() => openEditModal(item)}
                          disabled={syncing}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          title="Xoá khoản chi"
                          onClick={() => setDeletingItem(item)}
                          disabled={syncing}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Giao diện dạng thẻ gọn đẹp cho Mobile */}
        <div className="mobile-record-list">
          {filteredItems.length === 0 ? (
            <div className="empty-box">
              <p>Chưa có khoản chi nào phù hợp với bộ lọc hiện tại.</p>
            </div>
          ) : (
            filteredItems.map((item) => (
              <div
                key={`m-${item.rowNumber}-${item.date}-${item.amount}`}
                className="mobile-record-card"
              >
                <div className="mobile-record-top">
                  <div className="mobile-record-tags">
                    <span className={`badge ${getCategoryBadgeClass(item.category)}`}>
                      {item.category || '—'}
                    </span>
                    <span className="mobile-record-date mono">{item.date}</span>
                  </div>
                  <strong className="mobile-record-amount text-rose">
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
                      title="Sửa khoản chi"
                      onClick={() => openEditModal(item)}
                      disabled={syncing}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      title="Xoá khoản chi"
                      onClick={() => setDeletingItem(item)}
                      disabled={syncing}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Modal thêm / sửa khoản chi */}
      {formOpen && (
        <div className="modal-backdrop" onClick={() => !submitting && setFormOpen(false)}>
          <div className="modal modal-md" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{editingItem ? 'Sửa khoản chi' : 'Thêm khoản chi mới'}</h3>
                <p className="modal-subtitle">
                  Tự gợi ý số tiền gần nhất theo từng loại chi &amp; giữ nguyên ô Tổng chi / mã QR trên Sheet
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
                  <span>Nội Dung chi</span>
                  <div className="chip-row">
                    {categoryOptions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`chip ${category === opt ? 'chip-active' : ''}`}
                        onClick={() => handleCategorySelect(opt)}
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
                    placeholder="VD: 2080000"
                  />
                  <div className="field-meta-row">
                    {amount !== '' && !Number.isNaN(Number(amount)) ? (
                      <span className="field-preview">
                        Số tiền: <strong className="text-rose">{formatVND(Number(amount))}</strong>
                      </span>
                    ) : (
                      <span />
                    )}
                    {suggestedAmount && Number(amount) !== suggestedAmount && (
                      <button
                        type="button"
                        className="btn-link"
                        onClick={() => setAmount(String(suggestedAmount))}
                      >
                        <Sparkles size={12} />
                        Dùng gợi ý gần nhất ({formatVND(suggestedAmount)})
                      </button>
                    )}
                  </div>
                </label>

                <label className="field">
                  <span>Ghi chú (Note)</span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: Tiền sân tháng 03, 1 ống cầu Hải Yến..."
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
                    ? 'Cập nhật khoản chi'
                    : 'Lưu khoản chi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal xác nhận xoá */}
      <ConfirmModal
        open={Boolean(deletingItem)}
        title="Xoá khoản chi?"
        message={
          deletingItem
            ? `Bạn chắc chắn muốn xoá khoản chi "${deletingItem.category}" ngày ${
                deletingItem.date
              } (${formatVND(
                deletingItem.amount
              )})? Chỉ dòng trong phạm vi bảng Tiền chi bị xoá, không ảnh hưởng ô Tổng chi và ảnh QR bên phải.`
            : ''
        }
        confirmLabel="Xoá khoản chi"
        busy={deletingBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deletingBusy && setDeletingItem(null)}
      />
    </div>
  );
}
