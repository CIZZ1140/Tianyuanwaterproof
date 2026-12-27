import { normalizeDigits, readHundredths } from './decimal-input.mjs';

export function readOrderField(key, raw) {
  if (key === 'area' || key === 'perRoll') {
    const amount = readHundredths(raw);
    return amount && amount > 0 ? amount : null;
  }
  if (key !== 'minimum' && key !== 'pack') return null;
  const count = normalizeDigits(raw);
  return /^[0-9]{1,6}$/.test(count) && Number(count) > 0 ? Number(count) : null;
}

// One specification per line. A pack multiple applies to the entire order.
// All areas stay in hundredths until display. The input bounds keep even
// (minimum + pack) × perRoll below 2e14 hundredths, within safe integers.
export function orderQuantity(values) {
  const area = readOrderField('area', values.area);
  const perRoll = readOrderField('perRoll', values.perRoll);
  const minimum = readOrderField('minimum', values.minimum);
  const pack = readOrderField('pack', values.pack);
  if (!area || !perRoll || !minimum || !pack) return null;
  const required = Math.ceil(area / perRoll);
  const order = Math.ceil(Math.max(required, minimum) / pack) * pack;
  return {
    required, order,
    purchased: order * perRoll / 100,
    extra: (order * perRoll - area) / 100,
  };
}
