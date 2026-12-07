import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  X,
  Eraser,
  Check,
  Filter,
  Banknote,
  Image as ImageIcon,
} from 'lucide-react';
import { MONTHS } from '../config';
import {
  formatNumber,
  formatVND,
  getCurrentMonthIndex,
  normalizeText,
} from '../utils/formatters';

const QUICK_CELL_VALUES = [
  { label: '100k', value: 100000 },
  { label: '250k', value: 250000 },
  { label: '300k', value: 300000 },
];

export function FundMatrixTab({
  data,
  syncing,
  initialUnpaidMonth,
  onClearInitialFilter,
  onUpdateCell,
  onAddMember,
  onOpenPayment,
  onViewReceipt,
}) {
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unpaid'
  const [filterMonth, setFilterMonth] = useState(getCurrentMonthIndex);
  const [search, setSearch] = useState('');

  // Quick edit cell modal state
  const [editingCell, setEditingCell] = useState(null); // { row, monthIndex }
  const [cellInput, setCellInput] = useState('');
  const [savingCell, setSavingCell] = useState(false);

  // Add member modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  useEffect(() => {
    if (initialUnpaidMonth) {
      setFilterMode('unpaid');
      setFilterMonth(initialUnpaidMonth);
      onClearInitialFilter?.();
    }
  }, [initialUnpaidMonth, onClearInitialFilter]);

  const members = data.fund.members;
  const otherSources = data.fund.otherSources;
  const payments = data.fund.payments || [];

  // Map ảnh bill gần nhất theo (memberName, monthIndex)
  const receiptByCell = useMemo(() => {
    const map = {};
    payments.forEach((p) => {
      if (!p.imageUrl && !p.driveUrl) return;
      const key = `${normalizeText(p.memberName)}__${p.monthIndex}`;
      map[key] = p;
    });
    return map;
  }, [payments]);

  const getReceiptForCell = (memberName, monthIdx) => {
    return receiptByCell[`${normalizeText(memberName)}__${monthIdx}`] || null;
  };

  const filteredMembers = useMemo(() => {
    const q = normalizeText(search);
    return members.filter((m) => {
      if (q && !normalizeText(m.name).includes(q)) return false;
      if (filterMode === 'unpaid') {
        const val = m.months[filterMonth];
        return val === null || val === undefined || val === '';
      }
      return true;
    });
  }, [members, search, filterMode, filterMonth]);

  const filteredOthers = useMemo(() => {
    if (filterMode === 'unpaid') return [];
    const q = normalizeText(search);
    if (!q) return otherSources;
    return otherSources.filter((o) => normalizeText(o.name).includes(q));
  }, [otherSources, search, filterMode]);

  const monthlyTotals = useMemo(() => {
    const all = [...members, ...otherSources];
    const totals = {};
    for (let m = 1; m <= 12; m += 1) {
      totals[m] = all.reduce((sum, row) => sum + (Number(row.months[m]) || 0), 0);
    }
    return totals;
  }, [members, otherSources]);

  const grandTotal = useMemo(() => {
    return Object.values(monthlyTotals).reduce((a, b) => a + b, 0);
  }, [monthlyTotals]);

  const openCellEditor = (row, monthIndex) => {
    const current = row.months[monthIndex];
    setEditingCell({ row, monthIndex });
    setCellInput(current !== null && current !== undefined ? String(current) : '');
  };

  const closeCellEditor = () => {
    if (savingCell) return;
    setEditingCell(null);
    setCellInput('');
  };

  const commitCellValue = async (valToSave) => {
    if (!editingCell) return;
    setSavingCell(true);
    try {
      await onUpdateCell({
        rowNumber: editingCell.row.rowNumber,
        memberName: editingCell.row.name,
        monthIndex: editingCell.monthIndex,
        value: valToSave,
      });
      setEditingCell(null);
      setCellInput('');
    } catch {
      // toast handled by hook
    } finally {
      setSavingCell(false);
    }
  };

  const handleCellFormSubmit = (e) => {
    e.preventDefault();
    const trimmed = cellInput.trim();
    if (trimmed === '') {
      commitCellValue(null);
      return;
    }
    const num = Number(trimmed);
    if (Number.isNaN(num) || num < 0) return;
    commitCellValue(num);
  };

  const handleAddMemberSubmit = async (e) => {
    e.preventDefault();
    const clean = newMemberName.trim();
    if (!clean) return;
    setAddingMember(true);
    try {
      await onAddMember(clean);
      setNewMemberName('');
      setAddModalOpen(false);
    } catch {
      // toast handled by hook
    } finally {
      setAddingMember(false);
    }
  };

  const renderRow = (row) => (
    <tr key={`${row.type}-${row.rowNumber}`}>
      <td className="sticky-col-left member-name-cell">
        <div className="member-name-wrap">
          <span
            className={`member-name-text ${row.type === 'other' ? 'source-label' : ''}`}
            title={row.name}
          >
            {row.name}
          </span>
        </div>
      </td>

      {MONTHS.map((m) => {
        const val = row.months[m.index];
        const isUnpaid = val === null || val === undefined || val === '';
        const isRest = !isUnpaid && Number(val) === 0;
        const isPaid = !isUnpaid && Number(val) > 0;
        const isHighlightedMonth = filterMode === 'unpaid' && filterMonth === m.index;

        const receipt = getReceiptForCell(row.name, m.index);

        let cellClass = 'matrix-cell ';
        if (isPaid) cellClass += 'cell-paid';
        else if (isRest) cellClass += 'cell-rest';
        else cellClass += 'cell-unpaid';
        if (isHighlightedMonth) cellClass += ' cell-col-focus';

        return (
          <td key={m.index} className="matrix-td">
            <button
              type="button"
              className={cellClass}
              onClick={() => openCellEditor(row, m.index)}
              title={`${row.name} — ${m.fullLabel}: ${
                isPaid ? formatVND(val) : isRest ? 'Nghỉ / Miễn đóng (0đ)' : 'Chưa đóng (bấm để cập nhật)'
              }${receipt ? ' • Có ảnh bill' : ''}`}
            >
              <span>{isPaid ? formatNumber(val) : isRest ? 'Nghỉ' : '—'}</span>
              {receipt && <span className="cell-receipt-dot" aria-label="Có ảnh bill" />}
            </button>
          </td>
        );
      })}

      <td className="sticky-col-right num matrix-total-cell">
        {row.total > 0 ? formatNumber(row.total) : '0'}
      </td>
    </tr>
  );

  return (
    <div className="page-stack">
      {/* Thanh công cụ & bộ lọc */}
      <section className="card toolbar-card">
        <div className="toolbar-row">
          <div className="toolbar-left">
            <div className="segmented-control">
              <button
                type="button"
                className={filterMode === 'all' ? 'active' : ''}
                onClick={() => setFilterMode('all')}
              >
                Tất cả ({members.length})
              </button>
              <button
                type="button"
                className={filterMode === 'unpaid' ? 'active' : ''}
                onClick={() => setFilterMode('unpaid')}
              >
                <Filter size={13} />
                Chưa đóng
              </button>
            </div>

            {filterMode === 'unpaid' && (
              <select
                className="select select-sm"
                value={filterMonth}
                onChange={(e) => setFilterMonth(Number(e.target.value))}
                aria-label="Chọn tháng lọc chưa đóng"
              >
                {MONTHS.map((m) => (
                  <option key={m.index} value={m.index}>
                    {m.fullLabel}
                  </option>
                ))}
              </select>
            )}

            <div className="search-input">
              <Search size={15} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm thành viên..."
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
          </div>

          <div className="toolbar-right-actions">
            {onOpenPayment && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenPayment({ monthIndex: filterMonth })}
                disabled={syncing}
              >
                <Banknote size={15} />
                <span>Nộp tiền</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setAddModalOpen(true)}
              disabled={syncing}
            >
              <UserPlus size={15} />
              <span>Thêm thành viên</span>
            </button>
          </div>
        </div>

        <div className="matrix-legend-row">
          <span className="legend-pill legend-paid">
            <span className="legend-swatch swatch-paid" /> Đã đóng (&gt; 0)
          </span>
          <span className="legend-pill legend-rest">
            <span className="legend-swatch swatch-rest" /> Nghỉ / 0đ
          </span>
          <span className="legend-pill legend-unpaid">
            <span className="legend-swatch swatch-unpaid" /> Chưa đóng (trống)
          </span>
          <span className="legend-tip">
            Bấm ô để sửa nhanh <span className="show-xs">• Vuốt ngang xem T01–T12</span>
          </span>
        </div>
      </section>

      {/* Bảng ma trận T01 - T12 */}
      <section className="card matrix-card">
        <div className="matrix-scroll">
          <table className="matrix-table">
            <thead>
              <tr>
                <th className="sticky-col-left">Tên thành viên</th>
                {MONTHS.map((m) => (
                  <th
                    key={m.index}
                    className={`num month-th ${
                      filterMode === 'unpaid' && filterMonth === m.index ? 'th-focus' : ''
                    }`}
                  >
                    {m.label}
                  </th>
                ))}
                <th className="sticky-col-right num">Tổng</th>
              </tr>
            </thead>

            <tbody>
              <tr className="group-header-row">
                <td colSpan={14} className="group-header-cell">
                  <span className="group-header-sticky">
                    Thành viên ({filteredMembers.length})
                  </span>
                </td>
              </tr>

              {filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={14} className="empty-table-cell">
                    {filterMode === 'unpaid'
                      ? `Không có thành viên nào chưa đóng quỹ Tháng ${String(filterMonth).padStart(
                          2,
                          '0'
                        )}.`
                      : 'Không tìm thấy thành viên phù hợp.'}
                  </td>
                </tr>
              ) : (
                filteredMembers.map(renderRow)
              )}

              {filteredOthers.length > 0 && (
                <>
                  <tr className="group-header-row group-header-other">
                    <td colSpan={14} className="group-header-cell">
                      <span className="group-header-sticky">
                        Nguồn thu khác ({filteredOthers.length})
                      </span>
                    </td>
                  </tr>
                  {filteredOthers.map(renderRow)}
                </>
              )}
            </tbody>

            <tfoot>
              <tr className="matrix-footer-row">
                <td className="sticky-col-left">Tổng đóng</td>
                {MONTHS.map((m) => (
                  <td key={m.index} className="num">
                    {monthlyTotals[m.index] > 0 ? formatNumber(monthlyTotals[m.index]) : '0'}
                  </td>
                ))}
                <td className="sticky-col-right num">{formatNumber(grandTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Modal cập nhật nhanh ô đóng quỹ */}
      {editingCell && (
        <div className="modal-backdrop" onClick={closeCellEditor}>
          <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{editingCell.row.name}</h3>
                <p className="modal-subtitle">
                  Cập nhật quỹ{' '}
                  <strong>Tháng {String(editingCell.monthIndex).padStart(2, '0')}</strong>
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={closeCellEditor}
                disabled={savingCell}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCellFormSubmit}>
              <div className="modal-body">
                <label className="field">
                  <span>Số tiền đóng (VNĐ)</span>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    autoFocus
                    value={cellInput}
                    onChange={(e) => setCellInput(e.target.value)}
                    placeholder="Nhập số tiền (để trống = chưa đóng)"
                  />
                  {cellInput.trim() !== '' && !Number.isNaN(Number(cellInput)) && (
                    <span className="field-preview">
                      Hiển thị: <strong>{formatVND(Number(cellInput))}</strong>
                    </span>
                  )}
                </label>

                <div className="quick-pay-section">
                  <span className="quick-pay-label">Chọn nhanh &amp; lưu ngay:</span>
                  <div className="quick-pay-grid">
                    {QUICK_CELL_VALUES.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        className="btn btn-outline-primary btn-sm"
                        disabled={savingCell}
                        onClick={() => commitCellValue(preset.value)}
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={savingCell}
                      onClick={() => commitCellValue(0)}
                    >
                      0 - Nghỉ
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm quick-pay-clear"
                      disabled={savingCell}
                      onClick={() => commitCellValue(null)}
                    >
                      <Eraser size={14} />
                      Xoá trống
                    </button>
                  </div>
                </div>

                {editingCell.row.type === 'member' && (
                  <div className="cell-receipt-section">
                    {(() => {
                      const receipt = getReceiptForCell(
                        editingCell.row.name,
                        editingCell.monthIndex
                      );
                      const cellVal = editingCell.row.months[editingCell.monthIndex];
                      const isCellPaid =
                        cellVal !== null && cellVal !== undefined && Number(cellVal) > 0;
                      if (!receipt && isCellPaid) return null;
                      return (
                        <div className="cell-receipt-actions">
                          {receipt && onViewReceipt && (
                            <button
                              type="button"
                              className="btn btn-outline-primary btn-sm w-full"
                              onClick={() => {
                                setEditingCell(null);
                                onViewReceipt(receipt);
                              }}
                            >
                              <ImageIcon size={15} />
                              Xem ảnh bill đã nộp
                            </button>
                          )}
                          {onOpenPayment && !isCellPaid && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm w-full"
                              onClick={() => {
                                const targetMember = editingCell.row.name;
                                const targetMonth = editingCell.monthIndex;
                                setEditingCell(null);
                                onOpenPayment({
                                  memberName: targetMember,
                                  monthIndex: targetMonth,
                                });
                              }}
                            >
                              <Banknote size={15} />
                              Nộp tiền kèm ảnh bill
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeCellEditor}
                  disabled={savingCell}
                >
                  Huỷ
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingCell}>
                  <Check size={15} />
                  {savingCell ? 'Đang lưu...' : 'Lưu số tiền'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal thêm thành viên */}
      {addModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => !addingMember && setAddModalOpen(false)}
        >
          <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>Thêm thành viên mới</h3>
                <p className="modal-subtitle">
                  Tự động chèn phía trên dòng Pass sân và giữ nguyên công thức SUM
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setAddModalOpen(false)}
                disabled={addingMember}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddMemberSubmit}>
              <div className="modal-body">
                <label className="field">
                  <span>Họ tên / Biệt danh</span>
                  <input
                    type="text"
                    autoFocus
                    required
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="VD: Nguyễn Minh Tuấn"
                  />
                </label>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setAddModalOpen(false)}
                  disabled={addingMember}
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={addingMember || !newMemberName.trim()}
                >
                  <UserPlus size={15} />
                  {addingMember ? 'Đang thêm...' : 'Thêm thành viên'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
