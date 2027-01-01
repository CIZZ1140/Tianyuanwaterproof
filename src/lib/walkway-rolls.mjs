import { readHundredths } from './decimal-input.mjs';

// Each cut is a single piece of one roll width. Keep measurements in cm
// throughout placement, so 0.10 m + 0.20 m can fill a 0.30 m roll exactly.
export const pieceLimit = 16;

export function walkwayRolls(rawLength, lines) {
  const length = readHundredths(rawLength);
  if (!length) return { error: 'length' };
  const rows = String(lines).split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean);
  if (rows.length === 0) return { error: 'empty' };
  if (rows.length > pieceLimit) return { error: 'many' };
  const pieces = [];
  for (const row of rows) {
    const cut = readHundredths(row);
    if (!cut) return { error: 'piece' };
    pieces.push(cut);
  }
  if (pieces.some(value => value > length)) return { error: 'long' };

  // Exact cutting plan for small lists. For each subset, prefer fewer rolls
  // and then less used on the last open roll. Adding any one piece preserves
  // this ordering. Trying every possible last piece covers all orderings.
  const states = 1 << pieces.length;
  const rolls = new Uint8Array(states);
  const used = new Uint32Array(states);
  const last = new Uint8Array(states);
  for (let set = 1; set < states; set++) {
    rolls[set] = pieces.length + 1;
    for (let rest = set; rest; rest &= rest - 1) {
      const index = 31 - Math.clz32(rest & -rest);
      const prev = set ^ (1 << index);
      const sum = used[prev] + pieces[index];
      const next = !prev || sum > length;
      const count = rolls[prev] + Number(next);
      const filled = next ? pieces[index] : sum;
      if (count < rolls[set] || (count === rolls[set] && filled < used[set])) {
        rolls[set] = count;
        used[set] = filled;
        last[set] = index;
      }
    }
  }

  const cuts = Array.from({ length: rolls[states - 1] }, () => ({ pieces: [], left: length }));
  for (let set = states - 1; set; set ^= 1 << last[set]) {
    const row = cuts[rolls[set] - 1];
    const value = pieces[last[set]];
    row.pieces.push(value);
    row.left -= value;
  }
  const total = pieces.reduce((acc, value) => acc + value, 0);
  return { total, minimumByLength: Math.ceil(total / length), cuts };
}
