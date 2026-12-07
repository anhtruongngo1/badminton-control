import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { useBadmintonFund } from './hooks/useBadmintonFund';
import { usePwa } from './hooks/usePwa';
import { usePushNotifications } from './hooks/usePushNotifications';
import { Topbar, TABS } from './components/Topbar';
import { OverviewTab } from './components/OverviewTab';
import { FundMatrixTab } from './components/FundMatrixTab';
import { IncomeTab } from './components/IncomeTab';
import { ExpenseTab } from './components/ExpenseTab';
import { QrModal } from './components/QrModal';
import { PaymentModal } from './components/PaymentModal';
import { ReceiptViewerModal } from './components/ReceiptViewerModal';
import { NotificationModal } from './components/NotificationModal';
import { OffNoticeModal } from './components/OffNoticeModal';
import { PwaInstallModal } from './components/PwaInstallModal';
import { Toast } from './components/Toast';

const VALID_TAB_IDS = new Set(TABS.map((t) => t.id));

function readTabFromHash() {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  return VALID_TAB_IDS.has(hash) ? hash : 'overview';
}

export default function App() {
  const [activeTab, setActiveTab] = useState(readTabFromHash);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const [qrState, setQrState] = useState({ open: false, memberName: '', monthIndex: 1 });
  const [paymentModal, setPaymentModal] = useState({
    open: false,
    memberName: '',
    monthIndex: null,
  });
  const [viewingReceipt, setViewingReceipt] = useState(null);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [offModalOpen, setOffModalOpen] = useState(false);
  const [initialUnpaidMonth, setInitialUnpaidMonth] = useState(null);

  const showToast = useCallback((nextToast) => {
    setToast(nextToast);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTab(readTabFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSelectTab = useCallback((tabId) => {
    if (!VALID_TAB_IDS.has(tabId)) return;
    setActiveTab(tabId);
    if (window.location.hash !== `#${tabId}`) {
      window.location.hash = `#${tabId}`;
    }
  }, []);

  const fund = useBadmintonFund({ onNotify: showToast });
  const pwa = usePwa();
  const push = usePushNotifications({ onNotify: showToast });

  const handleOpenQr = useCallback(({ memberName = '', monthIndex = 1 }) => {
    setQrState({ open: true, memberName, monthIndex });
  }, []);

  const handleOpenPayment = useCallback(({ memberName = '', monthIndex = null } = {}) => {
    setPaymentModal({ open: true, memberName, monthIndex });
  }, []);

  const handleGoToFundUnpaid = useCallback(
    (monthIndex) => {
      setInitialUnpaidMonth(monthIndex);
      handleSelectTab('fund');
    },
    [handleSelectTab]
  );

  return (
    <div className="app-shell">
      <Topbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        isDemo={fund.isDemo}
        syncing={fund.syncing}
        syncedAt={fund.data?.meta?.syncedAt}
        onRefresh={fund.refresh}
        onResetDemo={fund.resetDemo}
        onOpenPayment={fund.data ? handleOpenPayment : undefined}
        onOpenOffNotice={fund.data ? () => setOffModalOpen(true) : undefined}
        onOpenNotifications={() => setNotifModalOpen(true)}
        isPushSubscribed={push.isSubscribed}
        canInstallPwa={pwa.canInstall}
        onInstallPwa={pwa.triggerInstall}
        isOnline={pwa.isOnline}
        needPwaRefresh={pwa.needRefresh}
        onApplyPwaUpdate={pwa.applyUpdate}
        onDismissPwaUpdate={pwa.dismissUpdate}
      />

      <main className="main-content">
        {fund.loading && !fund.data ? (
          <div className="state-card">
            <Loader2 size={32} className="spin text-emerald" />
            <h3>Đang tải dữ liệu Quỹ Cầu Lông...</h3>
            <p>Đang đọc 3 tab Tiền Qũy, Tiền Thu và Tiền chi.</p>
          </div>
        ) : fund.error && !fund.data ? (
          <div className="state-card state-card-error">
            <AlertCircle size={34} className="text-rose" />
            <h3>Không thể kết nối Google Sheet</h3>
            <p>{fund.error}</p>
            <button type="button" className="btn btn-primary" onClick={() => fund.refresh()}>
              <RefreshCw size={15} />
              Thử lại
            </button>
          </div>
        ) : fund.data ? (
          <>
            {activeTab === 'overview' && (
              <OverviewTab
                data={fund.data}
                onOpenQr={handleOpenQr}
                onOpenPayment={handleOpenPayment}
                onGoToFundUnpaid={handleGoToFundUnpaid}
              />
            )}

            {activeTab === 'fund' && (
              <FundMatrixTab
                data={fund.data}
                syncing={fund.syncing}
                initialUnpaidMonth={initialUnpaidMonth}
                onClearInitialFilter={() => setInitialUnpaidMonth(null)}
                onUpdateCell={fund.updateFundCell}
                onAddMember={fund.addMember}
                onOpenPayment={handleOpenPayment}
                onViewReceipt={setViewingReceipt}
              />
            )}

            {activeTab === 'income' && (
              <IncomeTab
                data={fund.data}
                syncing={fund.syncing}
                onAdd={fund.addIncome}
                onUpdate={fund.updateIncome}
                onDelete={fund.deleteIncome}
              />
            )}

            {activeTab === 'expense' && (
              <ExpenseTab
                data={fund.data}
                syncing={fund.syncing}
                onAdd={fund.addExpense}
                onUpdate={fund.updateExpense}
                onDelete={fund.deleteExpense}
              />
            )}
          </>
        ) : null}
      </main>

      <QrModal
        open={qrState.open}
        memberName={qrState.memberName}
        monthIndex={qrState.monthIndex}
        onClose={() => setQrState((s) => ({ ...s, open: false }))}
      />

      <PaymentModal
        open={paymentModal.open}
        members={fund.data?.fund?.members || []}
        initialMemberName={paymentModal.memberName}
        initialMonthIndex={paymentModal.monthIndex}
        onSubmit={fund.submitFundPayment}
        onOpenQr={handleOpenQr}
        onClose={() => setPaymentModal((s) => ({ ...s, open: false }))}
      />

      <ReceiptViewerModal
        payment={viewingReceipt}
        onClose={() => setViewingReceipt(null)}
      />

      <NotificationModal
        open={notifModalOpen}
        push={push}
        onClose={() => setNotifModalOpen(false)}
      />

      <OffNoticeModal
        open={offModalOpen}
        members={fund.data?.fund?.members || []}
        onNotify={showToast}
        onClose={() => setOffModalOpen(false)}
      />

      <PwaInstallModal open={pwa.iosGuideOpen} onClose={() => pwa.setIosGuideOpen(false)} />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
