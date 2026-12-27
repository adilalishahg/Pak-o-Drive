import { randomUUID } from 'node:crypto';

export function adminNotificationJid(value) {
  const raw = String(value || '').replace(/[\s()+-]/g, '');
  const digits = raw.startsWith('03') ? '92' + raw.slice(1) : raw;
  return /^923\d{9}$/.test(digits) ? digits + '@s.whatsapp.net' : null;
}

export function notificationText(order) {
  // Avoid sending customer phone/address/notes to a messaging provider.
  const id = String(order._id).slice(-8).toUpperCase();
  const total = Number(order.totalAmount || 0).toLocaleString('en-PK');
  return `New Pak-o-Drive order #${id}\nTotal: Rs. ${total}\nPayment: ${order.paymentMethod || 'COD'}\nView securely: https://www.pakodrive.pk/admin/orders`;
}

function boundedSend(send, message, timeoutMs) {
  let timer;
  return Promise.race([
    Promise.resolve().then(() => send(message)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('notification acknowledgement timeout')), timeoutMs); }),
  ]).finally(() => clearTimeout(timer));
}

// A new committed Order is the durable outbox; concurrent workers claim at most once.
// If acknowledgement is ambiguous (including crashes), stop automatic retries to avoid duplicate messages.
export async function processOrderNotification(model, send, {now = () => new Date(), timeoutMs = 15000, connected = () => true} = {}) {
  const current = now();
  const expired = new Date(current.getTime() - 120000);
  await model.updateMany({ adminNotificationStatus: 'processing', adminNotificationLockedAt: { $lte: expired } },
    { $set: { adminNotificationStatus: 'needs_review' }, $unset: { adminNotificationClaim: '', adminNotificationLockedAt: '' } });
  await model.updateMany({ adminNotificationStatus: 'pending', status: { $in: ['Cancelled', 'Refunded'] } },
    { $set: { adminNotificationStatus: 'skipped' } });
  if (!connected()) return 'disconnected';
  const claim = randomUUID();
  const order = await model.findOneAndUpdate({
    adminNotificationStatus: 'pending', whatsappSent: { $ne: true }, status: { $nin: ['Cancelled', 'Refunded'] },
  }, { $set: { adminNotificationStatus: 'processing', adminNotificationClaim: claim, adminNotificationLockedAt: current } },
  { sort: { createdAt: 1 }, returnDocument: 'after' }).lean();
  if (!order) return 'empty';
  const filter = { _id: order._id, adminNotificationStatus: 'processing', adminNotificationClaim: claim };
  if (!connected()) {
    await model.updateOne(filter, { $set: { adminNotificationStatus: 'pending' }, $unset: { adminNotificationClaim: '', adminNotificationLockedAt: '' } });
    return 'disconnected';
  }
  let accepted = false;
  try {
    const ack = await boundedSend(send, notificationText(order), timeoutMs);
    accepted = !!ack?.key?.id;
  } catch { /* Ambiguous provider outcome: reconcile manually; never blind resend. */ }
  const state = accepted ? 'sent' : 'needs_review';
  await model.updateOne(filter, {
    $set: accepted ? { adminNotificationStatus: state, whatsappSent: true, adminNotificationSentAt: now() } : { adminNotificationStatus: state },
    $unset: { adminNotificationClaim: '', adminNotificationLockedAt: '' },
  });
  return state;
}
