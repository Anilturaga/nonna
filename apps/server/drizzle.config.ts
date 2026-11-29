import { defineConfig } from "drizzle-kit";

// drizzle-kit runs from apps/server; the app itself runs from the repo root (DB_PATH default ./data/nonna.db).
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env["DB_PATH"] ?? "../../data/nonna.db" },
});
