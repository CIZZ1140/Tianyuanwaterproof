// Preserve decimal input exactly when deciding whether another roll is needed.
const scale = 10000n;
const regionalDigits = /[٠-٩۰-۹๐-๙]/g;

/** Accept an ungrouped, positive quantity with up to four decimal places. */
export function readQuantity(raw) {
  const input = String(raw).trim().replace(regionalDigits, digit => String(digit.charCodeAt(0) % 16))
    .replace(/[,٫]/, '.');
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
