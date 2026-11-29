// Storage schema. Every table except `docs` (an identity registry) is append-only:
// SQLite triggers (migration 0002) reject UPDATE and DELETE on history tables.
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** identity registry: one row per (kind, id), inserted once */
export const docs = sqliteTable(
  "docs",
  {
    kind: text("kind").notNull(),
    id: text("id").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.id] })],
);

export const docVersions = sqliteTable(
  "doc_versions",
  {
    kind: text("kind").notNull(),
    id: text("id").notNull(),
    v: integer("v").notNull(),
    /** JSON, validated with DocBodies[kind]; for tombstones the last live body */
    body: text("body").notNull(),
    author: text("author", { enum: ["user", "agent", "system"] }).notNull(),
    runId: text("run_id"),
    deleted: integer("deleted", { mode: "boolean" }).notNull().default(false),
    note: text("note"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.id, t.v] }), index("doc_versions_run").on(t.runId)],
);

export const pantryEvents = sqliteTable("pantry_events", {
  seq: integer("seq").primaryKey({ autoIncrement: true }),
  item: text("item").notNull(),
  qty: real("qty").notNull(),
  unit: text("unit").notNull(),
  source: text("source").notNull(),
  confidence: real("confidence").notNull(),
  note: text("note"),
  at: text("at").notNull(),
  author: text("author").notNull(),
  runId: text("run_id"),
});

export const cookEvents = sqliteTable(
  "cook_events",
  {
    seq: integer("seq").primaryKey({ autoIncrement: true }),
    planId: text("plan_id").notNull(),
    type: text("type").notNull(),
    /** JSON CookEvent */
    body: text("body").notNull(),
    at: text("at").notNull(),
    author: text("author").notNull(),
    runId: text("run_id"),
  },
  (t) => [index("cook_events_plan").on(t.planId), index("cook_events_type").on(t.type)],
);

export const photos = sqliteTable("photos", {
  id: text("id").primaryKey(),
  /** path relative to DATA_DIR */
  path: text("path").notNull(),
  mime: text("mime").notNull(),
  bytes: integer("bytes").notNull(),
  createdAt: text("created_at").notNull(),
});

export const assets = sqliteTable("assets", {
  id: text("id").primaryKey(),
  path: text("path").notNull(),
  mime: text("mime").notNull(),
  recipeId: text("recipe_id"),
  note: text("note"),
  createdAt: text("created_at").notNull(),
});

export const agentRuns = sqliteTable("agent_runs", {
  id: text("id").primaryKey(),
  text: text("text").notNull(),
  /** JSON TurnRequest */
  request: text("request").notNull(),
  startedAt: text("started_at").notNull(),
});

/** append-only status log per run; the latest row is the run's status. The final row carries the transcript. */
export const agentRunEvents = sqliteTable(
  "agent_run_events",
  {
    seq: integer("seq").primaryKey({ autoIncrement: true }),
    runId: text("run_id").notNull(),
    status: text("status", { enum: ["running", "done", "error", "undone"] }).notNull(),
    detail: text("detail"),
    /** JSON array of stream-json messages */
    transcript: text("transcript"),
    at: text("at").notNull(),
  },
  (t) => [index("agent_run_events_run").on(t.runId)],
);
