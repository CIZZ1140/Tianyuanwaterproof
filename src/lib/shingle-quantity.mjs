import { readHundredths } from './decimal-input.mjs';

// Surface areas use hundredths of a square metre. The allowance is in
// hundredths of a percent. A zero allowance is valid, zero coverage is not.
export function readShingleField(key, raw) {
  const value = readHundredths(raw);
  if (key === 'extra') return value;
  if ((key === 'area' || key === 'coverage') && value > 0) return value;
  return null;
}

export function shingleQuantity(values) {
  const area = readShingleField('area', values.area);
  const extra = readShingleField('extra', values.extra);
  const coverage = readShingleField('coverage', values.coverage);
  if (area === null || extra === null || coverage === null) return null;

  // The intermediate product can exceed Number.MAX_SAFE_INTEGER. Apply the
  // allowance before rounding, and round up exactly once to a whole bundle.
  const needed = BigInt(area) * (10000n + BigInt(extra));
  const perBundle = BigInt(coverage) * 10000n;
  const count = (needed + perBundle - 1n) / perBundle;
  return { bundles: Number(count), covered: Number(count * BigInt(coverage)) / 100 };
}
