# 数学の余白

[![GitHub Pagesへのデプロイ](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml?query=branch%3Amain)

「集合とは何か」と「写像とファイバー」を、文章と操作できる図で読む静的サイトです。HTML/CSS/JavaScriptと同梱のMathJaxで動きます。 [公開サイト](https://kyosukehigashida.github.io/math_platform/)

## ローカルで使う

リポジトリ直下で、目的に合う方を起動します。どちらも既定でポート3000を使います。終了は Ctrl+C です。

| 用途 | コマンド | 開く場所 |
| --- | --- | --- |
| 完成教材を読む | `python3 -m http.server 3000 --bind 127.0.0.1` | [目次](http://localhost:3000/) |
| 原稿を編集して保存する | `python3 studio/server.py` | [制作スタジオ](http://localhost:3000/studio/) |

制作スタジオでは左上の「原稿管理」から「新規原稿」または「原稿を開く」を選びます。本文をクリックして入力し、「数式」または描画済みの式からLaTeXを編集します。選択ブロックの前後に「前に追加」「後に追加」で内容を挿入し、右上の「設定」で配置を調整します。「閲覧」で現在の原稿を読む表示に切り替えます。完成教材へのリンクは原稿管理の「教材と使い方」にあります。

ローカルAPIが変更を自動保存し、Ctrl+Sでも保存できます。「保存済み」と原稿管理にある保存先を確認してください。既定の原稿は `studio/drafts/`、直前の正常版は同じ場所の `.json.bak` です。競合時は作業中の内容を「別名保存」できます。破損した原稿は「保存・復旧」から「直前のバックアップを開く」を選び、別名で保存します。JSONの取込み・書出しも同じ欄にあります。 [運用手順](docs/development.md#原稿の保存と復旧)

[試用画面](https://kyosukehigashida.github.io/math_platform/studio-review/) の変更はそのタブのメモリに保存され、再読み込みで初期化されます。

## 開発・公開

- テスト、画面レビュー、公開用ファイル生成の手順は [開発ガイド](docs/development.md) にあります。
- `main` が更新されるとGitHub Actionsが検証してPagesへ公開します。PRでも検証と静的成果物生成を実行します。 [本番の実行履歴](https://github.com/KyosukeHigashida/math_platform/actions/workflows/deploy.yml?query=branch%3Amain)
- 数式、図、操作型教材、試作統合を始めるときは [制作ガイド](AGENTS.md) を参照してください。モジュール構成と公開境界は [構成と公開境界](docs/architecture.md)、スタジオの実装状況は [現在地](content-packages/authoring-studio/progress.md) にあります。
