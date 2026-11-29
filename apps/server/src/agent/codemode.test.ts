import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerEvent, TurnRequest } from "@nonna/shared";

// a throwaway database for this file; env is read at import, so import dynamically after setting it
process.env["DATA_DIR"] = mkdtempSync(join(tmpdir(), "nonna-test-"));
process.env["NONNA_AGENT"] = "0";

type Mods = {
  sandbox: typeof import("./sandbox");
  api: typeof import("./api");
  decl: typeof import("./decl");
  repo: typeof import("../repo");
  bus: typeof import("../bus");
  seed: typeof import("../seed");
  svg: typeof import("../ui/svg");
};
let m: Mods;

beforeAll(async () => {
  m = {
    sandbox: await import("./sandbox"),
    api: await import("./api"),
    decl: await import("./decl"),
    repo: await import("../repo"),
    bus: await import("../bus"),
    seed: await import("../seed"),
    svg: await import("../ui/svg"),
  };
  m.seed.seed();
});

const turn: TurnRequest = { text: "test", page: null };

async function run(runId: string, code: string): Promise<{ ok: boolean; output: string; value: string }> {
  const ctx = { runId, page: null };
  return m.sandbox.runSandboxed(code, (name, args) => m.api.callHost(ctx, name, args), { timeoutMs: 1500 });
}

describe("codemode sandbox", () => {
  test("every declared host function has a handler and vice versa", () => {
    expect(Object.keys(m.api.handlers).sort()).toEqual([...m.decl.HOST_FUNCTIONS].sort());
  });

  test("returns values and console output", async () => {
    const r = await run("run_t1", `console.log("hello", {a: 1}); return book.search().map(r => r.id).sort();`);
    expect(r.ok).toBe(true);
    expect(r.output).toContain('hello {"a":1}');
    expect(JSON.parse(r.value)).toContain("gravy");
  });

  test("no fs, network or timers", async () => {
    const r = await run("run_t2", `return [typeof fetch, typeof setTimeout, typeof require, typeof process, typeof Bun, typeof XMLHttpRequest];`);
    expect(JSON.parse(r.value)).toEqual(["undefined", "undefined", "undefined", "undefined", "undefined", "undefined"]);
  });

  test("infinite loops are interrupted", async () => {
    const t0 = Date.now();
    const r = await run("run_t3", `while (true) {}`);
    expect(r.ok).toBe(false);
    expect(r.value).toMatch(/interrupt|timed out/i);
    expect(Date.now() - t0).toBeLessThan(4000);
  });

  test("memory is limited", async () => {
    const r = await run("run_t4", `const a = []; while (true) a.push("x".repeat(1e6));`);
    expect(r.ok).toBe(false);
  }, 30_000);

  test("host validation errors are catchable and readable", async () => {
    const r = await run("run_t5", `try { book.get(42) } catch (e) { return e.message }`);
    expect(r.ok).toBe(true);
    expect(r.value).toContain("expected string");
  });

  test("ui.say / ask / open emit events; bad pages are rejected", async () => {
    const seen: ServerEvent[] = [];
    const off = m.bus.bus.subscribe((e) => seen.push(e));
    const r = await run("run_t6", `
      ui.say("Gravy's looking good, love.");
      ui.ask("Which pan?", ["The big one", "The small one"]);
      ui.open("fridge");
      try { ui.open("people") } catch (e) { return e.message }`);
    off();
    expect(r.value).toContain("unknown page");
    expect(seen.some((e) => e.type === "say" && e.runId === "run_t6")).toBe(true);
    expect(seen.some((e) => e.type === "ask" && e.options.length === 2)).toBe(true);
    expect(seen.some((e) => e.type === "open" && e.page === "fridge")).toBe(true);
  });

  test("writes are attributed to the agent run, and the run can be undone", async () => {
    m.repo.runs.start("run_t7", turn);
    const r = await run("run_t7", `
      cook.add({ name: "Ana", prefs: "no nuts" });
      cook.update({ notes: "likes the timer big" });
      book.favorite("gravy");
      return cook.get()`);
    expect(r.ok).toBe(true);
    const c = JSON.parse(r.value) as { id: string; notes: string };
    expect(c.notes).toBe("likes the timer big");
    const fav = m.repo.docs.require("recipe", "gravy");
    expect(fav.author).toBe("agent");
    expect(fav.runId).toBe("run_t7");
    expect(fav.body.favorite).toBe(true);

    const undone = m.repo.runs.undo("run_t7", m.repo.USER);
    expect(undone.restored).toBeGreaterThanOrEqual(3);
    expect(m.repo.docs.require("recipe", "gravy").body.favorite).toBeFalsy();
    expect(m.repo.runs.get("run_t7")?.status).toBe("undone");
    // history kept: nothing was overwritten
    expect(m.repo.docs.versions("recipe", "gravy").length).toBe(3);
  });

  test("table: add dishes mid-cook, step, timer, extend, clear", async () => {
    const r = await run("run_t8", `
      const a = table.add(["buttery_mash"]);
      const t = table.get();
      const first = t.next[0].id;
      table.step(first, "active");
      table.timer(first, 300, "potatoes");
      const b = table.add("gravy");
      const c = table.extend(first, 25);
      const after = table.get();
      table.clear();
      return { a, b, c, first, dishes: after.dishes.map(d => d.id), timers: after.timers.length, active: after.active.map(x => x.id), cleared: table.get() }`);
    expect(r.ok).toBe(true);
    const v = JSON.parse(r.value) as { a: { dishes: string[] }; b: { dishes: string[] }; dishes: string[]; timers: number; active: string[]; first: string; cleared: unknown };
    expect(v.a.dishes).toEqual(["buttery_mash"]);
    expect(v.b.dishes).toEqual(["buttery_mash", "gravy"]);
    expect(v.dishes).toEqual(["buttery_mash", "gravy"]);
    expect(v.timers).toBe(1);
    expect(v.active).toContain(v.first);
    expect(v.cleared).toBeNull();
  });

  test("scene.addPart sanitises SVG", async () => {
    const r = await run("run_t9", `return scene.addPart({ id: "chopstick", role: "utensil", label: "Chopstick",
      svg: '<g onclick="x()"><script>alert(1)</script><rect width="4" height="40" fill="url(#w)" style="x"/><use href="https://evil/x#a"/><image href="http://x/y.png"/><foreignObject><div>hi</div></foreignObject></g>' })`);
    expect(r.ok).toBe(true);
    const part = m.repo.docs.require("scene_part", "chopstick").body;
    expect(part.svg).toBe('<g><rect width="4" height="40" fill="url(#w)"/><use/></g>');
  });
});

describe("svg sanitiser", () => {
  test("drops scripts, handlers and external refs; keeps local refs", () => {
    const { svg, dropped } = m.svg.sanitizeSvg(
      `<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><circle r="5" fill="url(#g)" onload="x"/><a href="javascript:x"><path d="M0 0"/></a><use xlink:href="#g"/>`,
    );
    expect(svg).toBe(`<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><circle r="5" fill="url(#g)"/><use xlink:href="#g"/>`);
    expect(dropped).toContain("@onload");
    expect(dropped).toContain("<a>");
  });
});
