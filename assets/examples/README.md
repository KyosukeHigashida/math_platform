# 操作事例の単独実行・移植・削除

各ディレクトリは一つの例だけを持つ。`model.js` はDOMに依存しない数学モデル、`view.js` は描画と操作、`style.css` はその例のrootに限定したスタイル、`index.html` は単独実行ページ。登録一覧や共通描画エンジンはない。

リポジトリ直下で `python3 -m http.server 3000` を起動し、例えば `http://localhost:3000/assets/examples/motion-functions/` を開く。他の例のファイルは不要。ブラウザのES Modulesを使うため `file://` ではなくHTTPで配信する。

## ページへの配置

ページで既存の共通 `assets/math.js` を一度読み込み、対象例のCSSと空のrootを配置する。rootはその例専用にし、同じrootへの二重mountはしない。

```html
<link rel="stylesheet" href="assets/examples/motion-functions/style.css">
<script src="assets/math.js" defer></script>
<div id="motion-example"></div>
<script type="module">
  import { mount } from './assets/examples/motion-functions/view.js';
  const instance = await mount(document.getElementById('motion-example'));
  // 動的に取り外すときは instance.destroy() を呼ぶ。
</script>
```

`mount(root, { math: SiteMath })` は初期数式の描画を待って解除用オブジェクトを返す。省略時は既存の `window.SiteMath` を使う。各呼出しの状態・イベント・更新キューは独立する。別のrootで同じ例を複数表示でき、内部に固定DOM IDを作らない。`destroy()` はイベントを解除し、予約中の更新を停止し、rootの中身を消す。root要素自体は呼出し側が取り除く。

## 移植

同じサイト内なら対象ディレクトリをそのまま使い、配置ブロックを移動するだけでよい。運動の例を `fibers.html` に移す場合も他の例を変更しない。ページ階層に応じてCSS・module・共通MathJax入口の相対パスだけを調整する。

別サイトへ持ち出す場合は、対象ディレクトリに加えて `assets/math.js` と `assets/vendor/mathjax-3.2.2/` 全体（LICENSEを含む）を同じ相対関係で持ち出す。既存の `assets/style.css` は単独ページの余白・文字等に使用しているため、見た目を維持する場合はこれも含める。独自の数式レンダラに置き換えない。数式規約は [共通数式描画](../../docs/math-rendering.md)、参照元と差異は [統合記録](../../docs/issue-2-integration.md) を読む。

## 削除

1. `sets.html` の `<!-- Example <id>: ... -->` から直後の `</script>` までを削除する。CSS、root、importとmountはこの一つのブロック内にある。
2. 他のページからも使われていなければ対象の `assets/examples/<id>/` だけを削除する。共通MathJaxや別の例には触れない。
3. `tests/examples-model.mjs` の対象import・検証と、`tests/examples-browser.cjs` の対象ID・操作検証を取り除く。残った例と既存教材のテストを実行する。

公開処理は `assets/` をそのままコピーするため、例ごとの登録・削除設定はない。例を並べ替える場合はHTMLの配置ブロックだけを移動する。
