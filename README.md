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

## 制作スタジオ（P0開発中・ローカル専用）

ローカルサーバーで `/studio/` を開きます。本文・数式・図・制作予約を編集し、JSONファイルに保存/再読込できます。現時点ではP0の最初の実装で、公開用書出しや数式単位の編集は未完了です。制作画面はGitHub Pagesへ配信しません。[仕様と進捗](content-packages/authoring-studio/progress.md)を参照してください。

スタジオ上部の「完成済みの教材を読む」から、集合・写像の完成版を別タブで閲覧できます。保存済みの原稿は「原稿JSONを開く」→「原稿を閲覧する」の順で確認します。完成版HTMLをスタジオに取り込んで直接編集する機能は未対応です。

手元の画面へ更新を反映するには、リポジトリのフォルダで `git pull --ff-only origin main` を実行し、ブラウザを再読み込みしてください。サーバーはホームフォルダではなくリポジトリ直下で起動します。
