# 制作スタジオの独立レビュー

GitHub Actionsが固定教材を実際のスタジオで開き、ChromiumとFirefoxで操作と撮影を行う。対象はデスクトップ1440×1000、狭いデスクトップ1024×850、タブレット768×1024、スマートフォン390×844。教材には長文、インライン・独立数式、左右配置のパズルと学校、架空の制作予約を含む。

- [操作用レビューサイト](https://kyosukehigashida.github.io/math_platform/studio-review/)で架空の教材を開ける。制作版と同じHTML・CSS・編集コード・レンダラーを使い、保存先だけタブ内のメモリに切り替える。再読み込みでデータを初期化する。
- [最新のレビュー結果](https://kyosukehigashida.github.io/math_platform/review-results/)には、撮影したSHA、Markdown、計測と操作のJSON、PNG、差分があればそのリンクがある。リンク先がどの変更を撮ったものかはSHAで照合する。公開ページは最新の成功したmainの結果に更新される。
- [各実行のActions履歴](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml)では、実行概要のMarkdownと30日保持する `studio-review` artifactを参照できる。PRや失敗時の記録はこちら。artifactのダウンロードにはGitHubでのログインが必要になることがある。

## 読み方と再現

1. レビュー対象SHAをActionsの結果かPagesにある `review.md` / `results.json` の `sha` と照合する。
2. `results.json` で本文・図・ツールバーの位置と幅、ブロックやコントロール同士の重なり、はみ出し、図の切断、スクロール時の固定バーの位置、数式ダイアログの画面内収まりを確認する。
3. `screenshots/` に編集・閲覧・数式編集・設定・保存失敗・競合の各PNGがある。編集と閲覧は全ページ、操作中の画面はビューポートを撮影する。意図的に発生させたHTTP 500/409は障害再現として操作結果に記録し、想定外のHTTP・コンソール・MathJax・JavaScriptエラーと区別する。
4. 画像から読みにくさや不自然な余白を確認する。数値と画像比較は、読みやすさの判断や実機IME・長時間執筆の検証を補助する。

ローカルでは使い捨ての原稿フォルダで `python3 studio/server.py --port 3002 --drafts /tmp/studio-review-drafts` を起動し、`npm ci --prefix tests/studio-review`、`npx --prefix tests/studio-review playwright install chromium firefox`、`node tests/studio-review/capture.mjs`、`node tests/studio-review/report.mjs` を実行する。既存原稿が入ったフォルダは使わない。CIと同じ画像比較には、workflowの固定Dockerイメージ、同じフォントとOSが必要。ローカル結果は `_studio-review/` に生成される。

## 基準画像を承認する

初回は「基準画像の承認待ち」と表示される。画像比較は、著者が候補を目視で承認した後に有効になる。通常のCIは基準画像を書き換えない。

1. 完成した撮影を一つ選び、両ブラウザ・4画面幅の全48枚、計測と操作結果を確認する。承認対象のSHAと、意図して変更した画面、承認の記録を残す。
2. そのActions artifactの `screenshots/` を `baseline/screenshots/` に配置し、`baseline/approval.json` に `sha`、`environment`（`results.json` からそのままコピー）、`approval`（承認の日付とPR等の記録）を保存する。
3. 実装の修正と基準画像の更新がレビューで区別できるように、基準画像の変更を明記したPRで取り込む。

比較は画像サイズまたはピクセルの差を検出し、両画像と差分PNGを出す。微小な色差とアンチエイリアスはpixelmatchの閾値0.1・既定のAA判定を用いる。寸法差や撮影条件の不一致も失敗扱い。撮影コンテナはdigest、Playwrightはlockfile、日本語フォントはパッケージの版を固定し、代表フォントのハッシュ・ブラウザ版・画面寸法・時刻・ロケール・DPR・動きの抑制設定を記録する。

## 公開境界とChatGPTからのアクセス

Pagesに含めるスタジオ関連ファイルは、UIと描画の固定リスト、メモリ保存アダプター、架空のfixture、CIが生成したレビュー結果。ローカルの `studio/drafts/`、Pythonの保存API、設定や認証情報は公開用コピーの対象外。試用時の入力はタブ内で保持し、試験用の保存通信は実装内で完結する。CIはPagesと同じサブパスで読込・編集・保存・リセットを検証し、API通信がないことも検査する。

ChatGPT側ではまず公開ページのJSONとPNGを直接開き、画像の内容まで見えるか確認する。接続先のネットワーク制限で取得できない場合はActions artifactを取得して参照する。ChatGPT側にGitHubの認証済み接続や画像取得機能がない場合は、artifactから必要なPNGを添付する。PNGを手動で撮影する必要はない。このリポジトリのCI成功と、利用中のChatGPTセッションでの取得成功は別々に確認する。

デプロイ後のCIは匿名HTTPで試用画面、Markdown、SHAを照合したJSON、FirefoxのPNG、視覚比較JSONを取得する。これにより公開経路の確認を再現できる。Codex Cloudから直接接続できない場合でも、このジョブで公開エンドポイントの応答を確認できる。

この開発セッションのCloudネットワークは、公開Pagesドメインへの直接接続と、Actions artifactのダウンロード先（Azure Blob）への接続を403で拒否した。GitHub Actionsの実行状態・注釈は取得できた。接続を許可できるChatGPT環境では公開レポートを使い、制限がある場合はGitHubでダウンロードしたartifactを共有する。
