# 構成とモジュールの責務

「数学の余白」は数学の意味を文章と操作できる図で伝える静的サイト。教材ごとの独立性を保ち、参照実装からの移植や教材単位の削除を容易にする。制作スタジオは著者が教材を書くためのローカル環境であり、長期構想は [スタジオの原仕様](../content-packages/authoring-studio/spec.md) を参照する。

| 場所 | 責務と依存 |
| --- | --- |
| `index.html`、`sets.html`、`fibers.html` | 手書きの目次・独立した教材。教材固有JS/CSS・共通スタイル・SiteMathを明示的に読み込む。 |
| `assets/math.js`、`assets/vendor/` | LaTeXからSVGへの共通描画とエラー報告。同梱MathJaxの詳細は[数式規約](math-rendering.md)。 |
| `assets/style.css`、`assets/sets.css` | 前者は共通組版・MathJaxスタイルとファイバー図、後者は集合教材固有。共通書体・色のトークンを利用する。 |
| `assets/examples/<id>/` | 一例ごとにモデル、描画と操作、局所CSS、単独起動ページ。各モデルはDOM不要。ビューは自身のモデルとSiteMathに依存する。[配置の契約](../assets/examples/README.md) |
| `studio/app.js`、`panels.js`、`inspector.js` | 編集セッション・履歴・動作の調整、左右パネルの開閉とフォーカス、選択ブロックの設定フォーム。 |
| `studio/model.js`、`render.js`、`registry.js` | JSONの移行と配置計算、安定IDでのDOM更新、登録済みの図の選択とマウント。顕在化した数学表記はSiteMathへ委譲する。 |
| `studio/index.html`、`style.css` | 共通の教材組版に編集UIを加える。ツールのスタイルはパネル・ヘッダー・ダイアログに限定し、各図は自身のCSSを使用。 |
| `studio/storage.js`、`server.py`、`review-storage.js` | ブラウザの保存状態・直列化、ループバック限定のディスクI/O・正本、静的デモのメモリ保存。別のビューを作らず、起動時に保存先を選択する。 |
| `tests/`、`tests/studio-review/` | 機能・保存・数学モデルの検証、画面操作・幾何計測・画像比較・承認PR。 |
| `scripts/build-pages.py`、`.github/workflows/deploy.yml` | 公開ツリーの生成、CI判定、公式ActionsでのPages公開。 |
| `content-packages/`、`docs/` | 著者との共有成果物と制作スタジオの仕様、共通の開発・運用文書、履歴。 |

## 公開境界とGit管理

- Pagesはルートの公開教材HTML・`.nojekyll`・`assets/`・合成データの `studio-review/` を配信し、CIが作った `review-results/` を追加する。URLは相対パスで解決し、`/math_platform/` へそのまま配置できる。制作版の `studio/`、Python API、ローカル原稿、共有パッケージ、履歴、認証情報はPages用ツリーにコピーしない。
- GitHub上の公開リポジトリでは追跡済みの全ファイルを読める。共有パッケージや公開前の制作指示をコミットする前に、その公開範囲を確認する。実原稿の保存場所は既定の `studio/drafts/` または明示的に指定したローカルディレクトリ。
- `_site/`、`_studio-review/`、`_studio-probes/`、テスト依存、Pythonキャッシュ、既定の原稿ディレクトリとバックアップはGitの管理対象外。保存場所をカスタマイズする場合は、リポジトリ外を使うか未追跡であることを確認する。
- 固定fixture、依存ロック、同梱MathJaxとライセンス、参照実装、仕様・履歴、明示承認で登録した台帳・PNGは再現に必要な追跡対象。生成された候補画像と差分はActions成果物で扱う。
