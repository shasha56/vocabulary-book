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
let requests;
let originalApiKey;
mock.module("../src/lib/db.ts", { exports: { getDb: () => db } });
const { registerWord } = await import("../src/app/actions.ts");
const { getStudyWords } = await import("../src/app/study/actions.ts");
const { studySessionReducer } = await import("../src/app/study/study-session.ts");
const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");

beforeEach(async (context) => {
  db = createClient({ url: "file::memory:" });
  await db.executeMultiple(schema);
  requests = [];
  originalApiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
  process.env.GOOGLE_TRANSLATE_API_KEY = "test-placeholder";
  context.mock.method(console, "error", () => {});
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin + url.pathname, "https://translation.googleapis.com/language/translate/v2");
    assert.equal(url.searchParams.get("key"), "test-placeholder");
    assert.equal(options.method, "POST");
    const body = JSON.parse(options.body);
    assert.deepEqual(body, { q: body.q, source: "en", target: "ja", format: "text" });
    requests.push(body.q);
    return Response.json({ data: { translations: [{ translatedText: `訳:${body.q}` }] } });
  });
});

afterEach(() => {
  db.close();
  if (originalApiKey === undefined) delete process.env.GOOGLE_TRANSLATE_API_KEY;
  else process.env.GOOGLE_TRANSLATE_API_KEY = originalApiKey;
});
after(() => {
  mock.restoreAll();
  hooks.deregister();
});

for (const count of [1, 7, 10, 12]) {
  test(`${count}件の登録から翻訳・保存・暗記完了・再取得まで連携する`, async () => {
    for (let index = 1; index <= count; index++) {
      const english = `word-${index}`;
      const result = await registerWord(` Word-${index} `);
      assert.deepEqual(result, {
        success: true, english, japanese: `訳:${english}`,
        message: `${english} → 訳:${english} を登録しました`,
      });
    }
    assert.equal(requests.length, count);
    const stored = (await db.execute("SELECT * FROM words")).rows;
    assert.equal(stored.length, count);
    for (const row of stored) assert.equal(new Date(row.created_at).toISOString(), row.created_at);

    const result = await getStudyWords();
    assert.equal(result.success, true);
    assert.equal(result.words.length, Math.min(10, count));
    let state = studySessionReducer({ status: "ready" }, { type: "loaded", words: result.words });
    const displayed = new Set();
    for (let index = 0; index < result.words.length; index++) {
      assert.equal(state.index, index);
      assert.equal(state.revealed, false);
      const word = state.words[state.index];
      assert.ok(!displayed.has(word.id));
      displayed.add(word.id);
      assert.equal(word.japanese, `訳:${word.english}`);
      assert.ok(stored.some((row) => row.id === word.id && row.english === word.english));
      state = studySessionReducer(state, { type: "click" });
      assert.equal(state.revealed, true);
      assert.equal(state.index, index);
      state = studySessionReducer(state, { type: "click" });
    }
    assert.deepEqual(state, { status: "complete", count: Math.min(10, count) });
    state = studySessionReducer(state, { type: "load" });
    const next = await getStudyWords();
    assert.equal(next.success, true);
    state = studySessionReducer(state, { type: "loaded", words: next.words });
    assert.equal(state.status, "studying");
    assert.equal(state.index, 0);
    assert.equal(state.revealed, false);
    assert.equal(requests.length, count, "暗記・再取得では翻訳を呼ばない");
  });
}

test("0件のDB取得結果では暗記セッションを開始しない", async () => {
  const result = await getStudyWords();
  assert.deepEqual(result, { success: true, words: [] });
  assert.deepEqual(studySessionReducer({ status: "ready" }, { type: "loaded", words: result.words }),
    { status: "empty" });
  assert.equal(requests.length, 0);
});

test("重複・不正入力では翻訳を増やさず、保存済み単語は暗記できる", async () => {
  assert.equal((await registerWord(" Apple ")).success, true);
  assert.equal((await registerWord("APPLE")).reason, "duplicate");
  for (const input of ["", "   ", "a".repeat(201)]) {
    assert.equal((await registerWord(input)).reason, "validation");
  }
  assert.deepEqual(requests, ["apple"]);
  const result = await getStudyWords();
  assert.deepEqual(result.words.map(({ english, japanese }) => ({ english, japanese })),
    [{ english: "apple", japanese: "訳:apple" }]);
});

test("翻訳HTTPエラー時はDB保存されず、暗記用取得も0件になる", async (context) => {
  context.mock.method(globalThis, "fetch", async () => new Response("secret-placeholder", { status: 503 }));
  const result = await registerWord("apple");
  assert.equal(result.success, false);
  assert.equal(result.reason, "translation");
  assert.ok(!JSON.stringify(result).includes("secret-placeholder"));
  assert.deepEqual(await getStudyWords(), { success: true, words: [] });
});

test("不正な翻訳レスポンスではDB保存されない", async (context) => {
  context.mock.method(globalThis, "fetch", async () => Response.json({ data: { translations: [] } }));
  assert.equal((await registerWord("apple")).reason, "translation");
  assert.deepEqual(await getStudyWords(), { success: true, words: [] });
});

test("翻訳後の保存失敗を成功扱いせず、暗記対象にも含めない", async (context) => {
  const execute = db.execute.bind(db);
  context.mock.method(db, "execute", async (statement) => {
    if (typeof statement === "object" && statement.sql.startsWith("INSERT")) {
      throw new Error("secret-placeholder");
    }
    return execute(statement);
  });
  const result = await registerWord("apple");
  assert.equal(result.success, false);
  assert.equal(result.reason, "database");
  assert.deepEqual(requests, ["apple"]);
  assert.ok(!JSON.stringify(result).includes("secret-placeholder"));
  assert.deepEqual(await getStudyWords(), { success: true, words: [] });
});
