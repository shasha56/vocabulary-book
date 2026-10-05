"use server";

import { getDb } from "@/lib/db";

export type StudyWord = {
  id: number;
  english: string;
  japanese: string;
};

export type StudyWordsResult =
  | { success: true; words: StudyWord[] }
  | { success: false; message: string };

export async function getStudyWords(): Promise<StudyWordsResult> {
  try {
    const { rows } = await getDb().execute(
      "SELECT id, english, japanese FROM words ORDER BY RANDOM() LIMIT 10",
    );
    const words = rows.map((row): StudyWord => {
      if (
        typeof row.id !== "number" ||
        !Number.isSafeInteger(row.id) ||
        typeof row.english !== "string" ||
        typeof row.japanese !== "string"
      ) {
        throw new Error("Unexpected word data");
      }
      return { id: row.id, english: row.english, japanese: row.japanese };
    });
    return { success: true, words };
  } catch {
    console.error("単語暗記: DB接続または単語の取得に失敗しました。");
    return {
      success: false,
      message: "単語の取得に失敗しました。もう一度お試しください。",
    };
  }
}
