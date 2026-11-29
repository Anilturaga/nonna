// Typed REST client for the routes in @nonna/shared/api.ts. Every response is parsed with the shared Zod schemas.
// A 401 raises Unauthorized (the passcode gate).
import { hc } from "hono/client";
import type { AppType } from "@nonna/server";
import { z } from "zod";
import {
  AgentRun, CookState, DocBodies, HealthResponseSchema, PantryItem, Plan, VersionInfo,
  type Doc, type DocKind, type TurnRequest,
} from "@nonna/shared";

export const hono = hc<AppType>("/");

export class Unauthorized extends Error {
  constructor() { super("passcode required"); }
}

async function call(method: string, path: string, body?: unknown, form?: FormData): Promise<unknown> {
  const init: RequestInit = { method, credentials: "same-origin", headers: form ? {} : { "content-type": "application/json" } };
  if (form) init.body = form;
  else if (body !== undefined) init.body = JSON.stringify(body);
  let res: Response | null = null;
  try {
    res = await fetch(path, init);
  } catch {
    res = null;
  }
  if (res?.status === 401) throw new Unauthorized();
  if (!res) throw new Error(`${method} ${path}: offline`);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text().catch(() => "")}`);
  return res.json();
}

const docSchema = <K extends DocKind>(kind: K) =>
  VersionInfo.extend({ kind: z.literal(kind), body: DocBodies[kind] }) as unknown as z.ZodType<Doc<K>>;

export const api = {
  async health() {
    const res = await hono.api.health.$get();
    return HealthResponseSchema.parse(await res.json());
  },
  async auth(passcode: string): Promise<boolean> {
    const res = await fetch("/api/auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passcode }) });
    return res.ok;
  },
  async docs<K extends DocKind>(kind: K): Promise<Doc<K>[]> {
    return z.array(docSchema(kind)).parse(await call("GET", `/api/docs/${kind}`));
  },
  async doc<K extends DocKind>(kind: K, id: string): Promise<Doc<K>> {
    return docSchema(kind).parse(await call("GET", `/api/docs/${kind}/${encodeURIComponent(id)}`));
  },
  /** every change goes through the same functions Nonna calls (server agent/api.ts): `act("book.favorite", id, true)` */
  async act(name: string, ...args: unknown[]): Promise<unknown> {
    while (args.length && args[args.length - 1] === undefined) args.pop();
    return call("POST", `/api/act/${name}`, args);
  },
  async pantry(): Promise<PantryItem[]> {
    return z.array(PantryItem).parse(await call("GET", "/api/pantry"));
  },
  async table(): Promise<Plan | null> {
    return Plan.nullable().parse(await call("GET", "/api/table"));
  },
  async cook(planId: string): Promise<CookState> {
    return CookState.parse(await call("GET", `/api/cook/${encodeURIComponent(planId)}`));
  },
  async turn(req: TurnRequest): Promise<{ runId: string }> {
    return z.object({ runId: z.string() }).parse(await call("POST", "/api/turn", req));
  },
  async photo(blob: Blob): Promise<{ photoId: string }> {
    const form = new FormData();
    form.append("photo", blob, "photo.jpg");
    return z.object({ photoId: z.string() }).parse(await call("POST", "/api/photos", undefined, form));
  },
  async agent(): Promise<{ running: boolean; activeRun: string | null; queued: number; sketching: string[] }> {
    return z.object({ running: z.boolean(), activeRun: z.string().nullable(), queued: z.number(), sketching: z.array(z.string()).default([]) }).parse(await call("GET", "/api/agent"));
  },
  async runs(): Promise<AgentRun[]> {
    return z.array(AgentRun).parse(await call("GET", "/api/runs"));
  },
};
