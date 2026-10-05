"use server";

import { getDb } from "@/lib/db";
import { TranslationError, translateToJapanese } from "@/lib/translation";

export type RegistrationResult =
  | { success: true; english: string; japanese: string; message: string }
  | {
      success: false;
      reason: "validation" | "duplicate" | "translation" | "database";
      message: string;
    };

export async function registerWord(input: unknown): Promise<RegistrationResult> {
  if (typeof input !== "string") {
    return { success: false, reason: "validation", message: "英語を1〜200文字で入力してください。" };
  }

  const english = input.trim().toLowerCase();
  if (english.length === 0 || english.length > 200) {
    return { success: false, reason: "validation", message: "英語を1〜200文字で入力してください。" };
  }

  const duplicate: RegistrationResult = {
    success: false,
    reason: "duplicate",
    message: `${english} はすでに登録されています。`,
  };

  let db: ReturnType<typeof getDb>;
  try {
    db = getDb();
    const existing = await db.execute({
      sql: "SELECT id FROM words WHERE english = ? LIMIT 1",
      args: [english],
    });
    if (existing.rows.length > 0) return duplicate;
  } catch {
    console.error("単語登録: DB接続または重複確認に失敗しました。");
    return { success: false, reason: "database", message: "単語の確認に失敗しました。もう一度お試しください。" };
  }

  let japanese: string;
  try {
    japanese = await translateToJapanese(english);
  } catch (error) {
    if (error instanceof TranslationError) {
      console.error("単語登録: 翻訳に失敗しました。", { code: error.code, status: error.status });
    } else {
      console.error("単語登録: 翻訳中に想定外のエラーが発生しました。");
    }
    return { success: false, reason: "translation", message: "翻訳に失敗しました。もう一度お試しください。" };
  }

  try {
    const saved = await db.execute({
      // 重複確認後に別リクエストが保存しても、UNIQUE制約で重複を防ぐ。
      sql: "INSERT INTO words (english, japanese, created_at) VALUES (?, ?, ?) ON CONFLICT(english) DO NOTHING",
      args: [english, japanese, new Date().toISOString()],
    });
    if (saved.rowsAffected === 0) return duplicate;
    if (saved.rowsAffected !== 1) throw new Error("Unexpected insert result");
  } catch {
    console.error("単語登録: DB保存に失敗しました。");
    return { success: false, reason: "database", message: "単語の保存に失敗しました。" };
  }

  return {
    success: true,
    english,
    japanese,
    message: `${english} → ${japanese} を登録しました`,
  };
}
