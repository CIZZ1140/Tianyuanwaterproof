// Local browser regression for both product inquiry routes. No remote service:
// browser requests are intercepted and only local build assets can be loaded.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { lookup } from 'mime-types';
import { languages, languagePath } from '../src/i18n/routes.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(process.argv[2] ?? '.vercel/output/static');
const origin = 'http://127.0.0.1:41721';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = { forms: 0, held: 0, errors: 0, accepted: 0, nativePosts: 0 };
const exceptions = [];

try {
  const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' });
  context.setDefaultTimeout(7500);
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() !== 'GET') results.nativePosts++;
    if (request.method() !== 'GET' || url.origin !== origin) return route.abort();
    const file = resolve(root, '.' + decodeURIComponent(url.pathname), url.pathname.endsWith('/') ? 'index.html' : '');
    if (!file.startsWith(root + sep) || !(await stat(file).catch(() => null))?.isFile()) {
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({ path: file, contentType: lookup(file) || 'application/octet-stream' });
  });
  const queue = languages.flatMap(({ code }) => [[320, 568], [568, 320], [1440, 900]].map(([width, height]) => ({ code, width, height })));
  async function worker() {
    const page = await context.newPage();
    page.on('pageerror', err => exceptions.push(err.message));
    while (queue.length) {
      const { code, width, height } = queue.shift();
      const path = languagePath('/products/spray-polyurea-waterproofing-coating/', code);
      await page.setViewportSize({ width, height });
      await page.goto(origin + path);
      await page.locator('[data-grade-picker] input[value=hybrid]').check();
      const link = await page.locator('[data-product-hero] a[href*="intent=quote"]').getAttribute('href');
      for (const quick of [true, false]) {
        if (!quick) await page.goto(new URL(link, origin).href);
        const form = page.locator(quick ? '#quick-inquiry-form' : '#contact-form');
        await form.waitFor();
        await form.locator('[data-inquiry-grade] select').waitFor();
        await page.evaluate(() => {
          const state = window.testResult = { posts: [], events: [], signals: [], errors: 0, attempts: 0 };
          window.__track = (event, data) => {
            state.signals.push({ event, data });
            if (event === 'form_submit_success') throw new Error('Simulated analytics failure');
          };
          window.addEventListener('tianyuan:form-attempt', () => state.attempts++);
          window.addEventListener('tianyuan:form-success', e => state.events.push(e.detail));
          window.addEventListener('tianyuan:form-error', () => state.errors++);
          window.fetch = (url, options) => {
            if (options?.method !== 'POST' || !(options.body instanceof FormData)) {
              return Promise.resolve(new Response(null, { status: 404 }));
            }
            state.posts.push(Object.fromEntries(options.body));
            return new Promise((resolve, reject) => {
              window.releaseTest = status => {
                if (!status) return reject(new TypeError('Simulated network outage'));
                const body = status === 422 ? '{"errors":[null,{"message":"Check the form"}]}' : '<not-json>';
                resolve(new Response(body, { status }));
              };
            });
          };
        });
        await form.locator('input[autocomplete=name]').fill('Demo Buyer');
        await form.locator('input[autocomplete=email]').fill('test@example.invalid');
        await form.locator('textarea[name=Message]').fill('Private local draft');
        if (await form.locator('input[name=Country]').count()) await form.locator('input[name=Country]').fill('Test');
        if (!quick) {
          await form.locator('#role').selectOption({ index: 1 });
          await form.locator('#country-selector > button').click();
          await form.locator('.country-item[data-code="+1"]').first().click();
          await form.locator('#phone').fill('2025550114');
        }
        const button = form.locator('button[type=submit]');
        const progress = form.locator('[data-progress]');
        for (const [idx, status] of [0, 422, 503, 200].entries()) {
          // The browser may deliver two submit events even when the button is disabled.
          await button.click();
          await progress.waitFor({ state: 'visible' });
          assert(await button.isDisabled());
          assert.equal(await form.getAttribute('aria-busy'), 'true');
          await form.evaluate(f => f.requestSubmit());
          const posts = await page.evaluate(() => window.testResult.posts);
          assert.equal(posts.length, idx + 1);
          const packet = posts.at(-1);
          assert.equal(packet.Grade, 'Hybrid polyurea');
          assert.equal(packet.Language, code);
          assert.equal(packet['Source Page'], path);
          assert.equal(packet.Message, 'Private local draft');
          assert.match(packet['Inquiry Reference'], /^TY-[0-9a-f-]+$/);
          results.held++;
          await page.evaluate(status => window.releaseTest(status), status);
          const reply = page.locator('[data-inquiry-result]');
          await reply.waitFor({ state: 'visible' });
          assert.equal(await reply.getAttribute('role'), status === 200 ? 'status' : 'alert');
          assert.equal(await progress.isVisible(), false);
          assert.equal(await form.getAttribute('aria-busy'), 'false');
          const display = await reply.evaluate(node => {
            const r = node.getBoundingClientRect();
            const visible = [r.left + 16, r.right - 16].every(x =>
              [r.top + 6, r.bottom - 6].every(y => node.contains(document.elementFromPoint(x, y))));
            for (let el = node.parentElement; el && el !== document.body; el = el.parentElement) {
              if (el.scrollLeft || el.scrollTop) throw new Error('A parent scrolled while showing the result');
            }
            return { visible, focus: node === document.activeElement, overflow: node.scrollWidth > node.clientWidth + 1 };
          });
          assert.deepEqual(display, { visible: true, focus: true, overflow: false }, [code, width, quick, status].join(' '));
          if (status !== 200) {
            assert(await button.isEnabled());
            assert.equal(await form.locator('textarea[name=Message]').inputValue(), 'Private local draft');
            if (!status) assert.equal(await reply.innerText(), (await form.locator('[data-unconfirmed]').textContent()).trim());
            results.errors++;
          } else {
            assert(await form.isHidden());
            if (quick) {
              await page.locator('#technical-specifications').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
              await page.locator('body > nav [data-floating-quote]').click();
              assert(await reply.evaluate(el => {
                const r = el.getBoundingClientRect();
                return document.activeElement === el && r.top > 0 && r.bottom <= innerHeight &&
                  el.contains(document.elementFromPoint(r.x + r.width / 2, r.top + 6));
              }), 'The contact shortcut should return to the existing receipt');
            }
            results.accepted++;
          }
        }
        const report = await page.evaluate(() => window.testResult);
        assert.equal(report.errors, 3);
        assert.equal(report.attempts, 4);
        assert.equal(report.events.length, 1);
        assert.equal('TY-' + report.events[0].reference, report.posts.at(-1)['Inquiry Reference']);
        const tracked = report.signals.filter(s => /^form_submit_/.test(s.event));
        assert.deepEqual(tracked.map(s => s.event), ['form_submit_error', 'form_submit_error', 'form_submit_error', 'form_submit_success']);
        assert(!/Private local draft|test@example|2025550114|Demo Buyer/.test(JSON.stringify(tracked)));
        results.forms++;
      }
    }
  }
  await Promise.all([worker(), worker()]);
  assert.deepEqual(exceptions, []);
  assert.equal(results.nativePosts, 0);
  console.log('PASS simulated inquiry feedback', JSON.stringify(results));
} finally {
  await browser.close();
}
