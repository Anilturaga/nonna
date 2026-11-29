import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { env } from "../env";
import * as schema from "./schema";

mkdirSync(dirname(env.dbPath), { recursive: true });

export const sqlite = new Database(env.dbPath, { create: true });
sqlite.exec("PRAGMA journal_mode = WAL;");
sqlite.exec("PRAGMA busy_timeout = 5000;");

export const db = drizzle(sqlite, { schema });
export type Db = typeof db;

let migrated = false;
/** idempotent; runs at import so the repo's prepared statements see the tables */
export function runMigrations(): void {
  if (migrated) return;
  migrate(db, { migrationsFolder: resolve(import.meta.dir, "../../drizzle") });
  migrated = true;
}
runMigrations();
