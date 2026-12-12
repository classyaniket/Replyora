import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

// Real PostgreSQL in memory. Never connects to or seeds a Replyora deployment.
export async function database() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    alter default privileges in schema public grant all on tables to service_role;`);
  await migrate(db, "0001_init");
  return db;
}

export async function migrate(db: PGlite, migration: string) {
  await db.exec(await readFile(`supabase/migrations/${migration}.sql`, "utf8"));
}
