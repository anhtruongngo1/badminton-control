import {
  BarChart3,
  Grid3X3,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  RotateCcw,
  Cloud,
  CloudOff,
  Loader2,
  Feather,
  Download,
  WifiOff,
  Sparkles,
  Banknote,
  Bell,
  BellRing,
  CalendarOff,
} from 'lucide-react';
import { CONFIG } from '../config';
import { formatTimeShort } from '../utils/formatters';

export const TABS = [
  { id: 'overview', label: 'Tổng quan', icon: BarChart3 },
  { id: 'fund', label: 'Tiền Quỹ', icon: Grid3X3 },
  { id: 'income', label: 'Tiền Thu', icon: TrendingUp },
  { id: 'expense', label: 'Tiền Chi', icon: TrendingDown },
];

export function Topbar({
  activeTab,
  onSelectTab,
  isDemo,
  syncing,
  syncedAt,
  onRefresh,
  onResetDemo,
  onOpenPayment,
  onOpenOffNotice,
  onOpenNotifications,
  isPushSubscribed = false,
  canInstallPwa,
  onInstallPwa,
  isOnline = true,
  needPwaRefresh = false,
  onApplyPwaUpdate,
  onDismissPwaUpdate,
}) {
  return (
    <>
      <header className="topbar-wrapper">
      <div className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-logo" aria-hidden="true">
              <Feather size={20} />
            </div>
            <div className="brand-text">
              <h1>Quỹ Cầu Lông</h1>
              <span className="brand-badge">{CONFIG.YEAR}</span>
            </div>
          </div>

          <nav className="nav-tabs nav-desktop" aria-label="Điều hướng chính">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`nav-tab ${isActive ? 'nav-tab-active' : ''}`}
                  onClick={() => onSelectTab(tab.id)}
                >
                  <Icon size={16} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="topbar-actions">
            {onOpenOffNotice && (
              <button
                type="button"
                className="btn btn-outline-amber btn-sm desktop-action-btn"
                onClick={onOpenOffNotice}
                disabled={syncing || !isOnline}
                title="Báo off hôm nay hoặc huỷ báo off"
              >
                <CalendarOff size={15} />
                <span>Báo off</span>
              </button>
            )}

            {onOpenPayment && (
              <button
                type="button"
                className="btn btn-primary btn-sm desktop-action-btn"
                onClick={() => onOpenPayment()}
                disabled={syncing || !isOnline}
                title="Mở form nộp tiền quỹ kèm ảnh bill"
              >
                <Banknote size={15} />
                <span>Nộp tiền</span>
              </button>
            )}

            {onOpenNotifications && (
              <button
                type="button"
                className={`icon-btn notif-bell-btn ${isPushSubscribed ? 'notif-bell-active' : ''}`}
                onClick={onOpenNotifications}
                title={
                  isPushSubscribed
                    ? 'Đang bật thông báo đẩy (bấm để quản lý)'
                    : 'Bật thông báo đẩy khi có người nộp quỹ'
                }
                aria-label="Cài đặt thông báo đẩy"
              >
                {isPushSubscribed ? <BellRing size={17} /> : <Bell size={17} />}
                {isPushSubscribed && <span className="notif-active-dot" />}
              </button>
            )}

            {canInstallPwa && (
              <button
                type="button"
                className="btn btn-outline-primary btn-sm topbar-icon-compact"
                onClick={onInstallPwa}
                title="Cài ứng dụng ra màn hình chính"
              >
                <Download size={15} />
                <span className="hide-xs">Cài app</span>
              </button>
            )}

            <div
              className={`sync-pill ${
                !isOnline
                  ? 'sync-pill-offline'
                  : syncing
                  ? 'sync-pill-busy'
                  : isDemo
                  ? 'sync-pill-demo'
                  : 'sync-pill-live'
              }`}
              title={
                !isOnline
                  ? 'Thiết bị đang ngoại tuyến (Offline)'
                  : isDemo
                  ? 'Đang dùng dữ liệu mẫu lưu trong trình duyệt (localStorage)'
                  : 'Đang kết nối trực tiếp Google Sheet'
              }
            >
              {!isOnline ? (
                <>
                  <WifiOff size={14} />
                  <span className="sync-pill-text">Ngoại tuyến</span>
                </>
              ) : syncing ? (
                <>
                  <Loader2 size={14} className="spin" />
                  <span className="sync-pill-text">Đang đồng bộ...</span>
                </>
              ) : isDemo ? (
                <>
                  <CloudOff size={14} />
                  <span className="sync-pill-text">Chế độ Demo</span>
                </>
              ) : (
                <>
                  <Cloud size={14} />
                  <span className="sync-pill-text">
                    Đã đồng bộ{syncedAt ? ` • ${formatTimeShort(syncedAt)}` : ''}
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm topbar-icon-compact"
              onClick={() => onRefresh()}
              disabled={syncing || !isOnline}
              title="Tải lại dữ liệu mới nhất"
            >
              <RefreshCw size={15} className={syncing ? 'spin' : ''} />
              <span className="hide-xs">Làm mới</span>
            </button>
          </div>
        </div>

        {/* Thanh nút thao tác nhanh trên Mobile (có padding 2 bên mép chuẩn) */}
        {(onOpenOffNotice || onOpenPayment) && (
          <div className="mobile-quick-actions">
            {onOpenOffNotice && (
              <button
                type="button"
                className="btn btn-outline-amber btn-sm"
                onClick={onOpenOffNotice}
                disabled={syncing || !isOnline}
              >
                <CalendarOff size={15} />
                <span>Báo off hôm nay</span>
              </button>
            )}
            {onOpenPayment && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenPayment()}
                disabled={syncing || !isOnline}
              >
                <Banknote size={15} />
                <span>Nộp tiền quỹ</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!isOnline && (
        <div className="offline-banner">
          <div className="demo-banner-inner">
            <span>
              <WifiOff size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              <strong>Đang ngoại tuyến:</strong> Không có kết nối mạng. Khi có mạng trở lại, bấm{' '}
              <strong>Làm mới</strong> để đồng bộ Google Sheet.
            </span>
          </div>
        </div>
      )}

      {needPwaRefresh && (
        <div className="update-banner">
          <div className="demo-banner-inner">
            <span>
              <Sparkles size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              <strong>Có phiên bản ứng dụng mới!</strong> Tải lại để cập nhật giao diện &amp; tính năng mới nhất.
            </span>
            <div className="update-banner-actions">
              <button type="button" className="btn btn-primary btn-xs" onClick={onApplyPwaUpdate}>
                Cập nhật ngay
              </button>
              <button type="button" className="btn-link" onClick={onDismissPwaUpdate}>
                Để sau
              </button>
            </div>
          </div>
        </div>
      )}

      {isDemo && (
        <div className="demo-banner">
          <div className="demo-banner-inner">
            <span>
              <strong>Chế độ DEMO:</strong> Chưa cấu hình <code>VITE_APPS_SCRIPT_URL</code> trong{' '}
              <code>.env</code> — mọi thay đổi được lưu cục bộ trên trình duyệt (<code>localStorage</code>).
            </span>
            <button
              type="button"
              className="btn-link"
              onClick={onResetDemo}
              disabled={syncing}
            >
              <RotateCcw size={13} />
              Khôi phục dữ liệu mẫu
            </button>
          </div>
        </div>
      )}
      </header>
      {/* Bottom Tab Bar cố định cho mobile & tablet nhỏ */}
      <nav className="nav-tabs nav-mobile" aria-label="Điều hướng di động">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`nav-tab ${isActive ? 'nav-tab-active' : ''}`}
              onClick={() => onSelectTab(tab.id)}
            >
              <Icon size={19} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
