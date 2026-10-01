# 単語帳Webアプリ

アプリケーションの仕様は [docs/requirements.md](docs/requirements.md) を参照してください。

## Tursoの初期設定

1. ユーザー側でTursoのデータベースと認証トークンを用意します。
2. `.env.example` を参考に、ユーザー側で `.env.local` を作成し、以下を設定します。
   - `TURSO_DATABASE_URL`: Tursoの接続URL（`libsql://...`）
   - `TURSO_AUTH_TOKEN`: データベースの認証トークン
   - `GOOGLE_TRANSLATE_API_KEY`: 翻訳処理を実装する際に使用するAPIキー
3. Node.js 24（devcontainerの環境）で `npm run db:init` を実行します。

`db:init` は `db/schema.sql` を実行して `words` テーブルを作成します。
既存テーブルやデータは削除せず、再実行できます。既存テーブルの構造変更は行いません。
`created_at` は保存処理で設定するため、DB側のデフォルト値は設けていません。

アプリのサーバー側からは `src/lib/db.ts` の `getDb()` で接続します。
環境変数は最初の呼び出し時に確認し、ビルド時に接続やテーブル作成を行いません。
接続モジュールは `server-only` でClient Componentからのインポートを防ぎます。
`.env.local` はGit管理対象外です。秘密情報に `NEXT_PUBLIC_` を付けないでください。

公式SDKの使い方は [Turso公式SDK](https://github.com/tursodatabase/libsql-client-ts) を参照してください。

## 検証

```bash
npm run lint
npx tsc --noEmit --incremental false
npm run build
```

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
