import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { imageMetadata } from 'astro/assets/utils';
import { readFile, writeFile, mkdir, readdir, access, stat } from 'node:fs/promises';
import { parse } from 'parse5';
import { localizedPaths, translationLocales, languages, languagePath, languageAlternates, productSlugs } from '../src/i18n/routes.mjs';
import { outputFile, extractStrings } from '../src/i18n/localize-html.mjs';
import { technicalUnits as units } from './localization-values.mjs';
import { resolveInquiry } from '../src/lib/inquiry-context.mjs';
import { companyDocuments } from '../src/data/company-documents.mjs';
import { testTechnicalLabels, verifyArabicLabels } from './verify-technical-direction.mjs';

const get=(node,name)=>node.attrs?.find(item=>item.name===name)?.value;
function nodes(root,predicate) {
  const found=[];
  function visit(node) {if(predicate(node)) found.push(node); for(const child of node.childNodes||[])visit(child);}
  visit(root); return found;
}
function content(node) { return node.nodeName==='#text'?node.value:(node.childNodes||[]).map(content).join(''); }
// Compare against the full guide length supplied by the product entry, before rendering any cards.
function verifyInstallationSteps(doc, route) {
  const lists = nodes(doc, n => get(n, 'data-installation-steps') !== undefined);
  for (const list of lists) {
    const expected = Number(get(list, 'data-installation-steps'));
    assert(Number.isInteger(expected) && expected > 0, 'Invalid number of installation steps on ' + route);
    assert.equal(list.tagName, 'ol', 'Installation order on ' + route);
    const steps = list.childNodes.filter(n => n.tagName === 'li');
    assert.equal(steps.length, expected, 'Incomplete installation guide on ' + route);
    for (const [index, step] of steps.entries()) {
      for (const tag of ['h3', 'p']) {
        const fields = nodes(step, n => n.tagName === tag);
        assert(fields.length === 1 && content(fields[0]).trim(), 'Missing ' + tag + ' in step ' + (index + 1) + ' on ' + route);
      }
    }
  }
  return lists.map(list => get(list, 'data-installation-steps'));
}
const inquiryCatalogs = new Map();
const inquiryLinks = [];
const quickProducts = [];
function inspectInquiry(doc, path, locale, here) {
  for (const form of nodes(doc, n => n.tagName === 'form' && get(n, 'data-ajax') !== undefined)) {
    const language = nodes(form, n => n.tagName === 'input' && get(n, 'name') === 'Language');
    assert.deepEqual(language.map(n => get(n, 'value')), [locale], 'One language field per form on ' + here);
    if (get(form, 'id') === 'request') {
      const labels = nodes(form, n => n.tagName === 'label' && get(n, 'class')?.split(/\s+/).includes('extra'));
      const defaults = [['Quantity', 'qty'], ['Destination port', 'port'], ['Application', 'use']];
      assert.equal(labels.length, defaults.length, 'Factory quote fields on ' + here);
      defaults.forEach(([name, key], i) => {
        const target = nodes(doc, n => get(n, 'data-key') === key)[0];
        const inputs = nodes(labels[i], n => n.tagName === 'input');
        assert(target && content(target).trim(), 'Missing translated label for ' + key + ' on ' + here);
        assert.equal(content(labels[i]).trim(), content(target).trim(), 'Static quote label on ' + here);
        assert.deepEqual(inputs.map(n => get(n, 'name')), [name], 'Static quote field on ' + here);
        assert.equal(get(inputs[0], 'disabled'), undefined, 'Disabled quote field on ' + here);
      });
    }
    const quick = nodes(form, n => get(n, 'id') === 'interested-product')[0];
    const slug = path.match(/^\/products\/([^/]+)\/$/)?.[1];
    if (!quick || !slug) continue;
    const selected = nodes(quick, n => n.tagName === 'option' && get(n, 'selected') !== undefined);
    const product = nodes(form, n => n.tagName === 'input' && get(n, 'name') === 'Specific Product');
    assert.equal(selected.length, 1, 'Expected a product category on ' + here);
    assert.equal(product.length, 1, 'Expected one product checkbox on ' + here);
    assert.equal(get(product[0], 'type'), 'checkbox');
    assert.equal(get(product[0], 'data-category'), get(selected[0], 'value'));
    assert(get(product[0], 'value')?.trim() && get(product[0], 'checked') !== undefined);
    const name = get(product[0], 'value');
    const label = nodes(form, n => get(n, 'id') === 'quick-item')[0];
    const headline = nodes(doc, n => n.tagName === 'h1')[0];
    assert.equal(content(label).trim(), content(headline).trim(), 'Product name on ' + here);
    quickProducts.push({ here, locale, slug, name, category: get(selected[0], 'value') });
  }
  if (path === '/contact/') {
    const select = nodes(doc, n => get(n, 'id') === 'productInterest')[0];
    assert(select, 'Missing product interest on ' + here);
    const catalog = new Map(), choices = new Set();
    for (const option of nodes(select, n => n.tagName === 'option' && get(n, 'value'))) {
      const category = get(option, 'value');
      assert(!choices.has(category) && get(option, 'data-category'), 'Invalid category on ' + here);
      choices.add(category);
      for (const slug of (get(option, 'data-products') || '').split(' ').filter(Boolean)) {
        assert(!catalog.has(slug), 'Duplicate product in contact form ' + slug);
        catalog.set(slug, category);
      }
    }
    assert.deepEqual([...catalog.keys()].sort(), [...productSlugs].sort(), 'Contact catalog on ' + here);
    const items = JSON.parse(get(select, 'data-items'));
    assert.deepEqual(items.map(x => x.slug).sort(), [...productSlugs].sort());
    assert.equal(new Set(items.map(x => x.name)).size, items.length, 'Unique product names for old links');
    inquiryCatalogs.set(locale, { catalog, choices, items });
  }
  for (const a of nodes(doc, n => n.tagName === 'a' && get(n, 'href')?.includes('/contact/?'))) {
    const url = new URL(get(a, 'href'), 'https://www.tyuanwaterproof.com');
    const params = url.searchParams;
    if (!params.has('intent')) continue;
    assert.equal(url.pathname, languagePath('/contact/', locale), 'Contact language on ' + here);
    assert.equal(params.get('source'), here, 'Inquiry source on ' + here);
    const slug = path.match(/^\/products\/([^/]+)\/$/)?.[1] || params.get('item');
    inquiryLinks.push({ here, locale, slug, category: params.get('category'), params });
    if (slug) assert(params.get('product')?.trim(), 'Missing inquiry product on ' + here);
  }
}
const companyId = 'https://www.tyuanwaterproof.com/#organization';
let companyProfile;
function verifyPageIdentity(doc, path, here) {
  const icon = nodes(doc, n => n.tagName === 'link' && get(n, 'rel') === 'icon');
  assert.equal(icon.length, 1, 'Site icon count on ' + here);
  assert.equal(get(icon[0], 'href'), '/favicon-96x96.png', 'Site icon on ' + here);
  assert.equal(get(icon[0], 'sizes'), '96x96');
  const touch = nodes(doc, n => n.tagName === 'link' && get(n, 'rel') === 'apple-touch-icon');
  assert.equal(touch.length, 1);
  assert.equal(get(touch[0], 'href'), '/apple-touch-icon.png', 'Touch icon on ' + here);

  const data = nodes(doc, n => n.tagName === 'script' && get(n, 'type') === 'application/ld+json')
    .flatMap(n => { const value = JSON.parse(content(n)); return value['@graph'] ?? value; });
  // Product pages use a single description for search, social sharing and JSON-LD.
  if (/^\/products\/[^/]+\/$/.test(path)) {
    const products = data.filter(item => item['@type'] === 'Product');
    assert.equal(products.length, 1, 'Product schema count on ' + here);
    const description = products[0].description;
    assert(typeof description === 'string' && description.trim(), 'Empty product description on ' + here);
    const meta = nodes(doc, n => n.tagName === 'meta');
    for (const [attribute, field] of [['name', 'description'], ['property', 'og:description'], ['name', 'twitter:description']]) {
      const values = meta.filter(n => get(n, attribute) === field).map(n => get(n, 'content'));
      assert.deepEqual(values, [description], 'Product description mismatch for ' + field + ' on ' + here);
    }
  }
  if (path === '/' || path === '/contact/') {
    const profiles = data.filter(x => x['@type'] === 'Organization');
    assert.equal(profiles.length, 1, 'Missing company profile on ' + here);
    const { ['@context']: context, ...profile } = profiles[0];
    assert.equal(profile['@id'], companyId);
    assert.equal(profile.logo, 'https://www.tyuanwaterproof.com/logo.png');
    assert(profile.name && profile.alternateName && profile.telephone && profile.email);
    companyProfile ??= profile;
    assert.deepEqual(profile, companyProfile, 'Different company details on ' + here);
  }
  for (const entry of data) {
    const relation = { AboutPage: 'about', Product: 'manufacturer', ContactPage: 'mainEntity',
      Article: 'publisher', WebSite: 'publisher', Blog: 'publisher' }[entry['@type']];
    const reference = relation ? entry[relation] : entry.publisher;
    if (relation || reference) {
      assert.equal(reference?.['@id'], companyId, 'Company reference on ' + here);
      if (reference.logo) assert.equal(reference.logo, 'https://www.tyuanwaterproof.com/logo.png');
    }
  }
}

async function verifySiteAssets(output) {
  for (const [name, expected] of [['logo.png', null], ['favicon-96x96.png', 96], ['apple-touch-icon.png', 180]]) {
    const png = await readFile(output + '/' + name);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name);
    const width = png.readUInt32BE(16);
    assert.equal(width, png.readUInt32BE(20), 'Expected a square asset ' + name);
    if (expected) assert.equal(width, expected);
    else assert(width >= 112, 'Company logo is too small');
  }
  const ico = await readFile(output + '/favicon.ico');
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 4);
  for (const [i, size] of [16, 32, 48, 64].entries()) {
    const entry = 6 + 16 * i, start = ico.readUInt32LE(entry + 12), bytes = ico.readUInt32LE(entry + 8);
    assert(start + bytes <= ico.length);
    assert.equal(ico.readUInt8(entry), size);
    assert.equal(ico.readUInt32BE(start + 16), size);
    assert.equal(ico.readUInt32BE(start + 20), size);
  }
  const missing = parse(await readFile(output + '/404.html', 'utf8'));
  assert.equal(nodes(missing, n => n.tagName === 'meta' && get(n, 'name') === 'robots' &&
    get(n, 'content')?.startsWith('noindex')).length, 1);
  for (const { code } of languages) {
    const groups = nodes(missing, n => get(n, 'data-recovery') === code);
    assert.equal(groups.length, 1, 'Missing recovery links for ' + code);
    const links = nodes(groups[0], n => n.tagName === 'a').map(n => get(n, 'href'));
    const paths = ['/products/', '/technical/', '/contact/'];
    assert.deepEqual(links, paths.map(p => languagePath(p, code)));
    assert(paths.every(p => localizedPaths.includes(p)));
  }
  console.log('PASS: company schema, icons and error-page destinations.');
}

function verifyFaq(doc, here) {
  const scripts = nodes(doc, n => n.tagName === 'script' && get(n, 'type') === 'application/ld+json');
  const faqs = scripts.flatMap(script => {
    const data = JSON.parse(content(script));
    return data['@graph'] ?? data;
  }).filter(item => item['@type'] === 'FAQPage');
  if (!faqs.length) return;

  // A JSON-LD block can itself be inside <main>. It cannot serve as the visible answer.
  function articleText(node) {
    if (node.nodeName === '#text') return node.value;
    if (['script', 'style', 'noscript', 'template', 'svg'].includes(node.tagName)) return '';
    return (node.childNodes || []).map(articleText).join('');
  }
  const normalize = value => value?.replace(/\s+/g, ' ').trim();
  const main = nodes(doc, n => n.tagName === 'main')[0];
  assert(main, 'Missing main on ' + here);
  const text = normalize(articleText(main));
  for (const faq of faqs) {
    assert(faq.mainEntity?.length, 'Empty FAQ on ' + here);
    for (const item of faq.mainEntity) {
      const question = normalize(item.name);
      const answer = normalize(item.acceptedAnswer?.text);
      assert(question && text.includes(question), 'Missing FAQ question on ' + here + ' ' + question);
      assert(answer && text.includes(answer), 'FAQ answer differs on ' + here + ' ' + question);
    }
  }
}
const catalogDescriptions = new Map(), categoryDescriptions = [], englishNames = new Map();
const catalogImages = new Map(), recommendations = [];
function verifyProductCards(doc, path, here) {
  if (/^\/products\/[^/]+\/$/.test(path) || path === '/blog/one-component-vs-two-component-polyurethane-waterproofing/') {
    const main = nodes(doc, n => n.tagName === 'main')[0];
    for (const link of nodes(main, n => n.tagName === 'a')) {
      const url = get(link, 'href');
      if (!url || !/\/products\/[^/]+\/$/.test(url)) continue;
      for (const image of nodes(link, n => n.tagName === 'img')) {
        assert.equal(get(image, 'loading'), 'lazy', 'Eager product recommendation on ' + here);
        assert(get(image, 'srcset') && get(image, 'sizes'), 'Missing preview variants on ' + here);
        recommendations.push({ here, url, src: get(image, 'src') });
      }
    }
  }
  if (path !== '/products/' && !path.startsWith('/categories/')) return;
  const main = nodes(doc, n => n.tagName === 'main')[0];
  const cards = nodes(main, n => n.tagName === 'a' && nodes(n, c => get(c, 'data-product-summary') !== undefined).length);
  for (const card of cards) {
    const url = get(card, 'href');
    const summary = content(nodes(card, n => get(n, 'data-product-summary') !== undefined)[0]).trim();
    assert(summary && url, 'Empty catalog description on ' + here);
    if (path === '/products/') {
      assert(!catalogDescriptions.has(url), 'Repeated product on ' + here + ' ' + url);
      catalogDescriptions.set(url, summary);
      const image = nodes(card, n => n.tagName === 'img')[0];
      assert(image && get(image, 'src'), 'Missing catalog image on ' + here);
      catalogImages.set(url, get(image, 'src'));
    } else {
      categoryDescriptions.push({ here, url, summary });
    }
  }
  if (path !== '/products/') return;
  const list = nodes(main, n => n.tagName === 'script' && get(n, 'type') === 'application/ld+json')
    .map(n => JSON.parse(content(n))).find(v => v['@type'] === 'ItemList');
  assert.equal(cards.length, productSlugs.length, 'Product card count on ' + here);
  assert.equal(list?.numberOfItems, cards.length, 'Catalog count on ' + here);
  assert.equal(list.itemListElement.length, cards.length, 'Catalog schema on ' + here);
  cards.forEach((card, i) => {
    const item = list.itemListElement[i], heading = nodes(card, n => n.tagName === 'h3')[0];
    assert.equal(item.position, i + 1);
    assert.equal(item.url, 'https://www.tyuanwaterproof.com' + get(card, 'href'));
    assert.equal(item.name, content(heading).trim(), 'Catalog name on ' + here + ' ' + item.url);
    if (here === '/products/') englishNames.set(get(card, 'href'), item.name);
  });
}
async function verifyTextDirectory() {
  const text = await readFile(output + '/llms.txt', 'utf8');
  const urls = new Set(), entries = new Set();
  const destinations = new Set(localizedPaths.flatMap(path => languages.map(l => languagePath(path, l.code))));
  for (const row of text.split(/\r?\n/).filter(s => s.startsWith('- '))) {
    const match = row.match(/^- \[(.+)\]\((https:\/\/www\.tyuanwaterproof\.com\/[a-z0-9/-]*)\)(?:: (.+))?$/);
    assert(match, 'Malformed entry in llms.txt: ' + row);
    const path = new URL(match[2]).pathname;
    assert(!urls.has(path) && destinations.has(path), 'Duplicate or non-canonical directory URL ' + path);
    urls.add(path);
    if (!/^\/products\/[^/]+\/$/.test(path)) continue;
    assert.equal(match[1].replace(/\\([\[\]\\])/g, '$1'), englishNames.get(path), 'Directory name ' + path);
    assert.equal(match[3], catalogDescriptions.get(path), 'Directory summary ' + path);
    entries.add(path);
  }
  assert.deepEqual(entries, new Set(productSlugs.map(slug => `/products/${slug}/`)), 'Directory product coverage');
  for (const { code } of languages) assert(urls.has(languagePath('/sitemap/', code)), 'Missing directory language ' + code);
  console.log('PASS:', urls.size, 'public directory links and', entries.size, 'catalog entries.');
}
function verifyTechnical(doc, path, locale, here) {
  if (!path.startsWith('/technical/')) return;
  const main = nodes(doc, n => n.tagName === 'main')[0];
  const ids = new Set(nodes(main, n => get(n, 'id')).map(n => get(n, 'id')));
  const links = nodes(main, n => n.tagName === 'a' && get(n, 'href'));
  for (const link of links) {
    const href = get(link, 'href');
    if (href.startsWith('#')) assert(ids.has(href.slice(1)), 'Broken section ' + here + href);
  }
  if (path === '/technical/') {
    for (const id of ['available-documents', 'documents']) assert(ids.has(id), 'Missing ' + id + ' on ' + here);
    const requests = links.filter(link => get(link, 'data-doc-request'));
    assert.deepEqual(requests.map(n => get(n, 'data-doc-request')).sort(), [...productSlugs].sort(), 'Document request coverage on ' + here);
    for (const link of requests) {
      const url = new URL(get(link, 'href'), 'https://www.tyuanwaterproof.com');
      assert.equal(url.pathname, languagePath('/contact/', locale));
      assert.equal(url.hash, '#contact-form');
      assert.equal(url.searchParams.get('item'), get(link, 'data-doc-request'));
      assert.equal(url.searchParams.get('intent'), 'Request technical documents');
    }
    assert(links.some(a => get(a, 'href') === languagePath('/technical/installation-guide/', locale)), 'Missing checklist link on ' + here);
  }
  if (path === '/technical/installation-guide/') {
    const list = nodes(main, n => get(n, 'data-site-checklist') !== undefined)[0];
    assert(list, 'Missing installation checklist on ' + here);
    assert(!/Replace with product-specific instructions/i.test(content(list)), 'Placeholder text on ' + here);
    assert(nodes(list, n => get(n, 'type') === 'checkbox').length, 'No checks on ' + here);
    for (const id of ['print-checklist', 'reset-checklist', 'check-count']) assert(ids.has(id), 'Missing ' + id + ' on ' + here);
    for (const id of ['available-documents', 'documents']) {
      assert(links.some(a => get(a, 'href') === languagePath('/technical/', locale) + '#' + id), 'Missing ' + id + ' link on ' + here);
    }
  }
}

function verifyApplicationGuide(doc, here) {
  const section = nodes(doc, n => get(n, 'id') === 'guide')[0];
  if (!section) return;
  const launches = nodes(section, n => get(n, 'id') === 'launch');
  const details = nodes(section, n => n.tagName === 'details' && get(n, 'class')?.split(/\s+/).includes('staticsteps'));
  if (!launches.length && !details.length) return;
  assert.equal(launches.length, 1, 'Expected the guide control on ' + here);
  assert.equal(launches[0].tagName, 'button');
  assert(get(launches[0], 'hidden') !== undefined, 'Do not show an inactive 3D control before its script loads on ' + here);
  assert.equal(nodes(section, n => n.tagName === 'iframe').length, 0, 'Load the guide on demand on ' + here);
  assert.equal(details.length, 1, 'Missing text alternative for the guide on ' + here);
  assert(get(details[0], 'open') !== undefined, 'Keep the text guide readable without scripts on ' + here);
  // The viewer and the static guide share the same six stages.
  const steps = nodes(details[0], n => n.tagName === 'article');
  assert.equal(steps.length, 6, 'Incomplete guide on ' + here);
  for (const step of steps) {
    for (const tag of ['h3', 'p']) {
      const item = nodes(step, n => n.tagName === tag)[0];
      assert(item && content(item).trim(), 'Missing ' + tag + ' in a guide step on ' + here);
    }
  }
}

const pageIds = new Map();
const fragmentLinks = [];
function collectFragments(doc, here, origin) {
  const ids = new Set();
  for (const element of nodes(doc, n => get(n, 'id'))) {
    const id = get(element, 'id');
    assert(!ids.has(id), 'Duplicate #' + id + ' on ' + here);
    ids.add(id);
  }
  pageIds.set(here, ids);
  const main = nodes(doc, n => n.tagName === 'main' && get(n, 'id') === 'main-content');
  assert.equal(main.length, 1, 'Missing main content on ' + here);
  assert.equal(get(main[0], 'tabindex'), '-1', 'Skip link must be able to focus the main content on ' + here);
  const links = nodes(doc, n => n.tagName === 'a' && get(n, 'href')?.includes('#'));
  assert(links.some(a => get(a, 'href') === '#main-content'), 'Missing skip link on ' + here);
  for (const a of links) {
    const url = new URL(get(a, 'href'), origin + here);
    if (url.origin !== origin || !url.hash || !url.pathname.endsWith('/')) continue;
    const id = decodeURIComponent(url.hash.slice(1));
    fragmentLinks.push({ here, path: url.pathname, id });
    if (id.startsWith('compare-') && here !== url.pathname && here.includes('/products/')) {
      assert.equal(id, 'compare-' + here.split('/').at(-2), 'Wrong comparison product on ' + here);
    }
  }
}

const documentCopies = new Map(companyDocuments.map(item => [item.src, item.local]));
function verifyCompanyDocuments(doc, path, locale, here) {
  if (!['/', '/about/', '/contact/'].includes(path)) return;
  const main = nodes(doc, n => n.tagName === 'main')[0];
  const links = nodes(main, n => n.tagName === 'a');
  assert(!/\bCE Certified\b/i.test(content(main)), 'Unscoped product claim on ' + here);
  if (path !== '/about/') {
    const target = languagePath('/about/', locale) + '#certifications';
    const link = links.find(n => get(n, 'href') === target);
    assert(link && content(link).trim(), 'Missing supplier document scope on ' + here);
    if (path === '/contact/') {
      assert.equal(get(link, 'target'), '_blank', 'Do not discard a draft inquiry on ' + here);
      return;
    }
  }
  const scans = links.filter(n => get(n, 'data-company-document') !== undefined);
  assert.equal(scans.length, companyDocuments.length, 'Missing public scans on ' + here);
  for (const item of companyDocuments) {
    const link = scans.find(n => get(n, 'href') === item.src);
    assert(link && content(link).includes(item.title), 'Mislabeled scan on ' + here);
    assert.equal(get(link, 'target'), '_blank');
    assert(get(link, 'rel')?.split(/\s+/).includes('noopener'));
    const img = nodes(link, n => n.tagName === 'img')[0];
    assert(img && get(img, 'alt')?.trim() && get(img, 'srcset') && get(img, 'sizes')?.startsWith('auto,'));
    assert.equal(get(img, 'src'), item.src, 'Incorrect document fallback on ' + here);
    assert.equal(get(img, 'loading'), 'lazy');
    const original = previewManifest[item.local];
    assert.equal(Number(get(img, 'width')), original.width);
    assert.equal(Number(get(img, 'height')), original.height);
  }
  if (path === '/about/') {
    const records = nodes(main, n => get(n, 'data-sample-record') !== undefined);
    const ids = records.map(li => nodes(li, n => n.tagName === 'bdi' && get(n, 'translate') === 'no' && get(n, 'dir') === 'ltr').map(content));
    assert.deepEqual(ids, companyDocuments.filter(d => d.report).map(d => [d.certificate, d.report]),
      'Sample certificate and test report must stay paired on ' + here);
  }
}
function verifyContactActions(doc, locale, here) {
  const quotes = nodes(doc, n => get(n, 'data-floating-quote') !== undefined);
  assert.equal(quotes.length, 1, 'One floating quote action on ' + here);
  const bar = quotes[0].parentNode;
  assert.equal(bar.tagName, 'nav', 'Contact navigation on ' + here);
  const links = nodes(bar, n => n.tagName === 'a');
  assert.equal(links.length, 3, 'Mail, WhatsApp and quote actions on ' + here);
  assert([bar, ...links].every(n => get(n, 'aria-label')?.trim()), 'Contact labels on ' + here);
  assert.equal(get(quotes[0], 'href'), languagePath('/contact/', locale), 'Contact fallback on ' + here);
  const footer = nodes(doc, n => get(n, 'role') === 'contentinfo')[0];
  const mail = nodes(footer, n => get(n, 'data-user') && get(n, 'data-domain'))[0];
  const wa = nodes(footer, n => get(n, 'href')?.startsWith('https://wa.me/'))[0];
  assert(mail && wa, 'Footer contact details on ' + here);
  const destinations = links.map(n => get(n, 'href').split('?')[0]);
  assert(destinations.includes('mailto:' + get(mail, 'data-user') + '@' + get(mail, 'data-domain')), 'Email destination on ' + here);
  assert(destinations.includes(get(wa, 'href').split('?')[0]), 'WhatsApp destination on ' + here);
  // These pages manage their own comparisons or dedicated product actions.
  const dedicated = nodes(doc, n => ['coating-detail', 'coatings'].includes(get(n, 'id')) ||
    get(n, 'class')?.split(/\s+/).includes('roll-hub'));
  assert.equal(get(bar, 'data-reader-actions') !== undefined, !dedicated.length, 'Contact layout on ' + here);
}

// A wrongly repeated heading can change how a buyer reads an otherwise correct number.
function verifySpecTables(tables, route) {
  for (const table of tables.filter(t => get(t, 'data-spec-table') || get(t, 'data-compare-table'))) {
    assert.equal(get(table, 'role'), 'table', 'Missing table role on ' + route);
    assert(get(table, 'aria-label') || get(table, 'aria-labelledby') ||
      nodes(table, n => n.tagName === 'caption').some(n => content(n).trim()), 'Unnamed table on ' + route);
    const headers = nodes(table, n => get(n, 'scope') === 'col').map(n => content(n).trim());
    assert(headers.length >= 2 && headers.every(Boolean), 'Missing technical column on ' + route);
    const body = nodes(table, n => n.tagName === 'tbody')[0];
    assert(body, 'Missing technical rows on ' + route);
    for (const row of nodes(body, n => n.tagName === 'tr')) {
      const cells = row.childNodes.filter(n => ['td', 'th'].includes(n.tagName));
      assert.equal(cells.length, headers.length, 'Technical row width on ' + route);
      assert.equal(get(cells[0], 'scope'), 'row', 'Missing property heading on ' + route);
      assert.equal(get(cells[0], 'role'), 'rowheader', 'Missing row header role on ' + route);
      for (const [i, cell] of cells.entries()) {
        if (!i) continue;
        assert.equal(get(cell, 'role'), 'cell', 'Missing value role on ' + route);
        const labels = nodes(cell, n => get(n, 'data-column-label') !== undefined);
        assert.equal(labels.length, 1, 'Missing mobile heading on ' + route);
        assert.equal(get(labels[0], 'data-column-label'), headers[i], 'Mismatched mobile heading on ' + route);
        assert.equal(get(labels[0], 'aria-hidden'), 'true', 'Repeated accessible heading on ' + route);
      }
    }
  }
}

function verifyNavigation(doc, path, locale) {
  const origin = 'https://www.tyuanwaterproof.com';
  const here = languagePath(path, locale);
  verifyContactActions(doc, locale, here);
  collectFragments(doc, here, origin);
  verifyPageIdentity(doc, path, here);
  verifyCompanyDocuments(doc, path, locale, here);
  verifyApplicationGuide(doc, here);
  if (path === '/products/tpo-walkway-pad-manufacturer/') {
    const chart = nodes(doc, n => n.tagName === 'table' && get(n, 'class')?.split(' ').includes('walkway-sizes'))[0];
    assert(chart, 'Missing walkway sizes on ' + here);
    const rows = nodes(chart, n => n.tagName === 'tbody').flatMap(body => nodes(body, n => n.tagName === 'tr'));
    assert(rows.length, 'Missing walkway options on ' + here);
    for (const row of rows) {
      const cells = row.childNodes.filter(n => n.tagName === 'th' || n.tagName === 'td');
      assert.deepEqual(cells.map(n => n.tagName), ['th', 'td', 'td'], 'Expected a code heading and two dimensions on ' + here);
      assert.equal(get(cells[0], 'scope'), 'row', 'Missing walkway code scope on ' + here);
      const values = cells.map(n => content(n).replace(/\s+/g, ''));
      assert.equal(values.length, 3, 'Expected code, width and thickness on ' + here);
      assert(values[0] && values[0] !== '—' && values.slice(1).every(v => /\dmm/.test(v)), 'Incomplete walkway dimensions on ' + here);
    }
  }
  verifyFaq(doc, here);
  verifyProductCards(doc, path, here);
  inspectInquiry(doc, path, locale, here);
  verifyTechnical(doc, path, locale, here);
  const expected = languageAlternates(path);
  const alternates = nodes(doc, n => n.tagName === 'link' && get(n, 'rel') === 'alternate' && get(n, 'hreflang'));
  assert.equal(alternates.length, expected.length, 'Alternate link count on ' + here);
  for (const { hreflang, href } of expected) {
    const alternate = alternates.find(link => get(link, 'hreflang') === hreflang);
    assert.equal(alternate && get(alternate, 'href'), origin + href, 'Alternate ' + hreflang + ' on ' + here);
  }
  const menus = nodes(doc, n => get(n, 'class')?.split(/\s+/).includes('language-switcher'));
  assert(menus.length, 'Missing language picker on ' + here);
  if (path === '/sitemap/') {
    const main = nodes(doc, n => n.tagName === 'main')[0];
    const links = nodes(main, n => n.tagName === 'a' && get(n, 'href'));
    const urls = new Set(links.map(a => new URL(get(a, 'href'), origin + here).href));
    for (const target of localizedPaths) {
      if (target !== path) assert(urls.has(origin + languagePath(target, locale)), here + ' is missing ' + target);
    }
    const directory = nodes(main, n => get(n, 'id') === 'languages')[0];
    assert(directory, 'Missing directory languages on ' + here);
    menus.push(directory);
  }
  for (const menu of menus) {
    const links = nodes(menu, n => n.tagName === 'a');
    assert.equal(links.length, languages.length, 'Language menu on ' + here);
    for (const { code } of languages) {
      const link = links.find(a => get(a, 'lang') === code);
      assert(link, 'Missing language ' + code + ' on ' + here);
      assert.equal(get(link, 'hreflang'), code, 'Language label on ' + here);
      assert.equal(get(link, 'href'), languagePath(path, code), 'Language destination on ' + here);
      if (get(menu, 'id') !== 'languages') assert.equal(get(link, 'aria-current'), code === locale ? 'page' : undefined);
    }
  }
}
const numbers=value=>(value.match(/\d+(?:[.,]\d+)*/g)||[]).sort();
const layoutClasses=doc=>nodes(doc,n=>get(n,'class')&&!get(n,'aria-current')&&n.tagName!=='a'&&!['ml-auto shrink-0','lucide lucide-check ml-auto shrink-0'].includes(get(n,'class'))).map(n=>get(n,'class'));
// In a tunnel, the invert is the floor. Full-round describes membrane coverage.
// Check each context separately so a correct caption cannot hide a mistranslated detail.
const tunnelTerms = {
  es: ['fondo del túnel', 'todo el perímetro', 'carga hidráulica', 'documentación técnica', 'clase de producto'],
  fr: ['radier', 'tout le pourtour', 'charge hydraulique', 'dossier technique', 'classe de produit'],
  'pt-br': ['base do túnel', 'todo o perímetro', 'carga hidráulica', 'documentação técnica', 'classe de produto'],
  vi: ['đáy hầm', 'toàn bộ chu vi', 'cột nước', 'hồ sơ kỹ thuật', 'cấp sản phẩm'],
  th: ['ท้องอุโมงค์', 'เต็มรอบอุโมงค์', 'คอลัมน์น้ำ', 'เอกสารทางเทคนิค', 'เกรดผลิตภัณฑ์'],
  ar: ['قاع النفق', 'كامل محيط النفق', 'عمود المياه', 'الملف الفني', 'فئة المنتج'],
};
function verifyProjectTerms(doc, path, locale) {
  const tunnel = path === '/applications/tunnel-waterproofing/';
  const guide = path === '/blog/tunnel-waterproofing-membrane-selection/';
  if (!tunnel && !guide && path !== '/applications/bridge-infrastructure/') return;
  const [floor, perimeter, head, file, grade] = tunnelTerms[locale];
  const main = nodes(doc, n => n.tagName === 'main')[0];
  const hasTerms = (root, ...terms) => {
    const text = content(root).normalize('NFC').replace(/\s+/g, ' ');
    for (const term of terms) assert(text.includes(term), 'Project terminology ' + locale + path + ' needs ' + term);
  };
  if (guide) {
    hasTerms(main, floor, head);
    return;
  }
  const section = id => nodes(main, n => get(n, 'id') === id)[0];
  const heading = nodes(section('technical-resources'), n => n.tagName === 'h3')[0];
  hasTerms(heading, file, grade);
  if (tunnel) {
    const options = nodes(section('system-selection'), n => n.tagName === 'dd');
    // The label and the description can both mention the perimeter.
    // Check the explanatory copy independently of the bold label.
    const explanations = options.map(n => content({ childNodes: n.childNodes.filter(c => c.tagName !== 'strong') }));
    assert(explanations.some(text => text.includes(perimeter)), 'Project terminology ' + locale + path + ' needs ' + perimeter);
    hasTerms(section('project-details'), floor);
    const instructions = nodes(section('application-build-up'), n => n.tagName === 'p');
    assert(instructions.some(n => content(n).includes(floor)), 'Project terminology ' + locale + path + ' needs ' + floor);
  }
}

const dictionaryReport=[];
const output=process.argv[2] || 'dist';
const imageVariants = new Map();
const imageManifest = JSON.parse(await readFile('src/data/product-images.json', 'utf8'));
const previewManifest = JSON.parse(await readFile('src/data/inline-previews.json', 'utf8'));
const digest = data => createHash('sha256').update(data).digest('hex');
for (const [original, entry] of Object.entries(previewManifest)) {
  assert(!Object.hasOwn(imageManifest, original), 'Duplicate image manifest entry ' + original);
  const bytes = await readFile(output + original);
  assert.equal(digest(bytes), entry.sha256, 'Regenerate inline previews for ' + original);
  for (const asset of [entry, ...Object.values(entry.variants)]) {
    const file = asset.src || original;
    const buffer = asset.src ? await readFile(output + file) : bytes;
    const dims = await imageMetadata(buffer, file);
    assert.equal(asset.width, dims.width, 'Wrong image width ' + file);
    assert.equal(asset.height, dims.height, 'Wrong image height ' + file);
    if (asset.src) assert(file.endsWith('/' + digest(buffer).slice(0, 16) + '-' + dims.width + '.webp'), 'Preview content changed ' + file);
  }
}
for (const [original, image] of Object.entries({ ...imageManifest, ...previewManifest })) {
  for (const variant of Object.values(image.variants)) {
    imageVariants.set(variant.src, { ...variant, original });
  }
}
const checkedImages = new Set();
function verifyGallery(doc, path) {
  const hero = nodes(doc, n => get(n, 'id') === 'mainpic')[0];
  if (!hero) return;
  const gallery = nodes(doc, n => get(n, 'class')?.split(/\s+/).includes('thumbs'))[0];
  assert(gallery, 'Missing product previews on ' + path);
  const buttons = nodes(gallery, n => n.tagName === 'button');
  assert(buttons.length > 1, 'Missing alternative product views on ' + path);
  for (const [i, button] of buttons.entries()) {
    const img = nodes(button, n => n.tagName === 'img')[0];
    const src = img && get(img, 'src');
    const entry = src && Object.hasOwn(imageManifest, src) && imageManifest[src];
    assert(entry, 'Product zoom needs the original image on ' + path);
    assert(get(button, 'title')?.trim() && get(img, 'alt')?.trim(), 'Missing preview label on ' + path);
    assert.equal(get(img, 'loading'), 'lazy');
    assert.equal(Number(get(img, 'width')), entry.width);
    assert.equal(Number(get(img, 'height')), entry.height);
    if (i === 0) {
      assert.equal(src, get(hero, 'src'), 'First preview must share the main image on ' + path);
      assert.equal(Number(get(hero, 'width')), entry.width, 'Incorrect gallery width on ' + path);
      assert.equal(Number(get(hero, 'height')), entry.height, 'Incorrect gallery height on ' + path);
      assert(!get(img, 'srcset'), 'Unexpected duplicate main image request on ' + path);
    } else {
      const urls = get(img, 'srcset')?.split(',').map(x => x.trim().split(/\s+/)[0]);
      assert.deepEqual(urls, [entry.variants[160].src, entry.variants[480].src], 'Unexpected preview files on ' + path);
    }
  }
}
async function verifyImages(doc, path) {
  verifyGallery(doc, path);
  const main = nodes(doc, n => n.tagName === 'main')[0];
  for (const img of nodes(main, n => n.tagName === 'img' && get(n, 'src'))) {
    assert(Number(get(img, 'width')) > 0 && Number(get(img, 'height')) > 0,
      'Missing image dimensions on ' + path + ' ' + get(img, 'src'));
  }
  for (const figure of nodes(doc, n => n.tagName === 'figure' && get(n, 'class')?.split(/\s+/).includes('detail-illustration'))) {
    const link = nodes(figure, n => n.tagName === 'a')[0];
    const picture = link && nodes(link, n => n.tagName === 'img')[0];
    assert(picture && get(picture, 'alt')?.trim() && content(link).trim(), 'Missing figure or accessible label on ' + path);
    assert(Number(get(picture, 'width')) > 0 && Number(get(picture, 'height')) > 0, 'Missing illustration dimensions on ' + path);
    assert.equal(get(link, 'href'), get(picture, 'src'), 'Illustration points to another file on ' + path);
    assert.equal(new URL(get(link, 'href')).origin, 'https://img.tyuanwaterproof.com');
  }
  for (const img of nodes(doc, n => n.tagName === 'img')) {
    const src = get(img, 'src'), srcset = get(img, 'srcset');
    if (get(img, 'sizes')?.startsWith('auto,')) assert.equal(get(img, 'loading'), 'lazy', 'Automatic sizing requires lazy loading on ' + path);
    assert(!/\.(?:webp|jpe?g|png)\?v=\d+\.(?:webp|jpe?g|png)$/i.test(src ?? ''), 'Image extension added to a version parameter on ' + path);
    if (!srcset?.includes('/images/product-responsive/')) continue;
    assert(src && get(img, 'sizes') && Number(get(img, 'width')) > 0 && Number(get(img, 'height')) > 0,
      'Missing responsive image fallback, dimensions or sizes on ' + path);
    const original = imageVariants.get(src)?.original ?? documentCopies.get(src) ?? src;
    const widths = new Set();
    for (const candidate of srcset.split(',')) {
      const [url, descriptor] = candidate.trim().split(/\s+/);
      const asset = imageVariants.get(url);
      assert(asset && asset.original === original && descriptor === asset.width + 'w', 'Incorrect variant on ' + path + ' ' + url);
      assert(!widths.has(descriptor), 'Repeated image width on ' + path);
      widths.add(descriptor);
      if (!checkedImages.has(url)) {
        assert.equal((await stat(output + url)).size, asset.bytes, 'Unexpected file size for ' + url);
        checkedImages.add(url);
      }
    }
  }
}
const strings=await extractStrings(output);
// Future English routes must be added to the locale manifest before publishing.
const englishPaths=[];
async function discover(directory,path='/') {
  for(const item of await readdir(directory,{withFileTypes:true})) {
    if(item.isDirectory()&&![...translationLocales,'_astro','docs'].includes(item.name)) await discover(`${directory}/${item.name}`,`${path}${item.name}/`);
    if(item.isFile()&&item.name==='index.html') englishPaths.push(path);
  }
}
await discover(output);
assert.deepEqual([...localizedPaths].sort(),englishPaths.sort(),'Every published English page must have all supported language versions');
for(const locale of translationLocales) {
  const dictionary=JSON.parse(await readFile(`src/i18n/full-${locale}.json`,'utf8'));
  for(const source of strings) {
    assert(dictionary[source],`Missing ${locale}: ${source}`);
    assert.deepEqual(numbers(dictionary[source]),numbers(source),`Numeric mismatch ${locale}: ${source} -> ${dictionary[source]}`);
    for(const pattern of [/[≥≤±%]/g, /[−-]\d+(?:[.,]\d+)*/g]) assert.deepEqual((dictionary[source].match(pattern)||[]).sort(),(source.match(pattern)||[]).sort(),`Technical sign mismatch ${locale}: ${source}`);
    if(units(source).length) assert.deepEqual(units(dictionary[source]),units(source),`Unit mismatch ${locale}: ${source}`);
    assert(!/ZXQ\d|QXZ|TYSEG\d/.test(dictionary[source]),`Unresolved token ${source}`);
  }
  dictionaryReport.push({locale,strings:strings.length,numericParity:true});
}
testTechnicalLabels();
const pages=[];
for(const path of localizedPaths) {
  const english=parse(await readFile(outputFile(output,path),'utf8'));
  verifyNavigation(english, path, 'en');
  const guideLengths = verifyInstallationSteps(english, path);
  await verifyImages(english, path);
  const images=nodes(english,n=>n.tagName==='img'&&!get(n,'src')?.startsWith('/flags/')).map(n=>[get(n,'src'),get(n,'srcset'),get(n,'sizes'),get(n,'width'),get(n,'height')]);
  const tables=nodes(english,n=>n.tagName==='table');
  verifySpecTables(tables, path);
  const ids=nodes(english,n=>get(n,'id')).map(n=>get(n,'id'));
  const classes=layoutClasses(english);
  for(const locale of translationLocales) {
    const doc=parse(await readFile(outputFile(output,`/${locale}${path}`),'utf8'));
    verifyNavigation(doc, path, locale);
    verifyProjectTerms(doc, path, locale);
    assert.deepEqual(verifyInstallationSteps(doc, locale + path), guideLengths, 'Installation guide mismatch on ' + locale + path);
    assert.equal(get(nodes(doc,n=>n.tagName==='html')[0],'lang'),locale);
    if(locale==='ar') {
      assert.equal(get(nodes(doc,n=>n.tagName==='html')[0],'dir'),'rtl');
      verifyArabicLabels(doc, path);
    }
    assert.equal(get(nodes(doc,n=>n.tagName==='link'&&get(n,'rel')==='canonical')[0],'href'),`https://www.tyuanwaterproof.com/${locale}${path}`);
    assert.equal(nodes(doc,n=>n.tagName==='h1').length,nodes(english,n=>n.tagName==='h1').length);
    assert.deepEqual(nodes(doc,n=>get(n,'id')).map(n=>get(n,'id')),ids,`Module IDs ${locale}${path}`);
    assert.deepEqual(layoutClasses(doc),classes,`Layout classes ${locale}${path}`);
    verifyGallery(doc, languagePath(path, locale));
    assert.deepEqual(nodes(doc,n=>n.tagName==='img'&&!get(n,'src')?.startsWith('/flags/')).map(n=>[get(n,'src'),get(n,'srcset'),get(n,'sizes'),get(n,'width'),get(n,'height')]),images,`Images ${locale}${path}`);
    const localizedTables=nodes(doc,n=>n.tagName==='table');
    verifySpecTables(localizedTables, languagePath(path, locale));
    assert.equal(localizedTables.length,tables.length,`Tables ${locale}${path}`);
    tables.forEach((table,index)=>{
      assert.equal(nodes(localizedTables[index],n=>n.tagName==='tr').length,nodes(table,n=>n.tagName==='tr').length,`Rows ${locale}${path}`);
      // Cell boundaries separate measurements even when HTML minification removes whitespace.
      const cellText = value => nodes(value,n=>['td','th'].includes(n.tagName)).map(content).join(' ');
      assert.deepEqual(numbers(cellText(localizedTables[index])),numbers(cellText(table)),`Table values ${locale}${path}`);
    });
    const enScripts=nodes(english,n=>n.tagName==='script'&&get(n,'type')!=='application/ld+json').map(n=>[get(n,'src'),content(n)]);
    assert.deepEqual(nodes(doc,n=>n.tagName==='script'&&get(n,'type')!=='application/ld+json').map(n=>[get(n,'src'),content(n)]),enScripts,`Interaction scripts ${locale}${path}`);
    const forms=nodes(doc,n=>n.tagName==='form');
    assert.equal(forms.length,nodes(english,n=>n.tagName==='form').length);
    forms.forEach(form=>assert(nodes(form,n=>n.tagName==='input'&&get(n,'name')==='Language'&&get(n,'value')===locale).length===1));
    const links=nodes(doc,n=>n.tagName==='a'&&get(n,'href')?.startsWith(`/${locale}/`));
    for(const link of links) {
      const url=new URL(get(link,'href'),'https://www.tyuanwaterproof.com');
      assert(localizedPaths.includes(url.pathname.slice(locale.length+1)),`Unknown localized link ${url.pathname}`);
    }
    for(const link of nodes(doc,n=>n.tagName==='a'&&get(n,'href')?.startsWith('/docs/'))) {
      assert(get(link,'href').startsWith(`/docs/${locale}/`),`Unlocalized PDF ${get(link,'href')}`);
      await access(output+new URL(get(link,'href'),'https://www.tyuanwaterproof.com').pathname);
    }
    pages.push({path:`/${locale}${path}`,images:images.length,tables:tables.length,forms:forms.length,ids:ids.length,layoutParity:true,interactionParity:true,numericParity:true});
  }
}
for (const { here, path, id } of fragmentLinks) {
  assert(pageIds.get(path)?.has(id), 'Missing ' + path + '#' + id + ' linked from ' + here);
}
console.log('PASS:', fragmentLinks.length, 'fragment links and', pageIds.size, 'keyboard skip targets.');
for (const { here, url, summary } of categoryDescriptions) {
  assert.equal(summary, catalogDescriptions.get(url), 'Category summary disagrees with the catalog on ' + here + ' ' + url);
}
for (const { here, url, src } of recommendations) {
  assert(src && catalogImages.get(url) === src, 'Recommendation disagrees with catalog ' + here + ' ' + url);
}
console.log('PASS:', recommendations.length, 'product previews match their localized catalog.');
console.log('PASS:', catalogDescriptions.size, 'catalog cards and', categoryDescriptions.length, 'shared category descriptions.');
await verifySiteAssets(output);
await verifyTextDirectory();
for (const { here, locale, slug, category, name, params } of [...inquiryLinks, ...quickProducts]) {
  const { choices, catalog, items } = inquiryCatalogs.get(locale);
  assert(choices.has(category), 'Unknown inquiry category from ' + here);
  const resolved = params ? resolveInquiry(params, items) : null;
  if (resolved) {
    assert.equal(resolved.source, here, 'Unrecognized source on ' + here);
    assert.equal(resolved.intent, params.get('intent'), 'Unrecognized intent on ' + here);
    assert.equal(resolved.product, params.get('product') || '', 'Unrecognized product on ' + here);
  } else {
    assert.equal(items.find(x => x.slug === slug)?.name, name, 'Product field on ' + here);
  }
  const id = slug || resolved?.slug;
  if (id) assert.equal(catalog.get(id), category, 'Mismatched category for ' + id + ' on ' + here);
}
const redirects = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8')).redirects;
const documentRoutes = redirects.filter(rule => rule.source.startsWith('/docs/') && rule.source.endsWith('.pdf') && rule.destination.includes('intent=Request+TDS'));
const documentPaths = new Set();
for (const { source, destination } of documentRoutes) {
  const locale = source.split('/').length === 4 ? source.split('/')[2] : 'en';
  const url = new URL(destination, 'https://www.tyuanwaterproof.com');
  assert.equal(url.origin, 'https://www.tyuanwaterproof.com');
  assert.equal(url.pathname, languagePath('/contact/', locale), 'Language of ' + source);
  const {items, catalog} = inquiryCatalogs.get(locale);
  const params = url.searchParams;
  const resolved = resolveInquiry(params, items);
  assert.equal(resolved.source, source, 'Lost document source for ' + source);
  assert.equal(resolved.intent, 'tds', 'Incorrect document request for ' + source);
  assert.equal(resolved.product, params.get('product'));
  assert(catalog.has(resolved.slug), 'Missing product for ' + source);
  const wrongProduct = new URLSearchParams(params);
  wrongProduct.set('product', items.find(item => item.slug !== resolved.slug).name);
  assert.equal(resolveInquiry(wrongProduct, items).source, '', 'Product mismatch for ' + source);
  const otherPath = new URLSearchParams(params);
  otherPath.set('source', source + '.other');
  assert.equal(resolveInquiry(otherPath, items).source, '', 'Unlisted document accepted for ' + source);
  documentPaths.add(source);
}
assert.equal(documentPaths.size, 3 * languages.length, 'One localized link per retired data sheet');
console.log('PASS:', documentPaths.size, 'retired data sheets keep their product, request type and source.');
console.log('PASS:', inquiryLinks.length, 'contextual contact links and', inquiryCatalogs.size, 'localized product catalogs.');
console.log('PASS:', quickProducts.length, 'quick inquiry products match their categories.');
console.log('PASS:', checkedImages.size, 'local image variants match their source, width and file size.');
const reportDirectory = '.astro/validation';
await mkdir(reportDirectory,{recursive:true});
await writeFile(`${reportDirectory}/localization.json`,JSON.stringify({dictionaries:dictionaryReport,pages},null,2)+'\n');
console.log(`PASS: ${pages.length} full localized pages; identical module IDs, layout classes, images, tables, technical numbers and interaction scripts.`);
