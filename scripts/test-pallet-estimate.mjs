import assert from 'node:assert/strict';
import { readPalletField, estimatePallets } from '../src/lib/pallet-estimate.mjs';

const inputs = { positions: '10', perPallet: '36', gross: '1850', limit: '18000', loose: '200', area: '10' };
const check = fields => estimatePallets({ ...inputs, ...fields });
assert.deepEqual(check({}), { byWeight: 9, pallets: 9, rolls: 324, totalArea: 3240, cargo: 16850 });
assert.deepEqual(check({ limit: '20000', positions: '๘', area: '٨٫٥' }),
  { byWeight: 10, pallets: 8, rolls: 288, totalArea: 2448, cargo: 15000 });
assert.equal(check({ limit: '18700' }).pallets, 10);
assert.equal(check({ limit: '18699,99' }).pallets, 9);
assert.equal(check({ loose: '0', gross: '0.10', limit: '0.30' }).pallets, 3);
assert.equal(check({ loose: '18001' }), null);
assert.deepEqual(check({ limit: '201' }), { byWeight: 0, pallets: 0, rolls: 0, totalArea: 0, cargo: 200 });
assert.equal(check({ positions: '1.5' }), null);
assert.equal(readPalletField('gross', '۱۸۵۰٫۰۱'), 185001);
for (const key of Object.keys(inputs)) {
  for (const bad of ['', ' ', '-22', '1,000', '1.000', '1 000', '3e4', '0x10', '5%', 'NaN', 'Infinity', '9999999']) {
    assert.equal(check({ [key]: bad }), null, key + ' accepted ' + bad);
  }
  if (key !== 'loose') assert.equal(check({ [key]: '0' }), null);
}
for (let positions = 1; positions <= 20; positions++) {
  for (let n = 1; n <= 20; n++) {
    for (const adjust of [-1, 0, 1]) {
      const limit = 120003 * n + 12000 + adjust;
      const r = check({ positions, limit: (limit / 100).toFixed(2), gross: '1200.03', loose: '120' });
      assert.equal(r.pallets, Math.min(positions, n - Number(adjust < 0)));
      assert.ok(Math.round(r.cargo * 100) <= limit);
      assert.ok(r.pallets === positions || Math.round(r.cargo * 100) + 120003 > limit);
    }
  }
}
console.log('Verified whole pallets, localized inputs and 1200 mass/space boundaries.');
