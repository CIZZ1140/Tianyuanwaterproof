// Preserve decimal input exactly when deciding whether another roll is needed.
const scale = 10000n;
const regionalDigits = /[٠-٩۰-۹๐-๙]/g;

const digits = raw => String(raw).trim().replace(regionalDigits, digit => String(digit.charCodeAt(0) % 16));

// A single comma or point followed by three digits can change a quote by
// a factor of 1000. Never pick a meaning based on the browser's language.
// A leading zero or an explicit Arabic decimal separator is unambiguous.
export function quantityChoices(raw) {
  const parts = /^([1-9][0-9]{0,2})[.,]([0-9]{3})$/.exec(digits(raw));
  if (!parts) return null;
  return { whole: parts[1] + parts[2], decimal: digits(raw) + '0' };
}

/** Accept an ungrouped, positive quantity with up to four decimal places. */
export function readQuantity(raw) {
  if (quantityChoices(raw)) return null;
  const input = digits(raw).replace(/[,٫]/, '.');
  if (!/^(?:[0-9]{1,9}(?:\.[0-9]{1,4})?|\.[0-9]{1,4})$/.test(input)) return null;
  const [whole, decimals = ''] = input.split('.');
  const quantity = BigInt(whole || '0') * scale + BigInt(decimals.padEnd(4, '0'));
  return quantity > 0n ? quantity : null;
}

/** Null means that a dimension or a price has not yet been provided. */
export function compareRoll({ area, width, length, price }) {
  const m2 = readQuantity(area);
  const w = readQuantity(width);
  const l = readQuantity(length);
  const amount = readQuantity(price);
  const product = w && l ? w * l : null;
  const rolls = m2 && product ? (m2 * scale + product - 1n) / product : null;
  return {
    rollArea: product ? Number(product) / Number(scale * scale) : null,
    rolls,
    unitCost: product && amount ? Number(amount * scale) / Number(product) : null,
    materialTotal: rolls && amount ? Number(rolls * amount) / Number(scale) : null,
  };
}
