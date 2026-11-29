// Fetch-once, serve-from-disk proxies for large static files the iPad needs:
//   GET /models/<org>/<repo>/<file...>              -> `${HF base}/<org>/<repo>/resolve/main/<file>`
//   GET /models/<org>/<repo>/resolve/<rev>/<file...> (same, explicit revision)
//   GET /cdn/npm/<pkg>@<version>/<file...>          -> https://cdn.jsdelivr.net/npm/... (versions must be pinned)
// HF base: HF_GATEWAY (the Sprites Hugging Face connector) if set, else HF_BASE, else https://huggingface.co.
import { existsSync, mkdirSync, renameSync, statSync, unlinkSync } from "node:fs";
import { dirname } from "node:path";
import { dataPath, env } from "./env";

const SEG = /^[A-Za-z0-9@_][\w.@+-]*$/;
const TYPES: Record<string, string> = {
  json: "application/json",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  wasm: "application/wasm",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  map: "application/json",
  onnx: "application/octet-stream",
  bin: "application/octet-stream",
  safetensors: "application/octet-stream",
  model: "application/octet-stream",
  npy: "application/octet-stream",
};
const IMMUTABLE = "public, max-age=31536000, immutable";
const JSDELIVR = "https://cdn.jsdelivr.net/npm";

export function contentTypeFor(file: string): string {
  const ext = file.split(".").pop()?.toLowerCase() ?? "";
  return TYPES[ext] ?? "application/octet-stream";
}

function segments(rest: string): string[] | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    return null;
  }
  const parts = decoded.split("/").filter(Boolean);
  return parts.every((p) => SEG.test(p) && p !== ".." && p !== ".") ? parts : null;
}

export function parseModelPath(rest: string): { repo: string; rev: string; file: string } | null {
  const parts = segments(rest);
  if (!parts || parts.length < 3) return null;
  const [org, name, ...tail] = parts;
  if (!org || !name) return null;
  let rev = "main";
  let fileParts = tail;
  if (tail[0] === "resolve" && tail.length >= 3 && tail[1]) {
    rev = tail[1];
    fileParts = tail.slice(2);
  }
  if (!fileParts.length) return null;
  return { repo: `${org}/${name}`, rev, file: fileParts.join("/") };
}

export const hfUrl = (repo: string, rev: string, file: string): string => `${env.hfBase}/${repo}/resolve/${rev}/${file}`;

const inflight = new Map<string, Promise<boolean>>();

/** start a download into `dest`; resolves the response for the first client (streamed while it writes) */
async function download(url: string, dest: string, auth: boolean): Promise<Response> {
  const headers: Record<string, string> = { "user-agent": "nonna-cache" };
  if (auth && env.hfToken) headers["authorization"] = `Bearer ${env.hfToken}`;
  const res = await fetch(url, { headers, redirect: "follow" });
  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => undefined);
    return new Response(`upstream ${res.status} for ${url}`, { status: res.status === 404 ? 404 : 502 });
  }
  mkdirSync(dirname(dest), { recursive: true });
  const tmp = `${dest}.part-${process.pid}-${Date.now()}`;
  const expected = res.headers.get("content-encoding") ? NaN : Number(res.headers.get("content-length") ?? NaN);
  const reader = res.body.getReader();
  let ctl: ReadableStreamDefaultController<Uint8Array> | null = null;
  let clientGone = false;
  const toClient = new ReadableStream<Uint8Array>({
    start(c) {
      ctl = c;
    },
    cancel() {
      clientGone = true;
    },
  });
  const forward = (fn: (c: ReadableStreamDefaultController<Uint8Array>) => void): void => {
    if (clientGone || !ctl) return;
    try {
      fn(ctl);
    } catch {
      clientGone = true;
    }
  };
  const done = (async (): Promise<boolean> => {
    const sink = Bun.file(tmp).writer();
    try {
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        sink.write(value);
        forward((c) => c.enqueue(value));
      }
      await sink.end();
      if (Number.isFinite(expected) && statSync(tmp).size !== expected) throw new Error(`short download for ${url}`);
      renameSync(tmp, dest);
      forward((c) => c.close());
      return true;
    } catch (err) {
      console.error("[cache]", err);
      await Promise.resolve(sink.end()).catch(() => undefined);
      if (existsSync(tmp)) unlinkSync(tmp);
      forward((c) => c.error(err));
      return false;
    } finally {
      inflight.delete(dest);
    }
  })();
  inflight.set(dest, done);
  const h: Record<string, string> = { "content-type": contentTypeFor(dest), "cache-control": IMMUTABLE };
  if (Number.isFinite(expected)) h["content-length"] = String(expected);
  return new Response(toClient, { status: 200, headers: h });
}

function serveFile(path: string, rangeHeader: string | null): Response {
  const file = Bun.file(path);
  const size = file.size;
  const base = { "content-type": contentTypeFor(path), "cache-control": IMMUTABLE, "accept-ranges": "bytes" };
  const m = rangeHeader ? /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim()) : null;
  if (m && (m[1] !== "" || m[2] !== "")) {
    let start: number;
    let end: number;
    if (m[1] === "") {
      start = Math.max(0, size - Number(m[2]));
      end = size - 1;
    } else {
      start = Number(m[1]);
      end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { ...base, "content-range": `bytes */${size}` } });
    return new Response(file.slice(start, end + 1), {
      status: 206,
      headers: { ...base, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
    });
  }
  return new Response(file, { status: 200, headers: { ...base, "content-length": String(size) } });
}

async function cached(url: string, dest: string, req: Request, auth: boolean): Promise<Response> {
  const range = req.headers.get("range");
  if (existsSync(dest)) return serveFile(dest, range);
  const pending = inflight.get(dest);
  if (pending) return (await pending) && existsSync(dest) ? serveFile(dest, range) : new Response("download failed", { status: 502 });
  const first = await download(url, dest, auth);
  if (!range || first.status !== 200) return first;
  // cold cache + range request: fill the cache, then serve the slice
  await first.body?.cancel().catch(() => undefined);
  const ok = await (inflight.get(dest) ?? Promise.resolve(existsSync(dest)));
  return ok && existsSync(dest) ? serveFile(dest, range) : new Response("download failed", { status: 502 });
}

export function serveModel(rest: string, req: Request): Promise<Response> | Response {
  const p = parseModelPath(rest);
  if (!p) return new Response("bad model path: /models/<org>/<repo>/<file>", { status: 400 });
  return cached(hfUrl(p.repo, p.rev, p.file), dataPath("models", p.repo, p.rev, p.file), req, true);
}

export function serveNpm(rest: string, req: Request): Promise<Response> | Response {
  const parts = segments(rest);
  // <pkg>@<ver>/... or @scope/<pkg>@<ver>/... with an exact version (immutable)
  const pkgLen = parts?.[0]?.startsWith("@") ? 2 : 1;
  const pkg = parts?.slice(0, pkgLen).join("/") ?? "";
  if (!parts || parts.length <= pkgLen || !/@\d+\.\d+\.\d+[\w.-]*$/.test(pkg)) {
    return new Response("bad path: /cdn/npm/<pkg>@<exact version>/<file>", { status: 400 });
  }
  const path = parts.join("/");
  return cached(`${JSDELIVR}/${path}`, dataPath("cdn", "npm", path), req, false);
}
