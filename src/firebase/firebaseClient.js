import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  collection,
  addDoc,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { getStorage, ref, uploadString, getDownloadURL } from 'firebase/storage';
import {
  getMessaging,
  getToken,
  deleteToken,
  onMessage,
  isSupported as isMessagingSupported,
} from 'firebase/messaging';
import { CONFIG, IS_FIREBASE_ENABLED } from '../config';
import { normalizeText } from '../utils/formatters';

let cachedApp = null;
let cachedDb = null;
let cachedStorage = null;
let cachedMessaging = null;

function getFirebaseApp() {
  if (!IS_FIREBASE_ENABLED) return null;
  if (cachedApp) return cachedApp;

  const existing = getApps();
  cachedApp =
    existing.length > 0
      ? existing[0]
      : initializeApp({
          apiKey: CONFIG.FIREBASE.apiKey,
          authDomain: CONFIG.FIREBASE.authDomain || undefined,
          projectId: CONFIG.FIREBASE.projectId,
          storageBucket: CONFIG.FIREBASE.storageBucket || undefined,
          messagingSenderId: CONFIG.FIREBASE.messagingSenderId,
          appId: CONFIG.FIREBASE.appId,
        });

  return cachedApp;
}

export function getFirebaseDb() {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedDb) cachedDb = getFirestore(app);
  return cachedDb;
}

export function getFirebaseStorage() {
  const app = getFirebaseApp();
  if (!app || !CONFIG.FIREBASE.storageBucket) return null;
  if (!cachedStorage) cachedStorage = getStorage(app);
  return cachedStorage;
}

export async function getFirebaseMessaging() {
  const app = getFirebaseApp();
  if (!app) return null;
  const supported = await isMessagingSupported().catch(() => false);
  if (!supported) return null;
  if (!cachedMessaging) cachedMessaging = getMessaging(app);
  return cachedMessaging;
}

/**
 * Tạo document ID an toàn từ FCM token (dùng SHA-256 rút gọn hoặc fallback base64url)
 */
async function hashTokenId(token) {
  try {
    if (window.crypto?.subtle) {
      const data = new TextEncoder().encode(token);
      const digest = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  return token.replace(/[^a-zA-Z0-9]/g, '').slice(-32);
}

function waitForServiceWorkerActive(registration, timeoutMs = 15000) {
  if (registration.active && registration.active.state === 'activated') {
    return Promise.resolve(registration);
  }

  return new Promise((resolve, reject) => {
    const sw = registration.installing || registration.waiting || registration.active;
    if (!sw) {
      reject(new Error('Không khởi tạo được Service Worker nhận thông báo.'));
      return;
    }

    if (sw.state === 'activated') {
      resolve(registration);
      return;
    }

    const timer = setTimeout(() => {
      sw.removeEventListener('statechange', onStateChange);
      reject(new Error('Kích hoạt Service Worker quá lâu. Vui lòng thử bấm lại một lần nữa.'));
    }, timeoutMs);

    const onStateChange = () => {
      if (sw.state === 'activated') {
        clearTimeout(timer);
        sw.removeEventListener('statechange', onStateChange);
        resolve(registration);
      } else if (sw.state === 'redundant') {
        clearTimeout(timer);
        sw.removeEventListener('statechange', onStateChange);
        reject(new Error('Service Worker thông báo bị huỷ khi cài đặt. Vui lòng tải lại trang và thử lại.'));
      }
    };

    sw.addEventListener('statechange', onStateChange);
  });
}

async function registerMessagingServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    throw new Error('Trình duyệt này không hỗ trợ Service Worker để nhận thông báo đẩy.');
  }

  const qs = new URLSearchParams({
    apiKey: CONFIG.FIREBASE.apiKey,
    authDomain: CONFIG.FIREBASE.authDomain || '',
    projectId: CONFIG.FIREBASE.projectId,
    storageBucket: CONFIG.FIREBASE.storageBucket || '',
    messagingSenderId: CONFIG.FIREBASE.messagingSenderId,
    appId: CONFIG.FIREBASE.appId,
  }).toString();

  // Dùng scope riêng để KHÔNG xung đột với Service Worker PWA gốc (/sw.js)
  const registration = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${qs}`,
    { scope: '/firebase-cloud-messaging-push-scope' }
  );

  // Chờ đúng registration này chuyển sang trạng thái 'activated' trước khi gọi PushManager.subscribe
  await waitForServiceWorkerActive(registration);
  return registration;
}

export async function registerFcmDevice({ label = '' } = {}) {
  if (!IS_FIREBASE_ENABLED) {
    throw new Error('Chưa cấu hình Firebase trong file .env.');
  }
  if (!CONFIG.FIREBASE.vapidKey) {
    throw new Error('Thiếu VITE_FIREBASE_VAPID_KEY (Web Push certificate) trong file .env.');
  }
  if (typeof Notification === 'undefined') {
    throw new Error('Trình duyệt không hỗ trợ thông báo đẩy (Notification API).');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Bạn đã chặn quyền thông báo trên trình duyệt. Hãy mở lại trong Cài đặt trang web.'
        : 'Bạn chưa đồng ý cấp quyền thông báo.'
    );
  }

  const messaging = await getFirebaseMessaging();
  if (!messaging) {
    throw new Error(
      'Trình duyệt hiện tại không hỗ trợ Firebase Cloud Messaging (trên iPhone/iPad cần cài app ra Màn hình chính trước).'
    );
  }

  const serviceWorkerRegistration = await registerMessagingServiceWorker();
  const fcmToken = await getToken(messaging, {
    vapidKey: CONFIG.FIREBASE.vapidKey,
    serviceWorkerRegistration,
  });

  if (!fcmToken) {
    throw new Error('Không lấy được FCM token từ Firebase.');
  }

  const db = getFirebaseDb();
  const tokenDocId = await hashTokenId(fcmToken);
  await setDoc(
    doc(db, 'fcmTokens', tokenDocId),
    {
      token: fcmToken,
      label: String(label || '').trim(),
      enabled: true,
      userAgent: navigator.userAgent.slice(0, 180),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return { token: fcmToken, tokenDocId };
}

export async function unregisterFcmDevice(fcmToken) {
  if (!IS_FIREBASE_ENABLED || !fcmToken) return;
  try {
    const db = getFirebaseDb();
    const tokenDocId = await hashTokenId(fcmToken);
    await deleteDoc(doc(db, 'fcmTokens', tokenDocId));
  } catch {
    // ignore firestore errors on unsubscribe
  }

  try {
    const messaging = await getFirebaseMessaging();
    if (messaging) {
      await deleteToken(messaging);
    }
  } catch {
    // ignore messaging errors
  }
}

export async function subscribeForegroundPush(callback) {
  const messaging = await getFirebaseMessaging();
  if (!messaging) return () => {};
  return onMessage(messaging, (payload) => {
    callback(payload);
  });
}

/**
 * Lưu phiếu nộp tiền lên Firestore và gọi `/api/push` (hoạt động miễn phí trên gói Firebase Spark)
 * để bắn Push Notification đến tất cả thiết bị đã bật chuông.
 */
export async function recordPaymentReceiptToFirebase({
  memberName,
  monthIndex,
  amount,
  note = '',
  imageBase64 = '',
  imageMimeType = 'image/jpeg',
  fallbackImageUrl = '',
}) {
  if (!IS_FIREBASE_ENABLED) return null;

  const db = getFirebaseDb();
  if (!db) return null;

  let uploadedImageUrl = fallbackImageUrl || '';

  // Chỉ upload Firebase Storage nếu người dùng bật gói Blaze & VITE_FIREBASE_USE_STORAGE=true
  if (imageBase64 && CONFIG.FIREBASE.useStorage && CONFIG.FIREBASE.storageBucket) {
    try {
      const storage = getFirebaseStorage();
      if (storage) {
        const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
        const safeName = normalizeText(memberName).replace(/[^a-z0-9]+/g, '_') || 'member';
        const monthTag = `T${String(monthIndex).padStart(2, '0')}`;
        const filePath = `receipts/${monthTag}_${safeName}_${Date.now()}.jpg`;
        const storageRef = ref(storage, filePath);
        await uploadString(storageRef, cleanBase64, 'base64', {
          contentType: imageMimeType || 'image/jpeg',
        });
        uploadedImageUrl = await getDownloadURL(storageRef);
      }
    } catch (storageErr) {
      console.warn('Firebase Storage upload skipped:', storageErr?.message || storageErr);
    }
  }

  let docId = null;
  try {
    const docRef = await addDoc(collection(db, 'paymentReceipts'), {
      memberName: String(memberName || '').trim(),
      monthIndex: Number(monthIndex),
      amount: Number(amount) || 0,
      note: String(note || '').trim(),
      imageUrl: uploadedImageUrl,
      createdAt: serverTimestamp(),
    });
    docId = docRef.id;
  } catch (fsErr) {
    console.warn('Firestore paymentReceipts log skipped:', fsErr?.message || fsErr);
  }

  // Gọi API /api/push (Vercel Serverless hoặc Vite dev middleware) để gửi Push Notification
  try {
    await fetch(CONFIG.FIREBASE.pushApiUrl || '/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'payment',
        apiToken: CONFIG.API_TOKEN,
        memberName: String(memberName || '').trim(),
        monthIndex: Number(monthIndex),
        amount: Number(amount) || 0,
        note: String(note || '').trim(),
        imageUrl: uploadedImageUrl,
      }),
    });
  } catch (pushErr) {
    console.warn('Push API call failed:', pushErr?.message || pushErr);
  }

  return {
    id: docId,
    imageUrl: uploadedImageUrl,
  };
}

export async function sendTestPushToDevice({ fcmToken, label = '' }) {
  const pushUrl = CONFIG.FIREBASE.pushApiUrl || '/api/push';

  const res = await fetch(pushUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'test',
      apiToken: CONFIG.API_TOKEN,
      fcmToken,
      label,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Lỗi gửi thông báo thử (HTTP ${res.status}).`);
  }
  return data;
}

export async function sendOffNoticePush({ mode = 'off', memberName, message = '' }) {
  const pushUrl = CONFIG.FIREBASE.pushApiUrl || '/api/push';

  const res = await fetch(pushUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'off_notice',
      apiToken: CONFIG.API_TOKEN,
      mode,
      memberName: String(memberName || '').trim(),
      message: String(message || '').trim(),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Không thể gửi thông báo (HTTP ${res.status}).`);
  }
  return data;
}
