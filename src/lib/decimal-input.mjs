// Counts, areas and shipping weights use ungrouped input in every locale.
export function normalizeDigits(raw) {
  return String(raw).trim().replace(/[٠-٩۰-۹๐-๙]/g, d => String(d.charCodeAt(0) % 16));
}

// Up to six integer digits, stored in hundredths. A third digit after a
// separator is ambiguous in inputs such as 1,850, so require ungrouped values.
export function readHundredths(raw) {
  const value = normalizeDigits(raw);
  if (!/^[0-9]{1,6}(?:[.,٫][0-9]{1,2})?$/.test(value)) return null;
  const [whole, cents = ''] = value.split(/[.,٫]/);
  return Number(whole) * 100 + Number(cents.padEnd(2, '0'));
}
