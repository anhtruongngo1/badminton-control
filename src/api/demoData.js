import { getCurrentMonthIndex } from '../utils/formatters';

export const DEMO_STORAGE_KEY = 'badminton_fund_demo_data_v1';

/**
 * Tính lại toàn bộ công thức tổng hợp (tương đương công thức SUM trên Google Sheet)
 */
export function recalculateDemoData(raw) {
  const data = structuredClone(raw);

  const monthlyTotals = {};
  for (let m = 1; m <= 12; m += 1) {
    monthlyTotals[m] = 0;
  }

  let totalFund2026 = 0;

  const processRow = (row) => {
    let rowTotal = 0;
    for (let m = 1; m <= 12; m += 1) {
      const val = row.months[m];
      if (val !== null && val !== undefined && val !== '') {
        const num = Number(val);
        row.months[m] = num;
        rowTotal += num;
        monthlyTotals[m] += num;
      } else {
        row.months[m] = null;
      }
    }
    row.total = rowTotal;
    totalFund2026 += rowTotal;
  };

  data.fund.members.forEach(processRow);
  data.fund.otherSources.forEach(processRow);

  // Đánh lại rowNumber liên tục cho demo
  let fundRow = 3;
  data.fund.members.forEach((m) => {
    m.rowNumber = fundRow++;
  });
  data.fund.otherSources.forEach((o) => {
    o.rowNumber = fundRow++;
  });

  data.income.items.forEach((item, idx) => {
    item.rowNumber = idx + 3;
  });
  data.expense.items.forEach((item, idx) => {
    item.rowNumber = idx + 3;
  });

  const totalDropIn = data.income.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const totalExpense = data.expense.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const total2025 = Number(data.fund.summary.total2025) || 0;
  const expense2025 = Number(data.fund.summary.expense2025) || 0;
  const balance = total2025 - expense2025 + totalFund2026 + totalDropIn - totalExpense;

  data.fund.monthlyTotals = monthlyTotals;
  data.fund.payments = Array.isArray(data.fund.payments) ? data.fund.payments : [];
  data.fund.summary = {
    total2025,
    expense2025,
    totalFund2026,
    totalDropIn,
    totalExpense,
    balance,
  };

  data.meta = {
    ...data.meta,
    spreadsheetName: 'Quỹ Cầu Lông 2026 (Chế độ DEMO)',
    syncedAt: new Date().toISOString(),
  };

  return data;
}

export function createInitialDemoData() {
  const curMonth = getCurrentMonthIndex();
  // Đảm bảo tháng hiện tại có người đã đóng, người nghỉ (0), và 3-4 người chưa đóng để trải nghiệm ngay
  const buildMonths = (pattern) => {
    const res = {};
    for (let m = 1; m <= 12; m += 1) {
      if (m <= curMonth) {
        res[m] = pattern[m] !== undefined ? pattern[m] : null;
      } else {
        res[m] = null;
      }
    }
    return res;
  };

  const fillUpTo = (paidAmount, opts = {}) => {
    const map = {};
    for (let m = 1; m <= curMonth; m += 1) {
      if (opts.restMonths?.includes(m)) {
        map[m] = 0;
      } else if (opts.unpaidMonths?.includes(m)) {
        map[m] = null;
      } else if (opts.overrides && opts.overrides[m] !== undefined) {
        map[m] = opts.overrides[m];
      } else {
        map[m] = paidAmount;
      }
    }
    return buildMonths(map);
  };

  const members = [
    {
      rowNumber: 3,
      name: 'Trần Hùng Anh',
      type: 'member',
      months: fillUpTo(250000, { overrides: { 1: 300000 } }),
      total: 0,
    },
    {
      rowNumber: 4,
      name: 'Huỳnh Huy Hoàng',
      type: 'member',
      months: fillUpTo(250000, { restMonths: [3] }),
      total: 0,
    },
    {
      rowNumber: 5,
      name: 'Nguyễn Văn Hùng',
      type: 'member',
      months: fillUpTo(250000, { unpaidMonths: [curMonth] }),
      total: 0,
    },
    {
      rowNumber: 6,
      name: 'Nguyễn Đoàn Tiến Duy',
      type: 'member',
      months: fillUpTo(250000, { overrides: { 2: 300000 } }),
      total: 0,
    },
    {
      rowNumber: 7,
      name: 'Sơn Nguyễn',
      type: 'member',
      months: fillUpTo(250000, { restMonths: [5], unpaidMonths: [curMonth] }),
      total: 0,
    },
    {
      rowNumber: 8,
      name: 'Trinh',
      type: 'member',
      months: fillUpTo(200000, { restMonths: [2, curMonth] }),
      total: 0,
    },
    {
      rowNumber: 9,
      name: 'Ngân',
      type: 'member',
      months: fillUpTo(200000, { unpaidMonths: [curMonth] }),
      total: 0,
    },
    {
      rowNumber: 10,
      name: 'Ngô Tấn Anh Trường',
      type: 'member',
      months: fillUpTo(250000, { overrides: { 1: 300000 } }),
      total: 0,
    },
    {
      rowNumber: 11,
      name: 'Lê Minh Khôi',
      type: 'member',
      months: fillUpTo(250000, { unpaidMonths: [curMonth] }),
      total: 0,
    },
    {
      rowNumber: 12,
      name: 'Phạm Gia Bảo',
      type: 'member',
      months: fillUpTo(250000, { restMonths: [4] }),
      total: 0,
    },
  ];

  const otherSources = [
    {
      rowNumber: 13,
      name: 'Pass sân',
      type: 'other',
      months: buildMonths({
        1: 240000,
        2: 180000,
        4: 260000,
        6: 200000,
        8: 220000,
        10: 240000,
        [curMonth]: 160000,
      }),
      total: 0,
    },
    {
      rowNumber: 14,
      name: 'Trợ cấp',
      type: 'other',
      months: buildMonths({
        1: 500000,
        3: 500000,
        6: 500000,
        9: 500000,
        [curMonth]: 500000,
      }),
      total: 0,
    },
  ];

  const incomeItems = [];
  const expenseItems = [];

  const pad2 = (n) => String(n).padStart(2, '0');
  for (let m = 1; m <= curMonth; m += 1) {
    const mm = pad2(m);
    incomeItems.push(
      {
        rowNumber: 0,
        date: `05/${mm}/2026`,
        note: m === 1 ? '1 vãng lai chuyển 15k (còn thiếu 30k)' : 'Bạn Sơn đi đánh ké',
        quantity: m === 1 ? 'Khác' : '2 người',
        amount: m === 1 ? 15000 : 90000,
      },
      {
        rowNumber: 0,
        date: `14/${mm}/2026`,
        note: m % 2 === 0 ? 'Pass 3 trái cầu' : 'Nhóm anh Hùng dẫn thêm bạn',
        quantity: m % 2 === 0 ? 'Khác' : '3 người',
        amount: m % 2 === 0 ? 75000 : 135000,
      },
      {
        rowNumber: 0,
        date: `22/${mm}/2026`,
        note: m % 3 === 0 ? 'Pass 2 trái cầu' : 'sơn',
        quantity: m % 3 === 0 ? 'Khác' : '1 người',
        amount: m % 3 === 0 ? 50000 : 45000,
      }
    );

    if (m % 2 === 1) {
      incomeItems.push({
        rowNumber: 0,
        date: `26/${mm}/2026`,
        note: 'Giao lưu sân kế bên',
        quantity: '4 người',
        amount: 180000,
      });
    }

    expenseItems.push(
      {
        rowNumber: 0,
        date: `02/${mm}/2026`,
        note:
          m === 2
            ? 'Tiền sân tháng 02 (trừ 320k hỗ trợ lễ)'
            : `Tiền sân tháng ${mm}`,
        category: 'Tiền sân',
        amount: m === 2 ? 1760000 : 2080000,
      },
      {
        rowNumber: 0,
        date: `08/${mm}/2026`,
        note: '1 ống cầu Hải Yến',
        category: 'Tiền mua cầu',
        amount: m % 2 === 0 ? 300000 : 290000,
      },
      {
        rowNumber: 0,
        date: `19/${mm}/2026`,
        note: '1 ống cầu VinaStar',
        category: 'Tiền mua cầu',
        amount: 300000,
      }
    );
  }

  return recalculateDemoData({
    fund: {
      sheetName: 'Tiền Qũy',
      members,
      otherSources,
      monthlyTotals: {},
      payments: [],
      summary: {
        total2025: 28650000,
        expense2025: 27420000,
        totalFund2026: 0,
        totalDropIn: 0,
        totalExpense: 0,
        balance: 0,
      },
    },
    income: {
      sheetName: 'Tiền Thu',
      items: incomeItems,
      quantityOptions: ['1 người', '2 người', '3 người', '4 người', '5 người', 'Khác'],
    },
    expense: {
      sheetName: 'Tiền chi',
      items: expenseItems,
      categoryOptions: ['Tiền sân', 'Tiền mua cầu'],
    },
    meta: {
      spreadsheetName: 'Quỹ Cầu Lông 2026 (Chế độ DEMO)',
      syncedAt: new Date().toISOString(),
    },
  });
}

export function loadDemoData() {
  try {
    const saved = localStorage.getItem(DEMO_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed?.fund?.members && parsed?.income?.items && parsed?.expense?.items) {
        return recalculateDemoData(parsed);
      }
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialDemoData();
  saveDemoData(initial);
  return initial;
}

export function saveDemoData(data) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function resetDemoData() {
  const initial = createInitialDemoData();
  saveDemoData(initial);
  return initial;
}
