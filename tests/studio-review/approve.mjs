// Run interactively after the author has reviewed the chosen Actions screenshots.
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import {
  baselineDirectory,
  checksum,
  readApprovals,
  screenshots,
} from "./visual.mjs";

const [runId, ...args] = process.argv.slice(2);
const selections = args.filter((arg) => !arg.startsWith("--"));
const flags = args.filter((arg) => arg.startsWith("--"));
if (
  !/^\d+$/.test(runId ?? "") ||
  !selections.length ||
  !flags.includes("--approve") ||
  flags.some((flag) => !["--approve", "--pr"].includes(flag)) ||
  selections.some(
    (selector) =>
      !/^(chromium|firefox|\*)\/([a-z0-9]+|\*)\/([a-z0-9-]+|\*)$/.test(
        selector,
      ),
  )
) {
  throw new Error(
    "Usage: node tests/studio-review/approve.mjs RUN_ID 'firefox/mobile/edit' ['*/desktop/edit'] --approve [--pr]",
  );
}
const command = (exe, ...argv) =>
  execFileSync(exe, argv, { encoding: "utf8" }).trim();
const ghJson = (...argv) => JSON.parse(command("gh", ...argv));
if (command("git", "status", "--porcelain"))
  throw new Error("作業ツリーを空にしてから実行してください");
if (command("git", "branch", "--show-current") !== "main")
  throw new Error("main から実行してください");
const repo = ghJson("repo", "view", "--json", "nameWithOwner,owner");
const approvedBy = command("gh", "api", "user", "--jq", ".login");
if (approvedBy.toLowerCase() !== repo.owner.login.toLowerCase()) {
  throw new Error(
    "このリポジトリでは著者の GitHub アカウントから承認してください",
  );
}
const run = ghJson("api", `repos/${repo.nameWithOwner}/actions/runs/${runId}`);
if (
  run.status !== "completed" ||
  run.path !== ".github/workflows/deploy.yml" ||
  run.head_repository?.full_name !== repo.nameWithOwner
) {
  throw new Error("このリポジトリの完了した制作レビュー実行を指定してください");
}

const directory = await mkdtemp(path.join(os.tmpdir(), "studio-approval-"));
try {
  command(
    "gh",
    "run",
    "download",
    runId,
    "--repo",
    repo.nameWithOwner,
    "--name",
    "studio-review",
    "--dir",
    directory,
  );
  const result = JSON.parse(
    await readFile(path.join(directory, "results.json"), "utf8"),
  );
  const quality = JSON.parse(
    await readFile(path.join(directory, "quality.json"), "utf8"),
  );
  if (
    result.sha !== run.head_sha ||
    result.run !== run.html_url ||
    quality.A.status !== "passed" ||
    !result.cases.length ||
    result.cases.some((entry) => entry.errors.length || entry.issues.length)
  ) {
    throw new Error("実行と成果物が一致しないか、不変条件が失敗しています");
  }
  const available = screenshots(result);
  const chosen = new Set();
  for (const selector of selections) {
    const [engine, profile, state] = selector.split("/");
    const matches = result.cases.flatMap((entry) => {
      if (
        (engine !== "*" && engine !== entry.engine) ||
        (profile !== "*" && profile !== entry.profile)
      )
        return [];
      const prefix = `screenshots/${entry.engine}-${entry.profile}-`;
      return entry.screenshots.filter(
        (file) =>
          available.has(file) &&
          file.startsWith(prefix) &&
          (state === "*" || file === `${prefix}${state}.png`),
      );
    });
    if (!matches.length)
      throw new Error(`該当する撮影がありません: ${selector}`);
    for (const file of matches) chosen.add(file);
  }

  const images = await readApprovals(baselineDirectory);
  const changes = [];
  const approvedOn = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tokyo",
  }).format(new Date());
  for (const file of [...chosen].sort()) {
    const bytes = await readFile(path.join(directory, file));
    PNG.sync.read(bytes);
    images[file] = {
      sha: result.sha,
      runId,
      environment: result.environment,
      approvedBy,
      approvedOn,
      sha256: checksum(bytes),
    };
    changes.push({ file, bytes });
  }

  const branch = `review/approve-${runId}-${Date.now()}`;
  command("git", "pull", "--ff-only", "origin", "main");
  if (
    command("git", "rev-parse", "HEAD") !==
    command("git", "rev-parse", "origin/main")
  )
    throw new Error(
      "ローカル main に未公開コミットがあるため、承認専用PRを分離できません",
    );
  // Re-read after updating main so a recent approval of another image is preserved.
  const updated = await readApprovals(baselineDirectory);
  for (const { file } of changes) updated[file] = images[file];
  command("git", "switch", "-c", branch);
  await mkdir(path.join(baselineDirectory, "screenshots"), { recursive: true });
  for (const { file, bytes } of changes)
    await writeFile(path.join(baselineDirectory, file), bytes);
  await writeFile(
    path.join(baselineDirectory, "approval.json"),
    JSON.stringify(
      {
        version: 1,
        images: Object.fromEntries(
          Object.entries(updated).sort(([a], [b]) => a.localeCompare(b)),
        ),
      },
      null,
      2,
    ) + "\n",
  );
  command(
    "git",
    "add",
    "--",
    path.join(baselineDirectory, "approval.json"),
    ...changes.map(({ file }) => path.join(baselineDirectory, file)),
  );
  command(
    "git",
    "commit",
    "-m",
    `Approve selected studio screenshots from run ${runId}`,
  );
  const body = path.join(directory, "approval-pr.md");
  await writeFile(
    body,
    `著者 @${approvedBy} が ${approvedOn}（日本時間）に承認した画面です。\n\n実行: ${run.html_url}\n撮影SHA: \`${result.sha}\`\n\n${changes.map(({ file }) => `- \`${file}\``).join("\n")}\n`,
  );
  if (flags.includes("--pr")) {
    command("git", "push", "-u", "origin", branch);
    console.log(
      command(
        "gh",
        "pr",
        "create",
        "--repo",
        repo.nameWithOwner,
        "--draft",
        "--base",
        "main",
        "--head",
        branch,
        "--title",
        `画面の視覚基準を承認（実行 ${runId}）`,
        "--body-file",
        body,
      ),
    );
  } else {
    console.log(
      `承認PR用ブランチ ${branch} を作成しました（${changes.length}枚）。`,
    );
    console.log(await readFile(body, "utf8"));
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
