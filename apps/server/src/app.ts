import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { validator } from "hono/validator";
import { z } from "zod";
import {
  DocKind,
  TurnRequest,
  type AgentRun,
  type CookState,
  type Doc,
  type HealthResponse,
  type PantryItem,
  type ServerEvent,
  type VersionInfo,
} from "@nonna/shared";
import { callAsUser } from "./agent/api";
import { runner } from "./agent/runner";
import { sketcher } from "./agent/sketcher";
import { checkPasscode, grant, isAuthed, requireAuth } from "./auth";
import { bus } from "./bus";
import { serveModel, serveNpm } from "./models";
import { tablePlan } from "./ops";
import { ALLOWED_IMAGE_TYPES } from "./repo/files";
import { NotFoundError, USER, ValidationFailure, assetStore, cook, docs, pantry, photoStore, runs } from "./repo";
import { ScheduleError } from "./scheduler";

const startedAt = Date.now();
const HEARTBEAT_MS = 15_000;
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

/** Zod-validated JSON body, typed for the hono client */
const json = <T extends z.ZodType>(schema: T) =>
  validator("json", (value, c): z.infer<T> | Response => {
    const r = schema.safeParse(value);
    if (!r.success) return c.json({ error: z.prettifyError(r.error) }, 400);
    return r.data;
  });

const kindParam = (c: Context): DocKind => {
  const r = DocKind.safeParse(c.req.param("kind"));
  if (!r.success) throw new ValidationFailure(`unknown doc kind "${c.req.param("kind") ?? ""}"`);
  return r.data;
};

const fileResponse = (f: { mime: string; file: Blob } | null): Response =>
  f ? new Response(f.file, { headers: { "content-type": f.mime, "cache-control": "private, max-age=31536000, immutable" } }) : new Response("not found", { status: 404 });

const api = new Hono()
  .use("*", requireAuth(["/api/auth", "/api/health"]))
  .get("/health", (c) =>
    c.json({ status: "ok", service: "nonna", uptimeSeconds: (Date.now() - startedAt) / 1000, timestamp: new Date().toISOString() } satisfies HealthResponse),
  )
  // ---------- auth ----------
  .post("/auth", json(z.object({ passcode: z.string().max(200) })), async (c) => {
    if (!checkPasscode(c.req.valid("json").passcode)) return c.json({ ok: false, error: "wrong passcode" }, 401);
    await grant(c);
    return c.json({ ok: true });
  })
  .get("/auth", async (c) => c.json({ ok: await isAuthed(c) }))
  // ---------- events ----------
  .get("/events", (c) =>
    streamSSE(c, async (stream) => {
      const queue: { id: number; e: ServerEvent }[] = [];
      let wake: (() => void) | null = null;
      const unsub = bus.subscribe((e, id) => {
        queue.push({ id, e });
        wake?.();
      });
      // a reconnecting screen says what it last saw; replay what it missed
      const since = Number(c.req.query("since") ?? c.req.header("last-event-id") ?? NaN);
      if (Number.isFinite(since)) for (const x of bus.since(since)) if (!queue.some((q) => q.id === x.id)) queue.push({ id: x.id, e: x.e });
      queue.sort((a, b) => a.id - b.id);
      let open = true;
      stream.onAbort(() => {
        open = false;
        unsub();
        wake?.();
      });
      const beat = setInterval(() => {
        void stream.write(": ping\n\n").catch(() => undefined);
      }, HEARTBEAT_MS);
      try {
        await stream.writeSSE({ event: "hello", data: String(bus.last) });
        while (open) {
          const x = queue.shift();
          if (x) {
            await stream.writeSSE({ id: String(x.id), data: JSON.stringify(x.e) });
            continue;
          }
          await new Promise<void>((r) => (wake = r));
          wake = null;
        }
      } finally {
        clearInterval(beat);
        unsub();
      }
    }),
  )
  // ---------- actions: every change the cook makes goes through Nonna's own functions (agent/api.ts) ----------
  .post("/act/:name", json(z.array(z.unknown()).max(8)), (c) => c.json(callAsUser(c.req.param("name"), c.req.valid("json"), USER) ?? null))
  // ---------- agent ----------
  .post("/turn", json(TurnRequest), (c) => c.json({ runId: runner.enqueue(c.req.valid("json")) }))
  .get("/agent", (c) => c.json({ ...runner.status(), sketching: sketcher.sketching() }))
  .get("/runs", (c) => c.json(runs.recent(30) satisfies AgentRun[]))
  .get("/runs/:id", (c) => {
    const r = runs.get(c.req.param("id"));
    return r ? c.json({ ...r, transcript: runs.transcript(r.id) }) : c.json({ error: "not found" }, 404);
  })
  // ---------- photos & assets ----------
  .post("/photos", async (c) => {
    const form = await c.req.formData().catch(() => null);
    const photo = form?.get("photo");
    if (!(photo instanceof File)) return c.json({ error: 'multipart field "photo" is required' }, 400);
    const mime = photo.type || "image/jpeg";
    if (!ALLOWED_IMAGE_TYPES.includes(mime)) return c.json({ error: `unsupported image type ${mime}` }, 415);
    if (photo.size > MAX_PHOTO_BYTES) return c.json({ error: "photo too large" }, 413);
    const photoId = await photoStore.add(mime, new Uint8Array(await photo.arrayBuffer()));
    return c.json({ photoId });
  })
  .get("/photos/:id", (c) => fileResponse(photoStore.get(c.req.param("id"))))
  .get("/assets/:id", (c) => fileResponse(assetStore.get(c.req.param("id"))))
  // ---------- docs ----------
  .get("/docs/:kind", (c) => c.json(docs.list(kindParam(c)) as Doc[]))
  .get("/docs/:kind/:id", (c) => {
    const d = docs.get(kindParam(c), c.req.param("id"));
    return d ? c.json(d as Doc) : c.json({ error: "not found" }, 404);
  })
  .get("/docs/:kind/:id/versions", (c) => c.json(docs.versions(kindParam(c), c.req.param("id")) satisfies VersionInfo[]))
  .get("/docs/:kind/:id/versions/:v", (c) => {
    const d = docs.getVersion(kindParam(c), c.req.param("id"), Number(c.req.param("v")));
    return d ? c.json(d as Doc) : c.json({ error: "not found" }, 404);
  })
  // ---------- pantry ----------
  .get("/pantry", (c) => {
    const at = c.req.query("at");
    return c.json(pantry.current(at ? new Date(at) : new Date()) satisfies PantryItem[]);
  })
  // ---------- the kitchen table ----------
  .get("/table", (c) => c.json(tablePlan()))
  .get("/cook/:planId", (c) => {
    const id = c.req.param("planId");
    if (!docs.get("plan", id)) return c.json({ error: "not found" }, 404);
    return c.json(cook.state(id) satisfies CookState);
  });

export const app = new Hono()
  .onError((err, c) => {
    if (err instanceof NotFoundError) return c.json({ error: err.message }, 404);
    if (err instanceof ValidationFailure || err instanceof ScheduleError) return c.json({ error: err.message }, 400);
    if (err instanceof z.ZodError) return c.json({ error: z.prettifyError(err) }, 400);
    console.error("[http]", err);
    return c.json({ error: "internal error" }, 500);
  })
  // a link with the passphrase (/?key=…) lets you straight in: it sets the same cookie as the passcode screen, then drops the key from the URL
  .use("*", async (c, next) => {
    const key = c.req.query("key");
    if (key === undefined || c.req.method !== "GET" || c.req.path.startsWith("/api/")) return next();
    if (!checkPasscode(key)) return next();
    await grant(c);
    const u = new URL(c.req.url);
    u.searchParams.delete("key");
    return c.redirect(`${u.pathname}${u.search}`);
  })
  .use("/models/*", requireAuth([]))
  .get("/models/*", (c) => serveModel(c.req.path.slice("/models/".length), c.req.raw))
  .use("/cdn/npm/*", requireAuth([]))
  .get("/cdn/npm/*", (c) => serveNpm(c.req.path.slice("/cdn/npm/".length), c.req.raw))
  .route("/api", api);

export type AppType = typeof app;
