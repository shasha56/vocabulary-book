import { readFile } from "node:fs/promises";
import { createClient } from "@libsql/client/web";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || !authToken) {
  console.error("TURSO_DATABASE_URL と TURSO_AUTH_TOKEN を設定してください。");
  process.exitCode = 1;
} else {
  let client;
  try {
    const sql = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
    client = createClient({ url, authToken });
    await client.executeMultiple(sql);
    console.info("words テーブルを初期化しました。");
  } catch {
    console.error("DBの初期化に失敗しました。接続設定・通信状態を確認してください。");
    process.exitCode = 1;
  } finally {
    client?.close();
  }
}
