const { chromium, firefox } = require("playwright");
const assert = require("node:assert/strict");
const base = process.env.TEST_URL || "http://127.0.0.1:3002/";
(async () => {
  const engine = process.env.BROWSER === "firefox" ? firefox : chromium;
  const browser = await engine.launch(
    engine === chromium
      ? {
          executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
          args: ["--no-sandbox"],
        }
      : { headless: true },
  );
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const name = "test-" + Date.now();
    await page.goto(base + "studio/");
    await page.locator("#start-writing").waitFor();
    await page.locator("#manuscripts-toggle").click();
    await page.locator("#new").click();
    await page.locator("#new-name").fill(name);
    await page.locator("#new-form button[type=submit]").click();
    await page.waitForFunction(() =>
      document.querySelector("#status").textContent.startsWith("保存済み"),
    );
    await page.locator("#manuscripts").waitFor({ state: "hidden" });
    const text = page.locator('.content[contenteditable="true"]').nth(1);
    await text.fill("集合について考える。");
    await page.keyboard.press("Control+s");
    await page.waitForFunction(() =>
      document.querySelector("#status").textContent.startsWith("保存済み"),
    );
    let disk = await (
      await page.request.get(base + "api/drafts/" + name + ".json")
    ).json();
    assert.equal(
      disk.document.blocks[1].content[0].text,
      "集合について考える。",
    );
    await page.locator("#insert-math").click();
    await page.locator("#latex").fill("A");
    await page.locator("#formula-apply").click();
    await page.waitForSelector(".inline-math [data-mml-node]");
    await text.press("End");
    await page.keyboard.type(" more");
    assert.equal(await text.locator(".inline-math").count(), 1);
    await page.locator("#add").click();
    await page.getByRole("button", { name: "既存の図" }).click();
    await page.locator("#insert-example").selectOption("school");
    await page.locator('#insert-fields button[type="submit"]').click();
    await page.waitForSelector('.school-example[data-ready="true"]');
    await page.getByRole("button", { name: "教員", exact: true }).click();
    const school = page.locator(".school-example");
    await page.waitForFunction(
      () =>
        document.querySelector(".school-example").dataset.selection ===
        "teachers",
    );
    await text.click();
    await page.keyboard.type("追記");
    await page.locator("#mode").click();
    assert.equal(await school.getAttribute("data-selection"), "teachers");
    await page.locator("#mode").click();
    assert.equal(await school.getAttribute("data-selection"), "teachers");
    await page.keyboard.press("Control+s");
    await page.waitForFunction(() =>
      document.querySelector("#status").textContent.startsWith("保存済み"),
    );
    await page.reload();
    await page.waitForSelector('.school-example[data-ready="true"]');
    assert(
      await page
        .locator("#document")
        .innerText()
        .then((t) => t.includes("追記")),
    );
    // Enter creates an internal paragraph. Undo and redo never change the layout block count.
    const editable = page.locator('.content[contenteditable="true"]').nth(1);
    await editable.focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    assert.equal(await editable.locator("br[data-paragraph]").count(), 1);
    assert.equal(await page.locator('.content[contenteditable="true"]').count(), 2);
    await page.locator("#undo").click();
    await editable.locator("br[data-paragraph]").waitFor({ state: "detached" });
    await page.locator("#redo").click();
    await editable.locator("br[data-paragraph]").waitFor({ state: "attached" });
    // Synthetic composition validates the save boundary, not a real OS IME.
    const lastText = page.locator('.content[contenteditable="true"]').last();
    await lastText.evaluate((node) => {
      node.dispatchEvent(
        new CompositionEvent("compositionstart", { bubbles: true }),
      );
      node.textContent = "変換中";
      node.dispatchEvent(
        new InputEvent("input", { bubbles: true, isComposing: true }),
      );
    });
    await page.keyboard.press("Control+s");
    await lastText.evaluate((node) => {
      node.textContent = "確定した日本語";
      node.dispatchEvent(
        new CompositionEvent("compositionend", { bubbles: true }),
      );
    });
    await page.keyboard.press("Control+s");
    await page.waitForFunction(
      () => document.querySelector("#status").dataset.state === "保存済み",
    );
    disk = await (
      await page.request.get(base + "api/drafts/" + name + ".json")
    ).json();
    assert(
      disk.document.blocks.some((b) =>
        b.content?.some((n) => n.text === "確定した日本語"),
      ),
    );
    // A corrupt destination must neither take over the save target nor clear the current draft.
    const broken = name + "-broken.json";
    await page.route("**/api/drafts", (route) =>
      route.fulfill({
        json: { files: [name + ".json", broken], directory: "/test" },
      }),
    );
    await page.route("**/api/drafts/" + broken, async (route) => {
      assert(await page.locator("body").evaluate((node) => node.inert));
      await route.fulfill({
        status: 422,
        json: { error: "原稿が破損しています" },
      });
    });
    await page.locator("#manuscripts-toggle").click();
    await page.locator(`[data-draft="${broken}"]`).click();
    await page.waitForFunction(
      () =>
        !document.body.inert &&
        document.querySelector("#notice").textContent.includes("原稿が破損"),
    );
    assert(
      (await page.locator("#save-path").innerText()).endsWith(name + ".json"),
    );
    assert.match(await page.locator("#panel-notice").innerText(), /原稿が破損/);
    assert.match(await page.locator("#recovery-target").innerText(), /broken/);
    assert.equal(await page.locator(".school-example").count(), 1);
    await page.locator('[data-close-panel="manuscripts"]').click();
    // External writer causes a conflict, preserving the editor's text.
    disk = await (
      await page.request.get(base + "api/drafts/" + name + ".json")
    ).json();
    disk.document.blocks[0].content[0].text = "外部の変更";
    assert.equal(
      (
        await page.request.put(base + "api/drafts/" + name + ".json", {
          data: { revision: disk.revision, document: disk.document },
        })
      ).status(),
      200,
    );
    const first = page.locator('.content[contenteditable="true"]').first();
    await first.fill("手元の変更");
    await page.keyboard.press("Control+s");
    await page.waitForFunction(
      () => document.querySelector("#status").dataset.state === "競合",
    );
    assert.equal(await first.innerText(), "手元の変更");
    disk = await (
      await page.request.get(base + "api/drafts/" + name + ".json")
    ).json();
    assert.equal(disk.document.blocks[0].content[0].text, "外部の変更");
    await page.setViewportSize({ width: 390, height: 850 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(await page.evaluate(() => SiteMath.errors), []);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: "/tmp/studio-review.png", fullPage: true });
    console.log(
      "PASS studio immediate save, formula, state retention, reload, external conflict, responsive layout",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
