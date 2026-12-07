export function formatVND(amount, { showSign = false, compact = false } = {}) {
  const num = Number(amount) || 0;
  const sign = showSign && num > 0 ? '+' : '';

  if (compact) {
    const abs = Math.abs(num);
    if (abs >= 1_000_000) {
      const val = (num / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 2).replace(/\.?0+$/, '');
      return `${sign}${val}tr`;
    }
    if (abs >= 1_000) {
      const val = (num / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1).replace(/\.0$/, '');
      return `${sign}${val}k`;
    }
  }

  return `${sign}${new Intl.NumberFormat('vi-VN').format(Math.round(num))}đ`;
}

export function formatNumber(amount) {
  const num = Number(amount);
  if (Number.isNaN(num)) return '';
  return new Intl.NumberFormat('vi-VN').format(Math.round(num));
}

export function normalizeText(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripAccentsKeepCase(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse dd/MM/yyyy -> { day, month, year, timestamp } | null
 */
export function parseDdMmYyyy(dateStr) {
  const match = String(dateStr || '')
    .trim()
    .match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (!match) return null;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return { day, month, year, timestamp: d.getTime() };
}

export function getMonthFromDateStr(dateStr) {
  const parsed = parseDdMmYyyy(dateStr);
  return parsed ? parsed.month : null;
}

export function ddMmYyyyToIso(dateStr) {
  const parsed = parseDdMmYyyy(dateStr);
  if (!parsed) return '';
  return `${parsed.year}-${String(parsed.month).padStart(2, '0')}-${String(parsed.day).padStart(2, '0')}`;
}

export function isoToDdMmYyyy(isoStr) {
  const match = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthIndex() {
  return new Date().getMonth() + 1;
}

/**
 * Parse số người từ chuỗi Số lượng (VD: "3 người" -> 3, "Khác" -> 0)
 */
export function parsePeopleCount(quantityStr) {
  const norm = normalizeText(quantityStr);
  const match = norm.match(/^(\d+)\s*nguoi/);
  if (match) return parseInt(match[1], 10);
  return 0;
}

export function buildVietQrUrl({ bankId, accountNo, accountName, template = 'compact2', amount, addInfo }) {
  if (!bankId || !accountNo) return '';
  const cleanBank = encodeURIComponent(bankId.trim());
  const cleanAcc = encodeURIComponent(accountNo.trim());
  const cleanTpl = encodeURIComponent((template || 'compact2').trim());
  const params = new URLSearchParams();
  if (amount && Number(amount) > 0) {
    params.set('amount', String(Math.round(Number(amount))));
  }
  if (addInfo) {
    params.set('addInfo', stripAccentsKeepCase(addInfo));
  }
  if (accountName) {
    params.set('accountName', stripAccentsKeepCase(accountName));
  }
  const qs = params.toString();
  return `https://img.vietqr.io/image/${cleanBank}-${cleanAcc}-${cleanTpl}.png${qs ? `?${qs}` : ''}`;
}

export function formatTimeShort(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}
