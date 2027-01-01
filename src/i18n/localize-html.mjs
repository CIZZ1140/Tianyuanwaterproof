import { compose, pageTopic } from '../lib/whatsapp.mjs';
import tpoArticleOverrides from './tpo-types-overrides.json' with { type: 'json' };
import { parse, serialize } from 'parse5';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { localizedPaths, languageAlternates, languages, translationLocales } from './routes.mjs';
import ui from './ui.json' with { type: 'json' };
import { applyArabicDirection } from './rtl.mjs';
import { refinePvcChecklist } from './article-pvc-checklist.mjs';

const origin = 'https://www.tyuanwaterproof.com';
const localizedDownloads = new Set(['asphalt-felt-tds.pdf','sbs-membrane-installation-manual.pdf','sbs-waterproofing-membrane-tds.pdf','self-adhesive-bitumen-membrane-tds.pdf','tpo-walkway-pad-tds.pdf']);
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
function set(node, name, value) {
  node.attrs ||= [];
  const existing = node.attrs.find(a => a.name === name);
  if (existing) existing.value = value;
  else node.attrs.push({ name, value });
}
function remove(node, name) { node.attrs = node.attrs?.filter(a => a.name !== name); }
function walk(node, visit) {
  visit(node);
  for (const child of node.childNodes || []) walk(child, visit);
}
const text = value => ({ nodeName: '#text', value });
function setText(node, value) {
  node.childNodes = [text(value)];
  node.childNodes[0].parentNode = node;
}
function hasClass(node, name) { return (attr(node, 'class') || '').split(/\s+/).includes(name); }
const stable = /^(?:Tianyuan Waterproof|Weifang Tianyuan Waterproof Material Co\.,? Ltd\.?|WhatsApp|WHATSAPP|OEM(?:\s*\/\s*ODM)?|CE(?:\s+RoHS)?|ISO[\d\s:.-]+|EN|TH|VI|English|ไทย|Tiếng Việt|Español|Português|Français|العربية|TDS|MSDS|PDF|SBS|APP|PVC|TPO|EPDM|HDPE|PU|JS|ASTM|GB\/T|MD|CD|PY|PYG|ALU|N|G|I|II|III|B2B|A\+B|TY-SHIELD™)$/;
export function needsTranslation(value) {
  return /[A-Za-z]{2}/.test(value) && !stable.test(value) && !/^https?:|^[\w.+-]+@|^\+?[\d\s()-]+$/.test(value) && !/^(?:mm|cm|kg|g|m²|m2|MPa|N\/mm|kPa|°C|ft|lb|pcs|kg\/m²)$/i.test(value);
}
const visibleAttributes = new Set(['alt', 'data-alt', 'aria-label', 'title', 'placeholder', 'data-tooltip', 'data-category-label', 'data-column-label']);
const schemaTextKeys = new Set(['name', 'description', 'text', 'headline', 'alternativeHeadline', 'material', 'category']);

function schemaStrings(value, visit, key = '') {
  if (typeof value === 'string') return schemaTextKeys.has(key) ? visit(value) : value;
  if (Array.isArray(value)) return value.map(item => schemaStrings(item, visit, key));
  if (value && typeof value === 'object') {
    if (value['@type'] === 'PropertyValue') return { ...value, name: visit(value.name), value: visit(value.value) };
    return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,schemaStrings(v,visit,k)]));
  }
  return value;
}
// Change only presentation strings. Script code, form field names/values, product
// filter IDs, URLs and technical numbers remain the English page's source data.
export function mapStrings(document, translate) {
  function visit(node, skipped = false) {
    const skip = skipped || ['script','style','code','pre','svg','noscript'].includes(node.tagName) || attr(node,'translate') === 'no';
    if (node.nodeName === '#text' && !skip) {
      const value = node.value.trim();
      if (value && needsTranslation(value)) node.value = node.value.replace(value, () => translate(value));
    }
    if (!skip) for (const item of node.attrs || []) {
      if (visibleAttributes.has(item.name) && item.value.trim() && needsTranslation(item.value.trim())) item.value = translate(item.value.trim());
    }
    if (node.tagName === 'meta' && ['description','og:title','og:description','og:image:alt','twitter:title','twitter:description','twitter:image:alt'].includes(attr(node,'name') || attr(node,'property'))) {
      const value = attr(node,'content');
      if (value && needsTranslation(value)) set(node,'content',translate(value));
    }
    if (node.tagName === 'script' && attr(node,'type') === 'application/ld+json') {
      const source = node.childNodes?.[0]?.value;
      if (source) setText(node, JSON.stringify(schemaStrings(JSON.parse(source), value => needsTranslation(value) ? translate(value) : value)));
    }
    for (const child of node.childNodes || []) visit(child, skip);
  }
  visit(document);
}
export const outputFile = (directory, path) => join(directory, path.replace(/^\//,''), 'index.html');
const nodeText = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(nodeText).join('');
// Opted-in comparison tables can contain controls or come from Markdown.
// Derive labels after translation, keeping one copy of each data cell.
function prepareComparisons(document) {
  const children = (node, tag) => node?.childNodes?.filter(n => n.tagName === tag) || [];
  walk(document, container => {
    // Markdown creates direct children here. Calculators and the dedicated
    // SBS and walkway tables already have separate mobile layouts.
    if (attr(container, 'data-article-content') !== undefined &&
        attr(container, 'data-sbs-comparison') === undefined &&
        attr(container, 'data-walkway') === undefined && children(container, 'table').length) {
      set(container, 'data-comparison', 'article');
    }
    const kind = attr(container, 'data-comparison');
    if (!kind) return;
    // PVC and TPO have different row orders. Read each visible type code
    // after translation, and fail the build on missing or ambiguous rows.
    const codes = attr(container, 'data-sheet-codes');
    if (codes) {
      const tables = children(container, 'table');
      const pending = new Set(codes.split(' '));
      if (tables.length !== 1) throw new Error('Expected one sheet comparison table');
      const table = tables[0];
      for (const row of children(children(table, 'tbody')[0], 'tr')) {
        const first = row.childNodes.find(n => n.tagName === 'td' || n.tagName === 'th');
        const tokens = nodeText(first).trim().split(/\s+/);
        const found = codes.split(' ').filter(code => tokens.includes(code));
        if (found.length !== 1 || !pending.delete(found[0])) {
          throw new Error('Check sheet code in ' + nodeText(first));
        }
        set(row, 'data-grade-row', found[0]);
      }
      if (pending.size) throw new Error('Missing sheet types ' + [...pending].join(', '));
      if (kind === 'types') {
        // Place the control after the Markdown heading and its explanation.
        const picker = children(container, 'fieldset').find(n => attr(n, 'data-grade-picker'));
        if (!picker) throw new Error('Missing sheet selector');
        container.childNodes.splice(container.childNodes.indexOf(picker), 1);
        container.childNodes.splice(container.childNodes.indexOf(table), 0, picker);
      }
    }
    let heading;
    for (const table of container.childNodes || []) {
      if (/^h[2-6]$/.test(table.tagName)) heading = table;
      if (table.tagName !== 'table' || attr(table, 'data-compare-table')) continue;
      const head = children(table, 'thead')[0], body = children(table, 'tbody')[0];
      const columns = children(children(head, 'tr')[0], 'th');
      const rows = children(body, 'tr');
      const titles = columns.map(c => nodeText(c).trim());
      if (titles.length < 2 || titles.some(t => !t) || !rows.length || children(head, 'tr').length !== 1) {
        throw new Error('Expected a single header and data rows for ' + kind);
      }
      if (!children(table, 'caption').length && !attr(table, 'aria-label') && !attr(table, 'aria-labelledby')) {
        const id = attr(heading || {}, 'id');
        if (!id) throw new Error('Missing comparison heading for ' + kind);
        set(table, 'aria-labelledby', id);
      }
      set(table, 'data-compare-table', kind);
      set(table, 'role', 'table');
      set(head, 'role', 'rowgroup');
      set(body, 'role', 'rowgroup');
      set(children(head, 'tr')[0], 'role', 'row');
      for (const col of columns) {
        set(col, 'scope', 'col');
        set(col, 'role', 'columnheader');
      }
      for (const row of rows) {
        const cells = row.childNodes.filter(n => n.tagName === 'td' || n.tagName === 'th');
        if (cells.length !== columns.length || !nodeText(cells[0]).trim()) {
          throw new Error('Invalid comparison row in ' + kind);
        }
        set(row, 'role', 'row');
        const [first, ...values] = cells;
        first.tagName = first.nodeName = 'th';
        set(first, 'scope', 'row');
        set(first, 'role', 'rowheader');
        values.forEach((cell, index) => {
          set(cell, 'role', 'cell');
          const span = () => ({
            nodeName: 'span', tagName: 'span', namespaceURI: cell.namespaceURI,
            attrs: [], parentNode: cell, childNodes: [],
          });
          const label = span(), value = span();
          set(label, 'aria-hidden', 'true');
          set(label, 'data-column-label', titles[index + 1]);
          set(value, 'data-comparison-value', '');
          // A numeric unit can read left-to-right in an Arabic table.
          // Isolate only the value so the label stays on the right.
          if (attr(cell, 'dir')) {
            set(value, 'dir', attr(cell, 'dir'));
            remove(cell, 'dir');
          }
          value.childNodes = cell.childNodes;
          for (const item of value.childNodes) item.parentNode = value;
          cell.childNodes = [label, value];
        });
      }
    }
  });
}

// Protect short technical expressions after translation. The text itself
// remains unchanged for copying, search and Arabic directional isolation.
const specExpression = /(?:[≥≤<>±−-]\s*)?\d+(?:[.,]\d+)?(?:\s*[±–-]\s*\d+(?:[.,]\d+)?)?(?:\s*(?:°C|MPa|kPa|kN(?:\/m)?|N(?:\/[cm]m)?|mm|cm|k?g\/m[²³]|kg|m[²³]?|%|min|h|s|g)(?![a-zA-Z]))?/gu;
function keepSpecExpressions(document) {
  // Only the leaves containing a measurement or row name are eligible.
  function group(node, measurementsOnly = false) {
    if (!node.childNodes?.length) return;
    node.childNodes = node.childNodes.flatMap(child => {
      if (child.nodeName !== '#text') {
        group(child, measurementsOnly);
        return [child];
      }
      const value = child.value;
      let start = 0;
      const parts = [];
      for (const hit of value.matchAll(specExpression)) {
        if (!/[\s±–-]/u.test(hit[0])) continue;
        if (measurementsOnly && !/[a-zA-Z%°]/u.test(hit[0])) continue;
        if (hit.index > start) parts.push({ ...text(value.slice(start, hit.index)), parentNode: node });
        const span = {nodeName:'span', tagName:'span', namespaceURI:'http://www.w3.org/1999/xhtml', attrs:[], parentNode:node};
        set(span, 'data-spec-expression', '');
        setText(span, hit[0]);
        parts.push(span);
        start = hit.index + hit[0].length;
      }
      if (!parts.length) return [child];
      if (start < value.length) parts.push({ ...text(value.slice(start)), parentNode: node });
      return parts;
    });
  }
  // Preserve quantities in plain product descriptions, card titles, questions and worked examples.
  // Rich text, form controls and existing technical tables have their own markup.
  walk(document, root => {
    if (attr(root, 'data-product-hero') === undefined && attr(root, 'data-product-sections') === undefined) return;
    walk(root, node => {
      if (attr(node, 'data-faq-question') !== undefined) {
        group(node, true);
        return;
      }
      if (!['p', 'h3', 'dt', 'dd'].includes(node.tagName)) return;
      if (node.childNodes.some(child => child.tagName && child.tagName !== 'bdi')) return;
      let eligible = node.tagName === 'p' || node.tagName === 'h3';
      for (let parent = node.parentNode; parent && parent !== root; parent = parent.parentNode) {
        if (parent.tagName === 'table' || attr(parent, 'data-product-specs') !== undefined) return;
        if (attr(parent, 'data-sheet-mass') !== undefined) eligible = true;
      }
      if (eligible) group(node, true);
    });
  });
  walk(document, node => {
    if (node.tagName === 'dl' && attr(node, 'data-product-specs') !== undefined) {
      walk(node, item => {
        if (item.tagName === 'dt' || item.tagName === 'dd') group(item);
      });
      return;
    }
    if (node.tagName !== 'table' || !(attr(node, 'data-spec-table') || attr(node, 'data-compare-table'))) return;
    walk(node, cell => {
      if (attr(cell, 'scope') === 'row' || hasClass(cell, 'value') || attr(cell, 'data-comparison-value') !== undefined) group(cell);
    });
  });
}

export async function extractStrings(directory) {
  const strings = new Set();
  for (const path of localizedPaths) {
    const document = parse(await readFile(outputFile(directory,path),'utf8'));
    // Reassemble the original English translation key before checking the dictionary.
    walk(document, node => {
      if (node.childNodes?.some(c => attr(c, 'data-spec-expression') !== undefined)) setText(node, nodeText(node));
    });
    mapStrings(document, value => { strings.add(value); return value; });
  }
  return [...strings].sort();
}
function localizedHref(value, locale) {
  if (value === 'https://img.tyuanwaterproof.com/docs/asphalt-felt-tds.pdf') return `/docs/${locale}/asphalt-felt-tds.pdf`;
  if (!value || (!value.startsWith('/') && !value.startsWith(origin))) return value;
  if (value.startsWith('//')) return value;
  const url = new URL(value, origin);
  if (url.origin !== origin) return value;
  const document=url.pathname.match(/^\/docs\/([^/]+\.pdf)$/)?.[1];
  if (document && localizedDownloads.has(document)) {
    url.pathname=`/docs/${locale}/${document}`;
    return value.startsWith(origin)?url.href:url.pathname+url.search+url.hash;
  }
  const path = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
  if (localizedPaths.includes(path)) {
    url.pathname = `/${locale}${path}`;
    const source=url.searchParams.get('source');
    if (source && localizedPaths.includes(source)) url.searchParams.set('source',`/${locale}${source}`);
    return value.startsWith(origin) ? url.href : url.pathname + url.search + url.hash;
  }
  return value;
}
function localizeSchema(value, locale) {
  // Keep shared entity IDs identical in every language, including reference-only nodes.
  if (value?.['@id'] === origin + '/#organization') return value;
  if (typeof value === 'string') return localizedHref(value,locale);
  if (Array.isArray(value)) return value.map(item => localizeSchema(item,locale));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key,item]) => [key,key==='inLanguage' ? locale : localizeSchema(item,locale)]));
  return value;
}
function configureLanguagePicker(document, path, locale) {
  walk(document, picker => {
    if (!hasClass(picker,'language-switcher')) return;
    const summary = picker.childNodes.find(n => n.tagName === 'summary');
    const current = languages.find(language => language.code === locale);
    if (summary) {
      set(summary,'aria-label',`${ui[locale].language}: ${current.label}`);
      for (const child of summary.childNodes) {
        if (child.tagName === 'img') set(child,'src',`/flags/${locale==='th'?'th':locale==='vi'?'vn':locale==='es'?'es':locale==='pt-br'?'br':locale==='fr'?'fr':'sa'}.svg`);
        if (child.tagName === 'span') { setText(child,current.label); set(child,'lang',locale); }
      }
    }
    walk(picker, link => {
      if (link.tagName !== 'a') return;
      const language = attr(link,'lang');
      if (!languages.some(item => item.code === language)) return;
      set(link,'href',language === 'en' ? path : `/${language}${path}`);
      const active = language === locale;
      if (active) set(link,'aria-current','page'); else remove(link,'aria-current');
      // Identical layout and spacing for all languages; only the selected state changes.
      set(link,'class','flex min-h-12 items-center gap-3 rounded-lg px-3 py-3 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400 '+(active?'bg-[#edf4fb] text-[#174d7a]':'hover:bg-slate-100'));
      link.childNodes = link.childNodes.filter(child => child.tagName !== 'svg');
      if (active) {
        const check = {nodeName:'span',tagName:'span',namespaceURI:'http://www.w3.org/1999/xhtml',attrs:[{name:'class',value:'ml-auto shrink-0'},{name:'aria-hidden',value:'true'}],childNodes:[text('✓')],parentNode:link};
        check.childNodes[0].parentNode=check;
        link.childNodes.push(check);
      }
    });
  });
}
function setFormLanguage(form, locale) {
  const existing = form.childNodes.find(n => n.tagName === 'input' && attr(n, 'name') === 'Language');
  if (existing) {
    set(existing, 'value', locale);
    return;
  }
  const field = {nodeName:'input', tagName:'input', namespaceURI:'http://www.w3.org/1999/xhtml', attrs:[], childNodes:[], parentNode:form};
  set(field, 'type', 'hidden');
  set(field, 'name', 'Language');
  set(field, 'value', locale);
  form.childNodes.push(field);
}
export async function localizePages(directory) {
  const dictionaries = Object.fromEntries(await Promise.all(translationLocales.map(async locale => [locale,JSON.parse(await readFile(new URL(`./full-${locale}.json`,import.meta.url),'utf8'))])));
  // Provide working links even before hydration. Resolve product names from the
  // actual localized headings, never from untrusted contact query parameters.
  const catalog = new Map();
  function prepareChat(document,path,locale) {
    let heading = '';
    walk(document,n=>{ if(n.tagName==='h1') heading=nodeText(n).trim(); });
    const {intent,topic}=pageTopic(path,heading,locale);
    const names = catalog.get(locale) || {};
    if(intent==='product' && path.startsWith('/products/')) names[path.split('/')[2]]=topic;
    catalog.set(locale,names);
    walk(document,n=>{
      if(n.tagName==='body' && (path==='/contact/' || path.startsWith('/applications/')))
        set(n,'data-wa-catalog',JSON.stringify(names));
      if(n.tagName!=='a' || !attr(n,'href')?.startsWith('https://wa.me/')) return;
      const url=new URL(attr(n,'href'));
      url.searchParams.set('text',compose(locale,intent,topic));
      set(n,'href',url.href);
    });
  }
  let count=0;
  const productFirst = p => p.startsWith('/products/') ? 0 : 1;
  for (const path of [...localizedPaths].sort((a,b)=>productFirst(a)-productFirst(b))) {
    const source = await readFile(outputFile(directory,path),'utf8');
    const english=parse(source);
    walk(english, node => {
      if (node.tagName === 'form' && attr(node, 'data-ajax') !== undefined) setFormLanguage(node, 'en');
    });
    prepareChat(english,path,'en');
    prepareComparisons(english);
    if (path.startsWith('/products/')) keepSpecExpressions(english);
    await writeFile(outputFile(directory,path),serialize(english),'utf8');
    for (const locale of translationLocales) {
      const document = parse(source);
      const dictionary=dictionaries[locale];
      mapStrings(document, value => {
        const translation = path === '/blog/tpo-roofing-membrane-types-procurement-guide/' ? (tpoArticleOverrides[locale]?.[value] ?? dictionary[value]) : dictionary[value];
        if (!translation) throw new Error(`Missing ${locale} translation: ${value}`);
        return translation;
      });
      prepareChat(document,path,locale);
      walk(document,node => {
        if (node.tagName==='html') set(node,'lang',locale);
        // A link with an explicit target language must keep its destination,
        // including links to English in the directory and both navigation menus.
        if (node.tagName==='a' && !attr(node,'hreflang')) {
          const original=attr(node,'href');
          if (original) set(node,'href',localizedHref(original,locale));
        }
        if (node.tagName==='link' && attr(node,'rel')==='canonical') set(node,'href',origin+`/${locale}${path}`);
        if (node.tagName==='link' && ['prev','next'].includes(attr(node,'rel'))) set(node,'href',localizedHref(attr(node,'href'),locale));
        if (node.tagName==='meta' && attr(node,'property')==='og:url') set(node,'content',origin+`/${locale}${path}`);
        if (node.tagName==='meta' && attr(node,'property')==='og:locale') set(node,'content',locale==='th'?'th_TH':locale==='vi'?'vi_VN':locale==='es'?'es_ES':locale==='pt-br'?'pt_BR':locale==='fr'?'fr_FR':'ar_AR');
        if (node.tagName==='script' && attr(node,'type')==='application/ld+json') setText(node,JSON.stringify(localizeSchema(JSON.parse(node.childNodes[0].value),locale)));
        if (node.tagName==='form') {
          set(node,'data-success-title',ui[locale].success);
          set(node,'data-success-note',ui[locale].successNote);
          set(node,'data-error-message',ui[locale].error);
          setFormLanguage(node, locale);
        }
        // Canonical source page in inquiry metadata must describe the localized page.
        if (node.tagName==='input' && /source page/i.test(attr(node,'name')||'')) set(node,'value',`/${locale}${path}`);
        if (path === '/contact/' && node.tagName === 'select' && attr(node, 'id') === 'productInterest') {
          // The English titles identify requests. Keep them stable when translating the receipt.
          const items = JSON.parse(attr(node, 'data-items'));
          for (const item of items) {
            if (item.quotePrompt) {
              if (!dictionary[item.quotePrompt]) throw new Error('Missing ' + locale + ' quotation prompt: ' + item.slug);
              item.quotePrompt = dictionary[item.quotePrompt];
            }
            item.documentLabels = item.documents.map(title => {
              if (!dictionary[title]) throw new Error('Missing ' + locale + ' document label: ' + title);
              return dictionary[title];
            });
          }
          set(node, 'data-items', JSON.stringify(items));
        }
        if (hasClass(node,'country-item')) {
          const name=attr(node,'data-name');
          if (name && dictionary[name]) set(node,'data-name',`${name} ${dictionary[name]}`);
        }
      });
      configureLanguagePicker(document,path,locale);
      refinePvcChecklist(document,path,locale);
      if(locale==='ar')applyArabicDirection(document);
      prepareComparisons(document);
      if (path.startsWith('/products/')) keepSpecExpressions(document);
      const destination=outputFile(directory,`/${locale}${path}`);
      await mkdir(dirname(destination),{recursive:true});
      await writeFile(destination,serialize(document),'utf8');
      count++;
    }
  }
  return count;
}
export default function fullPageLocalization() {
  return {name:'full-page-localization',hooks:{'astro:build:done':async ({dir,logger})=>{
    const count=await localizePages(fileURLToPath(dir));
    logger.info(`Localized ${count} full pages from their English source layouts.`);
  }}};
}
