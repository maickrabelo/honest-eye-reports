export interface PaymentEvidence {
  status: string;
  value: number;
  subscription: string;
  paymentDate?: string | null;
  confirmedDate?: string | null;
}

export function eligiblePurchase(payment: PaymentEvidence, subscription: string) {
  return payment.subscription === subscription &&
    ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'].includes(payment.status) &&
    Number.isFinite(payment.value) && payment.value > 0;
}

export interface PurchaseReceipt {
  eventId: string;
  value: number;
  currency: 'BRL';
  eventTime: number;
  expiresAt: number;
}

async function signature(receipt: PurchaseReceipt, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(JSON.stringify(receipt)));
  return Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, '0')).join('');
}

export async function signReceipt(receipt: PurchaseReceipt, secret: string) {
  return { receipt, signature: await signature(receipt, secret) };
}

export async function verifyReceipt(input: unknown, secret: string, now = Date.now()) {
  if (!input || typeof input !== 'object') return null;
  const { receipt, signature: supplied } = input as { receipt?: PurchaseReceipt; signature?: string };
  if (!receipt || typeof supplied !== 'string' || !/^purchase-[a-f0-9]{64}$/.test(receipt.eventId) ||
    receipt.currency !== 'BRL' || !Number.isFinite(receipt.value) || receipt.value <= 0 ||
    !Number.isFinite(receipt.eventTime) || !Number.isFinite(receipt.expiresAt) || receipt.expiresAt < now ||
    receipt.eventTime > now / 1000 || receipt.eventTime < now / 1000 - 7 * 86400) return null;
  const expected = await signature(receipt, secret);
  if (expected.length !== supplied.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  return diff === 0 ? receipt : null;
}