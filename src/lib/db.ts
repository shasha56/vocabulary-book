import "server-only";

import { createClient, type Client } from "@libsql/client/web";

let client: Client | undefined;

export function getDb(): Client {
  if (client) return client;

  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new Error("TURSO_DATABASE_URL と TURSO_AUTH_TOKEN を設定してください。");
  }

  client = createClient({ url, authToken });
  return client;
}
