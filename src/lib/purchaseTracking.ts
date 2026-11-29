export interface ConfirmedPurchase {
  eventId: string;
  value: number;
  currency: 'BRL';
  eventTime: number;
  expiresAt: number;
}

export function validConfirmedPurchase(input: unknown): input is ConfirmedPurchase {
  if (!input || typeof input !== 'object') return false;
  const p = input as Partial<ConfirmedPurchase>;
  return typeof p.eventId === 'string' && /^purchase-[a-f0-9]{64}$/.test(p.eventId) &&
    p.currency === 'BRL' && typeof p.value === 'number' && Number.isFinite(p.value) && p.value > 0 &&
    typeof p.eventTime === 'number' && Number.isFinite(p.eventTime) &&
    typeof p.expiresAt === 'number' && p.expiresAt > Date.now();
}

const dispatched = new Set<string>();
export function claimPurchase(eventId: string, storage?: Pick<Storage, 'getItem' | 'setItem'>) {
  if (dispatched.has(eventId)) return false;
  const key = `soia:purchase:${eventId}`;
  try {
    if (storage?.getItem(key)) return false;
    storage?.setItem(key, '1');
  } catch { /* Stable event ID remains available if storage is blocked. */ }
  dispatched.add(eventId);
  return true;
}