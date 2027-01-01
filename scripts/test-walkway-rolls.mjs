import assert from 'node:assert/strict';
import { pieceLimit, walkwayRolls } from '../src/lib/walkway-rolls.mjs';

assert.equal(pieceLimit, 16);
assert.deepEqual(walkwayRolls('20', '11\n11\n11'), {
  total: 3300, minimumByLength: 2,
  cuts: Array.from({ length: 3 }, () => ({ pieces: [1100], left: 900 })),
});
assert.equal(walkwayRolls('0,3', '\n 0.10\r\n0,2\n').cuts[0].left, 0);
assert.equal(walkwayRolls('٢٠', '١٠٫٥\n۹٫۵۰').cuts[0].left, 0);
assert.equal(walkwayRolls('๒๐', '๑๐.๕\n๙.๕').cuts[0].left, 0);
assert.equal(walkwayRolls('999999.99', '999999.99\n'.repeat(pieceLimit)).total, 1599999984);
assert.equal(walkwayRolls('15', '10\n10\n5\n5').cuts.length, 2);
// Greedy longest-first would consume 3 rolls. Pairing 6 with two 2s and
// the other 2 with both 4s needs just 2 rolls.
assert.equal(walkwayRolls('10', '6\n4\n4\n2\n2\n2').cuts.length, 2);
assert.equal(walkwayRolls('20', '20.01').error, 'long');
assert.equal(walkwayRolls('20', '\n \r\n').error, 'empty');
assert.equal(walkwayRolls('20', '1\n'.repeat(pieceLimit + 1)).error, 'many');
for (const value of ['0', '0.00', '1e2', '2,000', '-1', '+3', 'NaN', '1000000', '11 m', '11 11', '11;11']) {
  assert.equal(walkwayRolls(value, '1').error, 'length');
  assert.equal(walkwayRolls('20', '4\n' + value).error, 'piece');
}

// Independent exhaustive check. Assign the next cut to each roll with
// different remaining space, or to a new roll, and take the best count.
function enumerate(lengths, capacity) {
  const order = [...lengths].sort((a, b) => b - a);
  const remainder = [];
  let best = order.length;
  function place(i) {
    if (remainder.length >= best) return;
    if (i === order.length) {
      best = remainder.length;
      return;
    }
    const visited = new Set();
    for (const [k, space] of remainder.entries()) {
      if (visited.has(space) || space < order[i]) continue;
      visited.add(space);
      remainder[k] -= order[i];
      place(i + 1);
      remainder[k] = space;
    }
    remainder.push(capacity - order[i]);
    place(i + 1);
    remainder.pop();
  }
  place(0);
  return best;
}
let state = 734;
function random(max) {
  state = (state * 16807) % 2147483647;
  return 1 + (state % max);
}
for (let n = 0; n < 2500; n++) {
  const cap = random(4000);
  const values = Array.from({ length: random(9) }, () => random(cap));
  const estimate = walkwayRolls(String(cap / 100), values.map(v => String(v / 100)).join('\n'));
  assert.equal(estimate.cuts.length, enumerate(values, cap));
  assert(estimate.cuts.length >= estimate.minimumByLength);
  const byNumber = (a, b) => a - b;
  assert.deepEqual(estimate.cuts.flatMap(c => c.pieces).sort(byNumber), [...values].sort(byNumber));
  for (const cut of estimate.cuts) {
    assert(cut.left >= 0);
    assert.equal(cut.pieces.reduce((sum, p) => sum + p, 0) + cut.left, cap);
  }
}
console.log('PASS: 2,500 independently enumerated cut lists, decimal inputs, lengths and offcuts');
