import type { Metadata } from "next";
import StudyCards from "./study-cards";

export const metadata: Metadata = { title: "単語暗記 | 単語帳" };

export default function StudyPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-10 sm:px-8 sm:py-16">
      <h1 className="text-2xl font-bold">単語暗記</h1>
      <StudyCards />
    </main>
  );
}
