const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = (process.env.TEST_URL || 'http://127.0.0.1:3000/').replace(/\/?$/, '/');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.route('**/*', route => {
      if (new URL(route.request().url()).origin !== new URL(base).origin) {
        errors.push('External resource'); return route.abort();
      }
      return route.continue();
    });
    await page.goto(base);
    assert.deepEqual(await page.locator('.contents a').allTextContents(), ['集合とは何か', '写像とファイバー']);
    await page.getByRole('link', { name: '集合とは何か', exact: true }).click();
    await page.waitForURL(new URL('sets.html', base).href);
    await page.waitForFunction(() => window.SiteMath);
    await page.evaluate(() => SiteMath.ready);
    const math = await page.evaluate(() => ({
      total: [...document.querySelectorAll('[data-tex]')].filter(e=>!e.closest('[data-example]')).length,
      ready: [...document.querySelectorAll('[data-math-state="ready"]')].filter(e=>!e.closest('[data-example]')).length,
      errors: SiteMath.errors,
      merror: document.querySelectorAll('[data-mml-node="merror"]').length,
      svg: [...document.querySelectorAll('.math-label > svg')].filter(e=>!e.closest('[data-example]')).length
    }));
    assert.equal(math.total, 48);
    assert.equal(math.ready, math.total);
    assert.equal(math.svg, 5);
    assert.equal(math.merror, 0);
    assert.deepEqual(math.errors, []);
    assert.equal(await page.locator('main > .lesson-section').count(), 6);
    assert.equal(await page.locator('.model-example').count(), 5);
    for (const href of await page.locator('.lesson-toc a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href')))) {
      assert.equal(await page.locator(href).count(), 1);
    }
    assert.equal(await page.locator('#rearrange-set').count(), 1);
    const members = page.locator('.set-member');
    const identity = await members.evaluateAll(nodes => nodes.map(n => n.dataset.member));
    const before = await members.evaluateAll(nodes => nodes.map(n => n.getAttribute('transform')));
    const button = page.getByRole('button', { name: '図の中の並べ方を変える' });
    await button.click();
    const after = await members.evaluateAll(nodes => nodes.map(n => n.getAttribute('transform')));
    assert.notDeepEqual(after, before);
    assert.deepEqual(await members.evaluateAll(nodes => nodes.map(n => n.dataset.member)), identity);
    await button.focus(); await page.keyboard.press('Space');
    assert.deepEqual(await members.evaluateAll(nodes => nodes.map(n => n.getAttribute('transform'))), before);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await members.first().evaluate(n => getComputedStyle(n).transitionDuration), '0s');
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow ${width}`);
    }
    await page.locator('#modeling').screenshot({ path: '/tmp/sets-model-desktop.png' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#mathematics').screenshot({ path: '/tmp/sets-math-mobile.png' });
    await page.locator('#properties').screenshot({ path: '/tmp/sets-properties-mobile.png' });
    await page.getByRole('link', { name: '次に読む：写像とファイバー →' }).click();
    await page.waitForURL(new URL('fibers.html', base).href);
    await page.waitForFunction(() => window.SiteMath);
    await page.evaluate(() => SiteMath.ready);
    assert.equal(await page.getByRole('button', { name: '行き先 a', exact: true }).isVisible(), true);
    assert.deepEqual(errors, []);
    const noJS = await browser.newPage({ javaScriptEnabled: false });
    await noJS.goto(new URL('sets.html', base).href);
    assert(await noJS.locator('.no-script').isVisible());
    assert.equal(await noJS.locator('#rearrange-set').isVisible(), false);
    console.log(`PASS: sets lesson; six sections, five viewpoints; ${math.total} expressions; five SVG math labels; navigation; preserved elements during rearrangement; keyboard/reduced motion; four widths; no-JS; no external requests or errors.`);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
