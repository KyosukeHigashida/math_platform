import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, firefox } from "playwright";

const base = process.env.REVIEW_ORIGIN || "http://127.0.0.1:3002";
const out = path.resolve(process.env.REVIEW_OUTPUT || "_studio-review");
const fixture = JSON.parse(await readFile(new URL("../../content-packages/authoring-studio/independent-review/fixture.json", import.meta.url)));
const profiles = { desktop: [1440, 1000], compact: [1024, 850], tablet: [768, 1024], mobile: [390, 844] };
const fixedTime = "2026-01-01T12:00:00Z";
const report = {
  sha: process.env.REVIEW_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  run: process.env.GITHUB_RUN_ID ? `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null,
  site: "https://kyosukehigashida.github.io/math_platform/studio-review/",
  environment: { platform: process.env.REVIEW_PLATFORM || "local", profiles, deviceScaleFactor: 1, locale: "ja-JP", timezone: "UTC", reducedMotion: "reduce", fixedTime, browsers: {}, fonts: {} },
  cases: [],
};

for (const family of ["sans-serif:lang=ja", "serif:lang=ja", "monospace:lang=ja", "sans-serif:lang=en"]) {
  const file = execFileSync("fc-match", ["-f", "%{file}", family], { encoding: "utf8" });
  report.environment.fonts[family] = { file: path.basename(file), sha256: createHash("sha256").update(await readFile(file)).digest("hex") };
}
await mkdir(path.join(out, "screenshots"), { recursive: true });

async function measure(page, state) {
  return page.evaluate((state) => {
    const rect = (el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y: y + scrollY, width, height };
    };
    const overlap = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
      Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
    const article = document.querySelector("#document");
    const blocks = [...article.querySelectorAll(":scope > .block")].map((el) => ({ id: el.dataset.blockId, ...rect(el) }));
    const figures = [...article.querySelectorAll("[data-ready=true]")].map((el) => ({
      id: el.closest("[data-block-id]").dataset.blockId,
      ...rect(el),
      overflowX: Math.max(0, el.scrollWidth - el.clientWidth),
      clippedSVGs: [...el.querySelectorAll("svg[viewBox]")].filter((svg) => {
        const outer = svg.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return outer.width > 0 && (outer.left < box.left - 2 || outer.right > box.right + 2 || outer.bottom > box.bottom + 2);
      }).length,
    }));
    const controls = [...document.querySelectorAll("header button, #tools button, #tools select")].filter((el) => el.getClientRects().length).map(rect);
    const header = rect(document.querySelector("header"));
    const toolbar = rect(document.querySelector("#tools"));
    const computed = getComputedStyle(document.querySelector("#tools"));
    const pairs = (items) => items.flatMap((a, i) => items.slice(i + 1).map((b) => overlap(a, b)));
    const dialog = document.querySelector("dialog[open]");
    const dialogBox = dialog?.getBoundingClientRect();
    return {
      state, viewportWidth: innerWidth, viewportHeight: innerHeight, overflowX: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      article: rect(article), blocks, figures, header, toolbar,
      toolbarOverlap: overlap(header, toolbar),
      toolbarTop: computed.top, toolbarPosition: computed.position,
      maxBlockOverlap: Math.max(0, ...pairs(blocks)),
      maxControlOverlap: Math.max(0, ...pairs(controls)),
      dialogFits: !dialogBox || (dialogBox.x >= -1 && dialogBox.right <= innerWidth + 1 && dialogBox.y >= -1 && dialogBox.bottom <= innerHeight + 1),
    };
  }, state);
}

async function runCase(browser, engine, profile, [width, height]) {
  const result = { engine, profile, operations: [], errors: [], screenshots: [], measurements: [], issues: [] };
  report.cases.push(result);
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, locale: "ja-JP", timezoneId: "UTC",
    colorScheme: "light", reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => result.errors.push({ type: "page", message: error.message }));
  const draftName = `fixture-${engine}-${profile}.json`;
  const endpoint = `${base}/api/drafts/${draftName}`;
  let injectedStatus = null;
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const expected = msg.location().url === endpoint &&
      /Failed to load resource|NS_ERROR/.test(msg.text()) &&
      msg.text().includes(String(injectedStatus));
    if (!expected) result.errors.push({ type: "console", message: msg.text() });
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && !(response.request().method() === "PUT" && response.status() === injectedStatus)) {
      result.errors.push({ type: "http", message: `${response.status()} ${response.url()}` });
    }
  });
  const statusIs = (value) => page.waitForFunction((value) => document.querySelector("#status").dataset.state === value, value);
  async function shot(state, target) {
    if (target) await page.locator(target).scrollIntoViewIfNeeded();
    else await page.evaluate(() => scrollTo(0, 0));
    if (!target) await page.evaluate(() => document.activeElement.blur());
    await page.evaluate(async () => { await document.fonts.ready; });
    const data = await measure(page, state);
    result.measurements.push(data);
    const screenshot = `screenshots/${engine}-${profile}-${state}.png`;
    await page.screenshot({ path: path.join(out, screenshot), fullPage: !target, animations: "disabled", caret: "hide", scale: "css" });
    result.screenshots.push(screenshot);
    if (data.overflowX > 1) result.issues.push(`${state}: page horizontal overflow ${data.overflowX}px`);
    if (data.article.x < -1 || data.article.x + data.article.width > width + 1 || data.article.width > 821 || data.article.width < Math.min(320, width - 48)) result.issues.push(`${state}: unexpected article width or position`);
    if (data.maxBlockOverlap > 1 || data.maxControlOverlap > 1 || data.toolbarOverlap > 1) result.issues.push(`${state}: overlapping blocks or controls`);
    if (data.figures.some((f) => f.overflowX > 2 || f.clippedSVGs)) result.issues.push(`${state}: figure clipping`);
    if (!data.dialogFits) result.issues.push(`${state}: dialog exceeds viewport`);
  }
  try {
    const seeded = await context.request.put(endpoint, { data: { revision: null, document: fixture } });
    assert.ok(seeded.ok(), `Seed failed (use an empty test drafts directory): ${seeded.status()}`);
    await page.clock.setFixedTime(new Date(fixedTime));
    await page.goto(`${base}/studio/`);
    await page.locator("#drafts").selectOption(draftName);
    await page.locator("#open-draft").click();
    await page.locator('[data-block-id="school"] [data-category=teachers]').waitFor();
    await page.waitForFunction(() => document.querySelectorAll("#document [data-ready=true]").length === 2);
    await shot("edit");
    const blocks = result.measurements[0].blocks;
    const puzzle = blocks.find((b) => b.id === "puzzle");
    const school = blocks.find((b) => b.id === "school");
    assert.ok(width <= 600 ? school.y >= puzzle.y + puzzle.height - 1 : Math.abs(school.y - puzzle.y) < 1 && school.x > puzzle.x, "Responsive placement");
    const sticky = await page.evaluate(() => {
      scrollTo(0, document.querySelector("#document").offsetTop + 150);
      const top = document.querySelector("header").getBoundingClientRect();
      const tools = document.querySelector("#tools").getBoundingClientRect();
      return { headerBottom: top.bottom, toolbarTop: tools.top, toolbarBottom: tools.bottom, position: getComputedStyle(document.querySelector("#tools")).position, scrollY };
    });
    result.measurements[0].scrolledToolbar = sticky;
    if (width > 600 && (Math.abs(sticky.toolbarTop - sticky.headerBottom) > 2 || sticky.toolbarBottom > height / 2)) result.issues.push("edit: scrolled toolbar does not sit directly below header");
    await page.locator('[data-block-id="school"] [data-category=teachers]').click();
    await page.waitForFunction(() => document.querySelector(".school-example").dataset.selection === "teachers");
    const puzzleRoot = page.locator('[data-block-id="puzzle"] .slide-puzzle-example');
    const puzzleBefore = await puzzleRoot.getAttribute("data-state");
    await puzzleRoot.locator(".puzzle-play button:not(:disabled)").first().click();
    await page.waitForFunction((before) => document.querySelector(".slide-puzzle-example").dataset.state !== before, puzzleBefore);
    await page.locator("#mode").click();
    await page.locator("body.view").waitFor();
    await shot("view");
    assert.equal(await page.locator(".school-example").getAttribute("data-selection"), "teachers");
    assert.equal(await page.getByText(fixture.blocks.at(-1).instructions, { exact: true }).count(), 0);
    result.operations.push("閲覧切替、図の選択維持、制作メモ非表示");
    await page.locator("#mode").click();
    await page.locator('body:not(.view) [data-block-id="intro"] .inline-math').click();
    await page.locator("#latex").fill(String.raw`g\colon X\to Y`);
    await shot("formula", "#formula-dialog");
    await page.locator("#formula-apply").click();
    await page.waitForFunction(() => document.querySelector('[data-block-id=intro] .inline-math')?.dataset.inlineMath.startsWith("g"));
    await page.keyboard.press("Control+s");
    await statusIs("保存済み");
    const saved = await (await context.request.get(endpoint)).json();
    assert.equal(saved.document.blocks[1].content.find((n) => n.type === "math").text, String.raw`g\colon X\to Y`);
    result.operations.push("数式編集、Ctrl+S、ディスク反映");
    await page.locator('[data-block-id="reservation"] .placeholder').click();
    await page.locator("#selected-label").click();
    await shot("settings", "#properties");
    assert.ok(await page.locator("#properties textarea").isVisible());
    result.operations.push("制作予約の設定パネル");
    await page.route(endpoint, (route) => route.request().method() === "PUT"
      ? route.fulfill({ status: injectedStatus, json: { error: injectedStatus === 409 ? "検証用の外部更新" : "検証用の保存失敗" } })
      : route.continue());
    const editing = page.locator('[data-block-id="explanation"] [contenteditable=true]');
    for (const [code, state, label] of [[500, "save-error", "保存失敗"], [409, "conflict", "競合"]]) {
      injectedStatus = code;
      await editing.fill(`保存検証用の加筆（${label}）`);
      await page.keyboard.press("Control+s");
      await statusIs(label);
      assert.match(await editing.innerText(), /保存検証用の加筆/);
      await shot(state, code === 409 ? "#conflict" : "#status");
      result.operations.push(`${label}の表示と編集中の文章の保持`);
    }
    result.errors.push(...await page.evaluate(() => SiteMath.errors.map(({ message }) => ({ type: "math", message }))));
  } catch (error) {
    result.errors.push({ type: "test", message: error.message });
    await shot("diagnostic").catch(() => {});
  } finally {
    await context.close();
  }
}

for (const [engine, launcher] of Object.entries({ chromium, firefox })) {
  if (process.env.REVIEW_BROWSER && process.env.REVIEW_BROWSER !== engine) continue;
  let browser;
  try {
    browser = await launcher.launch(engine === "chromium" && process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    report.environment.browsers[engine] = browser.version();
    for (const [profile, size] of Object.entries(profiles)) await runCase(browser, engine, profile, size);
  } catch (error) {
    report.cases.push({ engine, profile: "-", operations: [], measurements: [], screenshots: [], issues: [], errors: [{ type: "launch", message: error.message }] });
  } finally {
    await browser?.close();
  }
}
await writeFile(path.join(out, "results.json"), JSON.stringify(report, null, 2) + "\n");
for (const c of report.cases) console.log(c.engine, c.profile, c.operations.length, ...c.issues, ...c.errors.map((e) => e.message));
if (report.cases.some((c) => c.errors.length || c.issues.length)) process.exitCode = 1;
