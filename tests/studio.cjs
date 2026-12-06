const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => (window.showSaveFilePicker = undefined));
    await page.goto("http://127.0.0.1:3000/studio/");
    await page.waitForSelector('[data-math-state="ready"]');
    const p = page.locator(".content").nth(1);
    await p.focus();
    await p.fill(String.raw`集合 \(B\) を考える。`);
    await page.locator("#mode").click();
    await page.waitForSelector("body.view");
    await page.waitForFunction(
      () =>
        document.querySelector('[data-tex="B"]')?.dataset.mathState === "ready",
    );
    await page.locator("#mode").click();
    await page.locator("#kind").selectOption("reservation");
    await page.locator("#add").click();
    await page.waitForSelector(".placeholder");
    await page
      .getByLabel("制作指示（閲覧には非表示）")
      .fill("公開しない制作指示");
    await page.locator("#status").click();
    const download = page.waitForEvent("download");
    await page.locator("#save").click();
    const file = await download;
    const path = await file.path();
    const doc = JSON.parse(require("fs").readFileSync(path, "utf8"));
    assert.equal(doc.blocks.length, 3);
    assert.equal(doc.blocks[2].instructions, "公開しない制作指示");
    page.on("dialog", (d) => d.accept());
    await page.reload();
    await page.waitForSelector(".content");
    await page.locator("#file").setInputFiles(path);
    await page.waitForSelector(".placeholder");
    await page.locator("#mode").click();
    assert.equal(
      await page.getByText("公開しない制作指示", { exact: true }).isVisible(),
      false,
    );
    await page.setViewportSize({ width: 390, height: 800 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(await page.evaluate(() => SiteMath.errors), []);
    assert.deepEqual(errors, []);
    console.log("PASS studio edit/math/view/reservation/file roundtrip/mobile");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
