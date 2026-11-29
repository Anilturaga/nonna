// Run agent code in QuickJS: no fs, network or timers; memory-limited; ~5s deadline via the interrupt handler.
// Host functions are synchronous (bun:sqlite), so a plain (non-asyncify) context suffices.
import { getQuickJS, type QuickJSContext, type QuickJSHandle } from "quickjs-emscripten";
import { HOST_FUNCTIONS } from "./decl";

export interface SandboxResult {
  ok: boolean;
  output: string;
  /** JSON of the return value, or the error message */
  value: string;
  ms: number;
}

export interface SandboxOptions {
  timeoutMs?: number;
  memoryBytes?: number;
  maxOutput?: number;
}

const PRELUDE = `
const __names = ${JSON.stringify(HOST_FUNCTIONS)};
const __mk = (name) => (...args) => {
  const r = JSON.parse(__host(name, JSON.stringify(args)));
  if (r.error) { const e = new Error(r.error); e.name = "HostError"; throw e; }
  return r.value;
};
for (const n of __names) {
  const parts = n.split(".");
  let o = globalThis;
  for (const p of parts.slice(0, -1)) o = (o[p] ??= {});
  o[parts[parts.length - 1]] = __mk(n);
}
const __fmt = (a) => typeof a === "string" ? a : (() => { try { return JSON.stringify(a); } catch { return String(a); } })();
globalThis.console = {
  log: (...a) => __log(a.map(__fmt).join(" ")),
  info: (...a) => __log(a.map(__fmt).join(" ")),
  warn: (...a) => __log("warn: " + a.map(__fmt).join(" ")),
  error: (...a) => __log("error: " + a.map(__fmt).join(" ")),
};
`;

function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max)}\n…[truncated ${s.length - max} chars]`;
}

export type HostCall = (name: string, args: unknown[]) => unknown;

export async function runSandboxed(code: string, host: HostCall, opts: SandboxOptions = {}): Promise<SandboxResult> {
  const timeoutMs = opts.timeoutMs ?? 5000;
  const maxOutput = opts.maxOutput ?? 6000;
  const t0 = Date.now();
  const deadline = t0 + timeoutMs;
  const QuickJS = await getQuickJS();
  const runtime = QuickJS.newRuntime();
  runtime.setMemoryLimit(opts.memoryBytes ?? 32 * 1024 * 1024);
  runtime.setMaxStackSize(1024 * 1024);
  runtime.setInterruptHandler(() => Date.now() > deadline);
  const ctx: QuickJSContext = runtime.newContext();
  const logs: string[] = [];
  let logBytes = 0;
  const finish = (ok: boolean, value: string): SandboxResult => ({
    ok,
    output: truncate(logs.join("\n"), maxOutput),
    value: truncate(value, maxOutput),
    ms: Date.now() - t0,
  });
  try {
    const hostFn = ctx.newFunction("__host", (nameH: QuickJSHandle, argsH: QuickJSHandle) => {
      const name = ctx.getString(nameH);
      let payload: string;
      try {
        const args = JSON.parse(ctx.getString(argsH)) as unknown;
        const value = host(name, Array.isArray(args) ? args : []);
        payload = JSON.stringify({ value: value === undefined ? null : value });
      } catch (err) {
        payload = JSON.stringify({ error: errorText(err) });
      }
      return ctx.newString(payload);
    });
    ctx.setProp(ctx.global, "__host", hostFn);
    hostFn.dispose();
    const logFn = ctx.newFunction("__log", (h: QuickJSHandle) => {
      const s = ctx.getString(h);
      if (logBytes < maxOutput * 2) {
        logs.push(s);
        logBytes += s.length;
      }
    });
    ctx.setProp(ctx.global, "__log", logFn);
    logFn.dispose();
    const pre = ctx.evalCode(PRELUDE, "prelude.js");
    if (pre.error) {
      const e = ctx.dump(pre.error);
      pre.error.dispose();
      return finish(false, `prelude failed: ${JSON.stringify(e)}`);
    }
    pre.value.dispose();

    const wrapped = `(async () => {\n${code}\n})().then((v) => { try { return JSON.stringify(v === undefined ? null : v); } catch (e) { return String(v); } })`;
    const res = ctx.evalCode(wrapped, "run.js");
    if (res.error) {
      const e: unknown = ctx.dump(res.error);
      res.error.dispose();
      return finish(false, describeDumped(e, Date.now() > deadline));
    }
    const promise = res.value;
    try {
      // drain microtasks until the promise settles (host calls are synchronous, so this terminates or times out)
      for (;;) {
        const jobs = runtime.executePendingJobs();
        if (jobs.error) {
          const e: unknown = ctx.dump(jobs.error);
          jobs.error.dispose();
          return finish(false, describeDumped(e, Date.now() > deadline));
        }
        const st = ctx.getPromiseState(promise);
        if (st.type === "fulfilled") {
          const v = ctx.dump(st.value) as unknown;
          if (!st.notAPromise) st.value.dispose();
          return finish(true, typeof v === "string" ? v : JSON.stringify(v));
        }
        if (st.type === "rejected") {
          const e: unknown = ctx.dump(st.error);
          st.error.dispose();
          return finish(false, describeDumped(e, Date.now() > deadline));
        }
        if (jobs.value === 0) return finish(false, "the code awaited something that never resolves (there are no timers or network here)");
        if (Date.now() > deadline) return finish(false, `timed out after ${timeoutMs}ms`);
      }
    } finally {
      promise.dispose();
    }
  } finally {
    ctx.dispose();
    runtime.dispose();
  }
}

function errorText(err: unknown): string {
  if (err instanceof Error) return `${err.name === "Error" ? "" : `${err.name}: `}${err.message}`;
  return String(err);
}

function describeDumped(e: unknown, timedOut: boolean): string {
  if (timedOut) return "timed out (interrupted)";
  if (e && typeof e === "object" && "message" in e) {
    const o = e as { name?: unknown; message?: unknown; stack?: unknown };
    const head = `${typeof o.name === "string" ? o.name : "Error"}: ${String(o.message)}`;
    const stack = typeof o.stack === "string" ? o.stack.split("\n").filter((l) => l.includes("run.js")).slice(0, 2).join("\n") : "";
    return stack ? `${head}\n${stack}` : head;
  }
  return typeof e === "string" ? e : JSON.stringify(e);
}
