import { CONFIG, IS_DEMO_MODE } from '../config';
import {
  loadDemoData,
  recalculateDemoData,
  resetDemoData,
  saveDemoData,
} from './demoData';
import { normalizeText } from '../utils/formatters';

/**
 * Gửi request POST dùng Content-Type: text/plain;charset=utf-8
 * để trình duyệt KHÔNG phát sinh CORS preflight (OPTIONS) khi gọi Google Apps Script /exec.
 */
async function postToAppsScript(action, payload = {}) {
  const response = await fetch(CONFIG.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action,
      token: CONFIG.API_TOKEN,
      ...payload,
    }),
  });

  if (!response.ok) {
    throw new Error(`Lỗi HTTP ${response.status} khi kết nối Google Apps Script.`);
  }

  let json;
  try {
    json = await response.json();
  } catch {
    throw new Error(
      'Phản hồi từ Apps Script không phải JSON hợp lệ. Vui lòng kiểm tra lại quyền truy cập Web App (Anyone).'
    );
  }

  if (!json.ok) {
    throw new Error(json.error || 'Có lỗi xảy ra từ Google Apps Script.');
  }

  return json.data;
}

// ============================================================================
// DEMO MODE HANDLERS (localStorage)
// ============================================================================

function waitDemo(ms = 120) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function demoUpdateFundCell({ rowNumber, memberName, monthIndex, value }) {
  await waitDemo();
  const data = loadDemoData();
  const allRows = [...data.fund.members, ...data.fund.otherSources];
  const target = allRows.find(
    (r) =>
      r.rowNumber === rowNumber ||
      normalizeText(r.name) === normalizeText(memberName)
  );
  if (!target) {
    throw new Error('Không tìm thấy dòng thành viên cần cập nhật.');
  }
  const parsedVal =
    value === null || value === '' || value === undefined ? null : Number(value);
  target.months[monthIndex] = parsedVal;

  if (parsedVal === null && Array.isArray(data.fund.payments)) {
    const normName = normalizeText(target.name);
    data.fund.payments = data.fund.payments.filter(
      (p) => !(normalizeText(p.memberName) === normName && Number(p.monthIndex) === Number(monthIndex))
    );
  }

  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

async function demoSubmitFundPayment({
  rowNumber,
  memberName,
  monthIndex,
  amount,
  note,
  imageDataUrl,
}) {
  await waitDemo(180);
  const data = loadDemoData();
  const allRows = [...data.fund.members, ...data.fund.otherSources];
  const target = allRows.find(
    (r) =>
      r.rowNumber === rowNumber ||
      normalizeText(r.name) === normalizeText(memberName)
  );
  if (!target) {
    throw new Error('Không tìm thấy thành viên cần nộp tiền.');
  }
  const existingVal = target.months[monthIndex];
  if (existingVal !== null && existingVal !== undefined && Number(existingVal) > 0) {
    throw new Error(
      `${target.name} đã đóng quỹ T${String(monthIndex).padStart(2, '0')} rồi, không thể ghi đè.`
    );
  }

  target.months[monthIndex] = Number(amount) || 0;

  const now = new Date();
  const pad2 = (n) => String(n).padStart(2, '0');
  const createdAt = `${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()} ${pad2(
    now.getHours()
  )}:${pad2(now.getMinutes())}`;

  data.fund.payments = Array.isArray(data.fund.payments) ? data.fund.payments : [];
  data.fund.payments.push({
    id: `demo-${Date.now()}`,
    createdAt,
    memberName: target.name,
    monthIndex: Number(monthIndex),
    amount: Number(amount) || 0,
    note: String(note || '').trim(),
    driveUrl: imageDataUrl || '',
    imageUrl: imageDataUrl || '',
  });

  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

async function demoAddMember({ name }) {
  await waitDemo();
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Vui lòng nhập tên thành viên.');

  const data = loadDemoData();
  const exists = [...data.fund.members, ...data.fund.otherSources].some(
    (r) => normalizeText(r.name) === normalizeText(cleanName)
  );
  if (exists) {
    throw new Error(`Thành viên "${cleanName}" đã tồn tại.`);
  }

  const months = {};
  for (let m = 1; m <= 12; m += 1) months[m] = null;

  data.fund.members.push({
    rowNumber: 0,
    name: cleanName,
    type: 'member',
    months,
    total: 0,
  });

  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

async function demoAddIncome({ date, note, quantity, amount }) {
  await waitDemo();
  const data = loadDemoData();
  data.income.items.push({
    rowNumber: 0,
    date,
    note: String(note || '').trim(),
    quantity: String(quantity || '').trim(),
    amount: Number(amount) || 0,
  });
  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

async function demoUpdateIncome({ rowNumber, data: nextRow }) {
  await waitDemo();
  const data = loadDemoData();
  const idx = data.income.items.findIndex((i) => i.rowNumber === rowNumber);
  if (idx === -1) throw new Error('Không tìm thấy khoản thu cần sửa.');
  data.income.items[idx] = {
    ...data.income.items[idx],
    date: nextRow.date,
    note: String(nextRow.note || '').trim(),
    quantity: String(nextRow.quantity || '').trim(),
    amount: Number(nextRow.amount) || 0,
  };
  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

async function demoDeleteIncome({ rowNumber }) {
  await waitDemo();
  const data = loadDemoData();
  data.income.items = data.income.items.filter((i) => i.rowNumber !== rowNumber);
  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

async function demoAddExpense({ date, note, category, amount }) {
  await waitDemo();
  const data = loadDemoData();
  data.expense.items.push({
    rowNumber: 0,
    date,
    note: String(note || '').trim(),
    category: String(category || '').trim(),
    amount: Number(amount) || 0,
  });
  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

async function demoUpdateExpense({ rowNumber, data: nextRow }) {
  await waitDemo();
  const data = loadDemoData();
  const idx = data.expense.items.findIndex((i) => i.rowNumber === rowNumber);
  if (idx === -1) throw new Error('Không tìm thấy khoản chi cần sửa.');
  data.expense.items[idx] = {
    ...data.expense.items[idx],
    date: nextRow.date,
    note: String(nextRow.note || '').trim(),
    category: String(nextRow.category || '').trim(),
    amount: Number(nextRow.amount) || 0,
  };
  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

async function demoDeleteExpense({ rowNumber }) {
  await waitDemo();
  const data = loadDemoData();
  data.expense.items = data.expense.items.filter((i) => i.rowNumber !== rowNumber);
  const next = recalculateDemoData(data);
  saveDemoData(next);
  return next;
}

// ============================================================================
// PUBLIC API
// ============================================================================

export const sheetsApi = {
  isDemo: IS_DEMO_MODE,

  async fetchAll() {
    if (IS_DEMO_MODE) {
      await waitDemo(150);
      return loadDemoData();
    }
    return postToAppsScript('getAll');
  },

  async updateFundCell(params) {
    if (IS_DEMO_MODE) return demoUpdateFundCell(params);
    return postToAppsScript('updateFundCell', params);
  },

  async submitFundPayment(params) {
    if (IS_DEMO_MODE) return demoSubmitFundPayment(params);
    const { imageDataUrl, ...serverPayload } = params;
    return postToAppsScript('submitFundPayment', serverPayload);
  },

  async addMember(params) {
    if (IS_DEMO_MODE) return demoAddMember(params);
    return postToAppsScript('addMember', params);
  },

  async addIncome(params) {
    if (IS_DEMO_MODE) return demoAddIncome(params);
    return postToAppsScript('addIncome', params);
  },

  async updateIncome(params) {
    if (IS_DEMO_MODE) return demoUpdateIncome(params);
    return postToAppsScript('updateIncome', params);
  },

  async deleteIncome(params) {
    if (IS_DEMO_MODE) return demoDeleteIncome(params);
    return postToAppsScript('deleteIncome', params);
  },

  async addExpense(params) {
    if (IS_DEMO_MODE) return demoAddExpense(params);
    return postToAppsScript('addExpense', params);
  },

  async updateExpense(params) {
    if (IS_DEMO_MODE) return demoUpdateExpense(params);
    return postToAppsScript('updateExpense', params);
  },

  async deleteExpense(params) {
    if (IS_DEMO_MODE) return demoDeleteExpense(params);
    return postToAppsScript('deleteExpense', params);
  },

  async resetDemo() {
    if (!IS_DEMO_MODE) return null;
    await waitDemo(100);
    return resetDemoData();
  },
};
