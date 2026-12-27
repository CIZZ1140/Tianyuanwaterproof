import assert from 'node:assert/strict';
import { orderQuantity, readOrderField } from '../src/lib/order-quantity.mjs';

const example = { area: '1230', perRoll: '10', minimum: '100', pack: '20' };
const check = values => orderQuantity({ ...example, ...values });
assert.deepEqual(check({}), { required: 123, order: 140, purchased: 1400, extra: 170 });
assert.deepEqual(check({area:'340', minimum:'50'}), {required:34, order:60, purchased:600, extra:260});
assert.equal(check({area:'1200'}).order, 120);
assert.equal(check({area:'1200.01'}).order, 140);
assert.equal(check({pack:1}).order, 123);
assert.equal(check({area:5,minimum:1,pack:1}).extra, 5);
assert.equal(check({area:'0,21',perRoll:'0.03',minimum:1,pack:7}).extra, 0);
assert.deepEqual(check({area:' ١٢٣٠٫٠ ',perRoll:'۱۰',minimum:'๑๐๐',pack:'20'}), check({}));
for (const key of Object.keys(example)) {
  for (const value of [null, '', 0, -1, '1,230', '2 345', '1e2', '1.2,3', '5 kg', '1000000', '1.2345']) {
    assert.equal(readOrderField(key, value), null);
    assert.equal(check({[key]:value}), null);
  }
}
for (const key of ['pack', 'minimum']) {
  for (const count of ['3.5','4,0','٠٫١']) assert.equal(readOrderField(key,count),null);
}
assert.equal(readOrderField('unknown', 1),null);
let count = 0;
for (const area of [1, 2, 19, 33, 100, 3481, 3482, 99999999]) {
  for (const unit of [1, 3, 59, 100, 1000, 99999999]) {
    for (const minimum of [1, 3, 45, 500, 999999]) {
      for (const pack of [1, 2, 11, 40, 999998]) {
        const q = check({area:area/100,perRoll:unit/100,minimum,pack});
        assert(q.order >= minimum && q.order % pack === 0);
        assert(q.required * unit >= area && (q.required-1) * unit < area);
        assert(q.order >= q.required);
        assert(q.order - pack < minimum || (q.order - pack) * unit < area);
        assert.equal(Math.round(q.purchased * 100), q.order * unit);
        assert.equal(Math.round(q.extra * 100), q.order * unit - area);
        count++;
      }
    }
  }
}
console.log('PASS:', count, 'order quantities, decimal boundaries, localized inputs and invalid fields.');
