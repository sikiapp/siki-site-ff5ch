# 5chスレタイ検索 サイトプラグイン（Siki）

Siki で [5chスレタイ検索](https://ff5ch.syoboi.jp/)（ff5ch.syoboi.jp）の検索結果を板として開くためのサイトプラグインです。閲覧専用です。

> **注意**: サイトプラグインは Siki 本体と同じ権限で動作します。このプラグインが行うのは、ff5ch.syoboi.jp の検索結果（JSON）の取得だけです。ファイル操作、子プロセスの起動、ff5ch.syoboi.jp 以外への通信はしません。

## 導入

Siki の「設定 › プラグイン › サイトプラグイン」の「登録一覧」から「5chスレタイ検索」を導入します。

以前の Siki に内蔵されていた 5chスレタイ検索の対応は、このプラグインに置き換わりました。

## 対応する URL

| URL | 開くもの |
| --- | --- |
| `https://ff5ch.syoboi.jp/?q=<検索語>` | 検索結果（スレッド一覧）。板名は検索語 |

## 動作

- 検索結果の JSON（`alt=json`）を 200 件まで読みます。
- 一覧の各行は 5ch のスレッドを指します。行を開くと、Siki の 5ch の対応でスレッドが開きます。このプラグイン自身はスレッドを持ちません。
- スレッドのタイトルの先頭に `《<板>》` を付けます（板名の列は既定で表示されないため）。板名の列には板の名前（「スマホアプリ」など）を入れます。
- ニュース系の板（`…plus`）では、タイトルの末尾の `[記者名★]` をスレッドを立てた人の列に移します。
- 検索語は、板のキー（保存先のフォルダ名）として、UTF-8 のバイト列を base64url にしたものを使います。そのため、UTF-8 で 96 バイト（日本語でおよそ 32 文字）を超える検索語は扱えません。

## 開発

Node.js 20 以降が必要です。

| コマンド | 内容 |
| --- | --- |
| `npm test` | `test/` の試験を実行します。手で書いた小さなデータを使い、ネットワークには接続しません。 |
| `npm run typecheck` | TypeScript の型を検査します。 |
| `npm run build` | `dist/index.js` を作ります。 |
| `npm run validate` | ビルドしたうえで、package.json と `dist/index.js` を Siki と同じ規則で検査します。 |
| `npm run pack` | 配布用の `release/ff5ch-<version>.siki-site.zip` を作り、SHA-256 を表示します。 |

`v1.0.0` のようなタグを push すると、GitHub Actions（`release.yml`）が zip を作って Release に添付します。新しい版は、登録一覧（[sikiapp/siki-site-plugins](https://github.com/sikiapp/siki-site-plugins)）の `index.json` の `versions` に追加します。

SDK は npm の [`@romtenma/siki-site-plugin-sdk`](https://www.npmjs.com/package/@romtenma/siki-site-plugin-sdk) を使います。プラグインが SDK から使うのは型だけで、`dist/index.js` には `src/index.ts` のコードだけが入ります。

## ライセンス

MIT
