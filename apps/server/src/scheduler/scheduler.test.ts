import { describe, expect, test } from "bun:test";
import { Plan, type Kitchen, type PlanTask, type Profile, type Recipe } from "@nonna/shared";
import { kitchen, recipes } from "@nonna/shared/seed";
import { OVEN_TEMP_TOLERANCE, replan, schedule, ScheduleError } from "./index";

const cooks: Profile[] = [
  { id: "me", name: "You", color: "#c8734a", skill: "confident", prefs: "", notes: "" },
  { id: "maya", name: "Maya", color: "#7a9e6b", skill: "new", prefs: "", notes: "" },
];
const SERVE = "2026-11-26T23:00:00.000Z";
const MIN = 60_000;

function checkInvariants(plan: Plan, rs: readonly Recipe[]): void {
  Plan.parse(plan);
  const byId = new Map(plan.tasks.map((t) => [t.id, t]));
  const end = (t: PlanTask): number => t.start + t.dur;
  // every step scheduled once
  expect(plan.tasks.length).toBe(rs.reduce((a, r) => a + r.steps.length, 0));
  // lanes referenced exist; subs belong to their lane
  const lanes = new Map(plan.lanes.map((l) => [l.id, l]));
  for (const t of plan.tasks) {
    const lane = lanes.get(t.lane);
    expect(lane).toBeDefined();
    if (t.sub) expect(lane?.sub.map((s) => s.id)).toContain(t.sub);
    if (t.who) expect(lanes.get(t.who)?.kind).toBe("person");
    if (!t.passive) expect(t.who ?? (lane?.kind === "person" ? t.lane : undefined)).toBeDefined();
  }
  // after deps
  for (const d of plan.deps) {
    const a = byId.get(d.from);
    const b = byId.get(d.to);
    expect(a && b).toBeTruthy();
    if (a && b) expect(b.start).toBeGreaterThanOrEqual(end(a) - 1e-6);
  }
  // capacities: one task per slot, one active task per person
  const overlap = (a: PlanTask, b: PlanTask): boolean => a.start < end(b) - 1e-6 && b.start < end(a) - 1e-6;
  for (let i = 0; i < plan.tasks.length; i++) {
    for (let j = i + 1; j < plan.tasks.length; j++) {
      const a = plan.tasks[i];
      const b = plan.tasks[j];
      if (!a || !b || !overlap(a, b)) continue;
      const toolA = lanes.get(a.lane)?.kind === "tool" && a.lane !== "lane:waiting" ? `${a.lane}/${a.sub ?? ""}` : null;
      const toolB = lanes.get(b.lane)?.kind === "tool" && b.lane !== "lane:waiting" ? `${b.lane}/${b.sub ?? ""}` : null;
      if (toolA && toolA === toolB) throw new Error(`slot clash ${a.id} / ${b.id} on ${toolA}`);
      const pa = a.passive ? null : (a.who ?? a.lane);
      const pb = b.passive ? null : (b.who ?? b.lane);
      if (pa && pa === pb) throw new Error(`person clash ${a.id} / ${b.id} on ${pa}`);
      if (a.lane === "tool:oven" && b.lane === "tool:oven" && a.tempF !== undefined && b.tempF !== undefined) {
        expect(Math.abs(a.tempF - b.tempF)).toBeLessThanOrEqual(OVEN_TEMP_TOLERANCE);
      }
    }
  }
}

describe("schedule", () => {
  const plan = schedule({ id: "p", title: "Thanksgiving", recipes, kitchen, cooks, profileIds: [], serveAt: SERVE });

  test("respects deps, slots, people and oven temperature", () => {
    checkInvariants(plan, recipes);
  });

  test("lanes: people first, then tools with slots", () => {
    expect(plan.lanes.slice(0, 2).map((l) => l.id)).toEqual(["cook:me", "cook:maya"]);
    expect(plan.lanes.slice(2).every((l) => l.kind === "tool")).toBe(true);
    expect(plan.lanes.find((l) => l.id === "tool:oven")?.sub.map((s) => s.id)).toEqual(["top", "bottom"]);
  });

  test("everything is done by serve time and something finishes exactly then", () => {
    const serveRel = (Date.parse(plan.serveAt) - Date.parse(plan.startAt)) / MIN;
    expect(plan.serveAt).toBe(SERVE);
    const ends = plan.tasks.map((t) => t.start + t.dur);
    expect(Math.max(...ends)).toBeCloseTo(serveRel);
    expect(Math.min(...plan.tasks.map((t) => t.start))).toBeGreaterThanOrEqual(0);
  });

  test("uses both cooks and derives cross-dish frees deps", () => {
    const who = new Set(plan.tasks.map((t) => t.who).filter(Boolean));
    expect(who.has("cook:me") && who.has("cook:maya")).toBe(true);
    const frees = plan.deps.filter((d) => d.type === "frees");
    expect(frees.length).toBeGreaterThan(0);
    const byId = new Map(plan.tasks.map((t) => [t.id, t]));
    for (const f of frees) expect(byId.get(f.from)?.recipeId).not.toBe(byId.get(f.to)?.recipeId);
  });

  test("is deterministic", () => {
    const again = schedule({ id: "p", title: "Thanksgiving", recipes, kitchen, cooks, profileIds: [], serveAt: SERVE });
    expect(again).toEqual(plan);
  });

  test("translation invariant in serveAt", () => {
    const later = schedule({ id: "p", title: "Thanksgiving", recipes, kitchen, cooks, profileIds: [], serveAt: "2026-11-27T01:00:00.000Z" });
    expect(later.tasks).toEqual(plan.tasks);
  });

  test("one cook serialises active work", () => {
    const solo = schedule({ id: "s", title: "solo", recipes, kitchen, cooks: cooks.slice(0, 1), profileIds: [], serveAt: SERVE });
    checkInvariants(solo, recipes);
    expect(Date.parse(solo.startAt)).toBeLessThanOrEqual(Date.parse(plan.startAt));
  });

  test("shifts dinner later when it can't start before now", () => {
    const now = new Date(Date.parse(SERVE) - 60 * MIN).toISOString();
    const p = schedule({ id: "n", title: "late", recipes, kitchen, cooks, profileIds: [], serveAt: SERVE, now });
    checkInvariants(p, recipes);
    expect(Date.parse(p.startAt)).toBeGreaterThanOrEqual(Date.parse(now));
    expect(Date.parse(p.serveAt)).toBeGreaterThan(Date.parse(SERVE));
  });

  test("passive steps don't occupy a person", () => {
    const k: Kitchen = { tools: [{ id: "oven", kind: "oven", label: "Oven", slots: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }], utensils: [] };
    const mk = (id: string, roast: number): Recipe => ({
      id, title: id, servings: 1, totalMin: 0, handsMin: 0, ingredients: [], tools: [], tags: [], allergens: [], art: {},
      steps: [
        { id: "prep", title: "prep", task: "", minutes: 10, passive: false, signals: [], after: [] },
        { id: "roast", title: "roast", task: "", minutes: roast, passive: true, tool: "oven", tempF: 400, signals: [], after: ["prep"] },
      ],
    });
    const cook: Profile = { id: "c", name: "C", color: "#000", skill: "comfortable", prefs: "", notes: "" };
    const p = schedule({ id: "x", title: "x", recipes: [mk("a", 60), mk("b", 60)], kitchen: k, cooks: [cook], profileIds: [], serveAt: SERVE });
    checkInvariants(p, [mk("a", 60), mk("b", 60)]);
    // one cook preps both back to back, both roasts overlap on separate racks: 10 + 10 + 60
    expect((Date.parse(p.serveAt) - Date.parse(p.startAt)) / MIN).toBe(80);
    expect(p.tasks.filter((t) => t.passive).every((t) => t.who === undefined)).toBe(true);
  });

  test("rejects cycles and unknown deps", () => {
    const bad: Recipe = {
      id: "bad", title: "bad", servings: 1, totalMin: 0, handsMin: 0, ingredients: [], tools: [], tags: [], allergens: [], art: {},
      steps: [
        { id: "a", title: "a", task: "", minutes: 1, passive: false, signals: [], after: ["b"] },
        { id: "b", title: "b", task: "", minutes: 1, passive: false, signals: [], after: ["a"] },
      ],
    };
    expect(() => schedule({ id: "x", title: "x", recipes: [bad], kitchen, cooks, profileIds: [], serveAt: SERVE })).toThrow(ScheduleError);
    const unknown: Recipe = { ...bad, steps: [{ id: "a", title: "a", task: "", minutes: 1, passive: false, signals: [], after: ["zz"] }] };
    expect(() => schedule({ id: "x", title: "x", recipes: [unknown], kitchen, cooks, profileIds: [], serveAt: SERVE })).toThrow(ScheduleError);
  });
});

describe("replan", () => {
  const base = schedule({ id: "p", title: "T", recipes, kitchen, cooks, profileIds: [], serveAt: SERVE });
  const at = (rel: number): string => new Date(Date.parse(base.startAt) + rel * MIN).toISOString();
  const whisk = base.tasks.find((t) => t.id === "gravy.whisk");
  if (!whisk) throw new Error("no whisk");
  const nowRel = whisk.start + 2;
  const steps: Record<string, "pending" | "active" | "done"> = {};
  for (const t of base.tasks) steps[t.id] = t.start + t.dur <= nowRel ? "done" : t.start <= nowRel ? "active" : "pending";

  test("no change keeps the plan feasible and serve time", () => {
    const p = replan({ plan: base, recipes, kitchen, cooks, steps, now: at(nowRel), patch: {} });
    checkInvariants(p, recipes);
    expect(p.serveAt).toBe(base.serveAt);
    expect(p.startAt).toBe(base.startAt);
    // done tasks keep their place
    for (const t of base.tasks) if (steps[t.id] === "done") expect(p.tasks.find((x) => x.id === t.id)?.start).toBe(t.start);
  });

  test("an active task that needs longer pushes dinner back, nothing starts before now", () => {
    const p = replan({ plan: base, recipes, kitchen, cooks, steps, now: at(nowRel), patch: { extend: [{ taskId: "gravy.whisk", minutes: 25 }] } });
    checkInvariants(p, recipes);
    expect(Date.parse(p.serveAt)).toBeGreaterThan(Date.parse(base.serveAt));
    for (const t of p.tasks) if (steps[t.id] === "pending") expect(t.start).toBeGreaterThanOrEqual(nowRel - 1e-6);
  });

  test("delay moves serve time", () => {
    const p = replan({ plan: base, recipes, kitchen, cooks, steps, now: at(nowRel), patch: { delayMin: 15 } });
    expect(Date.parse(p.serveAt) - Date.parse(base.serveAt)).toBe(15 * MIN);
  });
});
