// The sketcher: a background Claude that only draws. When a recipe lands in the book without a dish picture (or with
// ingredients that would show as a plain jar), it gets queued here and drawn by its own one-shot `claude -p`, so the
// conversation with Nonna never waits on it or gets interrupted by it. It can only use the picture functions and put
// the recipe back with its new picture. The web shows the recipe as "sketching" until it's done.
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Recipe } from "@nonna/shared";
import { bus } from "../bus";
import { dataPath, env } from "../env";
import { docs } from "../repo";
import type { RunContext } from "./api";
import { missingPictures } from "./art";

const MCP_ENTRY = resolve(import.meta.dir, "mcp.ts");
const ALLOW = new Set(["scene.parts", "scene.example", "scene.addPart", "book.get", "book.put"]);
const TIMEOUT_MS = Number(process.env["NONNA_SKETCH_TIMEOUT_MS"] ?? 240_000);

const SYSTEM = `You draw pictures for a home cook's recipe book. Nobody reads your text; you only act through the run tool (mcp__nonna__run), and you may only use scene.parts, scene.example, scene.addPart, book.get and book.put.

The look: overhead (top-down) view, soft light from the top left, no outlines, gentle radial gradients, a soft blurred shadow down and to the right (filter="url(#b05)" for small things, url(#b3) for dishes). Warm, natural food colours. Simple shapes with a highlight or two; never text.

How to work:
1. Look at one or two examples first: scene.example("carrot") or another ingredient for ingredients; scene.example("tomato_soup") or scene.example("salmon", "plated") for dishes. Copy their structure and scale.
2. Ingredients: draw each one with scene.addPart({ id: <the ingredient name exactly as given>, role: "item", label: <name>, svg }) around 0,0 in a ~40-unit box (about -18..18). Give gradient ids a unique prefix per part.
3. The dish: draw it plated, in a 300x300 box centred on 150,150 (plate or bowl about r=120, the food on it), with scene.addPart({ id: <recipe id>, role: "plated", label: <title>, svg }). Then r = book.get(id); book.put({ ...r, art: { ...r.art, plated: <recipe id> } }).
4. Keep each SVG under 15000 characters. If addPart says something was dropped, that's fine.
Draw everything asked in as few runs as you can, then end with just: done`;

interface Job { recipeId: string }

class Sketcher {
  private queue: Job[] = [];
  private busy: { recipeId: string; token: string; ctx: RunContext } | null = null;
  private codemodeUrl = "";

  configure(url: string): void { this.codemodeUrl = url; }

  /** recipes waiting or being drawn (for the web's "sketching" state) */
  sketching(): string[] {
    return [...(this.busy ? [this.busy.recipeId] : []), ...this.queue.map((j) => j.recipeId)];
  }

  /** the drawing run's context, for its codemode calls (the token tells it apart from Nonna's) */
  ctxFor(token: string | null): RunContext | null {
    return this.busy && token && token === this.busy.token ? this.busy.ctx : null;
  }

  /** after a recipe is saved: queue it if something about it would be drawn as a plain plate or jar */
  consider(r: Recipe, byRunId: string | null): void {
    if (!env.agentEnabled || !this.codemodeUrl) return;
    if (byRunId?.startsWith("sketch_")) return; // the sketcher putting its own picture back
    const miss = missingPictures(r);
    if (!miss.dish && !miss.items.length) return;
    if (this.sketching().includes(r.id)) return;
    this.queue.push({ recipeId: r.id });
    bus.emit({ type: "sketch", recipeId: r.id, status: "queued" });
    queueMicrotask(() => void this.pump());
  }

  private async pump(): Promise<void> {
    if (this.busy) return;
    const job = this.queue.shift();
    if (!job) return;
    const r = docs.get("recipe", job.recipeId)?.body;
    const miss = r ? missingPictures(r) : null;
    if (!r || !miss || (!miss.dish && !miss.items.length)) return void this.pump();
    const runId = `sketch_${randomBytes(6).toString("hex")}`;
    const token = randomBytes(24).toString("hex");
    this.busy = { recipeId: r.id, token, ctx: { runId, allow: ALLOW } };
    bus.emit({ type: "sketch", recipeId: r.id, status: "drawing" });
    const ask = [
      `Recipe id: ${r.id}. Title: ${r.title}.${r.blurb ? ` ${r.blurb}` : ""}`,
      miss.dish ? `Draw the dish (id "${r.id}") and set it as the recipe's picture.` : "The dish already has a picture.",
      miss.items.length ? `Draw these ingredients (use exactly these ids): ${miss.items.join(", ")}.` : "",
    ].filter(Boolean).join("\n");
    let ok = false;
    try {
      ok = await this.run(ask, token);
    } catch (err) {
      console.warn("[sketch]", err);
    } finally {
      this.busy = null;
      bus.emit({ type: "sketch", recipeId: r.id, status: ok ? "done" : "error" });
      console.log(`[sketch] ${r.id} ${ok ? "done" : "failed"}`);
      void this.pump();
    }
  }

  private async run(prompt: string, token: string): Promise<boolean> {
    const dir = dataPath("agent", "sketch");
    mkdirSync(dir, { recursive: true });
    const mcpPath = resolve(dir, "mcp.json");
    writeFileSync(mcpPath, JSON.stringify({ mcpServers: { nonna: { type: "stdio", command: process.execPath, args: [MCP_ENTRY], env: { NONNA_CODEMODE_URL: this.codemodeUrl, NONNA_CODEMODE_TOKEN: token } } } }), { mode: 0o600 });
    const proc = Bun.spawn([
      env.claudeBin, "-p", prompt,
      "--output-format", "json",
      "--mcp-config", mcpPath, "--strict-mcp-config",
      "--allowedTools", "mcp__nonna__run",
      "--disallowedTools", "Bash", "Read", "Write", "Edit", "Task", "Agent", "Glob", "Grep", "NotebookEdit", "TodoWrite", "WebSearch", "WebFetch",
      "--disable-slash-commands", "--no-session-persistence",
      "--system-prompt", SYSTEM,
      "--model", process.env["NONNA_SKETCH_MODEL"] ?? env.claudeModel,
    ], { cwd: dir, stdin: "ignore", stdout: "pipe", stderr: "pipe", env: { ...process.env } });
    const timer = setTimeout(() => proc.kill(), TIMEOUT_MS);
    const code = await proc.exited;
    clearTimeout(timer);
    if (code !== 0) console.warn("[sketch] claude exited", code, (await new Response(proc.stderr).text()).slice(-300));
    return code === 0;
  }
}

export const sketcher = new Sketcher();
