export const CONFIG = {
  APPS_SCRIPT_URL: (import.meta.env.VITE_APPS_SCRIPT_URL || '').trim(),
  API_TOKEN: (import.meta.env.VITE_API_TOKEN || '').trim(),
  VIETQR: {
    BANK_ID: (import.meta.env.VITE_VIETQR_BANK_ID || 'VCB').trim(),
    ACCOUNT_NO: (import.meta.env.VITE_VIETQR_ACCOUNT_NO || '9779582159').trim(),
    ACCOUNT_NAME: (import.meta.env.VITE_VIETQR_ACCOUNT_NAME || '').trim(),
    TEMPLATE: (import.meta.env.VITE_VIETQR_TEMPLATE || 'compact2').trim(),
  },
  DEFAULT_FUND_AMOUNT: Number(import.meta.env.VITE_DEFAULT_FUND_AMOUNT) || 250000,
  DROPIN_UNIT_PRICE: Number(import.meta.env.VITE_DROPIN_UNIT_PRICE) || 45000,
  YEAR: 2026,
  FIREBASE: {
    apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
    projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
    appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
    vapidKey: (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim(),
    pushApiUrl: (import.meta.env.VITE_PUSH_API_URL || '/api/push').trim(),
    useStorage: import.meta.env.VITE_FIREBASE_USE_STORAGE === 'true',
  },
};

export const IS_DEMO_MODE = !CONFIG.APPS_SCRIPT_URL;

export const IS_FIREBASE_ENABLED = Boolean(
  CONFIG.FIREBASE.apiKey &&
    CONFIG.FIREBASE.projectId &&
    CONFIG.FIREBASE.messagingSenderId &&
    CONFIG.FIREBASE.appId
);

export const IS_FCM_CONFIGURED = Boolean(IS_FIREBASE_ENABLED && CONFIG.FIREBASE.vapidKey);

export const MONTHS = Array.from({ length: 12 }, (_, idx) => ({
  index: idx + 1,
  key: `T${String(idx + 1).padStart(2, '0')}`,
  label: `T${String(idx + 1).padStart(2, '0')}`,
  fullLabel: `Tháng ${String(idx + 1).padStart(2, '0')}`,
}));
