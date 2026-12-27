// Keep kg and m² in hundredths through all the arithmetic. With these bounds
// even 9999 positions × 9999 rolls × 99999 hundredths stays a safe integer.
import { normalizeDigits, readHundredths } from './decimal-input.mjs';

export function readPalletField(key, raw) {
  if (key === 'positions' || key === 'perPallet') {
    const value = normalizeDigits(raw);
    return /^[0-9]{1,4}$/.test(value) && Number(value) > 0 ? Number(value) : null;
  }
  if (!['gross', 'limit', 'loose', 'area'].includes(key)) return null;
  const n = readHundredths(raw);
  if (n === null) return null;
  if (key === 'area' && n > 99999) return null;
  return n > 0 || key === 'loose' ? n : null;
}

export function estimatePallets(values) {
  const { positions, perPallet, gross, limit, loose, area } = values;
  const places = readPalletField('positions', positions);
  const count = readPalletField('perPallet', perPallet);
  const weight = readPalletField('gross', gross);
  const allowance = readPalletField('limit', limit);
  const securing = readPalletField('loose', loose);
  const nominal = readPalletField('area', area);
  if (!places || !count || !weight || !allowance || securing === null || !nominal || securing > allowance) return null;
  const byWeight = Math.floor((allowance - securing) / weight);
  const pallets = Math.min(places, byWeight);
  const rolls = pallets * count;
  return {
    byWeight, pallets, rolls,
    totalArea: (rolls * nominal) / 100,
    cargo: (pallets * weight + securing) / 100,
  };
}
