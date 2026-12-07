# 数学の余白

[![GitHub Pagesへのデプロイ](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml?query=branch%3Amain)

**公開サイト： https://kyosukehigashida.github.io/math_platform/**

[本番の実行履歴](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml?query=branch%3Amain)で `deploy` ジョブの成功を確認できます。PRの `build` 成功だけでは公開されません。上のバッジは `main` の実行状態を表示します。

手書きの目次と「集合とは何か」「写像とファイバー」の独立教材ページを持つ静的サイトです。HTML/CSS/JavaScriptと、同梱のMathJax 3.2.2で動作します。ビルド・npm install・環境変数は不要です。

## ローカルで起動

リポジトリのディレクトリで実行します。

```sh
python3 -m http.server 3000 --bind 0.0.0.0
```

`http://localhost:3000` を開きます。終了は Ctrl+C。

## 公開

GitHub Pagesは `.github/workflows/deploy.yml` で自動デプロイします。`main` へのpushで実行され、**Actions → Deploy site to GitHub Pages → Run workflow → main** からも手動実行できます。PRでは公開用ファイルの生成・アップロードだけを検証し、デプロイしません。

初回は管理者が **Settings → Pages → Build and deployment → Source: GitHub Actions** に設定してください。Actionsが無効なら有効化し、公式 `actions/*` の実行を許可します。`github-pages` Environmentに保護ルールがある場合は、`main` からのデプロイを許可し、必要な承認を行ってください。独自のシークレット登録は不要です。

公開先は `https://kyosukehigashida.github.io/math_platform/` です。ページ・CSS・JavaScriptは相対パス、MathJaxは読み込んだスクリプトのURL基準で参照しています。このため `/math_platform/` がそのままベースパスになり、HTMLへの `<base>` 追加やURLの書き換えは不要です。

静的サイトなのでコンパイルやnpm installはありません。ワークフローの準備工程では次のコマンドで公開用の `_site/` を生成します。

```sh
mkdir -p _site
cp -- *.html .nojekyll _site/
cp -R assets _site/assets
```

ローカルで作り直す場合は、以前生成した `_site/` を取り除いてから実行してください。公開対象はルートのHTML、`.nojekyll`、`assets/` 全体（MathJax本体・LICENSEを含む）です。制作規約・テスト・`content-packages/` はGitHub上に保存し、公開サイトの成果物には含めません。別の静的ホスティングでは `_site/` の中身をそのまま配置できます。

## 数式と操作

- LaTeX入力 → 共通の `assets/math.js` → MathJax SVG。本文・独立数式・図のラベル・ボタン・動的結果すべてで同じエンジンとMathJax TeXフォントを使います。
- 数式制作・追加方法は必ず [AGENTS.md](AGENTS.md) を参照してください。
- 行き先のボタンはクリック・タップ、TabとEnter/Spaceで操作できます。
- JavaScriptが必要です。無効時は案内を表示します。MathJax読み込み失敗や不正なLaTeXは画面とコンソールに通知し、`SiteMath.errors` に記録します。
- MathJaxは約2.1 MB（未圧縮）です。CDN・外部フォントへの接続は不要です。追加のTeX拡張は自動取得しません。

## 検証

開発環境にPlaywrightとChromiumがある場合、サーバー起動後に以下を実行します（サイトの公開には不要）。

```sh
node tests/browser.cjs
node tests/sets.cjs
node tests/examples-model.mjs
node tests/examples-browser.cjs
```

`TEST_URL` で検証URL、`CHROMIUM_PATH` でブラウザの実行パスを変更できます。通常表示・全選択・連続操作・キーボード・スマホ幅・外部通信なし・不正数式/読み込み失敗の検出を検証します。

## 集合教材の制作段階

本文に加え、学校・スライドパズル・ロボット・鉄道・ハノイの塔・色の分類・運動の七つの操作事例があります。各例は `assets/examples/<id>/index.html` で単独実行できます。[移植・削除方法](assets/examples/README.md)、[参照仕様・検証・制約](docs/issue-2-integration.md)、[制作計画](docs/sets-plan.md) を参照してください。数学モデルのテストにはNode.js 22以降を使います。

## ChatGPTで制作した試作の共有

[content-packages/](content-packages/README.md) にコンテンツごとの仕様・データ・参照実装・画像を保存できます。必要なファイルだけをGitHubで共有し、コミットSHAとディレクトリを指定して統合を依頼します。制作・統合の規約は [AGENTS.md](AGENTS.md) を参照してください。

## 制作スタジオ（ローカル専用）

Firefox/Linuxでも通常保存できるローカルAPIを使用します。以前の `python3 -m http.server` は閲覧専用で、自動保存には使えません。古いサーバーはCtrl+Cで停止してください。

```sh
cd ~/math_platform
git pull --ff-only origin main
python3 studio/server.py
```

**http://localhost:3000/studio/** を開き、「新規原稿」で英数字の名前を付けます。以後は入力確定後に自動保存され、Ctrl+Sでも保存できます。「保存済み」と保存先の表示を確認してください。次回は一覧から「原稿を開く」で再開します。原稿は `studio/drafts/`、直前の正常版は `.json.bak` に保存されます。サーバーを止めてもファイルは残ります。

- 本文はクリックして入力。数式は「数式を挿入」、既存数式はその式をクリックして編集・確定・取消。Enterは段落分割、Shift+Enterは改行です。
- 選択したブロックの前後に追加できます。下の選択ブロック設定で配置・幅・余白・図を変更します。「原稿を閲覧する」で編集用UIを隠します。
- 「競合」は外部で原稿が更新された状態です。手元の変更を残す場合は「別名保存」。ディスク版へ戻る場合は「ディスク版を開く」を選びます。無断で上書きしません。
- 保存に失敗したら画面を閉じず、接続や保存先を確認してCtrl+Sで再試行してください。「JSONバックアップを書き出す」も使用できます。
- 破損時は一覧で対象を選び「直前のバックアップを開く」→「別名保存」。元ファイルを変更せず復旧できます。
- 旧JSONは「原稿JSONを取り込む」→「別名保存」。ファイル選択・ダウンロードは互換・バックアップ用途です。
- 原稿をGitHubで共有するときは `content-packages/<教材名>/lesson.json` へコピーし、commit/pushしてください。原稿と制作指示は公開リポジトリ上で他者にも見えます。自動pushはしません。
- 完成教材は画面の「完成済み教材・使い方」から別タブで閲覧できます。既存HTMLの直接編集や公開用書出しは未対応です。

Python標準ライブラリだけで動作します。APIはループバック限定です。ポート変更は `--port 3002`、保存先変更は `--drafts /path/to/manuscripts`。同じ原稿フォルダでの二重起動は拒否します。ブラウザの最後の原稿名以外、保存の正本はディスク上にあります。

検証は `python3 tests/studio-api.py`、`node tests/studio-storage.mjs`。ブラウザテストはサーバーを起動して `TEST_URL=http://127.0.0.1:3000/ node tests/studio.cjs`。PlaywrightのFirefoxがある場合は `BROWSER=firefox` を追加できます。**Firefox実機・OSの日本語IME・長時間の著者試用は未確認で、P0完了とはしていません。** [仕様・レビュー対応と進捗](content-packages/authoring-studio/progress.md)を参照してください。制作画面・保存API・原稿はGitHub Pagesの配信対象外です。
