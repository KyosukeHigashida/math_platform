const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = (process.env.TEST_URL || 'http://127.0.0.1:3000/').replace(/\/?$/, '/');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin !== new URL(base).origin) {
        failures.push(`External request: ${route.request().url()}`);
        return route.abort();
      }
      return route.continue();
    });
    page.on('response', response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
    await page.goto(base);
    await page.waitForFunction(() => window.SiteMath);
    await page.evaluate(() => SiteMath.ready);
    assert.equal(await page.locator('.contents li').count(), 2);
    assert.equal(await page.locator('main svg').count(), 0);
    await page.getByRole('link', { name: '写像とファイバー', exact: true }).click();
    await page.waitForURL(new URL('fibers.html', base).href);
    await page.waitForFunction(() => window.SiteMath);
    await page.evaluate(() => SiteMath.ready);
    async function healthy() {
      const result = await page.evaluate(() => ({
        version: MathJax.version,
        total: document.querySelectorAll('[data-tex]').length,
        ready: document.querySelectorAll('[data-math-state="ready"]').length,
        errors: SiteMath.errors,
        merror: document.querySelectorAll('[data-mml-node="merror"]').length,
        diagramLabels: document.querySelectorAll('#mapping .math-label > svg').length,
        hiddenMath: getComputedStyle(document.querySelector('mjx-assistive-mml')).position
      }));
      assert.equal(result.version, '3.2.2');
      assert.equal(result.total, 33);
      assert.equal(result.ready, result.total);
      assert.equal(result.diagramLabels, 13);
      assert.equal(result.merror, 0);
      assert.equal(result.hiddenMath, 'absolute');
      assert.deepEqual(result.errors, []);
    }
    await healthy();
    for (const [target, points] of Object.entries({ a: [1,3,5], b: [2,4], c: [6], d: [] })) {
      await page.getByRole('button', { name: `行き先 ${target}`, exact: true }).click();
      const expected = `f^{-1}(\\{${target}\\}) = ${points.length ? `\\{${points.join(',')}\\}` : '\\varnothing'}`;
      await page.waitForFunction(tex => document.querySelector('#fiber-formula').dataset.renderedTex === tex, expected);
      await page.waitForFunction(t => document.querySelector('#fiber-description [data-tex]')?.dataset.renderedTex === t, target);
      assert.equal(await page.locator('.source-point.active').count(), points.length);
      assert.equal(await page.locator('.connections .active').count(), points.length);
      assert.equal(await page.locator('[aria-pressed="true"]').count(), 1);
      await healthy();
    }
    await page.evaluate(() => {
      for (const t of ['a','c','b','d','a','c']) document.querySelector(`[data-choice="${t}"]`).click();
    });
    await page.waitForFunction(() => document.querySelector('#fiber-description [data-tex]')?.dataset.renderedTex === 'c');
    assert.equal(await page.locator('.source-point.active').count(), 1);
    await page.getByRole('button', { name: '行き先 a', exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('#fiber-description [data-tex]')?.dataset.renderedTex === 'b');
    await healthy();
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow at ${width}`);
    }
    await page.screenshot({ path: '/tmp/mathjax-content.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: '/tmp/mathjax-mobile.png', fullPage: true });
    await page.locator('.bottom-back').click();
    await page.waitForURL(new URL('index.html', base).href);
    assert.equal(new URL(page.url()).pathname, new URL('index.html', base).pathname);
    await page.waitForFunction(() => window.SiteMath);
    await page.evaluate(() => SiteMath.ready);
    await page.screenshot({ path: '/tmp/mathjax-contents.png', fullPage: true });
    assert.deepEqual(failures, []);

    // Isolated intentional failures: these must be detected, not silently rendered.
    const negative = await browser.newPage();
    await negative.goto(new URL('fibers.html', base).href);
    await negative.evaluate(() => SiteMath.ready);
    for (const tex of ['\\notARealMathCommand', 'x^{']) {
      const outcome = await negative.evaluate(async tex => {
        const el = document.createElement('span'); document.body.append(el);
        let rejected = false;
        try { await SiteMath.setTex(el, tex); } catch { rejected = true; }
        return { rejected, state: el.dataset.mathState, count: SiteMath.errors.length };
      }, tex);
      assert(outcome.rejected);
      assert.equal(outcome.state, 'error');
    }
    assert(await negative.locator('#math-error').isVisible());
    assert.equal(await negative.evaluate(() => SiteMath.errors.length), 2);
    await negative.evaluate(async () => {
      const el = document.createElement('span'); document.body.append(el);
      await SiteMath.setTex(el, 'z^2');
      if (el.dataset.mathState !== 'ready') throw Error('queue did not recover');
    });
    const blocked = await browser.newPage();
    await blocked.route('**/tex-svg.js', route => route.abort());
    await blocked.goto(new URL('fibers.html', base).href);
    await blocked.locator('#math-error').waitFor();
    assert.equal(await blocked.locator('#controls').isVisible(), false);
    assert.equal(await blocked.evaluate(() => SiteMath.errors.length), 1);
    const noJS = await browser.newPage({ javaScriptEnabled: false });
    await noJS.goto(new URL('fibers.html', base).href);
    assert(await noJS.locator('.no-script').isVisible());
    assert.equal(await noJS.locator('#controls').isVisible(), false);
    console.log('PASS: contents navigation; 33 math expressions (13 SVG labels); all fibers; rapid/keyboard updates; 4 viewport widths; no external requests/errors; invalid LaTeX and load-failure detection; no-JS notice.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
