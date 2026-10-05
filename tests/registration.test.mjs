import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { after, afterEach, beforeEach, mock, test } from "node:test";
import { createClient } from "@libsql/client";
import { TranslationError } from "../src/lib/translation.ts";

// Nodeのテストでも、Next.jsと同じ @/ エイリアスを解決する。
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      specifier = new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href;
    }
    return nextResolve(specifier, context);
  },
});

let db;
let connectionError;
let translations;
let translate;
let logs;

mock.module("../src/lib/db.ts", {
  exports: { getDb: () => {
    if (connectionError) throw connectionError;
    return db;
  } },
});
mock.module("../src/lib/translation.ts", {
  exports: {
    TranslationError,
    translateToJapanese: async (english) => {
      translations.push(english);
      return translate(english);
    },
  },
});

const { registerWord } = await import("../src/app/actions.ts");
const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");

beforeEach(async (context) => {
  db = createClient({ url: "file::memory:" });
  await db.executeMultiple(schema);
  connectionError = undefined;
  translations = [];
  translate = async () => "りんご";
  logs = [];
  context.mock.method(console, "error", (...args) => logs.push(args));
  context.mock.method(globalThis, "fetch", async () => {
    assert.fail("登録テストで外部通信は行わない");
  });
});
afterEach(() => db.close());
after(() => {
  mock.restoreAll();
  hooks.deregister();
});

test("正規化した英語・訳・登録日時を保存して成功通知を返す", async () => {
  const result = await registerWord(" Apple ");
  assert.deepEqual(result, {
    success: true, english: "apple", japanese: "りんご",
    message: "apple → りんご を登録しました",
  });
  assert.deepEqual(translations, ["apple"]);
  const { rows } = await db.execute("SELECT * FROM words");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].english, "apple");
  assert.equal(rows[0].japanese, "りんご");
  assert.equal(new Date(rows[0].created_at).toISOString(), rows[0].created_at);
  assert.equal(logs.length, 0);
});

test("空文字・空白のみ・201文字・文字列以外はDBと翻訳を呼ばない", async () => {
  connectionError = new Error("DBに接続してはいけない");
  for (const input of ["", " \t\n ", "a".repeat(201), null, undefined, 123, {}, new FormData()]) {
    const result = await registerWord(input);
    assert.equal(result.success, false);
    assert.equal(result.reason, "validation");
  }
  assert.deepEqual(translations, []);
  assert.equal(logs.length, 0);
});

test("正規化後の1文字・200文字を受け付ける", async () => {
  for (const input of [" A ", ` ${"B".repeat(200)} `]) {
    const result = await registerWord(input);
    assert.equal(result.success, true);
    assert.equal(result.english, input.trim().toLowerCase());
  }
});

test("フレーズ・ハイフン・アポストロフィ・数字を翻訳へ送る", async () => {
  const inputs = [" TAKE ADVANTAGE OF ", "COVID-19", "state-of-the-art", "don't", "123"];
  for (const input of inputs) assert.equal((await registerWord(input)).success, true);
  assert.deepEqual(translations, inputs.map((input) => input.trim().toLowerCase()));
});

test("大文字小文字・前後空白が違っても重複として翻訳を省略する", async () => {
  await registerWord("apple");
  for (const input of ["Apple", "APPLE", " apple "]) {
    assert.deepEqual(await registerWord(input), {
      success: false, reason: "duplicate", message: "apple はすでに登録されています。",
    });
  }
  assert.deepEqual(translations, ["apple"]);
  assert.equal((await db.execute("SELECT * FROM words")).rows.length, 1);
});

test("翻訳失敗時はINSERTせず、秘密情報を通知・ログへ含めない", async (context) => {
  const execute = context.mock.method(db, "execute");
  for (const error of [new TranslationError("http", 403), new Error("secret-placeholder")]) {
    translate = async () => { throw error; };
    const result = await registerWord("apple");
    assert.deepEqual(result, {
      success: false, reason: "translation", message: "翻訳に失敗しました。もう一度お試しください。",
    });
    assert.ok(!JSON.stringify({ result, logs }).includes("secret-placeholder"));
  }
  assert.equal(execute.mock.callCount(), 2);
  assert.ok(execute.mock.calls.every((call) => call.arguments[0].sql.startsWith("SELECT")));
  assert.equal((await db.execute("SELECT * FROM words")).rows.length, 0);
  assert.equal(logs[0][1].status, 403);
});

test("DB接続失敗時は翻訳を呼ばない", async () => {
  connectionError = new Error("secret-placeholder");
  const result = await registerWord("apple");
  assert.equal(result.success, false);
  assert.equal(result.reason, "database");
  assert.deepEqual(translations, []);
  assert.ok(!JSON.stringify({ result, logs }).includes("secret-placeholder"));
});

test("重複確認失敗時は翻訳を呼ばない", async (context) => {
  context.mock.method(db, "execute", async () => { throw new Error("secret-placeholder"); });
  const result = await registerWord("apple");
  assert.equal(result.success, false);
  assert.equal(result.reason, "database");
  assert.deepEqual(translations, []);
  assert.ok(!JSON.stringify({ result, logs }).includes("secret-placeholder"));
});

test("DB保存失敗を成功扱いしない", async (context) => {
  const execute = db.execute.bind(db);
  context.mock.method(db, "execute", async (statement) => {
    if (statement.sql.startsWith("INSERT")) throw new Error("secret-placeholder");
    return execute(statement);
  });
  const result = await registerWord("apple");
  assert.deepEqual(result, {
    success: false, reason: "database", message: "単語の保存に失敗しました。",
  });
  assert.deepEqual(translations, ["apple"]);
  assert.equal((await execute("SELECT * FROM words")).rows.length, 0);
  assert.ok(!JSON.stringify({ result, logs }).includes("secret-placeholder"));
});

test("SQL風の入力もパラメーターとして保存され、テーブルを変更しない", async () => {
  const english = "x'); DROP TABLE words;--";
  assert.equal((await registerWord(english)).success, true);
  const { rows } = await db.execute("SELECT english FROM words");
  assert.equal(rows[0].english, english.toLowerCase());
});

test("同時登録でも1件だけ保存し、競合した登録には重複を返す", { timeout: 2000 }, async () => {
  let release;
  const ready = new Promise((resolve) => { release = resolve; });
  translate = async () => {
    if (translations.length === 2) release();
    await ready;
    return "りんご";
  };
  const results = await Promise.all([registerWord("Apple"), registerWord(" apple ")]);
  assert.equal(results.filter((result) => result.success).length, 1);
  assert.equal(results.filter((result) => result.reason === "duplicate").length, 1);
  assert.equal((await db.execute("SELECT * FROM words")).rows.length, 1);
});
