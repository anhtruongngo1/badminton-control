import { useCallback, useEffect, useState } from 'react';
import { IS_FCM_CONFIGURED, IS_FIREBASE_ENABLED } from '../config';
import {
  registerFcmDevice,
  sendTestPushToDevice,
  subscribeForegroundPush,
  unregisterFcmDevice,
} from '../firebase/firebaseClient';

const FCM_TOKEN_KEY = 'badminton_fund_fcm_token_v1';
const FCM_LABEL_KEY = 'badminton_fund_fcm_label_v1';

function detectIosBrowserNotStandalone() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator.standalone === true;
  return isIos && !isStandalone;
}

export function usePushNotifications({ onNotify } = {}) {
  const [fcmToken, setFcmToken] = useState(() => {
    try {
      return localStorage.getItem(FCM_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });

  const [deviceLabel, setDeviceLabel] = useState(() => {
    try {
      return localStorage.getItem(FCM_LABEL_KEY) || '';
    } catch {
      return '';
    }
  });

  const [permission, setPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  const isSubscribed = Boolean(fcmToken && permission === 'granted' && IS_FCM_CONFIGURED);
  const needsIosInstallFirst = detectIosBrowserNotStandalone();

  // Lắng nghe thông báo khi app đang mở trên màn hình (foreground)
  useEffect(() => {
    if (!isSubscribed) return undefined;

    let unsubscribe = () => {};
    let active = true;

    subscribeForegroundPush((payload) => {
      if (!active) return;
      const title = payload?.notification?.title || payload?.data?.title || 'Quỹ Cầu Lông';
      const body = payload?.notification?.body || payload?.data?.body || '';
      onNotify?.({
        type: 'success',
        message: body ? `${title}: ${body}` : title,
      });
    }).then((unsub) => {
      if (active) unsubscribe = unsub;
      else unsub?.();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [isSubscribed, onNotify]);

  const enablePush = useCallback(
    async (customLabel) => {
      const nextLabel = (customLabel !== undefined ? customLabel : deviceLabel).trim();
      setBusy(true);
      try {
        const { token } = await registerFcmDevice({ label: nextLabel });
        setFcmToken(token);
        setDeviceLabel(nextLabel);
        setPermission('granted');
        try {
          localStorage.setItem(FCM_TOKEN_KEY, token);
          localStorage.setItem(FCM_LABEL_KEY, nextLabel);
        } catch {
          // ignore
        }
        onNotify?.({
          type: 'success',
          message: 'Đã bật thông báo đẩy! Bạn sẽ nhận tin ngay khi có người nộp quỹ.',
        });
      } catch (err) {
        if (typeof Notification !== 'undefined') {
          setPermission(Notification.permission);
        }
        onNotify?.({
          type: 'error',
          message: err?.message || 'Không thể bật thông báo đẩy.',
        });
      } finally {
        setBusy(false);
      }
    },
    [deviceLabel, onNotify]
  );

  const disablePush = useCallback(async () => {
    setBusy(true);
    try {
      await unregisterFcmDevice(fcmToken);
      setFcmToken('');
      try {
        localStorage.removeItem(FCM_TOKEN_KEY);
      } catch {
        // ignore
      }
      onNotify?.({
        type: 'success',
        message: 'Đã tắt thông báo đẩy trên thiết bị này.',
      });
    } catch (err) {
      onNotify?.({
        type: 'error',
        message: err?.message || 'Không thể tắt thông báo.',
      });
    } finally {
      setBusy(false);
    }
  }, [fcmToken, onNotify]);

  const sendTestPush = useCallback(async () => {
    if (!fcmToken) return;
    setTesting(true);
    try {
      await sendTestPushToDevice({ fcmToken, label: deviceLabel });
      onNotify?.({
        type: 'success',
        message: 'Đã gửi yêu cầu thông báo thử! Kiểm tra thanh thông báo của thiết bị.',
      });
    } catch (err) {
      onNotify?.({
        type: 'error',
        message:
          err?.message ||
          'Gửi thông báo thử thất bại. Hãy kiểm tra biến FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY trong .env.',
      });
    } finally {
      setTesting(false);
    }
  }, [fcmToken, deviceLabel, onNotify]);

  return {
    isFirebaseEnabled: IS_FIREBASE_ENABLED,
    isFcmConfigured: IS_FCM_CONFIGURED,
    isSubscribed,
    permission,
    fcmToken,
    deviceLabel,
    setDeviceLabel,
    needsIosInstallFirst,
    busy,
    testing,
    enablePush,
    disablePush,
    sendTestPush,
  };
}
