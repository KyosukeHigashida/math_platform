# 数学コンテンツの制作規約

新規制作・改修の前にこのファイルを読むこと。サイトは静的HTML/CSS/JavaScriptで構成し、手書きの目次を `index.html` に置く。個別教材は独立HTMLに置く。

## 数式は必ず共通MathJax処理を使う

- 共通入口は `assets/math.js`。全ページで `<script src="assets/math.js" defer></script>` を読み込み、教材スクリプトはその後に置く。
- MathJax **3.2.2** の同梱 `tex-svg.js`、内蔵 **MathJax TeX** 数学フォント、SVG出力に統一。マクロは共通設定の `tex.macros`（現在空）のみで定義。ページ独自のMathJax設定・別バージョン・数式エンジン・独自描画を導入しない。
- 数学的な記号、集合要素の数字、単独変数を含むすべての可視数式はLaTeX入力にする。Unicode数式、`<i>x</i>`、SVG `<text>`、Canvas `fillText` 等で代用しない。日本語の説明文・目次番号・非表示のアクセシブルな説明は通常のテキストでよい。
- インラインは `<span data-tex="x"></span>`。独立数式は `<div data-tex="f^{-1}(\{y\})" data-display="true"></div>`。デリミタは不要。要素内に手書きの数式や代替文字を置かない。HTML属性内の引用符等は適切にエスケープする。
- SVGでは `<g class="math-label" data-tex="x" data-x="100" data-y="80" data-size="23"></g>` を使用。座標はSVGのユーザー単位、`data-y` はベースライン、サイズはemの大きさ。共通処理がMathJaxのSVGを挿入する。図形そのものや日本語ラベルは従来のSVGでよい。
- Canvas・アニメーションを新設する場合も、共通処理で生成したSVGまたは共通処理を使うHTMLオーバーレイを用いる。通常の文字描画で数式を描かない。現在の教材にCanvasはなく、Canvas用基盤は追加しない。

## 更新・エラー・検証

- `await SiteMath.ready` 後に数式依存の操作を有効化する。
- 更新は `await SiteMath.setTex(element, latex)`、新しい要素を追加したら `await SiteMath.render(root)` を呼ぶ。DOM変更の自動監視はない。JavaScriptの文字列内では `\\` または `String.raw` を使う。
- `MathJax.tex2svgPromise` 等の直接呼び出しは共通ファイル内だけに限定。複数操作の非同期更新は教材側でも順序を保持する。生成済みSVGやMathMLを手編集しない。
- 共通処理はエラー時にPromiseをrejectし、`SiteMath.errors` に記録し、`math-render-error` イベント・コンソール・画面上の通知に出す。失敗を隠す文字列フォールバックは禁止。
- 通常コンテンツで `SiteMath.errors.length === 0`、すべての `[data-tex]` が `data-math-state="ready"`、`merror` がないことを確認する。本文・図の見た目、インライン/独立数式、全操作、連打、キーボード、狭い画面を確認する。
- 無効なLaTeXとエンジン読み込み失敗は、別の検証ページで意図的に注入して検出経路を確認する。期待した失敗を通常コンテンツのエラーと混同しない。
- `assets/vendor/mathjax-3.2.2/` のLICENSEを公開物に含める。バージョン更新時は一括更新し、同梱元・ハッシュを記録して再検証する。

## ChatGPTとのコンテンツ共有・統合

共有成果物は `content-packages/<コンテンツ名>/` に保存する。統合前に [共有方式](content-packages/README.md) と対象パッケージを読むこと。`spec.md`、`model.json`、`prototype.html`、`preview.png` は必要なものだけを用意し、共通スキーマは要求しない。

- 実行可能な参照実装がある場合は、まず実行して優先的に参照する。数学的な意味とインタラクションを維持し、ビジュアルやアニメーションを独断で変更しない。
- 元の参照実装は原則として保存し、統合先を分ける。参照元のコミットSHAとディレクトリを記録する。
- 本サイトに統合する数式は、上記の共通 `SiteMath` 規約を守る。試作独自の数式レンダラを本番へ持ち込まない。
- 仕様と参照実装の矛盾は具体的な箇所と影響を報告し、黙って解釈を決めない。
- 参照実装と統合先の差異、その理由、比較検証の結果を依頼者へ報告する。再現用の記録は対象の `spec.md` またはコミット/PR説明に残す。
- 今回の仕組みに自動変換・汎用描画・独自DSL・JSON汎用解釈・DB・自動エージェント連携を追加しない。中間表現の設計は、実際の成果物から共通性が確認できてから検討する。
