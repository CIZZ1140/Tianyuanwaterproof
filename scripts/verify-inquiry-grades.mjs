// Run after a local build with Chrome and Playwright available.
// All traffic stays on the local static files. No inquiry or WhatsApp is sent.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve, sep } from 'node:path';
import { stat } from 'node:fs/promises';
import { lookup } from 'mime-types';
import { languagePath, languages } from '../src/i18n/routes.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = 'http://127.0.0.1:41721';
const root = resolve(process.argv[2] ?? '.vercel/output/static');
const cases = [
  ['spray-polyurea-waterproofing-coating', [
    ['pure', 'Pure polyurea', 2], ['hybrid', 'Hybrid polyurea', 3],
  ]],
  ['pvc-waterproofing-membrane-manufacturer', ['H', 'P', 'L', 'G'].map(code => [code, 'Type ' + code, null])],
  ['tpo-waterproofing-membrane-manufacturer', ['H', 'L', 'P'].map(code => [code, 'Type ' + code, null])],
  ['polymer-cement-js-waterproof-coating-factory', [
    ['I', 'Type I', 2], ['II', 'Type II', 3], ['III', 'Type III', 4],
  ]],
  ['polymer-modified-asphalt-waterproof-coating', [
    ['L', 'L Grade', 3], ['H', 'H Grade', 4],
  ]],
];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = { pages: 0, grades: 0, layouts: 0, links: 0, contacts: 0, drafts: 0, rejected: 0, noJS: 0, directory: 0, directoryRejected: 0 };
const errors = [];
async function localContext(javaScriptEnabled) {
  const ctx = await browser.newContext({
    javaScriptEnabled, reducedMotion: 'reduce', serviceWorkers: 'block', viewport: { width: 390, height: 844 },
  });
  await ctx.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin || req.method() !== 'GET') return route.abort();
    const file = resolve(root, '.' + decodeURIComponent(url.pathname), url.pathname.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(root + sep) || !(await stat(file).catch(() => null))?.isFile()) {
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({ path: file, contentType: lookup(file) || 'application/octet-stream' });
  });
  ctx.on('page', page => page.on('pageerror', e => errors.push(e.message)));
  ctx.setDefaultTimeout(6000);
  return ctx;
}

const picker = '[data-grade-picker]';
const field = '[data-inquiry-grade] select';
const message = '#message-text';
async function verifySelection(page, slug, grade, draft, productPage) {
  const [code, english, column] = grade;
  const state = await page.evaluate(({ slug, code, column, field, productPage }) => {
    const select = document.querySelector(field);
    const selected = select.selectedOptions[0];
    const visible = selected?.textContent.trim();
    const form = new FormData(select.form);
    const links = [...document.querySelectorAll('a[data-wa-target]')].filter(a =>
      a.dataset.waTarget.split(':')[3] === slug && !a.closest('dialog'));
    const correct = links.every(a => {
      const text = new URL(a.href).searchParams.get('text');
      return a.dataset.waTarget.endsWith(':selected') && text.split('\n').includes(visible) &&
        !text.includes('private test draft');
    });
    function sheetRows() {
      const groups = [...document.querySelectorAll('[data-sheet-codes] table')];
      const expected = slug.startsWith('tpo-') ? 2 : 1;
      return groups.length === expected && !document.querySelector('[data-spec-table] [aria-current]') &&
        groups.every(table => {
          const marked = table.querySelectorAll('tr[aria-current="true"]');
          const other = table.querySelector('tbody tr:not([aria-current]) th');
          const label = marked[0]?.querySelector('th');
          return marked.length === 1 && marked[0].dataset.gradeRow === code &&
            label.textContent.trim().split(/\s+/).includes(code) &&
            getComputedStyle(label).backgroundColor !== getComputedStyle(other).backgroundColor;
        });
    }
    const table = slug === 'spray-polyurea-waterproofing-coating' ? 'comparison' : 'primary';
    const rows = [...document.querySelectorAll('[data-spec-table=' + table + '] tr')];
    return {
      grade: form.getAll(column === null ? 'Sheet type' : 'Grade'),
      other: form.has(column === null ? 'Grade' : 'Sheet type'), product: form.get('Specific Product'),
      message: form.get('Message'), code: selected?.dataset.code,
      current: !productPage || (column === null ? sheetRows() : rows.length > 1 && rows.every(row =>
        row.cells[column]?.dataset.gradeColumn === code &&
        row.cells[column].getAttribute('aria-current') === 'true' &&
        row.querySelectorAll('[aria-current=true]').length === 1 &&
        rows[0].cells[column].textContent.trim() === visible)),
      wa: links.length > 0 && correct,
      shown: select.nextElementSibling?.textContent.trim() === visible &&
        select.nextElementSibling?.getAttribute('aria-hidden') === 'true',
    };
  }, { slug, code, column, field, productPage });
  assert.deepEqual(state.grade, [english], page.url());
  assert(state.product && !state.other);
  assert.equal(state.code, code);
  assert(state.shown, 'Displayed option differs from inquiry on ' + page.url());
  assert.equal(state.message, draft);
  assert(state.current, 'Wrong grade column or type row on ' + page.url());
  assert(state.wa, 'Wrong localized grade or unexpected draft on ' + page.url());
  if (productPage) {
    const mail = new URL(await page.locator('body > nav a[href^="mailto:"]').getAttribute('href'));
    assert(mail.searchParams.get('subject').endsWith(' - ' + english));
    assert(!mail.href.includes('private') && !mail.searchParams.has('body'));
  }
}
const assertCleared = async page => {
  const problems = await page.evaluate(field => {
    const select = document.querySelector(field);
    return [
      new FormData(select.form).has('Grade'), new FormData(select.form).has('Sheet type'), Boolean(select.value),
      Boolean(document.querySelector('[data-grade-column][aria-current], [data-grade-row][aria-current], a[href*="&grade="]')),
      Boolean(document.querySelector('a[data-wa-target$=":selected"]:not(dialog a)')),
    ];
  }, field);
  assert(!problems.some(Boolean), 'Stale grade on ' + page.url() + ' ' + problems);
};

async function verify(page, plain, lang, slug, grades) {
  const path = languagePath('/products/' + slug + '/', lang);
  const url = origin + path;
  await plain.goto(url);
  assert(!await plain.isVisible(picker));
  assert(!await plain.isVisible(field));
  const marked = '[data-grade-column], [data-grade-row] > th, [data-grade-row] > td';
  const staticValues = await plain.locator(marked).allTextContents();
  assert(staticValues.length > grades.length && staticValues.every(v => v.trim()));
  results.noJS++;

  await page.goto(url);
  await page.waitForSelector(picker);
  const mail = page.locator('body > nav a[href^="mailto:"]');
  const originalMail = await mail.getAttribute('href');
  await assertCleared(page);
  assert.deepEqual(await page.locator(marked).allTextContents(), staticValues);
  const draft = 'private test draft ' + lang;
  await page.fill(message, draft);
  const inputs = page.locator(picker + ' input');
  assert.equal(await inputs.count(), grades.length + 1);
  const docLinks = 'a[href*="/contact/?"][href*="intent="]';
  const initial = await page.locator(docLinks).evaluateAll(links => links.map(a => a.href));
  assert(initial.length >= 4);
  const sample = [];
  const directory = [];
  for (const [j, grade] of grades.entries()) {
    const [code, english] = grade;
    // Native keyboard navigation is checked independently of pointer selection.
    if (j === 0) {
      await inputs.first().focus();
      await page.keyboard.press('ArrowDown');
    } else {
      await page.locator(picker + ' label').nth(j + 1).click();
    }
    assert(await inputs.nth(j + 1).isChecked());
    await verifySelection(page, slug, grade, draft, true);
    results.grades++;
    const address = new URL(await page.locator('a[data-document-row]').getAttribute('href'), origin);
    assert.equal(address.pathname, languagePath('/technical/', lang));
    assert.equal(address.hash, '#request-' + slug);
    assert.deepEqual(address.searchParams.getAll('item'), [slug]);
    assert.deepEqual(address.searchParams.getAll('grade'), [code]);
    const label = (await page.locator(field + ' option:checked').textContent()).trim();
    directory.push({ grade, address: address.href, label });
    const addresses = await page.locator(docLinks).evaluateAll(links => links.map(a => a.href));
    for (const [ix, addr] of addresses.entries()) {
      const target = new URL(addr);
      assert.deepEqual(target.searchParams.getAll('grade'), [code]);
      target.searchParams.delete('grade');
      assert.equal(target.href, initial[ix]);
      results.links++;
    }
    for (const width of [320,390,568,768,1024,1440]) {
      await page.setViewportSize({ width, height: 844 });
      const issues = await page.evaluate(() => {
        const failures = [];
        const selectors = '[data-grade-picker] label,[data-grade-column],[data-grade-row] > :is(th,td),[data-inquiry-grade]';
        for (const n of document.querySelectorAll(selectors)) {
          const r = n.getBoundingClientRect();
          if (r.width > 2 && n.scrollWidth > n.clientWidth + 1) failures.push(n.innerText.slice(0, 60));
          if (n.matches('label') && r.height < 44) failures.push('Short tap target');
        }
        if (document.documentElement.scrollWidth > innerWidth + 1) failures.push('Page width');
        return failures;
      });
      assert.deepEqual(issues, [], path + ' ' + english + ' at ' + width);
      results.layouts++;
    }
    const intents = new Map(addresses.map(a => [new URL(a).searchParams.get('intent'), a]));
    for (const [intent, addr] of intents) sample.push({ grade, addr, intent });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.selectOption(field, grades[0][1]);
  await verifySelection(page, slug, grades[0], draft, true);
  await page.locator('#quick-item [type=checkbox]').uncheck();
  await assertCleared(page);
  assert.equal(await mail.getAttribute('href'), originalMail);
  assert(!await page.isVisible(field));
  await page.locator('#quick-item [type=checkbox]').check();
  await assertCleared(page);
  await page.selectOption(field, grades[1][1]);
  await page.selectOption('#interested-product', {index:0});
  await assertCleared(page);
  assert.equal(await page.inputValue(message), draft);
  await page.locator('#quick-inquiry-form').evaluate(f => f.reset());
  await assertCleared(page);
  assert.equal(await mail.getAttribute('href'), originalMail);
  await page.selectOption(field, grades[0][1]);
  await page.locator(picker + ' label').first().click();
  await assertCleared(page);
  results.pages++;

  // The document directory highlights one row and offers only the selected
  // product's option. Visiting a different fragment must clear that choice.
  for (const { grade, address, label } of directory) {
    await page.goto(address);
    const picked = page.locator('[data-document-option]:visible');
    await picked.first().waitFor();
    assert.equal(await picked.count(), 1);
    assert.equal((await picked.innerText()).trim(), label);
    const link = page.locator(':target a[data-doc-request]');
    assert.equal(await link.getAttribute('data-doc-request'), slug);
    const selected = new URL(await link.getAttribute('href'), origin);
    assert.equal(selected.searchParams.get('source'), languagePath('/technical/', lang));
    assert.equal(selected.searchParams.get('item'), slug);
    assert.deepEqual(selected.searchParams.getAll('grade'), [grade[0]]);
    assert.equal(await page.locator('a[data-doc-request][href*="grade="]').count(), 1);
    await page.evaluate(() => { location.hash = 'documents'; });
    await picked.first().waitFor({ state: 'hidden' });
    assert.equal(await page.locator('a[data-doc-request][href*="grade="]').count(), 0);
    await page.goto(selected.href);
    await page.waitForSelector(field);
    assert.equal(await page.inputValue('#inquiry-intent'), 'Request technical documents');
    assert.equal(await page.inputValue('#source-page'), languagePath('/technical/', lang));
    assert.equal(await page.inputValue('#message'), '');
    await page.fill('#message', draft);
    await verifySelection(page, slug, grade, draft, false);
    assert(await page.isVisible('#technical-request'));
    assert.equal(await page.getAttribute('#message', 'aria-describedby'), 'technical-request');
    await page.selectOption('#productInterest', { index: 0 });
    assert(!await page.isVisible('#technical-request'));
    assert.equal(await page.getAttribute('#message', 'aria-describedby'), null);
    assert.equal(await page.inputValue('#message'), draft);
    await assertCleared(page);
    results.directory++;
  }
  for (const wrong of ['unrelated', 'duplicate', 'invalid', 'wrong-row']) {
    const target = new URL(directory[0].address);
    if (wrong === 'unrelated') target.searchParams.set('item', 'another-product');
    if (wrong === 'duplicate') target.searchParams.append('grade', grades[1][0]);
    if (wrong === 'invalid') target.searchParams.set('grade', 'invalid');
    if (wrong === 'wrong-row') target.hash = '#request-' + cases.find(c => c[0] !== slug)[0];
    await page.goto(target.href);
    assert.equal(await page.locator('[data-document-option]:visible').count(), 0);
    assert.equal(await page.locator('a[data-doc-request][href*="grade="]').count(), 0);
    results.directoryRejected++;
  }

  for (const { grade, addr, intent } of sample) {
    await page.goto(addr);
    await page.waitForSelector(field);
    assert.equal(await page.inputValue('#inquiry-intent'), intent);
    assert(!await page.isVisible('#technical-request'));
    assert.equal(await page.inputValue('#source-page'), path);
    if (intent === 'quote') {
      await page.click('.wa-continue');
      const text = await page.inputValue('dialog.wa-review textarea');
      const local = await page.locator(field + ' option:checked').textContent();
      assert.equal(text.split('\n').filter(line => line === local.trim()).length, 1, 'Grade in standard draft');
      await page.keyboard.press('Escape');
      results.drafts++;
    }
    await page.fill('#message', draft);
    await verifySelection(page, slug, grade, draft, false);
    if (intent === 'quote') {
      await page.click('.wa-continue');
      const text = await page.inputValue('dialog.wa-review textarea');
      const local = await page.locator(field + ' option:checked').textContent();
      assert(text.includes(draft));
      assert.equal(text.split('\n').filter(line => line === local.trim()).length, 1, 'Grade in custom draft');
      await page.keyboard.press('Escape');
      results.drafts++;
    }
    const next = grade === grades[0] ? grades[1] : grades[0];
    await page.selectOption(field, next[1]);
    await verifySelection(page, slug, next, draft, false);
    await page.selectOption(field, '');
    await assertCleared(page);
    await page.selectOption(field, grade[1]);
    await page.selectOption('#productInterest', { index:0 });
    await assertCleared(page);
    assert.equal(await page.inputValue('#message'), draft);
    results.contacts++;
  }
  for (const wrong of ['other', 'duplicate', 'product', 'no-source']) {
    const target = new URL(sample[0].addr);
    if (wrong === 'other') target.searchParams.set('grade', slug.startsWith('polymer-cement') ? 'H' : 'III');
    if (wrong === 'duplicate') target.searchParams.append('grade', grades[1][0]);
    if (wrong === 'product') target.searchParams.set('product', 'another product');
    if (wrong === 'no-source') target.searchParams.delete('source');
    await page.goto(target.href);
    await assertCleared(page);
    results.rejected++;
  }
}

try {
  const withJs = await localContext(true), withoutJs = await localContext(false);
  const jobs = languages.flatMap(({ code }) => cases.map(entry => [code, ...entry]));
  async function worker() {
    const page = await withJs.newPage(), plain = await withoutJs.newPage();
    while (jobs.length) await verify(page, plain, ...jobs.shift());
  }
  await Promise.all([worker(), worker()]);
  assert.deepEqual(errors, []);
  console.log('PASS grade checks', JSON.stringify(results));
} finally {
  await browser.close();
}
