import "server-only";

type TranslationErrorCode =
  | "configuration"
  | "http"
  | "network"
  | "timeout"
  | "response";

export class TranslationError extends Error {
  readonly code: TranslationErrorCode;
  readonly status: number | undefined;

  constructor(code: TranslationErrorCode, status?: number) {
    super("翻訳に失敗しました。もう一度お試しください。");
    this.name = "TranslationError";
    this.code = code;
    this.status = status;
  }
}

// 正規化・入力検証・重複確認は、呼び出し元の登録処理で行う。
export async function translateToJapanese(english: string): Promise<string> {
  const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
  if (!apiKey?.trim()) {
    throw new TranslationError("configuration");
  }

  const url = new URL("https://translation.googleapis.com/language/translate/v2");
  url.searchParams.set("key", apiKey);
  const signal = AbortSignal.timeout(15_000);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ q: english, source: "en", target: "ja", format: "text" }),
      cache: "no-store",
      signal,
    });
  } catch {
    // URLに含まれるAPIキーを例外やログへ引き継がない。
    throw new TranslationError(signal.aborted ? "timeout" : "network");
  }

  if (!response.ok) {
    throw new TranslationError("http", response.status);
  }

  let payload: {
    data?: { translations?: { translatedText?: unknown }[] };
  } | null;
  try {
    payload = await response.json();
  } catch {
    throw new TranslationError(signal.aborted ? "timeout" : "response");
  }

  const translations = payload?.data?.translations;
  const japanese = Array.isArray(translations)
    ? translations[0]?.translatedText
    : undefined;
  if (
    !Array.isArray(translations) ||
    translations.length !== 1 ||
    typeof japanese !== "string" ||
    !japanese.trim()
  ) {
    throw new TranslationError("response");
  }

  return japanese;
}
