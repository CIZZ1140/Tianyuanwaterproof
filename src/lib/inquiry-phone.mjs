// Preserve the buyer's original Phone field. Format a separate Full Phone
// for the sales team, without guessing trunk prefixes or national lengths.
/** @param {string} code @param {string} input */
export function inquiryPhone(code, input) {
  if (!code) return { error: 'code', full: '' };
  const number = input.normalize('NFKC')
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, c => String(c.charCodeAt(0) & 15))
    .replace(/[\s().\u200e\u200f\u061c-]/g, '');
  if (number.startsWith('+') && !number.startsWith(code)) return { error: 'mismatch', full: '' };
  const local = number.startsWith(code) ? number.slice(code.length) : number;
  if (!/[0-9]/.test(local) || local.includes('+')) return { error: 'number', full: '' };
  return { error: '', full: code + local };
}
