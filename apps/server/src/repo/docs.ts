// Versioned documents. Append-only: a delete writes a tombstone, a restore writes a copy as a new version.
import { DocBodies, type Doc, type DocBody, type DocKind, type VersionInfo } from "@nonna/shared";
import { z } from "zod";
import { bus } from "../bus";
import { sqlite } from "../db/client";
import { type Actor, NotFoundError, ValidationFailure, nowIso } from "./actor";

interface Row {
  kind: string;
  id: string;
  v: number;
  body: string;
  author: "user" | "agent" | "system";
  run_id: string | null;
  deleted: number;
  note: string | null;
  created_at: string;
}

const COLS = "kind, id, v, body, author, run_id, deleted, note, created_at";
const qLatest = sqlite.query<Row, [string, string]>(`SELECT ${COLS} FROM doc_versions WHERE kind = ? AND id = ? ORDER BY v DESC LIMIT 1`);
const qVersion = sqlite.query<Row, [string, string, number]>(`SELECT ${COLS} FROM doc_versions WHERE kind = ? AND id = ? AND v = ?`);
const qVersions = sqlite.query<Row, [string, string]>(`SELECT ${COLS} FROM doc_versions WHERE kind = ? AND id = ? ORDER BY v DESC`);
const qListLatest = sqlite.query<Row, [string]>(
  `SELECT ${COLS} FROM doc_versions dv WHERE dv.kind = ?1 AND dv.v = (SELECT MAX(v) FROM doc_versions x WHERE x.kind = dv.kind AND x.id = dv.id) ORDER BY dv.id`,
);
const qTouched = sqlite.query<{ kind: string; id: string; min_v: number }, [string]>(
  `SELECT kind, id, MIN(v) AS min_v FROM doc_versions WHERE run_id = ? GROUP BY kind, id`,
);
const qCountByRun = sqlite.query<{ n: number }, [string]>(`SELECT COUNT(*) AS n FROM doc_versions WHERE run_id = ?`);
const qAnyDoc = sqlite.query<{ n: number }, []>(`SELECT COUNT(*) AS n FROM doc_versions`);
const insIdentity = sqlite.query(`INSERT OR IGNORE INTO docs (kind, id, created_at) VALUES (?, ?, ?)`);
const insVersion = sqlite.query(
  `INSERT INTO doc_versions (kind, id, v, body, author, run_id, deleted, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);

function schemaFor<K extends DocKind>(kind: K): z.ZodType<DocBody<K>> {
  return DocBodies[kind] as unknown as z.ZodType<DocBody<K>>;
}

export function parseBody<K extends DocKind>(kind: K, raw: unknown): DocBody<K> {
  const r = schemaFor(kind).safeParse(raw);
  if (!r.success) throw new ValidationFailure(`invalid ${kind}: ${z.prettifyError(r.error)}`);
  return r.data;
}

function info(r: Row): VersionInfo {
  return {
    kind: r.kind as DocKind,
    id: r.id,
    v: r.v,
    author: r.author,
    runId: r.run_id,
    deleted: r.deleted === 1,
    createdAt: r.created_at,
    note: r.note,
  };
}

function toDoc<K extends DocKind>(kind: K, r: Row): Doc<K> {
  // bodies were validated on write; re-parse to apply schema defaults if the schema grew
  const body = parseBody(kind, JSON.parse(r.body));
  return { ...info(r), kind, body };
}

/** kinds whose body carries its own id; it must match the doc id */
const SELF_ID: ReadonlySet<DocKind> = new Set<DocKind>(["profile", "recipe", "plan", "scene_part"]);

export const KITCHEN_ID = "home";
export const SETTINGS_ID = "app";

function write<K extends DocKind>(kind: K, id: string, body: DocBody<K>, actor: Actor, deleted: boolean, note: string | null): VersionInfo {
  const at = nowIso();
  const tx = sqlite.transaction((): VersionInfo => {
    const prev = qLatest.get(kind, id);
    const v = (prev?.v ?? 0) + 1;
    insIdentity.run(kind, id, at);
    insVersion.run(kind, id, v, JSON.stringify(body), actor.author, actor.runId, deleted ? 1 : 0, note, at);
    return { kind, id, v, author: actor.author, runId: actor.runId, deleted, createdAt: at, note };
  });
  const vi = tx();
  bus.emit({ type: "doc", kind, id, v: vi.v });
  return vi;
}

export const docs = {
  get<K extends DocKind>(kind: K, id: string, opts: { includeDeleted?: boolean } = {}): Doc<K> | null {
    const r = qLatest.get(kind, id);
    if (!r || (r.deleted === 1 && !opts.includeDeleted)) return null;
    return toDoc(kind, r);
  },
  require<K extends DocKind>(kind: K, id: string): Doc<K> {
    const d = docs.get(kind, id);
    if (!d) throw new NotFoundError(`${kind} "${id}" not found`);
    return d;
  },
  getVersion<K extends DocKind>(kind: K, id: string, v: number): Doc<K> | null {
    const r = qVersion.get(kind, id, v);
    return r ? toDoc(kind, r) : null;
  },
  /** current, non-deleted docs of a kind */
  list<K extends DocKind>(kind: K): Doc<K>[] {
    return qListLatest
      .all(kind)
      .filter((r) => r.deleted === 0)
      .map((r) => toDoc(kind, r));
  },
  put<K extends DocKind>(kind: K, id: string, raw: unknown, actor: Actor, note: string | null = null): VersionInfo {
    const body = parseBody(kind, raw);
    if (SELF_ID.has(kind)) {
      const bodyId = (body as { id?: unknown }).id;
      if (bodyId !== id) throw new ValidationFailure(`${kind} body id "${String(bodyId)}" does not match "${id}"`);
    }
    return write(kind, id, body, actor, false, note);
  },
  /** tombstone: a new version marked deleted that carries the last live body */
  remove(kind: DocKind, id: string, actor: Actor, note: string | null = null): VersionInfo {
    const cur = qLatest.get(kind, id);
    if (!cur) throw new NotFoundError(`${kind} "${id}" not found`);
    if (cur.deleted === 1) return info(cur);
    return write(kind, id, parseBody(kind, JSON.parse(cur.body)), actor, true, note ?? "deleted");
  },
  versions(kind: DocKind, id: string): VersionInfo[] {
    return qVersions.all(kind, id).map(info);
  },
  /** restore = write a copy of version v as a new version */
  restore(kind: DocKind, id: string, v: number, actor: Actor, note?: string): VersionInfo {
    const r = qVersion.get(kind, id, v);
    if (!r) throw new NotFoundError(`${kind} "${id}" v${v} not found`);
    return write(kind, id, parseBody(kind, JSON.parse(r.body)), actor, r.deleted === 1, note ?? `restored v${v}`);
  },
  /** docs a run wrote, with the first version it wrote */
  touchedBy(runId: string): { kind: DocKind; id: string; firstV: number }[] {
    return qTouched.all(runId).map((t) => ({ kind: t.kind as DocKind, id: t.id, firstV: t.min_v }));
  },
  countByRun(runId: string): number {
    return qCountByRun.get(runId)?.n ?? 0;
  },
  isEmpty(): boolean {
    return (qAnyDoc.get()?.n ?? 0) === 0;
  },
};
