// A disposable workspace exercises the production reporter, never the real baseline.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PNG } from "pngjs";
import { geometryIssues, measure } from "./geometry.mjs";
import { checksum } from "./visual.mjs";

const imageA = "screenshots/chromium-desktop-edit.png";
const imageC = "screenshots/chromium-desktop-view.png";
const sha = "1".repeat(40);
const environment = { platform: "probe", browsers: { chromium: "probe" } };
const reporter = fileURLToPath(new URL("./report.mjs", import.meta.url));
const evidence = path.resolve(process.env.PROBE_OUTPUT || "_studio-probes");
const scenarios = {
  unchanged: ["passed", "passed", 0],
  "approved-change": ["passed", "failed", 1],
  "candidate-change": ["passed", "passed", 0],
  geometry: ["failed", "unapproved", 1],
  "missing-image": ["passed", "failed", 1],
  "missing-capture": ["passed", "failed", 1],
  "environment-change": ["passed", "failed", 1],
};

function png(color) {
  const image = new PNG({ width: 20, height: 20 });
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = color;
    image.data[i + 1] = color;
    image.data[i + 2] = color;
    image.data[i + 3] = 255;
  }
  return PNG.sync.write(image);
}

async function breakGeometry() {
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 800, height: 600 },
    });
    await page.setContent(
      '<header><span id="draft-title" style="display:block">probe</span></header><nav id="tools"></nav><main id="document" style="width:600px"><section class="block" style="height:80px"></section><section class="block" style="height:80px"></section></main>',
    );
    assert.deepEqual(
      geometryIssues(await measure(page, "edit"), 800, "edit"),
      [],
    );
    await page.addStyleTag({
      content:
        "#document > .block:last-child { margin-top: -35px; width: 950px; }",
    });
    const data = await measure(page, "edit");
    const issues = geometryIssues(data, 800, "edit");
    assert(issues.some((message) => message.includes("overlapping")));
    assert(issues.some((message) => message.includes("overflow")));
    return { data, issues };
  } finally {
    await browser.close();
  }
}

await mkdir(evidence, { recursive: true });
const single = process.argv[2];
if (single && !Object.hasOwn(scenarios, single))
  throw new Error(`Unknown probe: ${single}`);
for (const name of single ? [single] : Object.keys(scenarios)) {
  const temporary = await mkdtemp(
    path.join(os.tmpdir(), "studio-visual-probe-"),
  );
  try {
    const out = path.join(evidence, name);
    const baseline = path.join(temporary, "baseline");
    const prior = path.join(temporary, "previous");
    const normal = png(245);
    const changed = png(45);
    const geometry =
      name === "geometry" ? await breakGeometry() : { issues: [], data: null };
    const result = {
      sha,
      environment:
        name === "environment-change"
          ? { ...environment, platform: "changed" }
          : environment,
      cases: [
        {
          engine: "chromium",
          profile: "desktop",
          screenshots: name === "missing-capture" ? [imageC] : [imageA, imageC],
          errors: [],
          issues: geometry.issues,
          operations: [],
          measurements: geometry.data ? [geometry.data] : [],
        },
      ],
    };
    const manifest = Buffer.from(
      JSON.stringify({
        version: 1,
        images:
          name === "geometry"
            ? {}
            : {
                [imageA]: {
                  sha,
                  environment,
                  runId: "1",
                  approvedBy: "test-only",
                  approvedOn: "2026-01-01",
                  sha256: checksum(normal),
                },
              },
      }),
    );
    for (const dir of [out, baseline, prior])
      await mkdir(path.join(dir, "screenshots"), { recursive: true });
    await writeFile(path.join(baseline, "approval.json"), manifest);
    if (name !== "missing-image")
      await writeFile(path.join(baseline, imageA), normal);
    if (name !== "missing-capture")
      await writeFile(
        path.join(out, imageA),
        name === "approved-change" ? changed : normal,
      );
    await writeFile(
      path.join(out, imageC),
      name === "candidate-change" ? changed : normal,
    );
    await writeFile(path.join(prior, imageC), normal);
    await writeFile(
      path.join(prior, "results.json"),
      JSON.stringify({
        ...result,
        environment,
        cases: [
          { ...result.cases[0], screenshots: [imageC], measurements: [] },
        ],
      }),
    );
    await writeFile(path.join(out, "results.json"), JSON.stringify(result));
    const run = spawnSync(process.execPath, [reporter], {
      encoding: "utf8",
      env: {
        ...process.env,
        REVIEW_OUTPUT: out,
        REVIEW_BASELINE: baseline,
        REVIEW_PRIOR: prior,
      },
    });
    const [expectedA, expectedB, expectedExit] = scenarios[name];
    assert.equal(run.status, expectedExit, `${name}\n${run.stderr}`);
    const quality = JSON.parse(await readFile(path.join(out, "quality.json")));
    const visual = JSON.parse(await readFile(path.join(out, "visual.json")));
    assert.equal(quality.A.status, expectedA);
    assert.equal(quality.B.status, expectedB);
    if (name === "approved-change" || name === "candidate-change") {
      const diff = visual.comparisons.find(({ diff }) => diff);
      assert.equal(diff.category, name === "approved-change" ? "B" : "C");
      for (const image of [diff.previous, diff.image, diff.diff])
        assert((await readFile(path.join(out, image))).length);
    }
    assert.deepEqual(
      await readFile(path.join(baseline, "approval.json")),
      manifest,
    );
    if (name === "missing-image")
      await assert.rejects(readFile(path.join(baseline, imageA)), {
        code: "ENOENT",
      });
    else assert.deepEqual(await readFile(path.join(baseline, imageA)), normal);
    await writeFile(
      path.join(out, "probe.json"),
      JSON.stringify(
        {
          scenario: name,
          expectedExit,
          actualExit: run.status,
          baselineUnchanged: true,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(`PASS ${name}: report exit ${run.status}, baseline unchanged`);
    if (single) process.exitCode = run.status;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
