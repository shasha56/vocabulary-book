# Tailscale経由の暗記開始不具合の検証

確認日：2026-10-07（日本時間）

## 原因と修正

Next.js 16.3.8の開発サーバーで、スマホから利用する
`shaila.tail05528f.ts.net` が `allowedDevOrigins` に登録されていなかった。
サーバーログには `/_next/hmr` の接続元拒否が記録され、ブラウザでは
WebSocketの接続がHTTP 502で失敗していた。
初期HTMLは表示されるが、開始ボタンを押してもPOSTが発生しない症状を再現した。

`next.config.ts` の `allowedDevOrigins` に上記ホストのみを追加すると、
同じURLで開始・カード操作・再開始が動作した。
Server Actionsの `allowedOrigins` は追加していない。

## ブラウザ検証

Playwright 1.63.0を一時的に使用し、プロジェクトの依存関係は変更していない。
実Tursoに保存済みの5件を読み取り、データの追加・変更・削除は行っていない。

| 接続先 | ブラウザ・端末設定 | 修正前の開始 | 修正後の一連の操作 |
| --- | --- | --- | --- |
| `http://localhost:3011/study` | Chromium / Desktop Chrome | 成功 | 成功 |
| 同上 | Chromium / Pixel 7（タップ） | 成功 | 成功 |
| 同上 | WebKit / iPhone 13（タップ） | 成功 | 成功 |
| `https://shaila.tail05528f.ts.net/study` | Chromium / Desktop Chrome | POSTなし・画面変化なし | 成功 |
| 同上 | Chromium / Pixel 7（タップ） | POSTなし・画面変化なし | 成功 |
| 同上 | WebKit / iPhone 13（タップ） | POSTなし・画面変化なし | 成功 |

修正後は、初期表示で取得しないこと、開始時に1回取得すること、英語のみの表示、
訳表示、次カード、進捗、同一セッション内の重複なし、5枚の完了、
「もう一度」での再取得を確認した。横スクロールとJavaScript例外も発生していない。
Brave実機自体は操作していない。端末設定を使ったChromium・WebKitでの検証である。

## 利用時の注意

修正を含むブランチで開発サーバーを起動し、スマホのページを再読み込みする。
Tailscaleのホスト名を変更した場合は、許可するホスト名も更新する必要がある。

## その他の検証

- `npm run lint`：成功。
- `npx tsc --noEmit --incremental false`：成功。
- `npm test`：49件すべて成功。
- `git diff --check`：成功。
- 開発用JavaScriptへのOrigin付き要求：localhostと上記Tailscaleホストは200、未許可ホストは403。
