# 制作スタジオの独立レビュー

GitHub Actionsが固定教材を実際のスタジオで開き、ChromiumとFirefoxで操作と撮影を行う。対象は1440×1000、1024×850、768×1024、390×844、1280×620、1920×1080の6条件。教材には長文、インライン・独立数式、左右配置のパズルと学校、架空の制作予約を含む。

- [操作用レビューサイト](https://kyosukehigashida.github.io/math_platform/studio-review/)で架空の教材を開ける。制作版と同じHTML・CSS・編集コード・レンダラーを使い、保存先だけタブ内のメモリに切り替える。再読み込みでデータを初期化する。
- [最新のレビュー結果](https://kyosukehigashida.github.io/math_platform/review-results/)には、撮影したSHA、Markdown、計測と操作のJSON、PNG、差分があればそのリンクがある。リンク先がどの変更を撮ったものかはSHAで照合する。公開ページは最新の成功したmainの結果に更新される。
- [各実行のActions履歴](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml)では、実行概要のMarkdownと30日保持する `studio-review` artifactを参照できる。PRや失敗時の記録はこちら。artifactのダウンロードにはGitHubでのログインが必要になることがある。

## 読み方と再現

1. レビュー対象SHAをActionsの結果かPagesにある `review.md` / `results.json` の `sha` と照合する。
2. `results.json` で本文・図・ツールバーの位置と幅、ブロックやコントロール同士の重なり、はみ出し、図の切断、スクロール時の固定バーの位置、数式ダイアログの画面内収まりを確認する。
3. `screenshots/` に編集・閲覧・数式編集・設定・保存失敗・競合の各PNGがある。編集と閲覧は全ページ、操作中の画面はビューポートを撮影する。意図的に発生させたHTTP 500/409は障害再現として操作結果に記録し、想定外のHTTP・コンソール・MathJax・JavaScriptエラーと区別する。
4. 画像から読みにくさや不自然な余白を確認する。数値と画像比較は、読みやすさの判断や実機IME・長時間執筆の検証を補助する。

ローカルでは使い捨ての原稿フォルダで `python3 studio/server.py --port 3002 --drafts /tmp/studio-review-drafts` を起動し、`npm ci --prefix tests/studio-review`、`npx --prefix tests/studio-review playwright install chromium firefox`、`node tests/studio-review/capture.mjs`、`node tests/studio-review/report.mjs` を実行する。既存原稿が入ったフォルダは使わない。CIと同じ画像比較には、workflowの固定Dockerイメージ、同じフォントとOSが必要。ローカル結果は `_studio-review/` に生成される。

通常CIの `writing/results.json` は、ChromiumとFirefoxで既存教材・新規原稿を編集し、サーバーを再起動して内容を照合し、公開候補HTMLとその操作を確認した結果。保存領域は実行ごとの使い捨てであり、撮影する編集内容には試験用の文章を使う。ローカルでは `node tests/studio-review/writing.mjs` を実行する。

## 基準画像を承認する

レポートのHTMLと `quality.json` には次の判定がある。

| 区分 | 対象 | CI判定 |
| --- | --- | --- |
| A | 保存、数式、操作、幾何学、既存教材 | 違反で失敗 |
| B | マニフェストで承認されたブラウザ・画面幅・状態 | 差分、PNG欠落、撮影欠落、撮影環境やハッシュ不一致で失敗 |
| C | 未承認の画面 | 直近の成功したmain実行にある同じ画面と比較し、差分を報告。Aは適用される |

Cの比較元はPRのbaseコミット、mainではpush前のコミットの成功実行を優先し、なければ取得可能な直近のmainの成功実行を使う。比較元がない、保持期限が切れた、または環境が異なる場合はレポートで区別する。B・Cとも、差分には比較元・今回・差分PNGを残す。Bの失敗でもartifactを保存する。前後のPNGがバイト単位で同一なら同じファイルへのリンクを使い、差分を出した画像は保存済みの比較元へのリンクを再利用する。比較は画像サイズまたはピクセルの差を検出し、微小な色差とアンチエイリアスはpixelmatchの閾値0.1・既定のAA判定を用いる。撮影コンテナはdigest、Playwrightはlockfile、日本語フォントは固定アーカイブで揃える。

1. 著者が[レビュー結果](https://kyosukehigashida.github.io/math_platform/review-results/)またはActions artifactを開き、今回承認する画面を確認する。Actionsの実行IDと、画像名に対応する `ブラウザ/画面幅/状態` を選ぶ。例として `firefox/mobile/edit` は1枚、`*/desktop/edit` は両ブラウザのデスクトップ編集画面。
2. GitHub CLIに著者のアカウントでログインし、変更のないローカル `main` で実行する。実行IDは承認するものに置き換える。

   ```sh
   npm ci --prefix tests/studio-review
   node tests/studio-review/approve.mjs RUN_ID 'firefox/mobile/edit' '*/desktop/settings' --approve --pr
   ```

3. `--approve` は指定した画面への明示承認。CLIが実行と成果物のSHAを照合して、選んだ画像だけを `baseline/screenshots/` に保存する。`baseline/approval.json` には画像ごとに撮影SHA、実行ID、撮影環境、承認者、承認日（日本時間）、PNGのSHA-256を記録する。`--pr` はドラフトPRを開き、省くとローカルに承認PR用のコミットを作る。実装変更とは別に、対象画像と理由をレビューして取り込む。

既存の承認は選択した画像単位で更新する。新規の画面は、台帳へ載るまでCの候補として扱う。通常CIは台帳もPNGも書き換えない。

## CIゲートと回帰テストの自己検証

GitHubのmain用Rulesetまたは保護ルールで、実際に表示されるチェック名 `studio-invariants`、`studio-review`、`visual-regression-contract`、`build` を必須にし、PR経由のマージを要求する。GitHub上でこの設定が有効な場合に必須チェック失敗でマージを防止できる。設定調査時、mainは未保護で、適用されるRulesetsは空だった。保護の詳細取得は連携権限で403。今回、リポジトリの保護設定は変更していない。必須チェックを設定するまではマージ前に対象PRの全チェックの成功を確認する。Pages側のbuildと公開は失敗時に停止する。

通常のCIは `visual-regression-contract` ジョブで一時コピーを使用し、同一画像、Bの変更、Cの変更、実ブラウザ内で発生させた重なり・overflow、基準PNG欠落、今回の撮影欠落、環境不一致を試す。元の台帳とPNGのバイト列が変わらないことも検証する。検証証跡は `studio-regression-probes` artifactに入る。

Actionsの実行画面から `visual_probe` を指定して個別プローブも実行できる。個別プローブは実際の判定終了コードを返すので、`approved-change`、`geometry`、`missing-image` は意図してActionsを失敗させる。`unchanged` と `candidate-change` は成功し、後者では差分を出す。いずれも一時ファイルを使い、撮影基準の登録やPages公開は発生しない。

制作スタジオの撮影・計測は専用コードに置く。判定には画像一覧、撮影環境、不変条件の結果を入力する形にしているため、将来は教材や個別インタラクティブでも撮影シナリオを別に用意し、この比較・基準画像の運用を適用できる。

## 公開境界とChatGPTからのアクセス

Pagesに含めるスタジオ関連ファイルは、UIと描画の固定リスト、メモリ保存アダプター、架空のfixture、CIが生成したレビュー結果。ローカルの `studio/drafts/`、Pythonの保存API、設定や認証情報は公開用コピーの対象外。試用時の入力はタブ内で保持し、試験用の保存通信は実装内で完結する。CIはPagesと同じサブパスで読込・編集・保存・リセットを検証し、API通信がないことも検査する。

ChatGPT側ではまず公開ページのJSONとPNGを直接開き、画像の内容まで見えるか確認する。接続先のネットワーク制限で取得できない場合はActions artifactを取得して参照する。ChatGPT側にGitHubの認証済み接続や画像取得機能がない場合は、artifactから必要なPNGを添付する。PNGを手動で撮影する必要はない。このリポジトリのCI成功と、利用中のChatGPTセッションでの取得成功は別々に確認する。

デプロイ後のCIは匿名HTTPで試用画面、Markdown、SHAを照合したJSON、FirefoxのPNG、視覚比較JSONを取得する。これにより公開経路の確認を再現できる。Codex Cloudから直接接続できない場合でも、このジョブで公開エンドポイントの応答を確認できる。

この開発セッションのCloudネットワークは、公開Pagesドメインへの直接接続と、Actions artifactのダウンロード先（Azure Blob）への接続を403で拒否した。GitHub Actionsの実行状態・注釈は取得できた。接続を許可できるChatGPT環境では公開レポートを使い、制限がある場合はGitHubでダウンロードしたartifactを共有する。
