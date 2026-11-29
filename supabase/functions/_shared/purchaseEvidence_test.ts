import { eligiblePurchase, signReceipt, verifyReceipt } from './purchaseEvidence.ts';
function assert(value: unknown) { if (!value) throw new Error('Assertion failed'); }
Deno.test('Pending and overdue payments never count as sales', () => {
  for (const status of ['PENDING', 'OVERDUE', 'REFUNDED']) assert(!eligiblePurchase({ status, value: 9.9, subscription: 's' }, 's'));
});
Deno.test('Confirmed promotional payment counts at its actual R$ 9.90 value', () => {
  assert(eligiblePurchase({ status: 'CONFIRMED', value: 9.9, subscription: 's' }, 's'));
  assert(!eligiblePurchase({ status: 'CONFIRMED', value: 9.9, subscription: 'other' }, 's'));
});
Deno.test('Purchase evidence cannot be forged or have its value changed', async () => {
  const receipt = { eventId: `purchase-${'a'.repeat(64)}`, value: 9.9, currency: 'BRL' as const, eventTime: Math.floor(Date.now()/1000), expiresAt: Date.now()+60000 };
  const proof = await signReceipt(receipt, 'test-only-secret');
  assert(await verifyReceipt(proof, 'test-only-secret'));
  assert(!await verifyReceipt({ ...proof, receipt: { ...receipt, value: 99 } }, 'test-only-secret'));
  assert(!await verifyReceipt(proof, 'wrong-test-secret'));
});