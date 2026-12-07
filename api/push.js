import crypto from 'node:crypto';

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function getServiceAccountFromEnv(env) {
  const rawJson = (env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: String(parsed.private_key).replace(/\\n/g, '\n'),
        };
      }
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON không phải JSON hợp lệ.');
    }
  }

  const projectId = (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (env.FIREBASE_CLIENT_EMAIL || '').replace(/^["']|["']$/g, '').trim();
  const privateKey = (env.FIREBASE_PRIVATE_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n')
    .trim();

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      'Thiếu thông tin Firebase Service Account (FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY hoặc FIREBASE_SERVICE_ACCOUNT_JSON) trong biến môi trường server.'
    );
  }

  return { projectId, clientEmail, privateKey };
}

async function getGoogleAccessToken({ clientEmail, privateKey }) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope:
        'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );

  const unsignedJwt = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  signer.end();
  const signature = base64UrlEncode(signer.sign(privateKey));
  const assertion = `${unsignedJwt}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error_description ||
        tokenData.error ||
        `Không thể xác thực Firebase Service Account (HTTP ${tokenRes.status}).`
    );
  }

  return tokenData.access_token;
}

async function listActiveTokens({ projectId, accessToken }) {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/fcmTokens?pageSize=200`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 404) return [];
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Không thể đọc danh sách thiết bị từ Firestore (HTTP ${res.status}).`
    );
  }

  const docs = Array.isArray(data.documents) ? data.documents : [];
  return docs
    .map((doc) => ({
      docName: doc.name,
      token: doc.fields?.token?.stringValue || '',
      enabled: doc.fields?.enabled?.booleanValue !== false,
    }))
    .filter((item) => item.enabled && item.token.length > 20);
}

async function deleteStaleTokenDoc({ docName, accessToken }) {
  if (!docName) return;
  try {
    await fetch(`https://firestore.googleapis.com/v1/${docName}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    // ignore cleanup failure
  }
}

async function sendSingleFcmV1({ projectId, accessToken, token, title, body, imageUrl, data }) {
  const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/messages:send`;

  const validImage =
    typeof imageUrl === 'string' && /^https?:\/\//i.test(imageUrl) ? imageUrl : '';
  const clickUrl = data?.clickUrl || '/#fund';

  const payload = {
    message: {
      token,
      notification: {
        title,
        body,
        ...(validImage ? { image: validImage } : {}),
      },
      data: Object.fromEntries(
        Object.entries({ ...data, title, body, clickUrl }).map(([k, v]) => [k, String(v ?? '')])
      ),
      webpush: {
        headers: {
          Urgency: 'high',
        },
        notification: {
          title,
          body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          ...(validImage ? { image: validImage } : {}),
        },
        fcm_options: {
          link: clickUrl,
        },
      },
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = await res.json().catch(() => ({}));
  if (res.ok) {
    return { ok: true, name: json.name };
  }

  const errCode =
    json?.error?.details?.find((d) => d.errorCode)?.errorCode || json?.error?.status || '';
  const isStale =
    res.status === 404 ||
    errCode === 'UNREGISTERED' ||
    errCode === 'NOT_FOUND' ||
    String(json?.error?.message || '').includes('not a valid FCM registration token');

  return {
    ok: false,
    isStale,
    error: json?.error?.message || `FCM HTTP ${res.status}`,
  };
}

function formatVND(amount) {
  const num = Number(amount) || 0;
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(num))}đ`;
}

/**
 * Xử lý chung cho cả Vercel Serverless Function (`api/push.js`) và Vite Dev Middleware.
 */
export async function handlePushApiRequest(body, env = process.env) {
  const expectedApiToken = (env.API_TOKEN || env.VITE_API_TOKEN || '').trim();
  if (expectedApiToken && String(body?.apiToken || '').trim() !== expectedApiToken) {
    return {
      status: 401,
      body: { ok: false, error: 'Unauthorized: sai mã API token.' },
    };
  }

  const action = String(body?.action || '').trim();
  if (!action) {
    return {
      status: 400,
      body: { ok: false, error: 'Thiếu tham số action.' },
    };
  }

  const sa = getServiceAccountFromEnv(env);
  const accessToken = await getGoogleAccessToken(sa);

  if (action === 'test') {
    const fcmToken = String(body.fcmToken || '').trim();
    const label = String(body.label || '').trim();
    if (!fcmToken) {
      return { status: 400, body: { ok: false, error: 'Thiếu fcmToken của thiết bị.' } };
    }

    const result = await sendSingleFcmV1({
      projectId: sa.projectId,
      accessToken,
      token: fcmToken,
      title: 'Quỹ Cầu Lông — Thông báo hoạt động tốt!',
      body: label
        ? `Thiết bị "${label}" sẽ tự động nhận tin khi có người nộp quỹ.`
        : 'Thiết bị này sẽ tự động nhận thông báo khi có thành viên nộp quỹ.',
      data: {
        type: 'test_push',
        clickUrl: '/#overview',
      },
    });

    if (!result.ok) {
      return { status: 500, body: { ok: false, error: result.error } };
    }
    return { status: 200, body: { ok: true, messageId: result.name } };
  }

  if (action === 'payment') {
    const memberName = String(body.memberName || 'Thành viên').trim();
    const monthIndex = Number(body.monthIndex) || 1;
    const monthTag = `T${String(monthIndex).padStart(2, '0')}`;
    const amount = Number(body.amount) || 0;
    const note = String(body.note || '').trim();
    const imageUrl = String(body.imageUrl || '').trim();

    const activeTokens = await listActiveTokens({ projectId: sa.projectId, accessToken });
    if (activeTokens.length === 0) {
      return { status: 200, body: { ok: true, sentCount: 0, failureCount: 0 } };
    }

    const title = `Nộp quỹ ${monthTag} — ${memberName}`;
    const parts = [`Số tiền: ${formatVND(amount)}`];
    if (note) parts.push(note);
    if (imageUrl) parts.push('Có ảnh bill chuyển khoản');
    const messageBody = parts.join(' • ');

    const results = await Promise.all(
      activeTokens.map(async (item) => {
        const res = await sendSingleFcmV1({
          projectId: sa.projectId,
          accessToken,
          token: item.token,
          title,
          body: messageBody,
          imageUrl,
          data: {
            type: 'fund_payment',
            memberName,
            monthIndex,
            amount,
            clickUrl: '/#fund',
          },
        });
        if (!res.ok && res.isStale) {
          await deleteStaleTokenDoc({ docName: item.docName, accessToken });
        }
        return res;
      })
    );

    const sentCount = results.filter((r) => r.ok).length;
    const failureCount = results.length - sentCount;

    return {
      status: 200,
      body: { ok: true, sentCount, failureCount },
    };
  }

  if (action === 'off_notice') {
    const memberName = String(body.memberName || 'Thành viên').trim();
    const mode = body.mode === 'cancel' ? 'cancel' : 'off';
    const customMessage = String(body.message || '').trim();

    const title =
      mode === 'cancel'
        ? `Huỷ báo off hôm nay — ${memberName}`
        : `Báo off hôm nay — ${memberName}`;
    const messageBody =
      customMessage ||
      (mode === 'cancel'
        ? `${memberName} đổi ý huỷ báo off hôm nay`
        : `${memberName} off hôm nay`);

    const activeTokens = await listActiveTokens({ projectId: sa.projectId, accessToken });
    if (activeTokens.length === 0) {
      return {
        status: 200,
        body: { ok: true, sentCount: 0, failureCount: 0, title, messageBody },
      };
    }

    const results = await Promise.all(
      activeTokens.map(async (item) => {
        const res = await sendSingleFcmV1({
          projectId: sa.projectId,
          accessToken,
          token: item.token,
          title,
          body: messageBody,
          data: {
            type: mode === 'cancel' ? 'cancel_off_notice' : 'off_notice',
            memberName,
            mode,
            clickUrl: '/#overview',
          },
        });
        if (!res.ok && res.isStale) {
          await deleteStaleTokenDoc({ docName: item.docName, accessToken });
        }
        return res;
      })
    );

    const sentCount = results.filter((r) => r.ok).length;
    const failureCount = results.length - sentCount;

    return {
      status: 200,
      body: { ok: true, sentCount, failureCount, title, messageBody },
    };
  }

  return {
    status: 400,
    body: { ok: false, error: `Action không hợp lệ: ${action}` },
  };
}

/**
 * Vercel Serverless Function entry point: POST /api/push
 */
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const outcome = await handlePushApiRequest(body, process.env);
    res.status(outcome.status).json(outcome.body);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err?.message || 'Lỗi máy chủ khi gửi Push Notification.',
    });
  }
}
