import Link from "next/link";
import WordRegistrationForm from "./word-registration-form";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10 sm:px-8 sm:py-16">
      <h1 className="text-2xl font-bold">単語登録</h1>
      <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        英単語や英語フレーズを入力してEnterを押すと、日本語に翻訳して登録します。
      </p>
      <WordRegistrationForm />
      <Link
        href="/study"
        className="mt-4 flex min-h-12 w-full items-center justify-center rounded-md border border-zinc-400 px-4 py-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-600"
      >
        単語暗記へ
      </Link>
    </main>
  );
}
