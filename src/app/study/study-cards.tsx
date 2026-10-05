"use client";

import Link from "next/link";
import { useEffect, useReducer, useRef } from "react";
import { getStudyWords } from "./actions";
import { studySessionReducer } from "./study-session";

export default function StudyCards() {
  const [session, dispatch] = useReducer(studySessionReducer, { status: "ready" });
  const fetching = useRef(false);
  const card = useRef<HTMLButtonElement>(null);
  const completion = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (session.status === "studying") card.current?.focus();
    if (session.status === "complete") completion.current?.focus();
  }, [session.status]);

  async function startSession() {
    if (fetching.current) return;
    fetching.current = true;
    dispatch({ type: "load" });
    try {
      const result = await getStudyWords();
      if (result.success) dispatch({ type: "loaded", words: result.words });
      else dispatch({ type: "failed", message: result.message });
    } catch {
      dispatch({ type: "failed", message: "単語の取得に失敗しました。もう一度お試しください。" });
    } finally {
      fetching.current = false;
    }
  }

  return (
    <section className="mt-8" aria-label="暗記セッション">
      {session.status === "loading" && (
        <p role="status" className="text-sm leading-6">単語を取得中...</p>
      )}
      {session.status === "empty" && (
        <p role="status" className="text-sm leading-6">
          登録されている単語がありません。<br />単語を登録してください。
        </p>
      )}
      {session.status === "error" && (
        <p role="alert" className="text-sm leading-6 text-red-700 dark:text-red-400">
          {session.message}
        </p>
      )}
      {session.status === "studying" && (
        <>
          <p aria-live="polite" aria-atomic="true" className="text-sm font-semibold">
            {session.index + 1} / {session.words.length}
          </p>
          <button
            ref={card}
            type="button"
            onClick={() => dispatch({ type: "click" })}
            aria-describedby="card-help"
            className="mt-4 flex min-h-56 w-full flex-col items-center justify-center gap-6 rounded-lg border border-zinc-400 bg-background p-6 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-600"
          >
            <span lang="en" className="w-full text-2xl font-semibold [overflow-wrap:anywhere]">
              {session.words[session.index].english}
            </span>
            {session.revealed && (
              <span className="w-full text-xl [overflow-wrap:anywhere]" aria-live="polite">
                {session.words[session.index].japanese}
              </span>
            )}
          </button>
          <p id="card-help" className="mt-4 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            {session.revealed
              ? "もう一度クリックすると次へ進みます。"
              : "カードをクリックすると日本語訳を表示します。"}
          </p>
        </>
      )}
      {session.status === "complete" && (
        <div>
          <h2 ref={completion} tabIndex={-1} className="text-xl font-bold">暗記完了</h2>
          <p className="mt-3 text-sm leading-6">{session.count}枚終了しました。</p>
        </div>
      )}
      {session.status !== "studying" && (
        <button
          type="button"
          onClick={startSession}
          disabled={session.status === "loading"}
          className="mt-4 min-h-12 w-full rounded-md bg-blue-700 px-4 py-3 text-base font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-60"
        >
          {session.status === "complete" ? "もう一度" : "暗記を始める"}
        </button>
      )}
      <Link
        href="/"
        className="mt-4 flex min-h-12 w-full items-center justify-center rounded-md border border-zinc-400 px-4 py-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-600"
      >
        単語登録へ
      </Link>
    </section>
  );
}
