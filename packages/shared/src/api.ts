// HTTP + SSE contract between web and server.
//
// Routes (all under /api, all require the passcode cookie except /api/auth and /api/health):
//   POST /api/auth                 { passcode } -> sets httpOnly cookie
//   GET  /api/events               SSE stream of ServerEvent (one JSON per `data:` line)
//   POST /api/turn                 TurnRequest -> { runId }   (agent output arrives over SSE)
//   POST /api/photos               multipart "photo" -> { photoId }
//   GET  /api/photos/:id, /api/assets/:id
//   GET  /api/docs/:kind[/:id], PUT /api/docs/:kind/:id, versions, restore (append-only; nothing is ever deleted)
//   GET  /api/pantry, POST /api/pantry    the fridge: append-only signed deltas
//   GET  /api/table                the plan on the kitchen table (or null)
//   POST /api/table                TableChange -> Plan       (add/remove dishes, ready time; rescheduled)
//   GET  /api/cook/:planId, POST /api/cook/:planId/events
//   GET  /api/runs, POST /api/runs/:id/undo
import { z } from "zod";
import { CookState, DocKind } from "./domain";

export const TurnRequest = z.object({
  text: z.string().min(1).max(4000),
  photoId: z.string().optional(),
  /** the page open over the kitchen (null = the kitchen itself), so the agent can act on it */
  page: z.string().nullable().default(null),
});
export type TurnRequest = z.infer<typeof TurnRequest>;

export const ServerEvent = z.discriminatedUnion("type", [
  /** Nonna speaks (TTS on the client) */
  z.object({ type: z.literal("say"), runId: z.string(), text: z.string(), focus: z.string().optional() }),
  /** a question shown above the mic with tappable answers; answering sends a turn */
  z.object({ type: z.literal("ask"), runId: z.string(), question: z.string(), options: z.array(z.string()) }),
  /** open a page over the kitchen (null closes it): "book", "recipe:<id>", "fridge", "stove", "oven", "cook", "tool:<id>" */
  z.object({ type: z.literal("open"), page: z.string().nullable(), step: z.string().optional() }),
  /** a doc changed: refetch */
  z.object({ type: z.literal("doc"), kind: DocKind, id: z.string(), v: z.number() }),
  z.object({ type: z.literal("pantry") }),
  z.object({ type: z.literal("cook"), planId: z.string(), state: CookState }),
  /** agent run lifecycle (drives the dock's thinking state) */
  z.object({ type: z.literal("run"), runId: z.string(), status: z.enum(["started", "thinking", "tool", "done", "error"]), detail: z.string().optional() }),
  /** the background sketcher drawing a recipe's pictures */
  z.object({ type: z.literal("sketch"), recipeId: z.string(), status: z.enum(["queued", "drawing", "done", "error"]) }),
]);
export type ServerEvent = z.infer<typeof ServerEvent>;

export const TableChange = z.object({
  add: z.array(z.string()).optional(),
  remove: z.array(z.string()).optional(),
  /** when the food should be ready (ISO); omitted = as soon as possible */
  readyAt: z.string().optional(),
  delayMin: z.number().optional(),
  extend: z.array(z.object({ taskId: z.string(), minutes: z.number().min(0).max(600) })).optional(),
  /** active tasks that start over from now ("carry on from here") rather than from when they began */
  restart: z.array(z.string()).optional(),
  /** clear the table: a fresh plan next time a dish is added */
  clear: z.boolean().optional(),
});
export type TableChange = z.infer<typeof TableChange>;

export const AgentRun = z.object({
  id: z.string(),
  text: z.string(),
  status: z.enum(["running", "done", "error", "undone"]),
  startedAt: z.string(),
  touched: z.number(),
});
export type AgentRun = z.infer<typeof AgentRun>;
