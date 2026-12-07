import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium, firefox } from "playwright";

const out = path.resolve(process.env.REVIEW_OUTPUT || "_studio-review", "writing");
await mkdir(out, { recursive: true });
const results = { sha: process.env.REVIEW_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(), engines: [] };

async function start(drafts, port = 0) {
  const child = spawn("python3", ["studio/server.py", "--port", String(port), "--drafts", drafts]);
  const ready = new Promise((resolve, reject) => {
    child.stdout.on("data", (chunk) => {
      const match = chunk.toString().match(/localhost:(\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.on("error", reject);
    child.on("exit", (code) => reject(Error(`Studio server exited early: ${code}`)));
  });
  child.stderr.resume();
  const number = await ready;
  return {
    port: number,
    origin: `http://localhost:${number}/`,
    async stop() {
      if (child.exitCode !== null || child.signalCode) return;
      const stopped = once(child, "exit");
      child.kill();
      await stopped;
    },
  };
}

async function run(engine, launcher, result) {
  const drafts = await mkdtemp(path.join(os.tmpdir(), "writing-review-"));
  let server;
  let browser;
  try {
    server = await start(drafts);
    browser = await launcher.launch(engine === "chromium" && process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {});
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: "ja-JP", reducedMotion: "reduce" });
    page.setDefaultTimeout(8500);
    page.on("pageerror", (error) => result.errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-01-01T12:00:00Z"));

    const shot = async (label) => {
      const filename = `${engine}-${label}.png`;
      await page.screenshot({ path: path.join(out, filename), animations: "disabled", caret: "hide" });
      result.images.push(filename);
    };
    const $ = (selector) => page.locator(selector);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const body = () => $("#document .textual[contenteditable=true]");
    const saved = () => page.waitForFunction(() =>
      document.querySelector("#status").dataset.state === "保存済み" && !document.body.inert);
    const disk = async (name) => {
      const r = await page.request.get(server.origin + "api/drafts/" + name);
      assert.ok(r.ok(), String(r.status()));
      return (await r.json()).document;
    };
    const panel = () => $("#manuscripts-toggle").click();
    const existing = async (id) => {
      await panel();
      await $(`[data-open-lesson=${id}]`).click();
      await page.waitForFunction((id) => document.querySelector("#draft-title").title.endsWith(`lesson-${id}.json`) &&
        !document.body.inert, id);
      await $("#mode").getByText("編集に戻る").waitFor();
    };
    const mode = () => $("#mode").click();
    const openTools = (name) => $("#insert-dialog").getByRole("button", { name, exact: true }).click();
    const addFormula = async (tex) => {
      await $("#latex").fill(tex);
      await $("#formula-check").click();
      await $("#formula-preview [data-mml-node]").first().waitFor();
      await $("#formula-apply").click();
      await $("#formula-dialog").waitFor({ state: "hidden" });
    };
    async function writeRound(label, target) {
      const layoutCount = await $("#document [data-block-id]").count();
      await target.focus();
      await page.keyboard.press("End");
      await page.keyboard.insertText(" 執筆の確認。");
      await page.keyboard.press("Enter");
      await page.keyboard.insertText("同じ枠の第二段落。");
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.insertText("行を続けます。");
      assert.equal(await target.locator("br[data-paragraph]").count(), 1,
        await target.evaluate((node) => JSON.stringify({ html: node.innerHTML, focused: document.activeElement?.outerHTML.slice(0, 230) })));
      assert.equal(await target.locator("br[data-line]").count(), 1);
      assert.equal(await $("#document [data-block-id]").count(), layoutCount);
      await $("#insert-math").click();
      await $("#latex").fill(String.raw`\unrecognizedCommand`);
      await $("#formula-apply").click();
      await $("#formula-error").getByText(/LaTeX/).waitFor();
      await $("#formula-cancel").click();
      await $("#insert-math").click();
      await addFormula("x+1");
      await page.keyboard.insertText("式の直後です。");
      assert.match(await target.innerText(), /式の直後です。/);
      await $("#add").click();
      await openTools("独立数式");
      assert.equal(await $("#latex").evaluate((node) => node === document.activeElement), true);
      await addFormula("x^2+2x+1");
      await page.keyboard.insertText("独立数式の後に本文を続けます。");
      assert.match(await $("#document").innerText(), /独立数式の後に本文を続けます。/);
      await $("#add").click();
      await openTools("画像");
      await $("#insert-cancel").click();
      assert.equal(await $("#document [data-block-type=image]").count(), 0);
      await $("#add").click();
      await openTools("既存の図");
      await $("#insert-example").selectOption("school");
      await $("#insert-fields button[type=submit]").click();
      const school = $("#document .school-example").last();
      await school.waitFor();
      await school.getByRole("button", { name: "教員", exact: true }).click();
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll(".school-example")).at(-1)?.dataset.selection === "teachers");
      await $("#inspector-toggle").click();
      const placement = page.getByLabel("文章と図の配置");
      await placement.selectOption("right");
      await page.waitForFunction(() => {
        const last = Array.from(document.querySelectorAll(".school-example")).at(-1);
        return last?.closest("[data-block-id]").style.gridColumn.startsWith("4");
      });
      await shot(`${label}-layout`);
      await $("#undo").click();
      await page.waitForFunction(() => {
        const last = Array.from(document.querySelectorAll(".school-example")).at(-1);
        return last?.closest("[data-block-id]").style.gridColumn.startsWith("1");
      });
      await $("#redo").click();
      await page.waitForFunction(() => {
        const last = Array.from(document.querySelectorAll(".school-example")).at(-1);
        return last?.closest("[data-block-id]").style.gridColumn.startsWith("4");
      });
      await $('[data-close-panel="inspector"]').click();
      await target.focus();
      await page.keyboard.press("End");
      const logicalPosition = () => target.evaluate(async (node) => {
        const { readSelection } = await import("/studio/selection.js");
        return readSelection(node);
      });
      const offset = await logicalPosition();
      assert.ok(offset);
      await mode();
      const viewedText = await $("#document").innerText();
      assert.equal(await body().count(), 0);
      await page.keyboard.press("Control+z");
      assert.equal(await $("#document").innerText(), viewedText);
      await shot(`${label}-view`);
      await mode();
      await page.waitForFunction(() => !document.body.classList.contains("view"));
      assert.equal(await target.evaluate((node) => document.activeElement === node), true);
      assert.deepEqual(await logicalPosition(), offset);
      assert.equal(await school.getAttribute("data-selection"), "teachers");
      await page.keyboard.press("Control+s");
      await saved();
      await shot(`${label}-edit`);
      result.steps.push(`${label}: 日本語段落・行改行、文中/独立数式と復帰、挿入取消、図の配置、Undo/Redo、閲覧と編集の復帰、保存`);
    }
    async function exportDraft(label, name, expected) {
      await panel();
      await $("#publication summary").click();
      const downloading = page.waitForEvent("download");
      await $("#publish").click();
      const downloaded = await downloading;
      assert.equal(downloaded.suggestedFilename(), name);
      const exported = await readFile(await downloaded.path(), "utf8");
      assert.match(exported, expected);
      assert.doesNotMatch(exported, /data-block-id|data-editor-tail|制作指示|api\/drafts|contenteditable/);
      await $('[data-close-panel="manuscripts"]').click();
      const url = server.origin + "writing-publication.html";
      await page.route(url, (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: exported }));
      await page.goto(url);
      await page.waitForFunction(() => document.documentElement.dataset.mathStatus === "ready");
      await page.locator("[data-published-figure].school-example").waitFor();
      assert.equal(await page.evaluate(() => SiteMath.errors.length), 0);
      assert.match(await page.locator("main").innerText(), /独立数式の後に本文を続けます。/);
      if (label === "fibers") {
        await page.locator('[data-choice="d"]').click();
        await page.waitForFunction(() => document.querySelector("#fiber-formula").dataset.tex.includes("varnothing"));
      }
      await shot(`${label}-published`);
      await page.unroute(url);
      await page.goto(server.origin + "studio/");
      await saved();
      result.steps.push(`${label}: 原稿から静的HTMLを書出し、同梱SiteMathと図を動作確認`);
    }

    await page.goto(server.origin + "studio/");
    await button("原稿を開く・新しく作る").waitFor();
    await existing("fibers");
    await $("#document #mapping").waitFor();
    await mode();
    await body().first().waitFor();
    const exposure = $("#document .explanation > p.textual");
    await writeRound("fibers", exposure);
    const firstDraft = await disk("lesson-fibers.json");
    assert(firstDraft.blocks.some((b) => b.content?.some((n) => n.type === "paragraph-break")));
    await existing("sets");
    await page.waitForFunction(() => document.querySelectorAll("#document [data-example][data-ready=true]").length === 7);
    await $("#rearrange-set").click();
    await page.waitForFunction(() => document.querySelector("#arrangement-status").textContent.includes("並べ方を変えました"));
    await mode();
    assert.equal(await $("#document .lesson-section").count(), 6);
    await mode();
    assert.match(await $("#arrangement-status").innerText(), /並べ方を変えました/);
    await shot("sets-view");
    await mode();
    const setIntro = $("#document #introduction > p").first();
    await setIntro.focus();
    await page.keyboard.press("End");
    await page.keyboard.insertText(" 集合教材にも追記できます。");
    await page.keyboard.press("Control+s");
    await saved();
    assert((await disk("lesson-sets.json")).blocks.some((b) =>
      b.content?.some((n) => n.text.includes("集合教材にも追記できます。"))));
    await panel();
    await $("#publication summary").click();
    const setDownload = page.waitForEvent("download");
    await $("#publish").click();
    const setExport = await setDownload;
    assert.equal(setExport.suggestedFilename(), "sets.html");
    const setHtml = await readFile(await setExport.path(), "utf8");
    assert.match(setHtml, /集合教材にも追記できます。/);
    assert.equal([...setHtml.matchAll(/data-example="/g)].length, 7);
    assert.match(setHtml, /id="rearrange-set"/);
    await $('[data-close-panel="manuscripts"]').click();
    result.steps.push("集合教材の既存本文を編集し、七事例・組版・図を保つHTMLを書出し");
    await existing("fibers");
    assert.deepEqual(await disk("lesson-fibers.json"), firstDraft);

    const restartPort = server.port;
    await server.stop();
    server = await start(drafts, restartPort);
    await page.reload();
    await $("#document #mapping").waitFor();
    assert.deepEqual(await disk("lesson-fibers.json"), firstDraft);
    await mode();
    await exportDraft("fibers", "fibers.html", /id="mapping"/);
    result.steps.push("二つの既存教材の切替、ファイバー原稿を再起動後に復元");

    await panel();
    await $("#new").click();
    await $("#new-name").fill("数学の執筆試験");
    await $("#new-filename").fill("writing-test");
    await $("#new-form button[type=submit]").click();
    await saved();
    await writeRound("new", body().nth(1));
    const newDraft = await disk("writing-test.json");
    await existing("sets");
    await panel();
    await $('[data-draft="writing-test.json"]').click();
    await saved();
    const newPort = server.port;
    await server.stop();
    server = await start(drafts, newPort);
    await page.reload();
    await saved();
    assert.deepEqual(await disk("writing-test.json"), newDraft);
    await exportDraft("new", "lesson.html", /data-published-figure/);
    await panel();
    await $("#new").click();
    await $("#new-name").fill("空段落と編集の試験");
    await $("#new-filename").fill("writing-boundaries");
    await $("#new-form button[type=submit]").click();
    await saved();
    const editor = body().nth(1);
    await editor.focus();
    await page.keyboard.insertText("第一行");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("第三行");
    assert.equal(await editor.locator("[data-paragraph]").count(), 2);
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    assert.equal(await editor.locator("[data-paragraph]").count(), 1);
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("End");
    await page.keyboard.press("Delete");
    assert.equal(await editor.locator("[data-paragraph]").count(), 0);
    await editor.evaluate((node) => {
      const data = new DataTransfer();
      data.setData("text/plain", "貼付けの一行目\n\n貼付けの三行目");
      // Firefox discards the constructor's clipboardData for untrusted events.
      const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: data });
      node.dispatchEvent(event);
    });
    assert.equal(await editor.locator("[data-paragraph]").count(), 2);
    const count = await $("#document [data-block-id]").count();
    await $("#inspector-toggle").click();
    await $("#split-block").click();
    await $('[data-close-panel="inspector"]').click();
    assert.equal(await $("#document [data-block-id]").count(), count + 1);
    await $("#undo").click();
    assert.equal(await $("#document [data-block-id]").count(), count);
    result.steps.push("空段落・Backspace/Deleteの段落結合・複数段落の貼付け・明示的な組版分割");
    const limit = await page.request.put(server.origin + "api/drafts/limit.json", { data: {
      revision: null,
      document: { version: 2, blocks: Array.from({ length: 500 }, (_, index) => ({
        id: `paragraph-${index}`, type: "paragraph", content: [{ type: "text", text: "" }],
      })) },
    } });
    assert.equal(limit.status(), 200);
    await panel();
    await $("#draft-tools summary").click();
    await $("#refresh").click();
    await $('[data-draft="limit.json"]').click();
    await page.waitForFunction(() => !document.body.inert &&
      document.querySelector("#draft-title").title.endsWith("limit.json"));
    await $("#add").click();
    await $("#notice").getByText(/500個/).waitFor();
    assert.equal(await $("#insert-dialog").isVisible(), false);
    await body().first().focus();
    await page.keyboard.insertText("上限でも同じ枠に書ける。");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("二段落目。");
    await page.keyboard.press("Control+s");
    await saved();
    const atLimit = await disk("limit.json");
    assert.equal(atLimit.blocks.length, 500);
    assert(atLimit.blocks[0].content.some((n) => n.type === "paragraph-break"));
    result.steps.push("500ブロック上限で挿入を拒否し、既存の枠への段落追加と保存は成功");
    assert.deepEqual(result.errors, []);
    result.steps.push("新規原稿を別教材から開き直し、サーバー再起動後に復元");
  } finally {
    await browser?.close();
    await server?.stop();
    await rm(drafts, { recursive: true, force: true });
  }
}
for (const [engine, launcher] of Object.entries({ chromium, firefox })) {
  if (process.env.REVIEW_BROWSER && process.env.REVIEW_BROWSER !== engine) continue;
  const result = { engine, steps: [], images: [], errors: [] };
  results.engines.push(result);
  try {
    await run(engine, launcher, result);
    console.log(`PASS ${engine}: ${result.steps.join(" / ")}`);
  } catch (error) {
    result.errors.push(error.stack || error.message);
    console.error(error);
    if (process.env.GITHUB_ACTIONS === "true") {
      const message = (error.stack || error.message).slice(0, 3500)
        .replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
      console.log(`::error title=Writing journey ${engine}::${message}`);
    }
    process.exitCode = 1;
  }
}
await writeFile(path.join(out, "results.json"), JSON.stringify(results, null, 2) + "\n");
