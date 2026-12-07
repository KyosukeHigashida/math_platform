# 数学の余白の作業ガイド

静的HTML/CSS/JavaScriptの教材サイト。手書きの目次は `index.html`、各教材は独立HTMLに置く。新しい依存・汎用基盤は、作業上の必要性が確認できたときに検討する。各作業では次の該当文書と対象ファイルを読む。

| 作業 | 参照する正本 |
| --- | --- |
| 数学的な文章 | 対象教材とその参照パッケージ、[数式描画](docs/math-rendering.md) |
| 図・アニメーション | [数式描画](docs/math-rendering.md)のSVG・Canvas・動的更新、対象教材と参照実装 |
| インタラクティブ | [独立配置・移植・削除](assets/examples/README.md)、[数式描画](docs/math-rendering.md)、対象パッケージ |
| 制作スタジオ | [執筆実用化の優先指示](content-packages/authoring-studio/writing-readiness.md)、[現行の要件](content-packages/authoring-studio/requirements.md)と[現在地](content-packages/authoring-studio/progress.md)。画面操作の改修では[執筆開始前の仕上げ](content-packages/authoring-studio/editor-polish.md)と[操作設計](content-packages/authoring-studio/interaction-design.md) |
| 保存・公開基盤 | [構成と境界](docs/architecture.md)、[開発・公開手順](docs/development.md)。保存変更ではスタジオの現行要件も参照 |
| テスト・品質管理 | [テストの入口](docs/development.md#テスト)と、スタジオ画面では[独立レビューとA/B/C](content-packages/authoring-studio/independent-review/README.md) |
| ChatGPTとの成果物共有 | [共有・統合規約](content-packages/README.md)と対象パッケージ |

## 共通の約束

- 数式は本文・図・動的表示を含めてLaTeXから共通 `SiteMath` で描画する。制作時は数式描画の正本に従う。
- 作業前に現行要件と実装を照合する。著者の最新指示を優先し、重要な矛盾は記録する。[過去の記録](docs/history/README.md)は設計理由を追うために必要なときに開く。
- スタジオに関する実装状況・検証・残作業は現在地へ反映する。実機IMEと自動操作の結果は区別する。画面改修では既存レビューで同じ教材を前後比較する。著者による明示承認のPRで承認画像と台帳を更新する。
- 実原稿や制作指示の公開範囲を確認する。Pagesの試用画面と検証成果物には架空の固定教材を使う。

## 完了までの公開手順

- ユーザーから別の指定がない限り、依頼された変更は実装・必要な検証・コミット・PR作成に続けて、CI成功とマージ可能な状態を確認し、mainへのマージ、GitHub Pagesのデプロイ成功確認まで行う。PR作成だけで完了扱いにせず、マージの再確認は求めない。
- 失敗した検証や競合は解消してから進める。ブランチ保護や必須レビューは迂回しない。権限・必須承認などで進められない場合は、具体的な未完了操作と理由を報告する。
- 完了報告には公開URLとデプロイ結果を含める。公開ページの確認が環境の通信制限等でできなかった場合は、Actionsの成功確認とは区別して記載する。
