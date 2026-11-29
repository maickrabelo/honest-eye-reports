import { claimPurchase, validConfirmedPurchase } from '../src/lib/purchaseTracking';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
test('A receipt reload or repeated confirmation cannot count the purchase twice', () => {
  const values = new Map<string,string>();
  const storage = { getItem: (key:string) => values.get(key) ?? null, setItem: (key:string,v:string) => { values.set(key,v); } };
  const id = `purchase-${'b'.repeat(64)}`;
  assert.equal(claimPurchase(id,storage), true);
  assert.equal(claimPurchase(id,storage), false);
});
test('Status alone without confirmed evidence is not a purchase', () => {
  assert.equal(validConfirmedPurchase({ status:'active' }), false);
});