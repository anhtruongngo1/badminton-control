import { useCallback, useEffect, useState } from 'react';
import { sheetsApi } from '../api/sheetsApi';
import { recalculateDemoData } from '../api/demoData';
import { IS_FIREBASE_ENABLED } from '../config';
import { recordPaymentReceiptToFirebase } from '../firebase/firebaseClient';

/**
 * Tính toán bổ sung giá trị summary nếu Google Sheet thiếu 1 ô nào đó,
 * đồng thời giữ nguyên giá trị công thức đọc trực tiếp từ Sheet khi có.
 */
function normalizePayload(raw) {
  if (!raw) return null;
  const members = raw.fund?.members || [];
  const otherSources = raw.fund?.otherSources || [];
  const incomeItems = raw.income?.items || [];
  const expenseItems = raw.expense?.items || [];

  const computedFund2026 = [...members, ...otherSources].reduce(
    (sum, r) => sum + (Number(r.total) || 0),
    0
  );
  const computedDropIn = incomeItems.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  const computedExpense = expenseItems.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);

  const s = raw.fund?.summary || {};
  const total2025 = s.total2025 !== null && s.total2025 !== undefined ? Number(s.total2025) : 0;
  const expense2025 = s.expense2025 !== null && s.expense2025 !== undefined ? Number(s.expense2025) : 0;
  const totalFund2026 =
    s.totalFund2026 !== null && s.totalFund2026 !== undefined
      ? Number(s.totalFund2026)
      : computedFund2026;
  const totalDropIn =
    s.totalDropIn !== null && s.totalDropIn !== undefined
      ? Number(s.totalDropIn)
      : computedDropIn;
  const totalExpense =
    s.totalExpense !== null && s.totalExpense !== undefined
      ? Number(s.totalExpense)
      : computedExpense;
  const balance =
    s.balance !== null && s.balance !== undefined
      ? Number(s.balance)
      : total2025 - expense2025 + totalFund2026 + totalDropIn - totalExpense;

  return {
    ...raw,
    fund: {
      ...raw.fund,
      members,
      otherSources,
      payments: Array.isArray(raw.fund?.payments) ? raw.fund.payments : [],
      summary: {
        total2025,
        expense2025,
        carryover2025: total2025 - expense2025,
        totalFund2026,
        totalDropIn,
        totalExpense,
        balance,
      },
    },
    income: {
      ...raw.income,
      items: incomeItems,
      quantityOptions: raw.income?.quantityOptions || [
        '1 người',
        '2 người',
        '3 người',
        '4 người',
        '5 người',
        'Khác',
      ],
    },
    expense: {
      ...raw.expense,
      items: expenseItems,
      categoryOptions: raw.expense?.categoryOptions || ['Tiền sân', 'Tiền mua cầu'],
    },
  };
}

export function useBadmintonFund({ onNotify } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState(null);

  const notify = useCallback(
    (type, message) => {
      if (onNotify) onNotify({ type, message });
    },
    [onNotify]
  );

  const refresh = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading((prev) => (data ? prev : true));
      setSyncing(true);
      setError(null);
      try {
        const res = await sheetsApi.fetchAll();
        setData(normalizePayload(res));
        if (!silent && data) {
          notify('success', 'Đã làm mới dữ liệu từ Google Sheet.');
        }
      } catch (err) {
        const msg = err?.message || 'Không thể tải dữ liệu.';
        setError(msg);
        notify('error', msg);
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [data, notify]
  );

  useEffect(() => {
    refresh({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Cập nhật lạc quan (optimistic) ô tháng trong bảng Tiền Quỹ rồi đồng bộ lên Sheet
   */
  const updateFundCell = useCallback(
    async ({ rowNumber, memberName, monthIndex, value }) => {
      const previous = data;
      const numericVal =
        value === null || value === '' || value === undefined ? null : Number(value);

      if (previous) {
        const draft = structuredClone(previous);
        const allRows = [...draft.fund.members, ...draft.fund.otherSources];
        const target = allRows.find((r) => r.rowNumber === rowNumber);
        if (target) {
          target.months[monthIndex] = numericVal;
          const recalc = recalculateDemoData(draft);
          recalc.meta = previous.meta;
          setData(normalizePayload(recalc));
        }
      }

      setSyncing(true);
      try {
        const fresh = await sheetsApi.updateFundCell({
          rowNumber,
          memberName,
          monthIndex,
          value: numericVal,
        });
        setData(normalizePayload(fresh));
        notify(
          'success',
          numericVal === null
            ? `Đã xoá ô T${String(monthIndex).padStart(2, '0')} của ${memberName}.`
            : `Đã cập nhật T${String(monthIndex).padStart(2, '0')} của ${memberName}.`
        );
      } catch (err) {
        if (previous) setData(previous);
        notify('error', err?.message || 'Cập nhật thất bại, đã hoàn tác.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [data, notify]
  );

  const submitFundPayment = useCallback(
    async ({
      rowNumber,
      memberName,
      monthIndex,
      amount,
      note,
      imageBase64,
      imageMimeType,
      imageDataUrl,
    }) => {
      const previous = data;
      const numericVal = Number(amount);

      if (previous) {
        const draft = structuredClone(previous);
        const allRows = [...draft.fund.members, ...draft.fund.otherSources];
        const target = allRows.find((r) => r.rowNumber === rowNumber);
        if (target) {
          target.months[monthIndex] = numericVal;
          const recalc = recalculateDemoData(draft);
          recalc.meta = previous.meta;
          setData(normalizePayload(recalc));
        }
      }

      setSyncing(true);
      try {
        const fresh = await sheetsApi.submitFundPayment({
          rowNumber,
          memberName,
          monthIndex,
          amount: numericVal,
          note,
          imageBase64,
          imageMimeType,
          imageDataUrl,
        });
        setData(normalizePayload(fresh));

        // Đồng bộ song song sang Firebase (Firestore + Storage) để Cloud Function gửi Push Notification
        if (IS_FIREBASE_ENABLED) {
          const latestPayment = (fresh?.fund?.payments || []).slice(-1)[0];
          const driveFallbackUrl =
            latestPayment?.imageUrl && /^https?:\/\//i.test(latestPayment.imageUrl)
              ? latestPayment.imageUrl
              : '';
          recordPaymentReceiptToFirebase({
            memberName,
            monthIndex,
            amount: numericVal,
            note,
            imageBase64,
            imageMimeType,
            fallbackImageUrl: driveFallbackUrl,
          }).catch((fbErr) => {
            console.warn('Firebase notification sync error:', fbErr);
          });
        }

        notify(
          'success',
          `Đã ghi nhận ${memberName} nộp quỹ T${String(monthIndex).padStart(2, '0')}${
            imageBase64 ? ' kèm ảnh bill' : ''
          }.`
        );
      } catch (err) {
        if (previous) setData(previous);
        notify('error', err?.message || 'Gửi phiếu nộp tiền thất bại.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [data, notify]
  );

  const addMember = useCallback(
    async (name) => {
      setSyncing(true);
      try {
        const fresh = await sheetsApi.addMember({ name });
        setData(normalizePayload(fresh));
        notify('success', `Đã thêm thành viên "${name}".`);
      } catch (err) {
        notify('error', err?.message || 'Không thể thêm thành viên.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [notify]
  );

  const addIncome = useCallback(
    async (payload) => {
      setSyncing(true);
      try {
        const fresh = await sheetsApi.addIncome(payload);
        setData(normalizePayload(fresh));
        notify('success', 'Đã thêm khoản thu mới.');
      } catch (err) {
        notify('error', err?.message || 'Không thể thêm khoản thu.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [notify]
  );

  const updateIncome = useCallback(
    async ({ rowNumber, expected, data: nextRow }) => {
      setSyncing(true);
      try {
        const fresh = await sheetsApi.updateIncome({ rowNumber, expected, data: nextRow });
        setData(normalizePayload(fresh));
        notify('success', 'Đã cập nhật khoản thu.');
      } catch (err) {
        notify('error', err?.message || 'Không thể cập nhật khoản thu.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [notify]
  );

  const deleteIncome = useCallback(
    async ({ rowNumber, expected }) => {
      setSyncing(true);
      try {
        const fresh = await sheetsApi.deleteIncome({ rowNumber, expected });
        setData(normalizePayload(fresh));
        notify('success', 'Đã xoá khoản thu.');
      } catch (err) {
        notify('error', err?.message || 'Không thể xoá khoản thu.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [notify]
  );

  const addExpense = useCallback(
    async (payload) => {
      setSyncing(true);
      try {
        const fresh = await sheetsApi.addExpense(payload);
        setData(normalizePayload(fresh));
        notify('success', 'Đã thêm khoản chi mới.');
      } catch (err) {
        notify('error', err?.message || 'Không thể thêm khoản chi.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [notify]
  );

  const updateExpense = useCallback(
    async ({ rowNumber, expected, data: nextRow }) => {
      setSyncing(true);
      try {
        const fresh = await sheetsApi.updateExpense({ rowNumber, expected, data: nextRow });
        setData(normalizePayload(fresh));
        notify('success', 'Đã cập nhật khoản chi.');
      } catch (err) {
        notify('error', err?.message || 'Không thể cập nhật khoản chi.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [notify]
  );

  const deleteExpense = useCallback(
    async ({ rowNumber, expected }) => {
      setSyncing(true);
      try {
        const fresh = await sheetsApi.deleteExpense({ rowNumber, expected });
        setData(normalizePayload(fresh));
        notify('success', 'Đã xoá khoản chi.');
      } catch (err) {
        notify('error', err?.message || 'Không thể xoá khoản chi.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [notify]
  );

  const resetDemo = useCallback(async () => {
    setSyncing(true);
    try {
      const fresh = await sheetsApi.resetDemo();
      if (fresh) {
        setData(normalizePayload(fresh));
        notify('success', 'Đã khôi phục dữ liệu DEMO mặc định.');
      }
    } finally {
      setSyncing(false);
    }
  }, [notify]);

  return {
    data,
    loading,
    syncing,
    error,
    isDemo: sheetsApi.isDemo,
    refresh,
    updateFundCell,
    submitFundPayment,
    addMember,
    addIncome,
    updateIncome,
    deleteIncome,
    addExpense,
    updateExpense,
    deleteExpense,
    resetDemo,
  };
}
