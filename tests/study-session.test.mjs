import assert from "node:assert/strict";
import { test } from "node:test";
import { studySessionReducer } from "../src/app/study/study-session.ts";

function words(count, offset = 0) {
  return Array.from({ length: count }, (_, index) => ({
    id: offset + index + 1,
    english: `word-${offset + index + 1}`,
    japanese: `訳-${offset + index + 1}`,
  }));
}

for (const count of [1, 7, 10]) {
  test(`${count}枚のカードは訳表示・次カードの2クリックで進み、最後に完了する`, () => {
    const sessionWords = words(count);
    let state = studySessionReducer({ status: "ready" }, { type: "load" });
    assert.equal(state.status, "loading");
    state = studySessionReducer(state, { type: "loaded", words: sessionWords });

    for (let index = 0; index < count; index++) {
      assert.equal(state.status, "studying");
      assert.equal(state.index, index);
      assert.equal(state.words.length, count);
      assert.deepEqual(state.words[state.index], sessionWords[index]);
      assert.equal(state.revealed, false);

      state = studySessionReducer(state, { type: "click" });
      assert.equal(state.status, "studying");
      assert.equal(state.index, index);
      assert.equal(state.revealed, true);

      state = studySessionReducer(state, { type: "click" });
    }
    assert.deepEqual(state, { status: "complete", count });
    assert.deepEqual(studySessionReducer(state, { type: "click" }), state);
  });
}

test("0件の場合は暗記や完了状態に入らない", () => {
  const state = studySessionReducer({ status: "loading" }, { type: "loaded", words: [] });
  assert.deepEqual(state, { status: "empty" });
  assert.deepEqual(studySessionReducer(state, { type: "click" }), state);
});

test("再開始では新しい取得結果の1枚目に戻り、訳は隠れる", () => {
  const original = words(1);
  const next = words(7, 100);
  let state = studySessionReducer({ status: "ready" }, { type: "loaded", words: original });
  state = studySessionReducer(state, { type: "click" });
  state = studySessionReducer(state, { type: "click" });
  assert.equal(state.status, "complete");
  state = studySessionReducer(state, { type: "load" });
  assert.deepEqual(state, { status: "loading" });
  state = studySessionReducer(state, { type: "loaded", words: next });
  assert.deepEqual(state, { status: "studying", words: next, index: 0, revealed: false });
});

test("再開始で0件になった場合も前のセッションを表示しない", () => {
  let state = studySessionReducer({ status: "complete", count: 10 }, { type: "load" });
  state = studySessionReducer(state, { type: "loaded", words: [] });
  assert.deepEqual(state, { status: "empty" });
});

test("取得エラーを0件・完了と区別し、再試行できる", () => {
  let state = studySessionReducer({ status: "loading" }, {
    type: "failed", message: "単語の取得に失敗しました。",
  });
  assert.deepEqual(state, { status: "error", message: "単語の取得に失敗しました。" });
  assert.deepEqual(studySessionReducer(state, { type: "click" }), state);
  state = studySessionReducer(state, { type: "load" });
  state = studySessionReducer(state, { type: "loaded", words: words(1) });
  assert.equal(state.status, "studying");
  assert.equal(state.index, 0);
  assert.equal(state.revealed, false);
});

test("開始前・取得中のカード操作ではセッションを進めない", () => {
  for (const state of [{ status: "ready" }, { status: "loading" }]) {
    assert.deepEqual(studySessionReducer(state, { type: "click" }), state);
  }
});
