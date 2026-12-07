import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.DEMO_ORIGIN || "http://127.0.0.1:3016/math_platform/";
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {},
);
try {
  const page = await browser.newPage();
  const failures = [];
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("request", (request) => {
    if (
      !request.url().startsWith(base) ||
      request.url().includes("/api/") ||
      request.method() !== "GET"
    )
      failures.push(request.url());
  });
  await page.goto(base + "studio-review/");
  const paragraph = page.locator('[data-block-id="intro"] .textual');
  await page.waitForFunction(
    () => document.querySelectorAll("#document [data-ready=true]").length === 2,
  );
  await page.locator("#manuscripts-toggle").click();
  assert.ok(await page.locator(".review-banner").isVisible());
  assert.equal(await page.locator("#open").isVisible(), false);
  await page.locator('[data-close-panel="manuscripts"]').click();
  await paragraph.fill("タブ内だけの検証");
  await page.keyboard.press("Control+s");
  await page.waitForFunction(
    () => document.querySelector("#status").dataset.state === "保存済み",
  );
  await page.reload();
  await paragraph.waitFor();
  assert.doesNotMatch(await paragraph.innerText(), /タブ内だけの検証/);
  assert.deepEqual(await page.evaluate(() => SiteMath.errors), []);
  assert.deepEqual(failures, []);
  for (const relative of [
    "studio/",
    "studio-review/server.py",
    "studio-review/drafts/review-sample.json",
    "api/drafts",
  ]) {
    assert.equal(
      (await page.request.get(base + relative)).status(),
      404,
      relative,
    );
  }
  console.log(
    "PASS static demo with common UI, non-persistent edits, no save API or production drafts",
  );
} finally {
  await browser.close();
}
