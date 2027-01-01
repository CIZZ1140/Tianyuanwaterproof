// Check the generated site. Do not send inquiries or overwrite historical reports.
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'parse5';
import { languages, languagePath, localizedPaths } from '../src/i18n/routes.mjs';
import { compose, pageTopic } from '../src/lib/whatsapp.mjs';

const root = process.argv[2] || '.vercel/output/static';
const origin = 'https://www.tyuanwaterproof.com';
const category = 'Waterproof Coatings';
const attr = (node, key) => node.attrs?.find(item => item.name === key)?.value;
const text = node => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(text).join('');
const href = node => attr(node, 'href') || '';
const hasClass = (node, name) => (attr(node, 'class') || '').split(/\s+/).includes(name);
function find(root, predicate) {
  const result = [];
  function visit(node) {
    if (predicate(node)) result.push(node);
    for (const child of node.childNodes || []) visit(child);
  }
  visit(root);
  return result;
}
const tags = (node, tag) => find(node, n => n.tagName === tag);
const source = node => attr(node, 'src') || '';
const imageKey = node => source(node).replace(/-(160|480|800|1200)\.webp$/, '.webp');
const slugs = [];
for (const file of await readdir('src/content/products')) {
  if (!file.endsWith('.md')) continue;
  const content = await readFile(join('src/content/products', file), 'utf8');
  if (/^detail_layout:\s*["']?coating-v1/m.test(content)) slugs.push(file.slice(0, -3));
}
assert.equal(slugs.length, 9, 'Expected all nine coating products');
const checkedFiles = new Set();
let pages = 0, chats = 0, recommendations = 0;

for (const slug of slugs) {
  const base = '/products/' + slug + '/';
  const single = slug === 'polyurethane-waterproof-coating-factory';
  const metal = slug === 'metal-roof-steel-structure-waterproof-coating';
  const two = slug === 'two-component-polyurethane-waterproof-coating';
  const style = single ? 'thumbs' : metal ? 'mr-thumbs' : 'gallery-thumb';
  const english = parse(await readFile(join(root, base, 'index.html'), 'utf8'));
  const product = text(tags(english, 'h1')[0]).trim().replace(/ Manufacturer$/, '');
  for (const { code } of languages) {
    const path = languagePath(base, code);
    const doc = code === 'en' ? english : parse(await readFile(join(root, path, 'index.html'), 'utf8'));
    function one(nodes, label) {
      assert.equal(nodes.length, 1, path + ' expected one ' + label);
      return nodes[0];
    }
    const byId = id => one(find(doc, n => attr(n, 'id') === id), '#' + id);
    const ids = find(doc, n => attr(n, 'id')).map(n => attr(n, 'id'));
    assert.equal(ids.length, new Set(ids).size, path + ' duplicate IDs');
    const heading = text(one(tags(doc, 'h1'), 'main heading')).trim();
    const links = tags(doc, 'a');
    const { intent, topic } = pageTopic(base, heading, code);
    assert.equal(intent, 'product', path);
    assert(topic && topic.trim() === topic, path + ' missing product topic');
    const message = compose(code, intent, topic);
    assert(message.includes(topic) && !/https?:|undefined|@/.test(message), path + ' invalid message');
    const entries = links.filter(node => href(node).startsWith('https://wa.me/'));
    assert.equal(entries.length, 6, path + ' WhatsApp links');
    for (const link of entries) {
      const url = new URL(href(link));
      assert.equal(url.searchParams.get('text'), message, path + ' incorrect WhatsApp product');
    }
    chats += entries.length;

    const main = byId(single ? 'mainpic' : 'main-product-image');
    const thumbs = find(doc, n => hasClass(n, style)).flatMap(n => tags(n, 'img'));
    assert.equal(thumbs.length, 4, path + ' gallery count');
    assert.equal(new Set(thumbs.map(imageKey)).size, 4, path + ' distinct images');
    assert(source(main) && thumbs.every(source), path + ' missing gallery image');
    assert.equal(imageKey(main), imageKey(thumbs[0]), path + ' main image mismatch');
    if (!single) byId('coating-applications');
    if (single || metal) {
      const app = byId('applications');
      if (single) assert.equal(tags(app, 'img').length, 4, path + ' application examples');
      else assert(tags(app, 'h2').length && text(app).trim(), path + ' metal roof applications');
    } else {
      const app = one(find(doc, n => attr(n, 'aria-labelledby') === 'coating-applications'), 'applications section');
      const image = one(tags(app, 'img'), 'application image');
      assert(source(image) && !thumbs.map(imageKey).includes(imageKey(image)), path + ' repeated application image');
    }

    const inquiry = byId('inquiry');
    const form = one(tags(inquiry, 'form'), 'inquiry form');
    const field = name => one(tags(form, 'input').filter(n => attr(n, 'name') === name), name);
    assert.equal(attr(field('Specific Product'), 'value'), product, path + ' form product');
    if (!single) assert.equal(attr(field('Source Page'), 'value'), path, path + ' form source');
    if (single || metal) {
      assert.equal(attr(field('Product Interest'), 'value'), category, path + ' inquiry category');
      const options = tags(byId(single ? 'kind' : 'mr-kind'), 'option');
      for (const kind of ['quote', 'tds']) {
        const value = single ? (kind === 'quote' ? 'Quote' : 'Technical data') : kind;
        const controls = find(doc, n => attr(n, single ? 'data-ask' : 'data-intent') === value);
        assert(controls.length && (single || controls.some(n => href(n) === '#inquiry')), path + ' missing ' + kind);
        assert(options.some(n => attr(n, single ? 'value' : 'data-kind') === value), path + ' missing option ' + kind);
      }
    } else {
      const contact = languagePath('/contact/', code);
      for (const kind of ['quote', 'tds']) {
        const routes = links.map(href).filter(s => s.startsWith(contact + '?'))
          .map(s => new URL(s, origin).searchParams).filter(q => q.get('intent') === kind);
        assert(routes.length, path + ' missing ' + kind);
        for (const query of routes) {
          assert.equal(query.get('category'), category, path);
          assert.equal(query.get('product'), product, path);
          assert.equal(query.get('source'), path, path);
        }
      }
    }

    const products = new Set(localizedPaths.filter(p => p !== base && /^\/products\/[^/]+\/$/.test(p))
      .map(p => languagePath(p, code)));
    const related = metal || single
      ? tags(byId(metal ? 'faq' : 'related'), 'a').map(href).filter(s => products.has(s))
      : links.filter(n => hasClass(n, 'max-w-[280px]')).map(href);
    const expected = metal ? 2 : 4;
    assert.equal(related.length, expected, path + ' related products');
    assert.equal(new Set(related).size, expected, path + ' unique recommendations');
    assert(related.every(s => products.has(s)), path + ' unrelated route');
    recommendations += related.length;
    if (metal) for (const app of ['industrial-building', 'roof-waterproofing']) {
      const to = languagePath('/applications/' + app + '/', code);
      assert(tags(byId('faq'), 'a').some(n => href(n) === to), path + ' missing ' + app);
    }
    const specs = byId(single ? 'limits' : 'technical-specifications');
    const tables = tags(doc, 'table');
    const count = two ? 0 : slug.startsWith('spray-polyurea-') ? 3 : single ? 2 : 1;
    assert.equal(tables.length, count, path + ' technical tables');
    for (const table of tables) assert(tags(table, 'tr').length > 1, path + ' empty table');
    if (two) {
      const details = tags(specs, 'details').flatMap(n => tags(n, 'dd'));
      assert(details.length && details.every(n => text(n).trim()), path + ' missing component specifications');
    }
    for (const image of tags(doc, 'img')) {
      const src = source(image);
      if (!src.startsWith('/') || src.startsWith('//')) continue;
      const file = join(root, new URL(src, origin).pathname);
      if (checkedFiles.has(file)) continue;
      const info = await stat(file);
      assert(info.isFile() && info.size > 0, path + ' empty asset ' + src);
      checkedFiles.add(file);
    }
    pages++;
  }
}
console.log('PASS', pages, 'coating pages,', chats, 'WhatsApp links,', recommendations,
  'related products,', checkedFiles.size, 'local images, forms, galleries and specifications');
