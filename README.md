# 数学の余白

手書きの目次と「集合とは何か」「写像とファイバー」の独立教材ページを持つ静的サイトです。HTML/CSS/JavaScriptと、同梱のMathJax 3.2.2で動作します。ビルド・npm install・環境変数は不要です。

## ローカルで起動

リポジトリのディレクトリで実行します。

```sh
python3 -m http.server 3000 --bind 0.0.0.0
```

`http://localhost:3000` を開きます。終了は Ctrl+C。

## 公開

`index.html`、`sets.html`、`fibers.html`、`assets/` 全体（MathJax本体・LICENSEを含む）を同じ構成のまま静的ホスティングへ配置します。ビルドコマンド不要。相対パスのためサブディレクトリにも公開できます。

GitHub Pagesではファイルを含むブランチをpushし、**Settings → Pages → Deploy from a branch** で対象ブランチと **/ (root)** を選びます。公開先ではJavaScriptの配信を許可してください。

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
```

`TEST_URL` で検証URL、`CHROMIUM_PATH` でブラウザの実行パスを変更できます。通常表示・全選択・連続操作・キーボード・スマホ幅・外部通信なし・不正数式/読み込み失敗の検出を検証します。

## 集合教材の制作段階

現在は第1段階（本文・五つの見方・数学的な例・記法・基本性質）です。図示位置だけを変える小さな操作を含みます。学校・パズル・ロボット等の本格的な操作事例は、[制作計画](docs/sets-plan.md) に記録しています。未完成の操作部品は公開していません。

## ChatGPTで制作した試作の共有

[content-packages/](content-packages/README.md) にコンテンツごとの仕様・データ・参照実装・画像を保存できます。必要なファイルだけをGitHubで共有し、コミットSHAとディレクトリを指定して統合を依頼します。制作・統合の規約は [AGENTS.md](AGENTS.md) を参照してください。
