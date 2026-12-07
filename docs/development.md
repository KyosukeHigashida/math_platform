# 開発・検証・公開手順

[起動の入口](../README.md#ローカルで使う)から、自分の端末で教材またはスタジオを開く。教材の閲覧にnpmやビルドは不要。コマンド例はリポジトリ直下で実行する。

## 原稿の保存と復旧

`python3 studio/server.py` は標準ライブラリで127.0.0.1に配信し、保存先ごとに二重起動を防ぐ。ポートは `--port 3002`、保管場所は `--drafts /path/to/manuscripts` で指定できる。テストでは使い捨てのディレクトリを使う。

原稿管理から保存先を確認する。保存に失敗した場合は接続とディスクを確認してから保存を再試行する。競合時は「保存・復旧」の「別名保存」で編集中の原稿を残すか、「ディスク版を開く」で外部更新版を確認する。破損時は一覧で対象を選択して「直前のバックアップを開く」、続けて「別名保存」を選ぶ。旧JSONは「原稿JSONを取り込む」、次に「別名保存」を選ぶ。公開リポジトリへの共有は [コンテンツ共有規約](../content-packages/README.md) と [公開境界](architecture.md#公開境界とgit管理) に従う。

## 既存教材と公開用書出し

初回は原稿管理で既存教材を選び、`lesson-fibers.json` または `lesson-sets.json` をローカル保存先に作る。以後の本文・数式・追加ブロックはこの原稿、元のページの構造・図・アンカーは `studio/lessons/` の読み取り用テンプレートを参照する。テンプレートの版違いは検出して停止する。公開HTMLを更新しても、同じ原稿を引き続きテンプレートから開ける。

「公開用HTMLを書き出す」はプレビュー兼公開候補をダウンロードする。既存教材は `fibers.html` / `sets.html`、新規原稿は `lesson.html` が既定名。サイトの `assets/` と同じ階層の候補用ディレクトリでHTTP配信して確認し、既存URLへの反映は明示的なファイル差替えとGitの通常手順で行う。公開候補に制作予約・編集UI・保存API・原稿JSONは含まれない。

## テスト

| 入口 | 目的 |
| --- | --- |
| `bash tests/run-functional.sh invariants` | Pythonの保存API・再起動、JSの保存状態・原稿形式・旧版移行、七事例の数学モデル。Python 3とNode.js 22以降を使う。 |
| `bash tests/run-functional.sh browser` | Chromiumでスタジオの編集・保存・復旧、二つの公開教材の操作、MathJaxのバージョンとエラー検出、七事例の独立性を検証。 |
| [独立画面レビュー](../content-packages/authoring-studio/independent-review/README.md#読み方と再現) | Chromium・Firefox×6条件の操作、撮影、幾何計測、A/B/C判定。 |
| `node tests/studio-review/probe.mjs` | 一時ファイルで基準欠落・環境違い・画像差分・幾何違反を注入して品質ゲート自身を検証。 |

ブラウザ機能テストの前に `npm ci --prefix tests/studio-review` と `npx --prefix tests/studio-review playwright install chromium` を実行する。Playwright同梱ブラウザ以外を使うときは `CHROMIUM_PATH` を指定する。次のように、使い捨て保存先のスタジオに対して実行する。

```sh
python3 studio/server.py --port 3002 --drafts "$(mktemp -d)"
```

別の端末で `TEST_URL=http://127.0.0.1:3002/ bash tests/run-functional.sh browser`。個別のテストは `tests/run-functional.sh` に列挙している。Firefoxでスタジオ機能テスト単独を試す場合は、Firefoxもインストールし、`BROWSER=firefox NODE_PATH="$PWD/tests/studio-review/node_modules" TEST_URL=http://127.0.0.1:3002/ node tests/studio.cjs` を実行する。実機IMEの検証は自動操作と別に行う。

## 公開用成果物

```sh
python3 scripts/build-pages.py _site
python3 -m http.server 3000 --bind 127.0.0.1 --directory _site
```

生成先は新規か空のディレクトリを指定する。ルートに新しい公開教材を追加したら `scripts/build-pages.py` の `PUBLIC_PAGES` に追加する。再生成では別の出力先も使用できる。CIと同じ教材・アセット・静的デモをコピーする。CI生成済みのレビュー成果物を同梱する場合は `--review-results /path/to/studio-review` を指定する。公開URLのサブパスは相対リンクで解決する。 [含まれるファイルと公開境界](architecture.md#公開境界とgit管理)

GitHub側の配信元は **Settings → Pages → Build and deployment → Source → GitHub Actions**。ワークフローはPRでビルドまで実行し、`main` のpushと `main` の手動実行で公開する。手動実行は **Actions → Deploy site to GitHub Pages → Run workflow**。通常公開では `visual_probe` に `none` を選ぶ。 `deploy` ジョブは匿名で配信ファイルと対象SHAも確認する。必須チェックの設定や承認の運用は [独立レビュー](../content-packages/authoring-studio/independent-review/README.md#ciゲートと回帰テストの自己検証) を参照する。
