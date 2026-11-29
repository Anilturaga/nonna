// One long-lived `claude -p` process speaking stream-json. A new turn interrupts the active one (the user talked over
// Nonna); turns then run one at a time in the same session;
// each turn is one agent run, recorded in agent_runs and surfaced as `run` SSE events.
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Subprocess } from "bun";
import type { TurnRequest } from "@nonna/shared";
import { bus } from "../bus";
import { dataPath, env } from "../env";
import { activeCook, settings, tablePlan } from "../ops";
import { cook, newId, photoStore, runs } from "../repo";
import type { RunContext } from "./api";
import { systemPrompt } from "./prompt";

type Json = Record<string, unknown>;
interface Pending {
  runId: string;
  req: TurnRequest;
}
interface Active extends Pending {
  interrupting?: boolean;
  ctx: RunContext;
  transcript: unknown[];
  said: boolean;
  startedMs: number;
  firstOutputMs: number | null;
  timer: ReturnType<typeof setTimeout>;
  done: () => void;
}

const MCP_ENTRY = resolve(import.meta.dir, "mcp.ts");
const MAX_IMAGE_BYTES = 3_700_000; // base64 grows ~4/3; the API caps images at 5 MB
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

const isObj = (x: unknown): x is Json => typeof x === "object" && x !== null && !Array.isArray(x);
const str = (x: unknown): string | undefined => (typeof x === "string" ? x : undefined);

function clockText(d: Date): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: env.tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
}

/** a compact text summary of the kitchen so the agent rarely needs a round trip for "what now?" */
function tableSummary(): string {
  const plan = tablePlan();
  if (!plan || cook.state(plan.id).finished) return "empty";
  const st = cook.state(plan.id);
  const now = Date.now();
  const origin = Date.parse(plan.startAt);
  const label = (taskId: string): string => {
    const t = plan.tasks.find((x) => x.id === taskId);
    if (!t) return taskId;
    const where = t.lane.startsWith("tool:") ? ` on ${t.lane.slice(5)}${t.sub ? `/${t.sub}` : ""}` : "";
    const ends = Math.round((origin + (t.start + t.dur) * 60_000 - now) / 60_000);
    return `${t.label} [${t.id}]${where}, ends in ${ends}m`;
  };
  const active = Object.entries(st.steps).filter(([, s]) => s === "active" || s === "paused").map(([k, s]) => `${label(k)}${s === "paused" ? " (paused)" : ""}`);
  const next = plan.tasks
    .filter((t) => (st.steps[t.id] ?? "pending") === "pending")
    .sort((a, b) => a.start - b.start)
    .slice(0, 3)
    .map((t) => `${t.label} [${t.id}] in ${Math.round((origin + t.start * 60_000 - now) / 60_000)}m`);
  const timers = st.timers.map((t) => `${t.label} ${Math.round((Date.parse(t.endsAt) - now) / 1000)}s`);
  const done = Object.values(st.steps).filter((s) => s === "done").length;
  return [
    `dishes: ${plan.recipeIds.join(", ") || "none"}; ready ${clockText(new Date(plan.serveAt))} (in ${Math.round((Date.parse(plan.serveAt) - now) / 60_000)}m), ${done}/${plan.tasks.length} steps done`,
    `active: ${active.join("; ") || "none"}`,
    `next: ${next.join("; ") || "none"}`,
    `timers: ${timers.join("; ") || "none"}`,
  ].join("\n  ");
}

function contextPreamble(runId: string, req: TurnRequest, photoAttached: boolean, photoNote: string | null): string {
  const c = activeCook();
  const lines = [
    `time: ${clockText(new Date())} (${env.tz})`,
    `open page: ${req.page ?? "none (the kitchen)"}`,
    `cook: ${c.name} [${c.id}], ${c.skill}${c.prefs ? `; prefs: ${c.prefs}` : ""}${c.notes ? `; notes: ${c.notes}` : ""}`,
    `onboarded: ${settings().onboarded}`,
    `table: ${tableSummary()}`,
    `run: ${runId}`,
  ];
  if (photoAttached) lines.push("photo: attached below (also photo.view())");
  if (photoNote) lines.push(`photo: ${photoNote}`);
  return `<context>\n${lines.join("\n")}\n</context>\n\n${req.text}`;
}

class Runner {
  private proc: Subprocess<"pipe", "pipe", "pipe"> | null = null;
  private token = "";
  private queue: Pending[] = [];
  private active: Active | null = null;
  private turns = 0;
  private stderrTail = "";
  private codemodeUrl = "";
  private lastError: string | null = null;

  /** set once the internal codemode listener is up */
  configure(codemodeUrl: string): void {
    this.codemodeUrl = codemodeUrl;
  }

  checkToken(t: string | null): boolean {
    return !!t && !!this.token && t === this.token;
  }

  /** the run whose codemode calls are being served right now */
  current(): RunContext | null {
    return this.active?.ctx ?? null;
  }

  status(): { running: boolean; queued: number; activeRun: string | null; lastError: string | null; pid: number | null } {
    return { running: !!this.proc, queued: this.queue.length, activeRun: this.active?.runId ?? null, lastError: this.lastError, pid: this.proc?.pid ?? null };
  }

  enqueue(req: TurnRequest): string {
    const runId = newId("run");
    runs.start(runId, req);
    this.queue.push({ runId, req });
    // Always interrupt: the user talked over Nonna. Stop the current turn; the new message carries on in the same
    // session, so Claude sees what it was doing and decides whether this steers it or is something new.
    if (this.active) this.interrupt();
    else queueMicrotask(() => this.pump());
    return runId;
  }

  private interrupt(): void {
    const a = this.active;
    const proc = this.proc;
    if (!a || !proc || a.interrupting) return;
    a.interrupting = true;
    try {
      proc.stdin.write(`${JSON.stringify({ type: "control_request", request_id: newId("ctl"), request: { subtype: "interrupt" } })}\n`);
      void proc.stdin.flush();
    } catch {
      this.finishActive("interrupted", "interrupted");
    }
    // if the CLI never answers with a result, don't wedge the queue
    setTimeout(() => { if (this.active === a) this.finishActive("interrupted", "interrupted"); }, 4000);
  }

  /** spawn ahead of the first turn so it's warm */
  warm(): void {
    if (env.agentEnabled && !this.proc) this.spawn();
  }

  private pump(): void {
    if (this.active) return;
    const next = this.queue.shift();
    if (!next) return;
    if (!env.agentEnabled) {
      this.fail(next.runId, "the agent is turned off on this server (NONNA_AGENT=0)", []);
      return this.pump();
    }
    if (!this.proc && !this.spawn()) {
      this.fail(next.runId, this.lastError ?? "could not start claude", []);
      return this.pump();
    }
    void this.begin(next);
  }

  private spawn(): boolean {
    if (!this.codemodeUrl) {
      this.lastError = "codemode bridge not started";
      return false;
    }
    this.token = randomBytes(24).toString("hex");
    const dir = dataPath("agent");
    mkdirSync(dir, { recursive: true });
    const mcpPath = resolve(dir, "mcp.json");
    writeFileSync(
      mcpPath,
      JSON.stringify({
        mcpServers: {
          nonna: {
            type: "stdio",
            command: process.execPath,
            args: [MCP_ENTRY],
            env: { NONNA_CODEMODE_URL: this.codemodeUrl, NONNA_CODEMODE_TOKEN: this.token },
          },
        },
      }),
      { mode: 0o600 },
    );
    const args = [
      env.claudeBin,
      "-p",
      "--input-format", "stream-json",
      "--output-format", "stream-json",
      "--verbose",
      "--mcp-config", mcpPath,
      "--strict-mcp-config",
      "--tools", "WebSearch,WebFetch",
      "--allowedTools", "mcp__nonna__run", "WebSearch", "WebFetch",
      "--disallowedTools", "Bash", "Read", "Write", "Edit", "Task", "Agent", "Glob", "Grep", "NotebookEdit", "TodoWrite",
      "--disable-slash-commands",
      "--no-session-persistence",
      "--system-prompt", systemPrompt(),
      "--model", env.claudeModel,
    ];
    try {
      const proc = Bun.spawn(args, { cwd: dir, stdin: "pipe", stdout: "pipe", stderr: "pipe", env: { ...process.env } });
      this.proc = proc;
      this.turns = 0;
      this.stderrTail = "";
      void this.readStdout(proc);
      void this.readStderr(proc);
      void proc.exited.then((code) => this.onExit(proc, code));
      console.log(`[agent] claude started (pid ${proc.pid})`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = /ENOENT|not found|No such file/i.test(msg)
        ? `The claude CLI isn't installed here (${env.claudeBin}). Install Claude Code and log in with \`claude\`.`
        : `couldn't start claude: ${msg}`;
      console.error("[agent]", this.lastError);
      return false;
    }
  }

  private async begin(p: Pending): Promise<void> {
    const proc = this.proc;
    if (!proc) return;
    const ctx: RunContext = { runId: p.runId, page: p.req.page, photoId: p.req.photoId };
    let release: () => void = () => undefined;
    const finished = new Promise<void>((r) => (release = r));
    const active: Active = {
      ...p,
      ctx,
      transcript: [],
      said: false,
      startedMs: Date.now(),
      firstOutputMs: null,
      timer: setTimeout(() => this.timeout(p.runId), env.agentTurnTimeoutMs),
      done: release,
    };
    this.active = active;
    bus.emit({ type: "run", runId: p.runId, status: "started" });

    const content: Json[] = [];
    let photoAttached = false;
    let photoNote: string | null = null;
    if (p.req.photoId) {
      const f = photoStore.get(p.req.photoId);
      if (!f) photoNote = `photo ${p.req.photoId} not found`;
      else if (!IMAGE_TYPES.has(f.mime)) photoNote = `photo is ${f.mime}, which I can't look at; ask for a JPEG`;
      else if (f.file.size > MAX_IMAGE_BYTES) photoNote = "photo too large to attach; ask the app to send a smaller one";
      else {
        const data = Buffer.from(await f.file.arrayBuffer()).toString("base64");
        content.push({ type: "image", source: { type: "base64", media_type: f.mime, data } });
        photoAttached = true;
      }
    }
    content.unshift({ type: "text", text: contextPreamble(p.runId, p.req, photoAttached, photoNote) });
    const msg = { type: "user", message: { role: "user", content } };
    active.transcript.push({ type: "user", message: { role: "user", content: content.map((c) => (c["type"] === "image" ? { type: "image", omitted: true } : c)) } });
    try {
      proc.stdin.write(`${JSON.stringify(msg)}\n`);
      await proc.stdin.flush();
    } catch (err) {
      this.finishActive("error", `couldn't talk to claude: ${err instanceof Error ? err.message : String(err)}`);
    }
    await finished;
  }

  private async readStdout(proc: Subprocess<"pipe", "pipe", "pipe">): Promise<void> {
    const dec = new TextDecoder();
    let buf = "";
    for await (const chunk of proc.stdout) {
      buf += dec.decode(chunk, { stream: true });
      for (let i = buf.indexOf("\n"); i >= 0; i = buf.indexOf("\n")) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let m: unknown;
        try {
          m = JSON.parse(line);
        } catch {
          continue;
        }
        if (isObj(m) && proc === this.proc) this.onMessage(m);
      }
    }
  }

  private async readStderr(proc: Subprocess<"pipe", "pipe", "pipe">): Promise<void> {
    const dec = new TextDecoder();
    for await (const chunk of proc.stderr) {
      this.stderrTail = (this.stderrTail + dec.decode(chunk, { stream: true })).slice(-4000);
    }
  }

  private onMessage(m: Json): void {
    const a = this.active;
    const type = str(m["type"]);
    if (type === "system" && str(m["subtype"]) === "init") {
      const servers = Array.isArray(m["mcp_servers"]) ? m["mcp_servers"].filter(isObj) : [];
      const nonna = servers.find((s) => s["name"] === "nonna");
      if (nonna && nonna["status"] !== "connected") console.warn("[agent] nonna MCP status:", nonna["status"]);
    }
    if (!a) return;
    if (type === "rate_limit_event" || (type === "system" && str(m["subtype"]) === "session_state_changed")) return;
    a.transcript.push(m);
    if (type === "assistant" && isObj(m["message"])) {
      a.firstOutputMs ??= Date.now();
      const blocks = Array.isArray(m["message"]["content"]) ? m["message"]["content"].filter(isObj) : [];
      for (const b of blocks) {
        if (b["type"] === "thinking" || b["type"] === "text") {
          const t = str(b["text"]) ?? str(b["thinking"]) ?? "";
          bus.emit({ type: "run", runId: a.runId, status: "thinking", ...(t ? { detail: t.slice(0, 200) } : {}) });
        } else if (b["type"] === "tool_use") {
          const input = isObj(b["input"]) ? b["input"] : {};
          const code = str(input["code"]) ?? "";
          bus.emit({ type: "run", runId: a.runId, status: "tool", detail: code.slice(0, 200) });
        }
      }
    } else if (type === "result") {
      const isError = m["is_error"] === true || str(m["subtype"]) !== "success";
      const text = str(m["result"]) ?? "";
      // the final text is never shown or spoken (see AGENTS.md): everything user-facing went through `run`
      if (a.interrupting) this.finishActive("interrupted", "interrupted by a new message");
      else if (isError) this.finishActive("error", explainError(text || str(m["subtype"]) || "claude reported an error"));
      else this.finishActive("done", text.slice(0, 500) || null);
    }
  }

  private finishActive(status: "done" | "error" | "interrupted", detail: string | null): void {
    const a = this.active;
    if (!a) return;
    clearTimeout(a.timer);
    this.active = null;
    const ms = Date.now() - a.startedMs;
    runs.finish(a.runId, status === "interrupted" ? "done" : status, detail, a.transcript);
    bus.emit({ type: "run", runId: a.runId, status: status === "interrupted" ? "done" : status, ...(detail ? { detail } : {}) });
    console.log(`[agent] run ${a.runId} ${status} in ${ms}ms (first output ${a.firstOutputMs ? a.firstOutputMs - a.startedMs : "-"}ms)`);
    if (status === "error") this.lastError = detail;
    this.turns++;
    a.done();
    if (this.turns >= env.agentMaxTurns) this.restart("turn limit");
    queueMicrotask(() => this.pump());
  }

  private fail(runId: string, detail: string, transcript: unknown[]): void {
    runs.finish(runId, "error", detail, transcript);
    bus.emit({ type: "run", runId, status: "error", detail });
  }

  private timeout(runId: string): void {
    if (this.active?.runId !== runId) return;
    this.finishActive("error", `Nonna took too long (over ${Math.round(env.agentTurnTimeoutMs / 1000)}s), so I stopped her.`);
    this.restart("timeout");
  }

  private restart(why: string): void {
    const p = this.proc;
    this.proc = null;
    if (p) {
      console.log(`[agent] restarting claude (${why})`);
      p.kill();
    }
  }

  private onExit(proc: Subprocess<"pipe", "pipe", "pipe">, code: number | null): void {
    if (proc !== this.proc) return; // already replaced
    this.proc = null;
    const tail = this.stderrTail.trim().split("\n").slice(-5).join("\n");
    console.error(`[agent] claude exited (${code})${tail ? `: ${tail}` : ""}`);
    this.lastError = explainError(tail || `claude exited with code ${code}`);
    if (this.active) this.finishActive("error", this.lastError);
  }
}

function explainError(text: string): string {
  if (/log ?in|login|authenticat|api key|oauth|credentials/i.test(text)) {
    return `Claude isn't logged in on this machine. Run \`claude\` once (on a Sprite: \`sprite console\`, then \`claude\`) and log in. (${text.slice(0, 200)})`;
  }
  return text.slice(0, 500);
}

export const runner = new Runner();

