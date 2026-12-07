const admin = require('firebase-admin');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { onRequest } = require('firebase-functions/v2/https');
const logger = require('firebase-functions/logger');

admin.initializeApp();

const REGION = 'asia-southeast1';
const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

function formatVND(amount) {
  const num = Number(amount) || 0;
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(num))}đ`;
}

/**
 * Tự động gửi Push Notification (FCM) đến tất cả thiết bị đã đăng ký
 * mỗi khi có thành viên gửi phiếu Nộp tiền quỹ mới vào Firestore.
 */
exports.onPaymentReceiptCreated = onDocumentCreated(
  {
    document: 'paymentReceipts/{receiptId}',
    region: REGION,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const payment = snap.data() || {};
    const memberName = String(payment.memberName || 'Thành viên').trim();
    const monthIndex = Number(payment.monthIndex) || 1;
    const monthTag = `T${String(monthIndex).padStart(2, '0')}`;
    const amountText = formatVND(payment.amount);
    const note = String(payment.note || '').trim();
    const imageUrl =
      typeof payment.imageUrl === 'string' && /^https?:\/\//i.test(payment.imageUrl)
        ? payment.imageUrl
        : '';

    const db = admin.firestore();
    const tokensSnap = await db.collection('fcmTokens').where('enabled', '==', true).get();

    if (tokensSnap.empty) {
      logger.info('Không có thiết bị nào đăng ký nhận thông báo.');
      await snap.ref.set(
        {
          pushResult: {
            sentCount: 0,
            failureCount: 0,
            sentAt: admin.firestore.FieldValue.serverTimestamp(),
          },
        },
        { merge: true }
      );
      return;
    }

    const tokenDocs = [];
    tokensSnap.forEach((doc) => {
      const token = doc.get('token');
      if (typeof token === 'string' && token.length > 20) {
        tokenDocs.push({ id: doc.id, token });
      }
    });

    if (tokenDocs.length === 0) return;

    const title = `Nộp quỹ ${monthTag} — ${memberName}`;
    const bodyParts = [`Số tiền: ${amountText}`];
    if (note) bodyParts.push(note);
    if (imageUrl) bodyParts.push('Có ảnh bill chuyển khoản');
    const body = bodyParts.join(' • ');

    let sentCount = 0;
    let failureCount = 0;
    const staleDocIds = [];

    // FCM sendEachForMulticast hỗ trợ tối đa 500 token mỗi lượt
    for (let i = 0; i < tokenDocs.length; i += 500) {
      const chunk = tokenDocs.slice(i, i + 500);
      const tokens = chunk.map((item) => item.token);

      const message = {
        tokens,
        notification: {
          title,
          body,
          ...(imageUrl ? { imageUrl } : {}),
        },
        data: {
          type: 'fund_payment',
          memberName,
          monthIndex: String(monthIndex),
          amount: String(payment.amount || 0),
          clickUrl: '/#fund',
          ...(imageUrl ? { imageUrl } : {}),
        },
        webpush: {
          headers: {
            Urgency: 'high',
          },
          notification: {
            title,
            body,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            tag: `fund-payment-${monthTag}-${event.params.receiptId}`,
            ...(imageUrl ? { image: imageUrl } : {}),
          },
          fcmOptions: {
            link: '/#fund',
          },
        },
      };

      const response = await admin.messaging().sendEachForMulticast(message);
      sentCount += response.successCount;
      failureCount += response.failureCount;

      response.responses.forEach((res, idx) => {
        if (!res.success && res.error && DEAD_TOKEN_CODES.has(res.error.code)) {
          staleDocIds.push(chunk[idx].id);
        }
      });
    }

    // Dọn dẹp các token thiết bị đã hết hạn / gỡ app
    if (staleDocIds.length > 0) {
      const batch = db.batch();
      staleDocIds.forEach((id) => batch.delete(db.collection('fcmTokens').doc(id)));
      await batch.commit();
      logger.info(`Đã xoá ${staleDocIds.length} FCM token hết hạn.`);
    }

    await snap.ref.set(
      {
        pushResult: {
          sentCount,
          failureCount,
          cleanedTokens: staleDocIds.length,
          sentAt: admin.firestore.FieldValue.serverTimestamp(),
        },
      },
      { merge: true }
    );

    logger.info(`Đã gửi thông báo nộp quỹ: ${sentCount} thành công, ${failureCount} thất bại.`);
  }
);

/**
 * Endpoint gửi thông báo thử (Test Push) đến 1 thiết bị cụ thể từ giao diện cài đặt thông báo.
 */
exports.sendTestPush = onRequest(
  {
    region: REGION,
    cors: true,
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Method Not Allowed' });
      return;
    }

    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const fcmToken = String(body.fcmToken || '').trim();
      const label = String(body.label || '').trim();

      if (!fcmToken) {
        res.status(400).json({ ok: false, error: 'Thiếu fcmToken của thiết bị.' });
        return;
      }

      const title = 'Quỹ Cầu Lông — Thông báo hoạt động tốt!';
      const messageBody = label
        ? `Thiết bị "${label}" sẽ tự động nhận thông báo khi có người nộp quỹ.`
        : 'Thiết bị này sẽ tự động nhận thông báo khi có thành viên nộp tiền quỹ.';

      const messageId = await admin.messaging().send({
        token: fcmToken,
        notification: {
          title,
          body: messageBody,
        },
        data: {
          type: 'test_push',
          clickUrl: '/#overview',
        },
        webpush: {
          notification: {
            title,
            body: messageBody,
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            tag: 'badminton-test-push',
          },
          fcmOptions: {
            link: '/#overview',
          },
        },
      });

      res.status(200).json({ ok: true, messageId });
    } catch (err) {
      logger.error('Lỗi sendTestPush:', err);
      res.status(500).json({
        ok: false,
        error: err && err.message ? err.message : 'Không thể gửi thông báo thử.',
      });
    }
  }
);
