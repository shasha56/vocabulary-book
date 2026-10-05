import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { after, afterEach, beforeEach, mock, test } from "node:test";
import { createClient } from "@libsql/client";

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
let logs;
mock.module("../src/lib/db.ts", {
  exports: { getDb: () => {
    if (connectionError) throw connectionError;
    return db;
  } },
});
const { getStudyWords } = await import("../src/app/study/actions.ts");
const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");

beforeEach(async (context) => {
  db = createClient({ url: "file::memory:" });
  await db.executeMultiple(schema);
  connectionError = undefined;
  logs = [];
  context.mock.method(console, "error", (...args) => logs.push(args));
  context.mock.method(globalThis, "fetch", async () => {
    assert.fail("暗記用取得テストで外部通信は行わない");
  });
});
afterEach(() => db.close());
after(() => {
  mock.restoreAll();
  hooks.deregister();
});

async function seed(count) {
  for (let index = 1; index <= count; index++) {
    await db.execute({
      sql: "INSERT INTO words (english, japanese, created_at) VALUES (?, ?, ?)",
      args: [`word-${index}`, `日本語-${index}`, "2026-10-01T00:00:00.000Z"],
    });
  }
}

for (const count of [0, 1, 7, 10, 11, 100]) {
  test(`登録数${count}件で最大10件を重複なく返す`, async () => {
    await seed(count);
    const result = await getStudyWords();
    assert.equal(result.success, true);
    assert.equal(result.words.length, Math.min(10, count));
    assert.equal(new Set(result.words.map((word) => word.id)).size, result.words.length);
    for (const word of result.words) {
      assert.deepEqual(word, {
        id: word.id, english: `word-${word.id}`, japanese: `日本語-${word.id}`,
      });
      assert.ok(word.id >= 1 && word.id <= count);
    }
    if (count <= 10) {
      assert.deepEqual(result.words.map((word) => word.id).sort((a, b) => a - b),
        Array.from({ length: count }, (_, index) => index + 1));
    }
    assert.equal(logs.length, 0);
  });
}

test("呼び出すたびにDBを取得し、追加された単語も次のセッションに含める", async () => {
  await seed(1);
  const first = await getStudyWords();
  await db.execute({
    sql: "INSERT INTO words (english, japanese, created_at) VALUES (?, ?, ?)",
    args: ["new-word", "追加単語", "2026-10-01T00:00:00.000Z"],
  });
  const second = await getStudyWords();
  assert.equal(first.words.length, 1);
  assert.equal(second.words.length, 2);
  assert.ok(second.words.some((word) => word.english === "new-word"));
});

test("ランダム抽出で全単語が選ばれ得る", async (context) => {
  await seed(12);
  // SQLiteのrandom()を決定的に差し替え、確率に依存せず抽出順序を検証する。
  const orders = [
    Array.from({ length: 12 }, (_, index) => index + 1),
    Array.from({ length: 12 }, (_, index) => 12 - index),
  ];
  const execute = db.execute.bind(db);
  let calls = 0;
  context.mock.method(db, "execute", async (sql) => {
    assert.match(sql, /ORDER BY RANDOM\(\) LIMIT 10/);
    const values = orders[calls++];
    const deterministic = sql.replace("RANDOM()", `CASE id ${values.map((id, rank) => `WHEN ${id} THEN ${rank}`).join(" ")} END`);
    return execute(deterministic);
  });
  const first = await getStudyWords();
  const second = await getStudyWords();
  assert.deepEqual(first.words.map((word) => word.id), orders[0].slice(0, 10));
  assert.deepEqual(second.words.map((word) => word.id), orders[1].slice(0, 10));
  assert.equal(new Set([...first.words, ...second.words].map((word) => word.id)).size, 12);
  assert.equal(calls, 2);
});

test("DB接続失敗を0件と混同せず、秘密情報を返さない", async () => {
  connectionError = new Error("secret-placeholder");
  const result = await getStudyWords();
  assert.deepEqual(result, {
    success: false, message: "単語の取得に失敗しました。もう一度お試しください。",
  });
  assert.equal(logs.length, 1);
  assert.ok(!JSON.stringify({ result, logs }).includes("secret-placeholder"));
});

test("SQL失敗を0件と混同せず、秘密情報を返さない", async (context) => {
  context.mock.method(db, "execute", async () => { throw new Error("secret-placeholder"); });
  const result = await getStudyWords();
  assert.equal(result.success, false);
  assert.equal(result.words, undefined);
  assert.equal(logs.length, 1);
  assert.ok(!JSON.stringify({ result, logs }).includes("secret-placeholder"));
});

test("不正な取得データを成功扱いしない", async (context) => {
  context.mock.method(db, "execute", async () => ({ rows: [{ id: 1, english: null, japanese: "訳" }] }));
  assert.equal((await getStudyWords()).success, false);
});
