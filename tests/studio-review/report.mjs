import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const out = path.resolve(process.env.REVIEW_OUTPUT || "_studio-review");
const baseline = new URL("../../content-packages/authoring-studio/independent-review/baseline/", import.meta.url);
const result = JSON.parse(await readFile(path.join(out, "results.json")));
const evaluated = result.cases.flatMap((entry) => entry.screenshots).filter((file) => !file.endsWith("-diagnostic.png")).sort();
let approval;
try {
  approval = JSON.parse(await readFile(new URL("approval.json", baseline)));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const visual = { status: "基準画像の承認待ち", reference: approval?.sha ?? null, comparisons: [] };
if (approval) {
  if (!/^[0-9a-f]{40}$/.test(approval.sha) || typeof approval.approval !== "string" || !approval.approval.trim()) {
    throw new Error("approval.json に撮影SHAと著者の承認記録が必要です");
  }
  if (JSON.stringify(approval.environment) !== JSON.stringify(result.environment)) {
    visual.status = "撮影環境不一致";
  } else {
    const approved = (await readdir(new URL("screenshots/", baseline))).map((name) => `screenshots/${name}`).sort();
    if (JSON.stringify(approved) !== JSON.stringify(evaluated)) visual.status = "撮影一覧不一致";
    else visual.status = "一致";
    for (const file of evaluated.filter((name) => approved.includes(name))) {
      const oldImage = PNG.sync.read(await readFile(new URL(file, baseline)));
      const newImage = PNG.sync.read(await readFile(path.join(out, file)));
      const width = Math.max(oldImage.width, newImage.width);
      const height = Math.max(oldImage.height, newImage.height);
      const resized = oldImage.width !== newImage.width || oldImage.height !== newImage.height;
      const diff = new PNG({ width, height });
      function pad(image) {
        if (!resized) return image.data;
        const padded = new PNG({ width, height });
        PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0);
        return padded.data;
      }
      const pixels = pixelmatch(pad(oldImage), pad(newImage), diff.data, width, height, { threshold: 0.1 });
      const comparison = { image: file, pixels, ratio: pixels / (width * height), resized };
      if (pixels || resized) {
        if (visual.status === "一致") visual.status = "差分あり";
        comparison.diff = `diffs/${path.basename(file)}`;
        comparison.approved = `approved/${path.basename(file)}`;
        await mkdir(path.join(out, "diffs"), { recursive: true });
        await mkdir(path.join(out, "approved"), { recursive: true });
        await writeFile(path.join(out, comparison.diff), PNG.sync.write(diff));
        await writeFile(path.join(out, comparison.approved), await readFile(new URL(file, baseline)));
      }
      visual.comparisons.push(comparison);
    }
  }
}
await writeFile(path.join(out, "visual.json"), JSON.stringify(visual, null, 2) + "\n");

const lines = [
  "# 制作スタジオの画面レビュー", "",
  `対象コミット \`${result.sha}\``, "",
  `レビューサイト ${result.site}`, "",
  `GitHub Actions ${result.run || "ローカル実行"}`, "",
  "[計測・操作・エラーのJSON](results.json) | [視覚比較JSON](visual.json)", "",
  `画像比較 **${visual.status}**${visual.reference ? `（基準 ${visual.reference}）` : ""}`, "",
  "編集・閲覧は全ページ、操作中の画面はビューポートを撮影。保存失敗と競合は意図的に発生させています。", "",
];
for (const entry of result.cases) {
  lines.push(`## ${entry.engine} · ${entry.profile}`, "",
    ...(entry.operations.length ? entry.operations.map((op) => `- 成功 ${op}`) : ["- 成功した操作なし"]),
    ...entry.issues.map((issue) => `- レイアウト異常 ${issue}`),
    ...entry.errors.map((error) => `- ${error.type} ${error.message.replaceAll("\n", " ")}`),
    "", entry.screenshots.map((file) => `[${path.basename(file, ".png")}](${file})`).join(" · "), "");
}
if (visual.comparisons.some((comparison) => comparison.diff)) {
  lines.push("## 視覚差分", "", ...visual.comparisons.filter((comparison) => comparison.diff).map((comparison) =>
    `- [承認済み](${comparison.approved}) · [今回](${comparison.image}) · [差分](${comparison.diff}) — ${comparison.pixels} pixels`));
}
await writeFile(path.join(out, "review.md"), lines.join("\n") + "\n");
const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const link = (href, label) => `<a href="${escape(href)}">${escape(label)}</a>`;
const gallery = result.cases.map((entry) => `<section><h2>${entry.engine} · ${entry.profile}</h2><p>操作成功 ${entry.operations.length} 件。エラー・異常 ${entry.errors.length + entry.issues.length} 件。</p><ul>${entry.screenshots.map((file) => `<li>${link(file, path.basename(file))}</li>`).join("")}</ul></section>`).join("");
const diffs = visual.comparisons.filter((comparison) => comparison.diff).map((comparison) => `<li>${link(comparison.approved, "承認済み")} / ${link(comparison.image, "今回")} / ${link(comparison.diff, path.basename(comparison.diff))}</li>`).join("");
await writeFile(path.join(out, "index.html"), `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>制作スタジオの画面レビュー</title><h1>制作スタジオの画面レビュー</h1><p>対象コミット <code>${escape(result.sha)}</code></p><p>${link("../studio-review/", "操作用レビューサイト")} · ${link("review.md", "レビュー結果 Markdown")} · ${link("results.json", "レイアウト計測と操作結果 JSON")} · ${link("visual.json", "視覚比較 JSON")}${result.run ? ` · ${link(result.run, "Actions実行")}` : ""}</p><p>画像比較 ${escape(visual.status)}</p>${gallery}${diffs ? `<h2>視覚差分</h2><ul>${diffs}</ul>` : ""}</html>\n`);
if (approval && visual.status !== "一致") process.exitCode = 1;
