import assert from 'node:assert/strict';
import { technicalRuns } from '../src/i18n/technical-direction.mjs';

export function testTechnicalLabels() {
  const cases = [
    ['اختر 1K أو 2K', ['1K', '2K']],
    ['المساحة <100 m² والحرارة −20 °C', ['<100 m²', '−20 °C']],
    ['المقاومة ≥ 800 N/50 mm', ['≥ 800 N/50 mm']],
    ['المواصفة GB/T 18242-2025. النسبة 1:2.', ['GB/T 18242-2025', '1:2']],
    ['السماكة 3 / 4 / 5 mm، الوزن 2,500–3,500 m²', ['3 / 4 / 5 mm', '2,500–3,500 m²']],
    ['1K\n5000 kg\n23 ± 2 °C', ['1K', '5000 kg', '23 ± 2 °C']],
    ['النموذج \u20663D\u2069', []],
    ['وصف عربي', []],
  ];
  for (const [label, expected] of cases) {
    assert.deepEqual(Array.from(technicalRuns(label), m => m[0]), expected, label);
  }
}

// Inspect the built output independently of the splitter. A continuous label
// must not cross the boundary of a directional isolate (e.g. <bdi>1</bdi>K).
export function verifyArabicLabels(doc, path) {
  const label = new RegExp([
    /(?<![A-Za-z0-9])(?:[12]K|3D|20GP|B2B|FS2|JL1|O90\/O95)\b/.source,
    /[<>≥≤]=?\s*\d+(?:[.,]\d+)*/.source,
    /\d{4}-\d{2}-\d{2}|\d+\s*:\s*\d+/.source,
    /\b(?:GB|JC|JG)\/T\s*\d+(?:[-–]\d{4})?/.source,
    /\d+(?:[.,]\d+)*\s*(?:mm|cm|kg|%)?\s*[±–]\s*\d+(?:[.,]\d+)*/.source,
    /\d+(?:[.,]\d+)*\s*(?:°C|MPa|g\/cm³|m²|mm|kg|h)(?![A-Za-z])/.source,
  ].join('|'), 'gu');
  const skip = new Set(['head','script','style','code','pre','svg','textarea','option','noscript']);
  const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
  const hasClass = (el, name) => (el && attr(el, 'class') || '').split(/\s+/).includes(name);
  const inside = (node, test) => {
    for (let p = node.parentNode; p; p = p.parentNode) {
      if (test(p)) return true;
    }
    return false;
  };
  function visit(node) {
    if (skip.has(node.tagName) || attr(node,'translate') === 'no' || attr(node,'dir') === 'ltr') return;
    // These controls use flex layout. Text and its LTR isolates must share
    // one inline formatting context instead of becoming separate flex items.
    if ((node.childNodes || []).some(child => child.tagName === 'bdi') &&
        ((node.tagName === 'summary' && (hasClass(node, 'flex') || inside(node, el => hasClass(el, 'faqgroup')))) ||
         (node.tagName === 'button' && hasClass(node, 'metric')) ||
         (node.tagName === 'a' && (hasClass(node, 'flex') || hasClass(node, 'inline-flex')) &&
           inside(node, el => attr(el, 'data-article-products') !== undefined)) ||
         (node.tagName === 'span' && hasClass(node.parentNode, 'case')))) {
      const parts = node.childNodes.filter(child =>
        child.tagName === 'bdi' || (child.nodeName === '#text' && child.value.trim()));
      assert(parts.length < 2, 'Arabic flex label split into separate items at ' + path);
    }
    let text = '', isolates = [];
    function check() {
      for (const hit of text.matchAll(label)) {
        const i = hit.index, end = i + hit[0].length;
        const enclosed = (text[i-1] === '\u2066' && text[end] === '\u2069') ||
          isolates.some(([a,b]) => a <= i && b >= end);
        assert(enclosed, 'Arabic label outside LTR isolate at ' + path + ' — ' + hit[0]);
      }
      text = '';
      isolates = [];
    }
    for (const child of node.childNodes || []) {
      if (child.nodeName === '#text') text += child.value;
      else if (child.tagName === 'bdi' && attr(child,'dir') === 'ltr' &&
               child.childNodes.length === 1 && child.childNodes[0].nodeName === '#text') {
        const start = text.length;
        text += child.childNodes[0].value;
        isolates.push([start, text.length]);
      } else {
        check();
        visit(child);
      }
    }
    check();
  }
  visit(doc);
}
