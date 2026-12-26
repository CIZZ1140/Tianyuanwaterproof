// Keep kg and m² in hundredths through all the arithmetic. With these bounds
// even 9999 positions × 9999 rolls × 99999 hundredths stays a safe integer.
const digits = /[٠-٩۰-۹๐-๙]/g;

export function readPalletField(key, raw) {
  const value = String(raw).trim().replace(digits, d => String(d.charCodeAt(0) % 16));
  if (key === 'positions' || key === 'perPallet') {
    return /^[0-9]{1,4}$/.test(value) && Number(value) > 0 ? Number(value) : null;
  }
  if (!['gross', 'limit', 'loose', 'area'].includes(key)) return null;
  // Reject ambiguous thousands groups such as 1,850 in every locale.
  if (!/^[0-9]{1,6}(?:[.,٫][0-9]{1,2})?$/.test(value)) return null;
  const [whole, cents = ''] = value.split(/[.,٫]/);
  const n = Number(whole) * 100 + Number(cents.padEnd(2, '0'));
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
