import assert from 'node:assert/strict';
import { compareRoll, quantityChoices, readQuantity } from '../src/lib/quote-comparison.mjs';

for (const entry of ['0.2156', ',2156', '٠٫٢١٥٦', '۰٫۲۱۵۶', '๐.๒๑๕๖', '  0,2156  ']) {
  assert.equal(readQuantity(entry), 2156n, entry);
}
for (const entry of ['', '0', '-3', '1e2', '24 m', '1.00123', '1 000', '1,200.35', '0.0000', '9999999999']) {
  assert.equal(readQuantity(entry), null, entry);
}

for (const [value, integer, fraction] of [
  ['1,000', '1000', '1,0000'], ['1.250', '1250', '1.2500'],
  ['  12,345 ', '12345', '12,3450'], ['999.999', '999999', '999.9990'],
  ['١,٠٠٠', '1000', '1,0000'], ['۱۲.۳۴۵', '12345', '12.3450'], ['๑.๒๕๐', '1250', '1.2500'],
]) {
  assert.deepEqual(quantityChoices(value), { whole: integer, decimal: fraction });
  assert.equal(readQuantity(value), null);
  assert.equal(readQuantity(integer), readQuantity(fraction) * 1000n);
}
for (const [entry, expected] of [
  ['0,125', 1250n], ['.015', 150n], ['١٫٢٥٠', 12500n], ['๐.๕๐๐', 5000n],
  ['1200.125', 12001250n], ['1.0000', 10000n], ['1,000,000', null], ['١٬٠٠٠', null],
]) {
  assert.equal(quantityChoices(entry), null);
  assert.equal(readQuantity(entry), expected);
}

const a = { area: '800', width: '1', length: '10', price: '100' };
for (const field of Object.keys(a)) {
  const result = compareRoll({ ...a, [field]: '1,000' });
  assert.equal(result.materialTotal, null);
  assert.equal(result.rolls, field === 'price' ? 80n : null);
  assert.equal(result.unitCost, field === 'area' ? 10 : null);
  assert.equal(result.rollArea, field === 'price' || field === 'area' ? 10 : null);
}
assert.deepEqual(compareRoll(a), { rollArea: 10, rolls: 80n, unitCost: 10, materialTotal: 8000 });
assert.deepEqual(compareRoll({ ...a, length: '8', price: '90' }), {
  rollArea: 8, rolls: 100n, unitCost: 11.25, materialTotal: 9000,
});
assert.equal(compareRoll({ ...a, length: '8', price: '80' }).materialTotal, 8000);
assert.equal(compareRoll({ ...a, area: '800.0001' }).rolls, 81n);
assert.deepEqual(compareRoll({ area: '0.21', width: '0.1', length: '0.3', price: '.09' }), {
  rollArea: 0.03, rolls: 7n, unitCost: 3, materialTotal: 0.63,
});
assert.deepEqual(compareRoll({ ...a, price: '' }), {
  rollArea: 10, rolls: 80n, unitCost: null, materialTotal: null,
});
assert.deepEqual(compareRoll({ ...a, area: '0' }), {
  rollArea: 10, rolls: null, unitCost: 10, materialTotal: null,
});
for (const field of ['width', 'length']) {
  assert.deepEqual(compareRoll({ ...a, [field]: '' }), {
    rollArea: null, rolls: null, unitCost: null, materialTotal: null,
  });
}
console.log('Quote comparison, decimal quantities and rounding verified.');
