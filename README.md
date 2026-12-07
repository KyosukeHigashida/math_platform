# 数学の余白

[![GitHub Pagesへのデプロイ](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml?query=branch%3Amain)

「集合とは何か」と「写像とファイバー」を、文章と操作できる図で読む静的サイトです。HTML/CSS/JavaScriptと同梱のMathJaxで動きます。 [公開サイト](https://kyosukehigashida.github.io/math_platform/)

## ローカルで使う

リポジトリ直下で、目的に合う方を起動します。どちらも既定でポート3000を使います。終了は Ctrl+C です。

| 用途 | コマンド | 開く場所 |
| --- | --- | --- |
| 完成教材を読む | `python3 -m http.server 3000 --bind 127.0.0.1` | [目次](http://localhost:3000/) |
| 原稿を編集して保存する | `python3 studio/server.py` | [制作スタジオ](http://localhost:3000/studio/) |

制作スタジオでは「原稿一覧」から教材タイトルを押して開きます。「新規原稿」でタイトルを入力すると本文から書き始められます。既存教材は同じ画面の閲覧表示で開き、「編集に戻る」で執筆できます。元の公開HTMLは保持され、編集内容はローカル原稿に保存されます。

- 本文でEnterを押すと同じ組版ブロック内に段落を追加し、Shift+Enterで行を改めます。組版単位を分ける場合は「ブロックを分割」を使います。
- 本文のカーソル位置に「文中数式」、独立数式や図は「＋ 挿入」から選びます。既存の式を押すと編集できます。図と隣の本文は「設定」の「文章と図の配置」で横・上下に切り替えます。
- 「閲覧に切替」と「編集に戻る」で教材内の位置を保ちます。「原稿一覧 → 公開用HTMLを書き出す → 公開用HTMLをダウンロード」で静的HTMLを取得できます。出力は同じサイトの `assets/` を参照します。制作予約が残る場合は書出しを止めます。 [運用手順](docs/development.md#既存教材と公開用書出し)

ローカルAPIが変更を自動保存し、Ctrl+Sでも保存できます。「保存済み」と原稿管理にある保存先を確認してください。既定の原稿は `studio/drafts/`、直前の正常版は同じ場所の `.json.bak` です。競合時は作業中の内容を「別名保存」できます。破損した原稿は「ファイル操作・復旧」から「直前のバックアップを開く」を選び、別名で保存します。JSONの取込み・書出しも同じ欄にあります。 [運用手順](docs/development.md#原稿の保存と復旧)

[試用画面](https://kyosukehigashida.github.io/math_platform/studio-review/) の変更はそのタブのメモリに保存され、再読み込みで初期化されます。

## 開発・公開

- テスト、画面レビュー、公開用ファイル生成の手順は [開発ガイド](docs/development.md) にあります。
- `main` が更新されるとGitHub Actionsが検証してPagesへ公開します。PRでも検証と静的成果物生成を実行します。 [本番の実行履歴](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml?query=branch%3Amain)
- 数式、図、操作型教材、試作統合を始めるときは [制作ガイド](AGENTS.md) を参照してください。モジュール構成と公開境界は [構成と公開境界](docs/architecture.md)、スタジオの実装状況は [現在地](content-packages/authoring-studio/progress.md) にあります。
