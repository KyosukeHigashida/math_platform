import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { evaluateVisual } from "./visual.mjs";

const out = path.resolve(process.env.REVIEW_OUTPUT || "_studio-review");
const result = JSON.parse(await readFile(path.join(out, "results.json")));

// Historical comparison evidence is separate from the approved baseline.
const priorDirectory = process.env.REVIEW_PRIOR || "/tmp/studio-prior-review";
let prior;
let priorWarning;
try {
  prior = JSON.parse(await readFile(path.join(priorDirectory, "results.json")));
} catch (error) {
  if (error.code !== "ENOENT")
    priorWarning = `比較元を読み込めません: ${error.message}`;
}
const before = {
  sha: prior?.sha ?? null,
  run: prior?.run ?? null,
  cases: [],
};
const visual = await evaluateVisual({
  out,
  result,
  prior,
  priorDirectory,
  baseline: process.env.REVIEW_BASELINE,
});
await writeFile(
  path.join(out, "visual.json"),
  JSON.stringify(visual, null, 2) + "\n",
);
const invariantFailures = result.cases.flatMap((entry) =>
  [...entry.issues, ...entry.errors.map(({ message }) => message)].map(
    (message) => ({
      engine: entry.engine,
      profile: entry.profile,
      message,
    }),
  ),
);
for (const [scope, state] of Object.entries({
  "保存・モデル": process.env.REVIEW_INVARIANT_STATUS,
  "Playwright 機能": process.env.REVIEW_FUNCTIONAL_STATUS,
  "執筆から公開用書出し": process.env.REVIEW_WRITING_STATUS,
})) {
  if (state && state !== "success")
    invariantFailures.push({ message: `${scope}: ${state}` });
}
await writeFile(
  path.join(out, "quality.json"),
  JSON.stringify(
    {
      A: {
        status: invariantFailures.length ? "failed" : "passed",
        failures: invariantFailures,
      },
      B: {
        status: visual.failures.length
          ? "failed"
          : visual.approvedCount
            ? "passed"
            : "unapproved",
        failures: visual.failures,
      },
      C: {
        status: "report-only",
        reference: visual.candidateReference,
        count: visual.candidateCount,
      },
    },
    null,
    2,
  ) + "\n",
);

if (prior) {
  const candidateComparisons = new Map(
    visual.comparisons
      .filter(({ category }) => category === "C")
      .map((comparison) => [comparison.image, comparison]),
  );
  for (const previous of prior.cases) {
    const current = result.cases.find(
      (entry) =>
        entry.engine === previous.engine && entry.profile === previous.profile,
    );
    const previousEdit = previous.measurements.find(
      ({ state }) => state === "edit",
    );
    const currentEdit = current?.measurements.find(
      ({ state }) => state === "edit",
    );
    if (!previousEdit || !currentEdit) continue;
    const pair = {
      engine: current.engine,
      profile: current.profile,
      firstBlockY: [previousEdit.blocks[0].y, currentEdit.blocks[0].y],
      width: [previousEdit.article.width, currentEdit.article.width],
      geometryChanged: !isDeepStrictEqual(previous.measurements, current.measurements),
      images: [],
    };
    for (const state of ["edit", "settings"]) {
      const name = `${current.engine}-${current.profile}-${state}.png`;
      const source = `screenshots/${name}`;
      if (
        !previous.screenshots.includes(source) ||
        !current.screenshots.includes(source)
      )
        continue;
      const comparison = candidateComparisons.get(source);
      let previousImage = comparison?.identical ? source : comparison?.previous;
      if (!previousImage) {
        previousImage = `before/${name}`;
        try {
          await mkdir(path.join(out, "before"), { recursive: true });
          await copyFile(
            path.join(priorDirectory, source),
            path.join(out, previousImage),
          );
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
          continue;
        }
      }
      pair.images.push({ state, before: previousImage, after: source });
    }
    before.cases.push(pair);
  }
}
await writeFile(
  path.join(out, "before-after.json"),
  JSON.stringify(before, null, 2) + "\n",
);

if (process.env.GITHUB_ACTIONS && before.cases.length) {
  const compared = visual.comparisons.filter(({ category }) => category === "C");
  const changed = compared.filter(({ diff }) => diff);
  const changedGeometry = before.cases.filter(({ geometryChanged }) => geometryChanged);
  console.log(
    `::notice title=Candidate image comparison::${before.sha} → ${result.sha}: same environment ${visual.candidateEnvironmentMatches}; ${compared.length} images compared, ${changed.length} differences; ${changedGeometry.length}/${before.cases.length} measured profiles changed.`,
  );
  for (const { image } of changed.slice(0, 10))
    console.log(`::notice title=Candidate image difference::${image}`);
  for (const { engine, profile } of changedGeometry)
    console.log(`::notice title=Candidate geometry difference::${engine}/${profile}`);
  for (const pair of before.cases) {
    console.log(
      `::notice title=Manuscript layout comparison::${pair.engine}/${pair.profile} first block y ${pair.firstBlockY.map(Math.round).join(" → ")} px, article width ${pair.width.map(Math.round).join(" → ")} px`,
    );
  }
}

let writing;
try {
  writing = JSON.parse(await readFile(path.join(out, "writing", "results.json")));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const lines = [
  "# 制作スタジオの画面レビュー",
  "",
  `対象コミット \`${result.sha}\``,
  "",
  `レビューサイト ${result.site}`,
  "",
  `GitHub Actions ${result.run || "ローカル実行"}`,
  "",
  "[計測・操作・エラーのJSON](results.json) | [視覚比較JSON](visual.json)",
  "",
  `A 不変条件 **${invariantFailures.length ? "失敗" : "成功"}** · [詳細](quality.json)`,
  ...invariantFailures.map(
    ({ message }) => `- ${message.replaceAll("\n", " ")}`,
  ),
  `B **${visual.status}**（${visual.approvedCount}件）`,
  ...visual.failures.map((failure) => `- ${failure}`),
  `C 開発中の画面 ${visual.candidateCount}件（差分は報告のみ）・比較元 ${visual.candidateReference || "なし"}`,
  ...(visual.candidateEnvironmentMatches === false
    ? ["- 比較元と撮影環境が異なります"]
    : []),
  ...visual.candidateWarnings.map((warning) => `- ${warning}`),
  ...(priorWarning ? [`- ${priorWarning}`] : []),
  "",
  "編集・閲覧は全ページ、操作中の画面はビューポートを撮影。保存失敗と競合は意図的に発生させています。",
  "",
];
if (writing) {
  lines.push("## 執筆から公開用書出し", "", "[操作結果 JSON](writing/results.json)", "");
  for (const entry of writing.engines) {
    lines.push(
      `### ${entry.engine}`, "",
      ...entry.steps.map((step) => `- 成功 ${step}`),
      ...entry.errors.map(() => "- 失敗。詳細は操作結果JSONを参照。"),
      "",
      entry.images.map((file) => `[${file}](writing/${file})`).join(" · "),
      "",
    );
  }
}
for (const entry of result.cases) {
  lines.push(
    `## ${entry.engine} · ${entry.profile}`,
    "",
    ...(entry.operations.length
      ? entry.operations.map((op) => `- 成功 ${op}`)
      : ["- 成功した操作なし"]),
    ...entry.issues.map((issue) => `- レイアウト異常 ${issue}`),
    ...entry.errors.map(
      (error) => `- ${error.type} ${error.message.replaceAll("\n", " ")}`,
    ),
    "",
    entry.screenshots
      .map((file) => `[${path.basename(file, ".png")}](${file})`)
      .join(" · "),
    "",
  );
}
lines.push(
  "## 前後比較",
  "",
  before.sha
    ? `変更前 \`${before.sha}\` · [実行](${before.run})`
    : "比較元未取得",
  "",
  "[比較計測 JSON](before-after.json)",
  "",
);
for (const pair of before.cases) {
  lines.push(
    `- ${pair.engine} / ${pair.profile} — 本文開始 ${pair.firstBlockY.map(Math.round).join(" → ")} px、幅 ${pair.width.map(Math.round).join(" → ")} px。 ${pair.images.map((image) => `[${image.state} 前](${image.before}) / [後](${image.after})`).join(" · ")}`,
  );
}
if (!before.cases.length)
  lines.push("この実行では比較可能な変更前の画像がありません。");
lines.push("");
if (visual.comparisons.some((comparison) => comparison.diff)) {
  lines.push(
    "## 視覚差分",
    "",
    ...visual.comparisons
      .filter((comparison) => comparison.diff)
      .map(
        (comparison) =>
          `- ${comparison.category} [比較元](${comparison.previous}) · [今回](${comparison.image}) · [差分](${comparison.diff}) — ${comparison.pixels} pixels`,
      ),
  );
}
await writeFile(path.join(out, "review.md"), lines.join("\n") + "\n");
const escape = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const link = (href, label) => `<a href="${escape(href)}">${escape(label)}</a>`;
const gallery = result.cases
  .map(
    (entry) =>
      `<section><h2>${entry.engine} · ${entry.profile}</h2><p>操作成功 ${entry.operations.length} 件。エラー・異常 ${entry.errors.length + entry.issues.length} 件。</p><ul>${entry.screenshots.map((file) => `<li>${link(file, path.basename(file))}</li>`).join("")}</ul></section>`,
  )
  .join("");
const diffs = visual.comparisons
  .filter((comparison) => comparison.diff)
  .map(
    (comparison) =>
      `<li>${link(comparison.previous, `${comparison.category} 比較元`)} / ${link(comparison.image, "今回")} / ${link(comparison.diff, path.basename(comparison.diff))}</li>`,
  )
  .join("");
await writeFile(
  path.join(out, "index.html"),
  `<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>制作スタジオの画面レビュー</title><h1>制作スタジオの画面レビュー</h1><p>対象コミット <code>${escape(result.sha)}</code></p><p>${link("../studio-review/", "操作用レビューサイト")} · ${link("review.md", "レビュー結果 Markdown")} · ${link("results.json", "レイアウト計測と操作結果 JSON")} · ${link("visual.json", "視覚比較 JSON")} · ${link("before-after.json", "前後比較 JSON")}${result.run ? ` · ${link(result.run, "Actions実行")}` : ""}</p><p>A 不変条件 ${invariantFailures.length ? "失敗" : "成功"} · B ${escape(visual.status)} · C 開発中（報告のみ） · ${link("quality.json", "判定の詳細")}</p>${writing ? `<p>${link("writing/results.json", "執筆・再起動・公開用書出しの操作結果")}</p><ul>${writing.engines.flatMap(({ images }) => images).map((file) => `<li>${link("writing/" + file, file)}</li>`).join("")}</ul>` : ""}${gallery}${before.cases.length ? `<h2>変更前と変更後</h2><ul>${before.cases.map((pair) => `<li>${pair.engine} / ${pair.profile} 本文開始 ${pair.firstBlockY.map(Math.round).join(" → ")} px、幅 ${pair.width.map(Math.round).join(" → ")} px。 ${pair.images.map((image) => link(image.before, image.state + " 前") + " / " + link(image.after, "後")).join(" · ")}</li>`).join("")}</ul>` : ""}${diffs ? `<h2>視覚差分</h2><ul>${diffs}</ul>` : ""}</html>\n`,
);
if (invariantFailures.length || visual.failures.length) process.exitCode = 1;
