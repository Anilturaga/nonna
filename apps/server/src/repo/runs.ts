// Agent runs: an insert-only header row plus an append-only status log (latest row = status).
import type { AgentRun, TurnRequest } from "@nonna/shared";
import { db, sqlite } from "../db/client";
import { agentRunEvents, agentRuns } from "../db/schema";
import { type Actor, NotFoundError, nowIso } from "./actor";
import { docs } from "./docs";

type Status = AgentRun["status"];
interface RunRow {
  id: string;
  text: string;
  started_at: string;
  status: Status | null;
}
const STATUS_SQL = `(SELECT status FROM agent_run_events e WHERE e.run_id = r.id ORDER BY seq DESC LIMIT 1)`;
const qRecent = sqlite.query<RunRow, [number]>(`SELECT r.id, r.text, r.started_at, ${STATUS_SQL} AS status FROM agent_runs r ORDER BY r.started_at DESC LIMIT ?`);
const qOne = sqlite.query<RunRow, [string]>(`SELECT r.id, r.text, r.started_at, ${STATUS_SQL} AS status FROM agent_runs r WHERE r.id = ?`);
const qTranscript = sqlite.query<{ transcript: string | null }, [string]>(
  `SELECT transcript FROM agent_run_events WHERE run_id = ? AND transcript IS NOT NULL ORDER BY seq DESC LIMIT 1`,
);

const toRun = (r: RunRow): AgentRun => ({ id: r.id, text: r.text, status: r.status ?? "running", startedAt: r.started_at, touched: docs.countByRun(r.id) });

export const runs = {
  start(id: string, req: TurnRequest): void {
    const at = nowIso();
    db.insert(agentRuns).values({ id, text: req.text, request: JSON.stringify(req), startedAt: at }).run();
    db.insert(agentRunEvents).values({ runId: id, status: "running", at }).run();
  },
  finish(id: string, status: "done" | "error", detail: string | null, transcript: unknown[]): void {
    db.insert(agentRunEvents).values({ runId: id, status, detail, transcript: JSON.stringify(transcript), at: nowIso() }).run();
  },
  recent(limit = 30): AgentRun[] {
    return qRecent.all(limit).map(toRun);
  },
  get(id: string): AgentRun | null {
    const r = qOne.get(id);
    return r ? toRun(r) : null;
  },
  transcript(id: string): unknown[] {
    const t = qTranscript.get(id)?.transcript;
    return t ? (JSON.parse(t) as unknown[]) : [];
  },
  /**
   * Undo a run: every doc it touched goes back to its pre-run version (as a new version);
   * docs the run created are tombstoned. Pantry/cook events are logs and stay; the note says so.
   */
  undo(id: string, actor: Actor): { restored: number } {
    const run = qOne.get(id);
    if (!run) throw new NotFoundError(`run "${id}" not found`);
    let restored = 0;
    for (const t of docs.touchedBy(id)) {
      const note = `undo run ${id}`;
      if (t.firstV > 1) {
        const before = docs.getVersion(t.kind, t.id, t.firstV - 1);
        const cur = docs.get(t.kind, t.id, { includeDeleted: true });
        if (before && cur && (cur.deleted !== before.deleted || JSON.stringify(cur.body) !== JSON.stringify(before.body))) {
          docs.restore(t.kind, t.id, t.firstV - 1, actor, note);
          restored++;
        }
      } else if (docs.get(t.kind, t.id)) {
        docs.remove(t.kind, t.id, actor, note);
        restored++;
      }
    }
    db.insert(agentRunEvents).values({ runId: id, status: "undone", detail: `restored ${restored}`, at: nowIso() }).run();
    return { restored };
  },
};
