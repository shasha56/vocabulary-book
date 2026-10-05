import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { TranslationError, translateToJapanese } from "../src/lib/translation.ts";

let originalApiKey;

beforeEach(() => {
  originalApiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
  process.env.GOOGLE_TRANSLATE_API_KEY = "test-placeholder";
});

afterEach(() => {
  mock.restoreAll();
  if (originalApiKey === undefined) delete process.env.GOOGLE_TRANSLATE_API_KEY;
  else process.env.GOOGLE_TRANSLATE_API_KEY = originalApiKey;
});

function isTranslationError(code, status) {
  return (error) => {
    assert.ok(error instanceof TranslationError);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    assert.equal(error.message, "翻訳に失敗しました。もう一度お試しください。");
    assert.ok(!String(error).includes("test-placeholder"));
    assert.equal(error.cause, undefined);
    return true;
  };
}

test("指定された英→日・text形式でPOSTし、日本語訳を返す", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin + url.pathname, "https://translation.googleapis.com/language/translate/v2");
    assert.equal(url.searchParams.get("key"), "test-placeholder");
    assert.equal(options.method, "POST");
    assert.match(options.headers["Content-Type"], /application\/json/);
    assert.equal(options.cache, "no-store");
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual(JSON.parse(options.body), {
      q: "don't", source: "en", target: "ja", format: "text",
    });
    return Response.json({ data: { translations: [{ translatedText: "しないでください" }] } });
  });
  assert.equal(await translateToJapanese("don't"), "しないでください");
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("APIキー未設定時はリクエストを送らない", async () => {
  const fetchMock = mock.method(globalThis, "fetch", async () => {
    assert.fail("APIキー未設定時にfetchを呼ばない");
  });
  for (const key of [undefined, "", "   "]) {
    if (key === undefined) delete process.env.GOOGLE_TRANSLATE_API_KEY;
    else process.env.GOOGLE_TRANSLATE_API_KEY = key;
    await assert.rejects(translateToJapanese("apple"), isTranslationError("configuration"));
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

for (const status of [400, 403, 429, 500]) {
  test(`HTTP ${status} は翻訳失敗となり、APIエラー本文を公開しない`, async () => {
    mock.method(globalThis, "fetch", async () => new Response("test-placeholder", { status }));
    await assert.rejects(translateToJapanese("apple"), isTranslationError("http", status));
  });
}

test("通信エラーの詳細を公開しない", async () => {
  mock.method(globalThis, "fetch", async () => {
    throw new Error("https://example.invalid/?key=test-placeholder");
  });
  await assert.rejects(translateToJapanese("apple"), isTranslationError("network"));
});

test("タイムアウトは翻訳失敗になる", async () => {
  mock.method(AbortSignal, "timeout", (milliseconds) => {
    assert.equal(milliseconds, 15_000);
    return AbortSignal.abort(new DOMException("timeout", "TimeoutError"));
  });
  mock.method(globalThis, "fetch", async (_url, { signal }) => {
    signal.throwIfAborted();
  });
  await assert.rejects(translateToJapanese("apple"), isTranslationError("timeout"));
});

test("不正なJSONは翻訳失敗になる", async () => {
  mock.method(globalThis, "fetch", async () => new Response("not json"));
  await assert.rejects(translateToJapanese("apple"), isTranslationError("response"));
});

test("翻訳結果の欠落・不正な型・空の訳を成功扱いしない", async () => {
  for (const payload of [
    null, {}, { data: null }, { data: { translations: {} } },
    { data: { translations: [] } }, { data: { translations: [null] } },
    { data: { translations: [{ translatedText: 123 }] } },
    { data: { translations: [{ translatedText: "" }] } },
    { data: { translations: [{ translatedText: "   " }] } },
    { data: { translations: [{ translatedText: "りんご" }, { translatedText: "梨" }] } },
  ]) {
    mock.method(globalThis, "fetch", async () => Response.json(payload));
    await assert.rejects(translateToJapanese("apple"), isTranslationError("response"));
    mock.restoreAll();
  }
});
