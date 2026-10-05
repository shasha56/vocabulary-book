"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { registerWord, type RegistrationResult } from "./actions";

export default function WordRegistrationForm() {
  const [english, setEnglish] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const sending = useRef(false);
  const composing = useRef(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!pending && result) input.current?.focus();
  }, [pending, result]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || composing.current) return;

    const normalized = english.trim().toLowerCase();
    if (normalized.length === 0 || normalized.length > 200) {
      setResult({
        success: false,
        reason: "validation",
        message: "英語を1〜200文字で入力してください。",
      });
      return;
    }

    // Reactの再描画前にEnterが連打されても送信は1回にする。
    sending.current = true;
    setPending(true);
    setResult(null);
    try {
      const response = await registerWord(english);
      setResult(response);
      if (response.success) setEnglish("");
    } catch {
      setResult({
        success: false,
        reason: "database",
        message: "登録結果を確認できませんでした。もう一度お試しください。",
      });
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <form className="mt-8" onSubmit={handleSubmit} noValidate aria-busy={pending}>
      <fieldset disabled={pending} className="min-w-0">
        <label htmlFor="english" className="block text-sm font-semibold">
          英単語・英語フレーズ
        </label>
        <p id="input-help" className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          1〜200文字。例：apple、take advantage of
        </p>
        <input
          id="english"
          name="english"
          ref={input}
          type="text"
          value={english}
          onChange={(event) => setEnglish(event.target.value)}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (composing.current || event.nativeEvent.isComposing || event.keyCode === 229)
            ) {
              event.preventDefault();
            }
          }}
          aria-describedby="input-help registration-feedback"
          aria-invalid={result?.success === false && result.reason === "validation"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          className="mt-3 min-h-12 w-full min-w-0 rounded-md border border-zinc-400 bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 dark:border-zinc-600"
        />
        <button
          type="submit"
          className="mt-4 min-h-12 w-full rounded-md bg-blue-700 px-4 py-3 text-base font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-60"
        >
          {pending ? "翻訳・登録中..." : "登録する"}
        </button>
      </fieldset>
      <p
        id="registration-feedback"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={`mt-4 min-h-6 text-sm leading-6 [overflow-wrap:anywhere] ${
          result?.success === false
            ? "text-red-700 dark:text-red-400"
            : "text-zinc-700 dark:text-zinc-300"
        }`}
      >
        {pending ? "翻訳・登録中..." : result?.message}
      </p>
    </form>
  );
}
