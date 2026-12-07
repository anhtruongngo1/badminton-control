import { useMemo, useState } from 'react';
import {
  Wallet,
  PiggyBank,
  Users,
  Receipt,
  History,
  QrCode,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  BarChart2,
  Table2,
  Banknote,
} from 'lucide-react';
import { MONTHS } from '../config';
import {
  formatVND,
  getCurrentMonthIndex,
  getMonthFromDateStr,
  normalizeText,
} from '../utils/formatters';

export function OverviewTab({ data, onOpenQr, onOpenPayment, onGoToFundUnpaid }) {
  const currentMonth = getCurrentMonthIndex();
  const [chartMonth, setChartMonth] = useState(currentMonth);
  const [unpaidFilter, setUnpaidFilter] = useState('all'); // 'all' | '1'..'12'
  const [chartView, setChartView] = useState('both'); // 'chart' | 'table' | 'both'
  const [hoveredMonth, setHoveredMonth] = useState(null);

  const summary = data.fund.summary;
  const members = data.fund.members;
  const otherSources = data.fund.otherSources;
  const incomeItems = data.income.items;
  const expenseItems = data.expense.items;

  // Tổng hợp Thu vs Chi theo từng tháng T01 -> T12
  const monthlyComparison = useMemo(() => {
    return MONTHS.map((m) => {
      const memberFund = members.reduce((sum, row) => {
        const val = row.months[m.index];
        return sum + (val > 0 ? val : 0);
      }, 0);

      const otherFund = otherSources.reduce((sum, row) => {
        const val = row.months[m.index];
        return sum + (val > 0 ? val : 0);
      }, 0);

      const dropIn = incomeItems.reduce((sum, item) => {
        return getMonthFromDateStr(item.date) === m.index ? sum + (Number(item.amount) || 0) : sum;
      }, 0);

      let courtExpense = 0;
      let shuttleExpense = 0;
      let otherExpense = 0;

      expenseItems.forEach((item) => {
        if (getMonthFromDateStr(item.date) !== m.index) return;
        const amt = Number(item.amount) || 0;
        const normCat = normalizeText(item.category);
        if (normCat.includes('san')) {
          courtExpense += amt;
        } else if (normCat.includes('cau')) {
          shuttleExpense += amt;
        } else {
          otherExpense += amt;
        }
      });

      const totalIncome = memberFund + otherFund + dropIn;
      const totalExpense = courtExpense + shuttleExpense + otherExpense;

      return {
        monthIndex: m.index,
        label: m.label,
        memberFund,
        otherFund,
        dropIn,
        totalIncome,
        courtExpense,
        shuttleExpense,
        otherExpense,
        totalExpense,
        net: totalIncome - totalExpense,
      };
    });
  }, [members, otherSources, incomeItems, expenseItems]);

  const maxMonthlyVal = useMemo(() => {
    const maxVal = monthlyComparison.reduce(
      (max, row) => Math.max(max, row.totalIncome, row.totalExpense),
      0
    );
    return maxVal > 0 ? maxVal : 1;
  }, [monthlyComparison]);

  // Danh sách chưa đóng quỹ (mặc định: tất cả các tháng chưa đóng đến tháng hiện tại: T12, T11, T10...)
  const unpaidStats = useMemo(() => {
    const isAll = unpaidFilter === 'all';
    const targetMonth = isAll ? currentMonth : Number(unpaidFilter);
    const unpaidEntries = [];
    let settledMembers = 0;
    let paidCount = 0;
    let restCount = 0;
    let totalUnpaidSlots = 0;

    members.forEach((member) => {
      if (isAll) {
        const missingMonths = [];
        for (let m = currentMonth; m >= 1; m -= 1) {
          const val = member.months[m];
          if (val === null || val === undefined || val === '') {
            missingMonths.push(m);
          }
        }
        if (missingMonths.length === 0) {
          settledMembers += 1;
        } else {
          totalUnpaidSlots += missingMonths.length;
          unpaidEntries.push({ member, unpaidMonths: missingMonths });
        }
      } else {
        const val = member.months[targetMonth];
        if (val === null || val === undefined || val === '') {
          totalUnpaidSlots += 1;
          unpaidEntries.push({ member, unpaidMonths: [targetMonth] });
        } else if (Number(val) === 0) {
          restCount += 1;
          settledMembers += 1;
        } else {
          paidCount += 1;
          settledMembers += 1;
        }
      }
    });

    // Sắp xếp người nợ nhiều tháng nhất (và có tháng gần nhất) lên trước
    unpaidEntries.sort((a, b) => {
      if (b.unpaidMonths.length !== a.unpaidMonths.length) {
        return b.unpaidMonths.length - a.unpaidMonths.length;
      }
      return b.unpaidMonths[0] - a.unpaidMonths[0];
    });

    const total = members.length;
    const settledPercent = total > 0 ? Math.round((settledMembers / total) * 100) : 100;

    return {
      isAll,
      targetMonth,
      unpaidEntries,
      settledMembers,
      paidCount,
      restCount,
      totalUnpaidSlots,
      total,
      settledPercent,
    };
  }, [members, unpaidFilter, currentMonth]);

  const monthsDesc = useMemo(() => [...MONTHS].reverse(), []);

  const isPositiveBalance = summary.balance >= 0;
  const activeMonthRow =
    hoveredMonth ||
    monthlyComparison.find((r) => r.monthIndex === chartMonth) ||
    null;

  return (
    <div className="page-stack">
      {/* 5 Thẻ thống kê tổng quan */}
      <section className="kpi-grid-5">
        <div
          className={`kpi-card kpi-hero ${
            isPositiveBalance ? 'kpi-hero-positive' : 'kpi-hero-negative'
          }`}
        >
          <div className="kpi-head">
            <span className="kpi-label">Số dư quỹ hiện tại</span>
            <span className="kpi-icon">
              <Wallet size={20} />
            </span>
          </div>
          <div className="kpi-value">{formatVND(summary.balance)}</div>
          <div className="kpi-sub">
            {isPositiveBalance ? 'Quỹ đang dương • An toàn' : 'Quỹ đang âm • Cần bổ sung'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Tổng đóng quỹ 2026</span>
            <span className="kpi-icon kpi-icon-emerald">
              <PiggyBank size={18} />
            </span>
          </div>
          <div className="kpi-value text-emerald">{formatVND(summary.totalFund2026)}</div>
          <div className="kpi-sub">Thành viên + Pass sân + Trợ cấp</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Tổng thu vãng lai</span>
            <span className="kpi-icon kpi-icon-blue">
              <Users size={18} />
            </span>
          </div>
          <div className="kpi-value text-blue">{formatVND(summary.totalDropIn)}</div>
          <div className="kpi-sub">{incomeItems.length} lượt thu từ tab Tiền Thu</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Tổng chi</span>
            <span className="kpi-icon kpi-icon-rose">
              <Receipt size={18} />
            </span>
          </div>
          <div className="kpi-value text-rose">{formatVND(summary.totalExpense)}</div>
          <div className="kpi-sub">{expenseItems.length} khoản chi sân &amp; cầu</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-label">Tồn 2025 chuyển sang</span>
            <span className="kpi-icon kpi-icon-slate">
              <History size={18} />
            </span>
          </div>
          <div
            className={`kpi-value ${
              summary.carryover2025 >= 0 ? 'text-slate' : 'text-rose'
            }`}
          >
            {formatVND(summary.carryover2025, { showSign: true })}
          </div>
          <div className="kpi-sub">
            Thu {formatVND(summary.total2025, { compact: true })} − Chi{' '}
            {formatVND(summary.expense2025, { compact: true })}
          </div>
        </div>
      </section>

      {/* Bố cục 2 cột: So sánh Thu vs Chi + Danh sách chưa đóng quỹ */}
      <div className="overview-grid">
        {/* Cột trái (desktop) / Bên dưới (mobile): Biểu đồ & Bảng so sánh Thu vs Chi theo tháng */}
        <section className="card chart-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">So sánh Thu vs Chi theo tháng</h2>
              <p className="card-subtitle">
                Thu (Quỹ + Pass sân + Trợ cấp + Vãng lai) so với Chi (Sân + Cầu + Khác)
              </p>
            </div>
            <div className="segmented-control">
              <button
                type="button"
                className={chartView === 'both' ? 'active' : ''}
                onClick={() => setChartView('both')}
              >
                Tất cả
              </button>
              <button
                type="button"
                className={chartView === 'chart' ? 'active' : ''}
                onClick={() => setChartView('chart')}
                title="Chỉ hiện biểu đồ"
              >
                <BarChart2 size={14} />
              </button>
              <button
                type="button"
                className={chartView === 'table' ? 'active' : ''}
                onClick={() => setChartView('table')}
                title="Chỉ hiện bảng"
              >
                <Table2 size={14} />
              </button>
            </div>
          </div>

          {(chartView === 'both' || chartView === 'chart') && (
            <div className="chart-section">
              <div className="chart-legend">
                <span className="legend-item">
                  <span className="legend-dot dot-income" /> Tổng thu
                </span>
                <span className="legend-item">
                  <span className="legend-dot dot-expense" /> Tổng chi
                </span>
                {activeMonthRow && (
                  <span className="chart-hover-summary">
                    <strong>{activeMonthRow.label}:</strong> Thu{' '}
                    <span className="text-emerald">{formatVND(activeMonthRow.totalIncome)}</span> •
                    Chi <span className="text-rose">{formatVND(activeMonthRow.totalExpense)}</span> •
                    Lệch{' '}
                    <strong className={activeMonthRow.net >= 0 ? 'text-emerald' : 'text-rose'}>
                      {formatVND(activeMonthRow.net, { showSign: true })}
                    </strong>
                  </span>
                )}
              </div>

              <div className="bar-chart-scroll">
                <div className="bar-chart">
                  {monthlyComparison.map((row) => {
                    const incHeight = Math.round((row.totalIncome / maxMonthlyVal) * 100);
                    const expHeight = Math.round((row.totalExpense / maxMonthlyVal) * 100);
                    const isCurrent = row.monthIndex === chartMonth;
                    return (
                      <div
                        key={row.monthIndex}
                        className={`bar-group ${isCurrent ? 'bar-group-active' : ''}`}
                        onMouseEnter={() => setHoveredMonth(row)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        onClick={() => setChartMonth(row.monthIndex)}
                        title={`${row.label} — Thu: ${formatVND(row.totalIncome)} | Chi: ${formatVND(
                          row.totalExpense
                        )}`}
                      >
                        <div className="bars-wrap">
                          <div
                            className="bar bar-income"
                            style={{ height: `${row.totalIncome > 0 ? Math.max(incHeight, 4) : 0}%` }}
                          />
                          <div
                            className="bar bar-expense"
                            style={{
                              height: `${row.totalExpense > 0 ? Math.max(expHeight, 4) : 0}%`,
                            }}
                          />
                        </div>
                        <span className="bar-label">{row.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {(chartView === 'both' || chartView === 'table') && (
            <div className="table-scroll compact-table-wrap">
              <table className="data-table data-table-compact">
                <thead>
                  <tr>
                    <th className="sticky-month-col">Tháng</th>
                    <th className="num">Quỹ &amp; Khác</th>
                    <th className="num">Vãng lai</th>
                    <th className="num">Tổng thu</th>
                    <th className="num">Tiền sân</th>
                    <th className="num">Tiền cầu</th>
                    <th className="num">Tổng chi</th>
                    <th className="num">Chênh lệch</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyComparison.map((row) => {
                    const hasActivity = row.totalIncome > 0 || row.totalExpense > 0;
                    return (
                      <tr
                        key={row.monthIndex}
                        className={!hasActivity ? 'row-muted' : row.monthIndex === chartMonth ? 'row-highlight' : ''}
                      >
                        <td className="sticky-month-col">
                          <strong>{row.label}</strong>
                        </td>
                        <td className="num">
                          {row.memberFund + row.otherFund > 0
                            ? formatVND(row.memberFund + row.otherFund)
                            : '—'}
                        </td>
                        <td className="num">{row.dropIn > 0 ? formatVND(row.dropIn) : '—'}</td>
                        <td className="num text-emerald fw-600">
                          {row.totalIncome > 0 ? formatVND(row.totalIncome) : '—'}
                        </td>
                        <td className="num">
                          {row.courtExpense > 0 ? formatVND(row.courtExpense) : '—'}
                        </td>
                        <td className="num">
                          {row.shuttleExpense > 0 ? formatVND(row.shuttleExpense) : '—'}
                        </td>
                        <td className="num text-rose fw-600">
                          {row.totalExpense > 0 ? formatVND(row.totalExpense) : '—'}
                        </td>
                        <td
                          className={`num fw-600 ${
                            row.net > 0 ? 'text-emerald' : row.net < 0 ? 'text-rose' : 'text-muted'
                          }`}
                        >
                          {hasActivity ? formatVND(row.net, { showSign: true }) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Cột phải (desktop) / Lên trên đầu (mobile): Ai chưa đóng quỹ (T12, T11, T10...) */}
        <section className="card unpaid-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Chưa đóng quỹ</h2>
              <p className="card-subtitle">
                {unpaidStats.isAll
                  ? `Tổng hợp các tháng chưa đóng đến T${String(currentMonth).padStart(2, '0')}`
                  : `Theo dõi nhanh Tháng ${String(unpaidStats.targetMonth).padStart(2, '0')}`}
              </p>
            </div>
            <select
              className="select select-sm"
              value={unpaidFilter}
              onChange={(e) => setUnpaidFilter(e.target.value)}
              aria-label="Chọn phạm vi tháng chưa đóng quỹ"
            >
              <option value="all">
                Tất cả (T01–T{String(currentMonth).padStart(2, '0')})
              </option>
              {monthsDesc.map((m) => (
                <option key={m.index} value={String(m.index)}>
                  {m.fullLabel} ({m.label})
                </option>
              ))}
            </select>
          </div>

          <div className="progress-box">
            <div className="progress-meta">
              {unpaidStats.isAll ? (
                <span>
                  Đóng đủ đến T{String(currentMonth).padStart(2, '0')}:{' '}
                  <strong>
                    {unpaidStats.settledMembers}/{unpaidStats.total}
                  </strong>{' '}
                  thành viên
                  {unpaidStats.totalUnpaidSlots > 0
                    ? ` (còn ${unpaidStats.totalUnpaidSlots} tháng chưa đóng)`
                    : ''}
                </span>
              ) : (
                <span>
                  Đã xử lý{' '}
                  <strong>
                    {unpaidStats.paidCount + unpaidStats.restCount}/{unpaidStats.total}
                  </strong>{' '}
                  thành viên ({unpaidStats.paidCount} đóng, {unpaidStats.restCount} nghỉ)
                </span>
              )}
              <strong>{unpaidStats.settledPercent}%</strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${unpaidStats.settledPercent}%` }}
              />
            </div>
          </div>

          {unpaidStats.unpaidEntries.length === 0 ? (
            <div className="empty-box empty-box-success">
              <CheckCircle2 size={32} />
              <p>
                {unpaidStats.isAll ? (
                  <>
                    Tuyệt vời! Tất cả thành viên đã đóng đủ quỹ từ <strong>T01</strong> đến{' '}
                    <strong>T{String(currentMonth).padStart(2, '0')}</strong>.
                  </>
                ) : (
                  <>
                    Tuyệt vời! Tất cả thành viên đã đóng quỹ (hoặc báo nghỉ) cho{' '}
                    <strong>Tháng {String(unpaidStats.targetMonth).padStart(2, '0')}</strong>.
                  </>
                )}
              </p>
            </div>
          ) : (
            <ul className="unpaid-list">
              {unpaidStats.unpaidEntries.map(({ member, unpaidMonths }) => {
                const primaryMonth = unpaidMonths[0];
                return (
                  <li key={member.rowNumber} className="unpaid-item">
                    <div className="unpaid-info">
                      <span className="unpaid-avatar">
                        {member.name.trim().slice(-1).toUpperCase()}
                      </span>
                      <div className="unpaid-detail">
                        <div className="unpaid-name">{member.name}</div>
                        <div className="unpaid-month-chips">
                          <span className="unpaid-meta-label">
                            <AlertCircle size={12} /> Chưa đóng:
                          </span>
                          {unpaidMonths.map((mIdx) => {
                            const tag = `T${String(mIdx).padStart(2, '0')}`;
                            return (
                              <button
                                key={mIdx}
                                type="button"
                                className="unpaid-month-chip"
                                onClick={() =>
                                  onOpenPayment?.({
                                    memberName: member.name,
                                    monthIndex: mIdx,
                                  })
                                }
                                title={`Bấm để nộp quỹ ${tag} cho ${member.name}`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                    <div className="unpaid-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-xs"
                        onClick={() =>
                          onOpenPayment?.({
                            memberName: member.name,
                            monthIndex: primaryMonth,
                          })
                        }
                        title={`Nộp tiền quỹ T${String(primaryMonth).padStart(2, '0')} cho ${member.name}`}
                      >
                        <Banknote size={13} />
                        <span>Nộp tiền</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="unpaid-footer">
            <button
              type="button"
              className="btn btn-secondary btn-sm w-full"
              onClick={() => onOpenQr({ memberName: '', monthIndex: unpaidStats.targetMonth })}
            >
              <QrCode size={15} />
              Mã QR thu quỹ chung T{String(unpaidStats.targetMonth).padStart(2, '0')}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm w-full"
              onClick={() => onGoToFundUnpaid(unpaidStats.targetMonth)}
            >
              <span>Mở bảng Tiền Quỹ để cập nhật</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
