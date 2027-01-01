// Optional local browser check. After an Astro build, run with Playwright
// available to Node and Chrome installed: node scripts/verify-product-spec-layout.mjs
// Also check gallery selection and both quotation forms. Only static GETs are
// served. External requests and all form submissions are blocked.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { lookup } from 'mime-types';
import { languagePath, languages, productSlugs } from '../src/i18n/routes.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(process.argv[2] ?? '.vercel/output/static');
const origin = 'http://127.0.0.1:41721';
const widths = [320, 360, 390, 430, 640, 768, 1024, 1280];
const routes = [];
for (const slug of productSlugs) {
  const path = '/products/' + slug + '/';
  const source = await readFile(resolve(root, '.' + path, 'index.html'), 'utf8');
  if (source.includes('data-product-hero')) {
    for (const { code } of languages) routes.push(languagePath(path, code));
  }
}
assert(routes.length, 'No product summaries found in the local build');

// Measure rendered text, including in right-to-left pages. Check text ranges
// independently from the markup used to keep each quantity together.
function measure() {
  const lists = [...document.querySelectorAll('dl[data-product-specs]')];
  const errors = [];
  // Long names wrap visually, but only the native dropdown supplies the value.
  const quick = document.querySelector('#quick-inquiry-form');
  const category = quick.querySelector('#interested-product');
  const shown = quick.querySelector('[data-category-name]');
  const flags = [...quick.querySelectorAll('[data-required]')].map(x => x.closest('label').htmlFor);
  const required = [...quick.querySelectorAll(':required')].map(x => x.id);
  if (flags.join() !== 'full-name,email-address,quick-country,message-text' || flags.join() !== required.join()) errors.push('Wrong required fields');
  if (!shown || shown.hidden || shown.getAttribute('aria-hidden') !== 'true' ||
      shown.textContent !== category.selectedOptions[0].textContent.trim() ||
      new FormData(quick).get('Product') !== category.value) {
    errors.push('Product category does not match the dropdown');
  } else {
    const a = shown.getBoundingClientRect();
    const b = category.getBoundingClientRect();
    const rtl = getComputedStyle(shown).direction === 'rtl';
    const range = document.createRange();
    range.selectNodeContents(shown);
    if (b.height < 44 || Math.abs(b.height - a.height) > 1 || Math.abs(b.width - a.width) > 1 ||
        [...range.getClientRects()].some(r => rtl ? r.left < a.left + 32 : r.right > a.right - 32)) {
      errors.push('Category text or arrow outside the dropdown');
    }
  }
  if (lists.length !== 2) errors.push('Expected summary and full list');
  if (document.documentElement.scrollWidth > innerWidth + 1) errors.push('Page wider than viewport');
  const unit = /(?:[≥≤<>±−-]\s*)?\d+(?:[.,]\d+)?(?:\s*[±–-]\s*\d+(?:[.,]\d+)?)?\s*(?:°C|MPa|kPa|kN(?:\/m)?|N(?:\/[cm]m)?|mm|cm|k?g\/m[²³]|kg|m[²³]?|%|min|h|s|g)(?![a-zA-Z])/gu;
  let count = 0;
  const prose = [...document.querySelectorAll(
    '[data-product-hero] :is(p,h3), [data-product-sections] :is(p,h3), [data-faq-question], [data-sheet-mass] :is(dt,dd)',
  )].filter(n => !n.closest('table') && !n.querySelector('a,strong,em,br,svg,code'));
  const fields = lists.flatMap(list => [...list.querySelectorAll('dt,dd')]);
  for (const item of [...fields, ...prose]) {
    if (item.scrollWidth > item.clientWidth + 1) errors.push('Overflow in ' + item.textContent.trim());
    const iter = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
    for (let node = iter.nextNode(); node; node = iter.nextNode()) {
      for (const match of node.nodeValue.matchAll(unit)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        const boxes = [...range.getClientRects()].filter(box => box.width > 1);
        if (!boxes.length) continue;
        count++;
        if (boxes.some(box => Math.abs(box.top - boxes[0].top) > 5)) {
          errors.push('Split quantity ' + match[0]);
        }
      }
    }
  }
  return { count, errors };
}

async function checkWalkway(page) {
  const size = page.locator('#roll-size');
  const cuts = page.locator('#roll-cuts');
  const sample = page.locator('[data-roll-example]');
  const table = page.locator('[data-roll-plan]');
  const rows = table.locator('tbody tr');
  const format = new Intl.NumberFormat(await page.locator('html').getAttribute('lang'));
  const display = (a, b, c) => [a, b, c].map(n => format.format(n));
  const totals = () => page.locator('[data-roll-value]').allTextContents();
  await size.fill('10');
  const pieces = '6\n4\n4\n2\n2\n2';
  await cuts.fill(pieces);
  assert.deepEqual(await totals(), display(20, 2, 2));
  await sample.press('Enter');
  assert.deepEqual(await totals(), display(33, 2, 3));
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(await rows.nth(i).locator('th, td').allTextContents(), display(i + 1, 11, 9));
  }
  await sample.press('Space');
  assert.equal(await size.inputValue(), '10');
  assert.equal(await cuts.inputValue(), pieces);
  assert.deepEqual(await totals(), display(20, 2, 2));
  await cuts.fill('10.01');
  assert(await table.isHidden() && await page.locator('#roll-long-error').isVisible());
  assert.equal(await rows.count(), 0);
  await page.locator('[data-roll-clear]').click();
  assert.equal(await cuts.inputValue(), '');
  await sample.click();
  assert.deepEqual(await totals(), display(33, 2, 3));
}

async function checkQuestions(page) {
  const summaries = page.locator('#product-faq summary');
  const count = await summaries.count();
  if (!count) return 0;
  const last = summaries.last();
  await last.focus();
  await page.keyboard.press('Enter');
  assert(await last.evaluate(n => n.closest('details').open), 'FAQ cannot be opened with Enter');
  await page.keyboard.press('Tab');
  assert(await page.evaluate(() => document.activeElement?.hasAttribute('data-faq-contact')), 'FAQ contact tab order');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'quick-inquiry-form');
  await page.keyboard.press('Tab');
  assert(await page.evaluate(() => document.activeElement?.id === 'full-name'), 'FAQ must lead to the first form field');
  await page.evaluate(() => {
    document.activeElement?.blur();
    for (const item of document.querySelectorAll('#product-faq details')) item.open = true;
  });
  return count;
}

async function checkGallery(page, requests) {
  const thumbs = page.locator('.gallery-thumb');
  const count = await thumbs.count();
  if (!count) return 0;
  const main = page.locator('#main-product-image');
  const height = await main.evaluate(async img => {
    await img.decode();
    return img.getBoundingClientRect().height;
  });
  const sources = await thumbs.evaluateAll(buttons => buttons.flatMap(({ dataset }) => [
    dataset.display,
    ...(dataset.srcset || '').split(',').map(item => item.trim().split(' ')[0]),
  ]).filter(Boolean).map(url => new URL(url, location.href).href));
  for (let index = 1; index <= count; index++) {
    const thumb = thumbs.nth(index % count);
    await thumb.focus();
    requests.length = 0;
    await page.keyboard.press('Enter');
    const state = await thumb.evaluate(async button => {
      const img = document.getElementById('main-product-image');
      await img.decode();
      const attrs = ['srcset', 'sizes', 'width', 'height'];
      return {
        height: img.getBoundingClientRect().height,
        pressed: button.getAttribute('aria-pressed') === 'true' &&
          document.querySelectorAll('.gallery-thumb[aria-pressed="true"]').length === 1,
        label: !!img.alt && img.alt === button.getAttribute('aria-label') && img.alt === button.querySelector('img').alt,
        selected: img.getAttribute('src') === button.dataset.display && img.dataset.fallback === button.dataset.full &&
          attrs.every(key => img.getAttribute(key) === button.getAttribute('data-' + key)),
      };
    });
    assert.deepEqual(state, { height, pressed: true, label: true, selected: true });
    // A cached image may not require a new request. Ignore unrelated lazy images.
    assert(requests.filter(url => sources.includes(url)).length <= 1, 'Extra gallery image request on ' + page.url());
  }
  return count;
}

// Enter from the preceding control by keyboard. Check both ends of the hint
// and field against the fixed header and contact bar in a short viewport.
async function checkPrompt(page, quick, expected) {
  const field = quick ? '#message-text' : '#message';
  const previous = quick ? '#quick-item [type="checkbox"]' : '#sizeQuantity';
  await page.locator(previous).evaluate(el => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    el.focus({ preventScroll: true });
  });
  await page.keyboard.press('Tab');
  // A grade-aware page adds one optional control after the product checkbox.
  if (quick && await page.locator("[data-grade-picker]").count()) {
    const select = page.locator("[data-inquiry-grade] select");
    const focused = await select.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el === document.activeElement && [rect.top + 3, rect.bottom - 3].every(y =>
        document.elementFromPoint(rect.left + rect.width / 2, y) === el);
    });
    assert(focused, 'Missing or covered product grade on ' + page.url());
    await page.keyboard.press('Tab');
  }
  const hint = await page.locator(field).evaluate(el => {
    const prompt = document.getElementById(el.getAttribute('aria-describedby'));
    const visible = node => {
      const rect = node.getBoundingClientRect();
      return [rect.top + 4, rect.bottom - 4].every(y =>
        document.elementFromPoint(rect.left + rect.width / 2, y) === node);
    };
    if (el !== document.activeElement || !prompt || !visible(prompt) || !visible(el)) return null;
    return prompt.textContent.trim();
  });
  assert.equal(hint, expected, 'Missing or covered quote guidance on ' + page.url());
  const input = page.locator(field);
  assert.equal(await input.inputValue(), '');
  await input.fill('Local draft');
  if (quick) await page.locator(previous).uncheck();
  else await page.locator('#productInterest').selectOption({ index: 0 });
  assert.equal(await input.inputValue(), 'Local draft');
  assert.equal(await input.getAttribute('aria-describedby'), null);
  assert(await page.locator(quick ? '#quick-quote-prompt' : '#quote-prompt').isHidden());
}

// Follow in-page links in a real browser. Both the banner and the sticky
// section list can obscure older targets inside a comparison or a table.
async function checkDestinations() {
  const nav = document.querySelector('[data-product-nav]');
  const header = document.querySelector('header');
  if (!nav?.hasAttribute('data-ready')) throw Error('Product navigation did not start');
  const anchors = [...nav.querySelectorAll('a'), ...document.querySelectorAll('a[data-spec-comparison]')];
  const pause = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  for (const a of anchors) {
    a.click();
    await pause();
    const target = document.getElementById(a.hash.slice(1));
    const heading = target.querySelector('h2') || target;
    const box = heading.getBoundingClientRect();
    const limit = Math.max(header.getBoundingClientRect().bottom, nav.getBoundingClientRect().bottom);
    const hit = document.elementFromPoint(box.x + box.width / 2, box.top + 5);
    if (location.hash !== a.hash || box.top < limit - 1 || !heading.contains(hit)) {
      throw Error('Hidden heading at ' + location.pathname + a.hash);
    }
    if (nav.contains(a) && a.getAttribute('aria-current') !== 'location') {
      throw Error('Wrong active link at ' + location.pathname + a.hash);
    }
  }
  return anchors.length;
}

// Changing a request must retain the buyer's draft, submit only the matching
// fields and keep private entries out of external chat URLs.
async function checkInquiryTypes() {
  const form = document.getElementById('quick-inquiry-form');
  const menu = form.querySelector('#quick-intent');
  const groups = [...form.querySelectorAll('fieldset[data-purpose]')];
  const message = form.querySelector('#message-text');
  const token = 'local-draft-no-export';
  const types = ['quote', 'sample', 'tds', 'oem', 'advice'];
  if (groups.length !== types.length) throw Error('Missing inquiry details');
  const fields = groups.flatMap(group => [...group.querySelectorAll('input')]);
  for (const field of [...fields, message]) field.value = token;
  for (const type of types) {
    menu.value = type;
    menu.dispatchEvent(new Event('change', { bubbles: true }));
    const selected = groups.filter(group => !group.hidden && !group.disabled);
    if (selected.length !== 1 || selected[0].dataset.purpose !== type) throw Error('Wrong inquiry details');
    const data = new FormData(form);
    if (data.get('Inquiry Intent') !== type || data.get('Source Page') !== location.pathname ||
        data.get('Language') !== document.documentElement.lang || data.get('Message') !== token) {
      throw Error('Inquiry context changed on ' + location.pathname);
    }
    if (fields.some(field => field.value !== token ||
        (selected[0].contains(field) ? data.get(field.name) !== token : data.has(field.name)))) {
      throw Error('Stale purpose or missing field on ' + location.pathname);
    }
    if ([...document.querySelectorAll('a[href^="https://wa.me/"],a[href^="mailto:"]')].some(a => a.href.includes(token))) {
      throw Error('Private text copied into an outgoing link');
    }
  }
  form.reset();
  await new Promise(resolve => queueMicrotask(resolve));
  if (message.value || menu.value !== 'quote' || groups[0].disabled) throw Error('Wrong reset state');
  return types.length;
}

// Scroll into a long table, then past it. The original column headings should
// follow the product navigation only while the table is still on screen.
async function checkLongTables() {
  let count = 0;
  const nav = document.querySelector('[data-product-nav]');
  for (const table of document.querySelectorAll('[data-long-matrix] table[data-spec-table]')) {
    if (getComputedStyle(table).display !== 'table') continue;
    window.scrollTo({ top: scrollY + table.getBoundingClientRect().top + 90, behavior: 'instant' });
    await new Promise(resolve => requestAnimationFrame(resolve));
    const boundary = nav.getBoundingClientRect().bottom;
    const heading = table.tHead.getBoundingClientRect();
    const readable = Array.from(table.tHead.rows[0].cells).every(cell => {
      const box = cell.getBoundingClientRect();
      return cell.contains(document.elementFromPoint(box.x + box.width / 2, heading.top + heading.height / 2));
    });
    if (Math.abs(heading.top - boundary) > 1 || !readable) throw Error('Column names obscured on ' + location.pathname);
    window.scrollTo({ top: scrollY + table.getBoundingClientRect().bottom - boundary + 8, behavior: 'instant' });
    if (table.tHead.getBoundingClientRect().bottom > boundary + 1) throw Error('Sticky header left its table on ' + location.pathname);
    count++;
  }
  return count;
}

// A short screen may initially end above the hero actions. The mobile dock
// must not appear until these buttons have passed the banner.
async function checkProductActions(page, mobile) {
  const dock = page.locator('body > nav[data-reader-actions]');
  const up = dock.locator('[data-product-top]');
  const form = page.locator('#quick-inquiry-form');
  const draft = await form.locator('textarea').inputValue();
  await page.locator('#main-content').focus();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForSelector('body > nav[data-before-actions]', { state: 'attached' });
  assert(await up.isHidden());
  if (mobile) assert(await dock.isHidden());
  const specs = page.locator('#technical-specifications');
  const read = () => specs.evaluate(n => n.scrollIntoView({ behavior: 'instant' }));
  await read();
  await dock.waitFor({ state: 'visible' });
  if (mobile) {
    assert(await up.isHidden());
    await dock.locator('[data-floating-quote]').click();
    const correct = await form.evaluate(el => {
      const field = el.querySelector('input[autocomplete=name]');
      const r = field.getBoundingClientRect();
      return location.hash === '#' + el.id && document.activeElement === el &&
        [r.top + 3, r.bottom - 3].every(y => document.elementFromPoint(r.left + r.width / 2, y) === field);
    });
    assert(correct, 'Quote link does not expose the first input on ' + page.url());
    assert.equal(await form.locator('textarea').inputValue(), draft);
    await dock.waitFor({ state: 'hidden' });
    await read();
    await dock.waitFor({ state: 'visible' });
  } else {
    await up.press('Enter');
    await page.waitForFunction(() => window.scrollY === 0 && document.activeElement.id === 'main-content');
    assert(!new URL(page.url()).hash);
  }
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
    const file = resolve(root, '.' + decodeURIComponent(url.pathname), url.pathname.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(root + sep) || !(await stat(file).catch(() => null))?.isFile()) {
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({ path: file, contentType: lookup(file) || 'application/octet-stream' });
  });
  const pending = [...routes];
  const errors = [];
  let measurements = 0;
  let switches = 0;
  let landings = 0;
  let questions = 0;
  let longTables = 0;
  let purposes = 0;
  async function verifyPages() {
    const page = await context.newPage();
    const requests = [];
    page.on('request', req => {
      if (req.resourceType() === 'image') requests.push(req.url());
    });
    while (pending.length) {
      const route = pending.shift();
      requests.length = 0;
      await page.setViewportSize({ width: 568, height: 320 });
      const response = await page.goto(origin + route);
      assert(response?.ok(), 'Cannot load ' + route);
      await page.evaluate(() => document.fonts.ready);
      const prompt = (await page.locator('[data-quote-prompt]').textContent()).trim();
      const quote = await page.locator('[data-product-hero] a[href*="intent=quote"]').getAttribute('href');
      assert(prompt && quote && new URL(quote, origin).origin === origin, 'Missing quote path on ' + route);
      const changed = await checkGallery(page, requests);
      switches += changed;
      const choices = await page.evaluate(checkInquiryTypes);
      purposes += choices;
      if (route.endsWith('/tpo-walkway-pad-manufacturer/')) await checkWalkway(page);
      await checkPrompt(page, true, prompt);
      const openedQuestions = await checkQuestions(page);
      questions += openedQuestions;
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        const sample = await page.evaluate(measure);
        if (width === 390 || width === 1280) {
          const jumps = await page.evaluate(checkDestinations);
          landings += jumps;
          if (width === 1280) {
            const tables = await page.evaluate(checkLongTables);
            longTables += tables;
          }
          await checkProductActions(page, width === 390);
        }
        measurements += sample.count;
        for (const error of sample.errors) errors.push({ route, width, error });
      }
      await page.setViewportSize({ width: 568, height: 320 });
      const contact = await page.goto(new URL(quote, origin).href);
      assert(contact?.ok(), 'Cannot load quotation form from ' + route);
      await page.evaluate(() => document.fonts.ready);
      await checkPrompt(page, false, prompt);
    }
  }
  await Promise.all(Array.from({ length: 3 }, verifyPages));
  assert(measurements > 0, 'No product quantities measured');
  assert(questions > 0, 'No product questions measured');
  assert(longTables > 0, 'No long tables checked');
  console.log('PASS:', longTables, 'technical table headers pinned and released');
  console.log('PASS:', purposes, 'inquiry choices and draft checks');
  console.log('PASS:', questions, 'expanded questions and answers, tested form tab order');
  assert.deepEqual(errors, []);
  console.log('PASS:', routes.length, 'product pages,', widths.length, 'widths,', measurements, 'quantities');
  console.log('PASS:', landings, 'section and comparison destinations');
  console.log('PASS:', routes.length, 'mobile quote round trips and desktop return shortcuts');
  console.log('PASS:', switches, 'gallery selections and', routes.length * 2, 'keyboard quotation checks');
} finally {
  await browser.close();
}
