# 単語帳Webアプリ

アプリケーションの仕様は [docs/requirements.md](docs/requirements.md) を参照してください。

## Tursoの初期設定

1. ユーザー側でTursoのデータベースと認証トークンを用意します。
2. `.env.example` を参考に、ユーザー側で `.env.local` を作成し、以下を設定します。
   - `TURSO_DATABASE_URL`: Tursoの接続URL（`libsql://...`）
   - `TURSO_AUTH_TOKEN`: データベースの認証トークン
   - `GOOGLE_TRANSLATE_API_KEY`: Google Cloud Translation Basic v2のAPIキー
3. Node.js 24（devcontainerの環境）で `npm run db:init` を実行します。

`db:init` は `db/schema.sql` を実行して `words` テーブルを作成します。
既存テーブルやデータは削除せず、再実行できます。既存テーブルの構造変更は行いません。
`created_at` は保存処理で設定するため、DB側のデフォルト値は設けていません。

アプリのサーバー側からは `src/lib/db.ts` の `getDb()` で接続します。
環境変数は最初の呼び出し時に確認し、ビルド時に接続やテーブル作成を行いません。
接続モジュールは `server-only` でClient Componentからのインポートを防ぎます。
`.env.local` はGit管理対象外です。秘密情報に `NEXT_PUBLIC_` を付けないでください。

公式SDKの使い方は [Turso公式SDK](https://github.com/tursodatabase/libsql-client-ts) を参照してください。

## 翻訳処理

ユーザー側でCloud Translation APIを有効化したGoogle CloudプロジェクトのAPIキーを
`.env.local` の `GOOGLE_TRANSLATE_API_KEY` に設定してください。
設定方法は [Google公式セットアップ手順](https://cloud.google.com/translate/docs/setup) を参照してください。

サーバー側から `src/lib/translation.ts` の `translateToJapanese(english)` を呼び出します。
標準の `fetch` で [Basic v2 REST API](https://cloud.google.com/translate/docs/reference/rest/v2/translate)
へ `source: en`、`target: ja`、`format: text` を指定し、日本語訳を返します。
新しい依存パッケージは追加していません。

APIキーは呼び出し時に確認します。通信には15秒のタイムアウトを設けています。
設定不足・HTTPエラー・通信失敗・タイムアウト・不正なレスポンスは `TranslationError` を送出します。
`message` はユーザー向けの翻訳失敗通知、`code` と `status` はサーバー側の原因確認用です。
APIキー、APIエラー本文、元の通信例外はエラーへ含めません。
正規化・入力検証・重複確認・DB保存・画面への通知は、後続の登録機能で実装します。

## 検証

```bash
npm run lint
npx tsc --noEmit --incremental false
npm run test:translation
npm run build
```

翻訳テストはNode.js 24の標準テスト機能でHTTP通信をモックし、実際のAPIキーや課金を伴いません。

以下はNext.jsの初期構成に含まれる起動手順です。

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
