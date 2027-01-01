import assert from 'node:assert/strict';
import { readShingleField, shingleQuantity } from '../src/lib/shingle-quantity.mjs';

const estimate = (area, coverage, extra = '0') => shingleQuantity({ area, coverage, extra });
assert.deepEqual(estimate('100', '3.1'), { bundles: 33, covered: 102.3 });
assert.deepEqual(estimate('100', '2.32'), { bundles: 44, covered: 102.08 });
assert.deepEqual(estimate('100', '3.1', '10'), { bundles: 36, covered: 111.6 });
assert.deepEqual(estimate('٣١', '٣٫١', '٠'), { bundles: 10, covered: 31 });
assert.deepEqual(estimate('๒๓,๒', '๒,๓๒'), { bundles: 10, covered: 23.2 });
assert.deepEqual(estimate('2.32', '2.32', '0.01'), { bundles: 2, covered: 4.64 });
assert.equal(estimate('0.07', '0.01').bundles, 7);
assert.equal(estimate('50', '2', '10').bundles, 28);
assert.equal(estimate('6.19', '3.1', '0.1').bundles, 2);
assert.equal(estimate('10', ''), null);
assert.equal(estimate('0', '3.1'), null);
assert.equal(estimate('23.2', '0'), null);
assert.equal(estimate('10', '2', ''), null);
assert.equal(readShingleField('invalid', '9'), null);
for (const raw of ['-1', '1.0.0', '0,001', '1 000', '1,000', '2e3', '2%', '9.', 'NaN', '1000000']) {
  for (const key of ['area', 'coverage', 'extra']) {
    assert.equal(readShingleField(key, raw), null, key + ' accepted ' + raw);
  }
}

// Prove both inequalities for varied whole and fractional boundaries.
const decimal = value => (value / 100).toFixed(2);
for (let n = 1; n <= 1500; n++) {
  const area = n === 1500 ? 99999999 : (n * 66857) % 99999999 + 1;
  const extra = n === 1500 ? 99999999 : (n * 173) % 5001;
  const coverage = n === 1500 ? 1 : (n * 37) % 501 + 1;
  const { bundles, covered } = estimate(decimal(area), decimal(coverage), decimal(extra));
  const target = BigInt(area) * BigInt(10000 + extra);
  const unit = BigInt(coverage) * 10000n;
  assert(Number.isSafeInteger(bundles));
  assert(BigInt(bundles) * unit >= target && BigInt(bundles - 1) * unit < target);
  assert.equal(covered, bundles * coverage / 100);
}
console.log('PASS: 1500 shingle estimates, fractional boundaries, localized digits and invalid entries.');
