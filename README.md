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
翻訳関数は、以下の単語登録処理から呼び出します。

## 単語登録のサーバー処理

`src/app/actions.ts` のServer Action `registerWord(input)` で単語を登録します。
前後空白の除去・小文字化を行い、正規化後の1〜200文字を受け付けます。
英語かどうかは判定しません。重複確認後に翻訳し、訳とISO形式の登録日時を保存します。
SQLには値をパラメーターで渡し、重複確認後に同時登録が発生した場合も
`english` のUNIQUE制約で重複保存を防ぎます。

戻り値は `RegistrationResult` です。成功時は英語・日本語訳・成功通知を返します。
失敗時は `validation`・`duplicate`・`translation`・`database` の理由と
ユーザー向けメッセージを返し、秘密情報や内部例外を含めません。
翻訳失敗時は保存せず、DB保存失敗時は成功扱いしません。

## 単語登録画面

`/` で英単語・英語フレーズを入力し、Enterまたは「登録する」で登録します。
空白のみ・正規化後200文字超の入力は送信せず、入力エラーを表示します。
IMEの変換確定中のEnterでは送信しません。

翻訳・保存中は入力とボタンを無効化し、Enterの連打による二重送信を防ぎます。
成功時は通知を表示して入力を空に戻します。重複・翻訳失敗・DB失敗・通信失敗時は
入力を保持してメッセージを表示し、処理終了後に入力欄へフォーカスを戻します。
狭い画面でも収まる幅と48px以上の入力・ボタン高さを確保し、長い通知は折り返します。

## 暗記用の単語取得

`src/app/study/actions.ts` のServer Action `getStudyWords()` で、
`ORDER BY RANDOM() LIMIT 10` によりランダムに最大10件を取得します。
同じ取得結果内で単語は重複せず、10件未満なら全件を返します。
呼び出すたびにDBへ問い合わせるため、新しいセッションでは再抽出します。

成功時は `id`・`english`・`japanese` を持つ配列を返します。
0件は成功した空配列として返し、DB接続・取得失敗はエラーメッセージを返します。

## 単語暗記画面

単語登録画面の「単語暗記へ」から `/study` を開きます。
ページを開いただけでは単語を取得せず、「暗記を始める」を押した時点で取得します。
取得中は開始ボタンを無効化し、連続クリックによる二重取得を防ぎます。

カードは最初に英語だけを表示し、1クリックで日本語訳、2クリック目で次へ進みます。
現在位置とカード総数を表示し、最後のカードの2クリック目で完了画面になります。
「もう一度」でDBから再取得し、1枚目の英語表示に戻ります。
0件の場合は登録を促す案内、取得失敗の場合はエラーと再試行できる開始ボタンを表示します。
「単語登録へ」から登録画面に戻れます。

カードは標準のボタンなので、クリック・タップ・Enter・Spaceで操作できます。
長いフレーズや訳を折り返し、カードを画面幅内に収めます。裏返しアニメーションはありません。

## 検証

```bash
npm run lint
npx tsc --noEmit --incremental false
npm test
```

個別に実行する場合：

```bash
npm run test:translation
npm run test:registration
npm run test:study-words
npm run test:study-session
npm run test:acceptance
npm run build
```

翻訳テストはNode.js 24の標準テスト機能でHTTP通信をモックし、実際のAPIキーや課金を伴いません。
登録テストはインメモリSQLiteと翻訳モックを使用し、実TursoやGoogle APIへ接続しません。
登録テストで使用するNode.jsのモジュールモックは実験的機能のため、実行時に警告が表示されます。
暗記用取得テストもインメモリSQLiteとモジュールモックを使用し、外部通信は行いません。
暗記セッションのテストでは、カード進行・完了・再開始・0件・取得失敗の状態遷移を確認します。
連携テストでは、実装済みの翻訳・登録・暗記取得・カード進行を通して確認します。
受け入れ条件の確認範囲と残る手動確認は [MVP受け入れ検証記録](docs/mvp-acceptance.md) を参照してください。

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
