// The model, sign, number and unit belong in the same LTR isolate within an
// Arabic sentence. Never add invisible direction controls to inquiry data.
// Do not join separate sentences, Arabic text or lines of an inquiry draft.
const technical = /(?:[+≥≤±<>=≈]{1,2}[\t \u00a0\u202f]*|[−-])?[A-Za-z0-9](?:(?:[A-Za-z0-9\t \u00a0\u202f°℃²³%×±+≥≤<>=≈:\/–−™-]|[.,](?=\d))*[A-Za-z0-9°℃²³%™])?/gu;
const isTechnical = /\d|\b(?:TY-SHIELD|SBS|APP|PVC|TPO|EPDM|HDPE|PU|JS|PYG|PY|OEM|TDS|MSDS|GB|ASTM|ISO|EN)\b/;

export function* technicalRuns(value) {
  for (const match of value.matchAll(technical)) {
    if (!isTechnical.test(match[0])) continue;
    // Some labels already include a complete LRI ... PDI pair.
    const end = match.index + match[0].length;
    if (value[match.index - 1] === '\u2066' && value[end] === '\u2069') continue;
    yield match;
  }
}

// The same segmentation as the build transform for text replaced by scripts.
// Values can include buyer input. Use text nodes throughout.
export function setTechnicalText(element, value) {
  const doc = element.ownerDocument;
  if (doc.documentElement.dir !== 'rtl') {
    element.textContent = value;
    return;
  }
  const parts = [];
  let cursor = 0;
  for (const match of technicalRuns(value)) {
    if (match.index > cursor) parts.push(value.slice(cursor, match.index));
    const run = doc.createElement('bdi');
    run.dir = 'ltr';
    run.textContent = match[0];
    parts.push(run);
    cursor = match.index + match[0].length;
  }
  element.replaceChildren(...parts, value.slice(cursor));
}
