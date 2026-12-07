import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

export const baselineDirectory = fileURLToPath(
  new URL(
    "../../content-packages/authoring-studio/independent-review/baseline/",
    import.meta.url,
  ),
);
export const imagePath = /^screenshots\/[a-z0-9-]+\.png$/;
export const checksum = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");

export function screenshots(result) {
  return new Set(
    result.cases
      .flatMap(({ screenshots }) => screenshots)
      .filter(
        (file) => imagePath.test(file) && !file.endsWith("-diagnostic.png"),
      ),
  );
}

export async function readApprovals(directory) {
  let value;
  try {
    value = JSON.parse(
      await readFile(path.join(directory, "approval.json"), "utf8"),
    );
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
  if (
    value?.version !== 1 ||
    !value.images ||
    Array.isArray(value.images) ||
    typeof value.images !== "object"
  )
    throw new Error(
      "approval.json は version 1 と画像単位の images が必要です",
    );
  for (const [file, entry] of Object.entries(value.images)) {
    if (
      !imagePath.test(file) ||
      !entry ||
      !/^[a-f0-9]{40}$/.test(entry.sha) ||
      !/^[a-f0-9]{64}$/.test(entry.sha256) ||
      !/^[0-9]+$/.test(entry.runId) ||
      !entry.environment ||
      typeof entry.approvedBy !== "string" ||
      !entry.approvedBy.trim() ||
      !/^\d{4}-\d{2}-\d{2}$/.test(entry.approvedOn)
    ) {
      throw new Error(`基準画像の承認記録が不正です: ${file}`);
    }
  }
  return value.images;
}

async function compare({ file, previousPath, out, category, reference }) {
  const oldBytes = await readFile(previousPath);
  const newBytes = await readFile(path.join(out, file));
  const identical = oldBytes.equals(newBytes);
  const oldImage = PNG.sync.read(oldBytes);
  const newImage = identical ? oldImage : PNG.sync.read(newBytes);
  const width = Math.max(oldImage.width, newImage.width);
  const height = Math.max(oldImage.height, newImage.height);
  const resized =
    oldImage.width !== newImage.width || oldImage.height !== newImage.height;
  function pad(image) {
    if (!resized) return image.data;
    const padded = new PNG({ width, height });
    PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0);
    return padded.data;
  }
  const comparison = { image: file, category, reference, identical };
  if (identical) return { ...comparison, pixels: 0, ratio: 0, resized: false };

  const diff = new PNG({ width, height });
  const pixels = pixelmatch(
    pad(oldImage),
    pad(newImage),
    diff.data,
    width,
    height,
    { threshold: 0.1 },
  );
  Object.assign(comparison, { pixels, ratio: pixels / (width * height), resized });
  if (pixels || resized) {
    const directory = category === "B" ? "approved" : "candidate-before";
    comparison.previous = `${directory}/${path.basename(file)}`;
    comparison.diff = `diffs/${category}/${path.basename(file)}`;
    await mkdir(path.dirname(path.join(out, comparison.diff)), {
      recursive: true,
    });
    await mkdir(path.join(out, directory), { recursive: true });
    await copyFile(previousPath, path.join(out, comparison.previous));
    await writeFile(path.join(out, comparison.diff), PNG.sync.write(diff));
  }
  return comparison;
}

export async function evaluateVisual({
  out,
  result,
  baseline = baselineDirectory,
  prior,
  priorDirectory,
}) {
  const failures = [];
  const comparisons = [];
  let approvals = {};
  try {
    approvals = await readApprovals(baseline);
  } catch (error) {
    failures.push(error.message);
  }
  const current = screenshots(result);
  const previous = prior ? screenshots(prior) : new Set();
  for (const [file, entry] of Object.entries(approvals)) {
    const previousPath = path.join(baseline, file);
    try {
      if (!current.has(file)) throw new Error("今回の撮影がありません");
      if (!isDeepStrictEqual(entry.environment, result.environment))
        throw new Error("撮影環境不一致");
      if (checksum(await readFile(previousPath)) !== entry.sha256)
        throw new Error("基準画像のハッシュ不一致");
      const item = await compare({
        file,
        previousPath,
        out,
        category: "B",
        reference: entry.sha,
      });
      comparisons.push(item);
      if (item.diff) failures.push(`${file}: 承認済みの画面に差分があります`);
    } catch (error) {
      failures.push(
        `${file}: ${error.code === "ENOENT" ? "基準画像または今回のPNGが欠落" : error.message}`,
      );
    }
  }
  const unapproved = [...current].filter(
    (file) => !Object.hasOwn(approvals, file),
  );
  const candidateWarnings = [];
  for (const file of unapproved) {
    if (!previous.has(file)) continue;
    try {
      comparisons.push(
        await compare({
          file,
          out,
          category: "C",
          reference: prior.sha,
          previousPath: path.join(priorDirectory, file),
        }),
      );
    } catch (error) {
      candidateWarnings.push(`${file}: ${error.message}`);
    }
  }
  return {
    status: failures.length
      ? "承認済み基準の検証失敗"
      : Object.keys(approvals).length
        ? "承認済み基準と一致"
        : "正式な基準は未登録",
    approvedCount: Object.keys(approvals).length,
    candidateCount: unapproved.length,
    candidateReference: prior?.sha ?? null,
    candidateEnvironmentMatches: prior
      ? isDeepStrictEqual(prior.environment, result.environment)
      : null,
    candidateWarnings,
    failures,
    comparisons,
  };
}
