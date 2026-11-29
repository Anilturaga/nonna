// Deterministic multi-dish scheduler. Pure: no I/O, no clock, no randomness.
//
// List scheduling, backwards from serveAt (ALAP) so every dish lands hot at the same time:
//   - a step may not end after any of its successors start (`after` deps within a recipe);
//   - tool slots (oven racks, burners, the board, ...) hold one task at a time;
//     an oven runs at one temperature, so overlapping oven tasks must agree within OVEN_TEMP_TOLERANCE;
//   - active steps occupy a person (any cook); passive steps occupy only their tool.
// If the backward schedule would need to start before `now`, the plan is forward-scheduled (ASAP from now)
// to find the earliest feasible dinner time, then re-tried backwards from that time.
//
// Placement convention (see BUILD.md):
//   task.lane/sub = where the work happens: the tool lane + slot when the step uses a tool,
//                   otherwise the person lane (active) or the counter/"waiting" lane (passive);
//   task.who      = the person lane doing it, for active steps.
import type { Kitchen, KitchenTool, Lane, Plan, PlanTask, Profile, Recipe, RecipeStep } from "@nonna/shared";

export const OVEN_TEMP_TOLERANCE = 25;
const MIN = 60_000;
const EPS = 1e-6;
const WAIT_LANE = "lane:waiting";

export interface ScheduleInput {
  id: string;
  title: string;
  recipes: readonly Recipe[];
  kitchen: Kitchen;
  /** profiles of kind "cook", in preference order */
  cooks: readonly Profile[];
  profileIds: readonly string[];
  serveAt: string;
  /** nothing new may start before this (ISO). Defaults to "no limit". */
  now?: string;
  /** already-placed tasks kept as they are (replanning). Absolute times. */
  fixed?: readonly FixedTask[];
  /** override durations (minutes) by task id */
  durations?: Readonly<Record<string, number>>;
  /** keep this plan start (replanning keeps the original origin so done tasks keep their times) */
  startAt?: string;
}

export interface FixedTask {
  task: PlanTask;
  /** absolute minutes since epoch */
  startAbs: number;
  endAbs: number;
}

// ---------- resources ----------
interface Busy {
  s: number;
  e: number;
  tempF?: number | undefined;
}
interface Resource {
  key: string;
  lane: string;
  sub?: string | undefined;
  /** shares an oven with these resource keys (temperature coupling) */
  oven?: string | undefined;
  busy: Busy[];
}

interface Node {
  taskId: string;
  recipe: Recipe;
  recipeIdx: number;
  step: RecipeStep;
  stepIdx: number;
  dur: number;
  preds: string[];
  succs: string[];
  /** longest chain of durations from this node to a source (inclusive) */
  head: number;
  /** longest chain to a sink (inclusive) */
  tail: number;
}

interface Placed {
  s: number;
  e: number;
  lane: string;
  sub?: string | undefined;
  who?: string | undefined;
  slotKey?: string | undefined;
  personKey?: string | undefined;
}

export const taskId = (recipeId: string, stepId: string): string => `${recipeId}.${stepId}`;
export const personLaneId = (profileId: string): string => `cook:${profileId}`;
export const toolLaneId = (toolId: string): string => `tool:${toolId}`;

export class ScheduleError extends Error {
  override name = "ScheduleError";
}

function buildGraph(recipes: readonly Recipe[], durations: Readonly<Record<string, number>>): Map<string, Node> {
  const nodes = new Map<string, Node>();
  recipes.forEach((recipe, recipeIdx) => {
    const ids = new Set(recipe.steps.map((s) => s.id));
    recipe.steps.forEach((step, stepIdx) => {
      for (const a of step.after) if (!ids.has(a)) throw new ScheduleError(`${recipe.id}: step "${step.id}" is after unknown step "${a}"`);
      const id = taskId(recipe.id, step.id);
      if (nodes.has(id)) throw new ScheduleError(`duplicate task ${id}`);
      nodes.set(id, {
        taskId: id,
        recipe,
        recipeIdx,
        step,
        stepIdx,
        dur: Math.max(0, durations[id] ?? step.minutes),
        preds: step.after.map((a) => taskId(recipe.id, a)),
        succs: [],
        head: 0,
        tail: 0,
      });
    });
  });
  for (const n of nodes.values()) for (const p of n.preds) nodes.get(p)?.succs.push(n.taskId);
  // topo order (Kahn), detects cycles
  const indeg = new Map([...nodes.values()].map((n) => [n.taskId, n.preds.length]));
  const order: Node[] = [];
  const q = [...nodes.values()].filter((n) => n.preds.length === 0);
  while (q.length) {
    const n = q.shift();
    if (!n) break;
    order.push(n);
    for (const s of n.succs) {
      const d = (indeg.get(s) ?? 0) - 1;
      indeg.set(s, d);
      const sn = nodes.get(s);
      if (d === 0 && sn) q.push(sn);
    }
  }
  if (order.length !== nodes.size) throw new ScheduleError("recipe steps have a cycle in `after`");
  for (const n of order) n.head = n.dur + Math.max(0, ...n.preds.map((p) => nodes.get(p)?.head ?? 0));
  for (const n of [...order].reverse()) n.tail = n.dur + Math.max(0, ...n.succs.map((s) => nodes.get(s)?.tail ?? 0));
  return nodes;
}

interface World {
  lanes: Lane[];
  persons: Resource[];
  slotsByKind: Map<string, Resource[]>;
  /** lane for passive steps with no tool (counter if present, else a synthetic waiting lane) */
  waitLane: string;
  usedLanes: Set<string>;
  toolLanes: Lane[];
}

function buildWorld(kitchen: Kitchen, cooks: readonly Profile[]): World {
  const persons: Resource[] = [];
  const lanes: Lane[] = [];
  const people = cooks.length ? cooks : [{ id: "cook", name: "Cook" }];
  for (const c of people) {
    const lane = personLaneId(c.id);
    lanes.push({ id: lane, label: c.name, kind: "person", profileId: c.id === "cook" && !cooks.length ? undefined : c.id, sub: [] });
    persons.push({ key: lane, lane, busy: [] });
  }
  const slotsByKind = new Map<string, Resource[]>();
  const toolLanes: Lane[] = [];
  let counterLane: string | null = null;
  for (const t of kitchen.tools) {
    const lane = toolLaneId(t.id);
    toolLanes.push({ id: lane, label: t.label, kind: "tool", toolId: t.id, sub: t.slots.map((s) => ({ id: s.id, label: s.label })) });
    if (t.kind === "counter" && !counterLane) counterLane = lane;
    const list = slotsByKind.get(t.kind) ?? [];
    const ovenKey = t.kind === "oven" ? lane : undefined;
    if (t.slots.length) for (const s of t.slots) list.push({ key: `${lane}/${s.id}`, lane, sub: s.id, oven: ovenKey, busy: [] });
    else list.push({ key: lane, lane, oven: ovenKey, busy: [] });
    slotsByKind.set(t.kind, list);
  }
  return { lanes, persons, slotsByKind, waitLane: counterLane ?? WAIT_LANE, usedLanes: new Set(), toolLanes };
}

const overlaps = (b: Busy, s: number, e: number): boolean => b.s < e - EPS && b.e > s + EPS;

/** intervals that block `r` for a task at `tempF` */
function blockers(r: Resource, all: readonly Resource[], tempF: number | undefined): Busy[] {
  if (!r.oven || tempF === undefined) return r.busy;
  const out = [...r.busy];
  for (const o of all) {
    if (o === r || o.oven !== r.oven) continue;
    for (const b of o.busy) if (b.tempF !== undefined && Math.abs(b.tempF - tempF) > OVEN_TEMP_TOLERANCE) out.push(b);
  }
  return out;
}

/** latest end <= t such that [end-dur, end] is free of `bs` */
function latestEnd(bs: readonly Busy[], t: number, dur: number): number {
  let e = t;
  for (let i = 0; i < 10_000; i++) {
    let next = e;
    for (const b of bs) if (overlaps(b, e - dur, e) || (dur === 0 && b.s < e - EPS && b.e > e - EPS)) next = Math.min(next, b.s);
    if (next === e) return e;
    e = next;
  }
  return e;
}

/** earliest start >= t such that [start, start+dur] is free of `bs` */
function earliestStart(bs: readonly Busy[], t: number, dur: number): number {
  let s = t;
  for (let i = 0; i < 10_000; i++) {
    let next = s;
    for (const b of bs) if (overlaps(b, s, s + dur) || (dur === 0 && b.s < s + EPS && b.e > s + EPS)) next = Math.max(next, b.e);
    if (next === s) return s;
    s = next;
  }
  return s;
}

type Dir = "back" | "fwd";

interface Need {
  slots: Resource[] | null; // null = no tool constraint
  persons: Resource[] | null; // null = passive
  tempF: number | undefined;
}

function needFor(n: Node, w: World): Need {
  const kind = n.step.tool;
  const slots = kind ? (w.slotsByKind.get(kind) ?? null) : null;
  return { slots: slots && slots.length ? slots : null, persons: n.step.passive ? null : w.persons, tempF: n.step.tempF };
}

/** find the time (end for back, start for fwd) where every group has a free member */
function fit(need: Need, allSlots: readonly Resource[], dir: Dir, bound: number, dur: number): number {
  const groups: { members: Resource[]; temp: number | undefined }[] = [];
  if (need.slots) groups.push({ members: need.slots, temp: need.tempF });
  if (need.persons) groups.push({ members: need.persons, temp: undefined });
  let t = bound;
  for (let i = 0; i < 10_000; i++) {
    let next = t;
    for (const g of groups) {
      const per = g.members.map((m) => {
        const bs = blockers(m, allSlots, g.temp);
        return dir === "back" ? latestEnd(bs, t, dur) : earliestStart(bs, t, dur);
      });
      const best = dir === "back" ? Math.max(...per) : Math.min(...per);
      next = dir === "back" ? Math.min(next, best) : Math.max(next, best);
    }
    if (next === t) return t;
    t = next;
  }
  return t;
}

function freeAt(r: Resource, allSlots: readonly Resource[], temp: number | undefined, s: number, e: number): boolean {
  return !blockers(r, allSlots, temp).some((b) => overlaps(b, s, e) || (e - s < EPS && b.s < s + EPS && b.e > s + EPS));
}

function load(r: Resource): number {
  return r.busy.reduce((a, b) => a + (b.e - b.s), 0);
}

interface RunResult {
  placed: Map<string, Placed>;
  ok: boolean;
}

function runPass(nodes: Map<string, Node>, kitchen: Kitchen, cooks: readonly Profile[], fixed: readonly FixedTask[], dir: Dir, anchor: number, notBefore: number): RunResult {
  const w = buildWorld(kitchen, cooks);
  const allSlots = [...w.slotsByKind.values()].flat();
  const byKey = new Map<string, Resource>([...w.persons, ...allSlots].map((r) => [r.key, r]));
  const placed = new Map<string, Placed>();
  // fixed tasks occupy their resources
  for (const f of fixed) {
    const t = f.task;
    const slotKey = t.sub ? `${t.lane}/${t.sub}` : t.lane;
    const slot = byKey.get(slotKey);
    if (slot && slot.lane.startsWith("tool:")) slot.busy.push({ s: f.startAbs, e: f.endAbs, tempF: t.tempF });
    const personKey = t.who ?? (t.lane.startsWith("cook:") ? t.lane : undefined);
    const person = personKey ? byKey.get(personKey) : undefined;
    if (person && !t.passive) person.busy.push({ s: f.startAbs, e: f.endAbs });
    placed.set(t.id, { s: f.startAbs, e: f.endAbs, lane: t.lane, sub: t.sub, who: t.who, slotKey, personKey });
  }
  const todo = new Set([...nodes.keys()].filter((id) => !placed.has(id)));
  // a node is ready when all its successors (back) / predecessors (fwd) that are still to do are placed
  const ready = (n: Node): boolean => (dir === "back" ? n.succs : n.preds).every((x) => !todo.has(x));
  let ok = true;
  // which person last worked a recipe, for continuity
  const recipeCook = new Map<string, string>();

  while (todo.size) {
    const cands = [...todo].map((id) => nodes.get(id)).filter((n): n is Node => !!n && ready(n));
    if (!cands.length) throw new ScheduleError("scheduler stalled (dependency on an unplaced fixed task?)");
    // bound each candidate by its placed neighbours
    const bounded = cands.map((n) => {
      let b: number;
      if (dir === "back") {
        b = anchor;
        for (const s of n.succs) {
          const p = placed.get(s);
          if (p) b = Math.min(b, p.s);
        }
      } else {
        b = notBefore;
        for (const s of n.preds) {
          const p = placed.get(s);
          if (p) b = Math.max(b, p.e);
        }
      }
      return { n, b };
    });
    // priority: back = latest bound, then longest head (deepest upstream chain goes first so it gets the late slot);
    //           fwd  = earliest bound, then longest tail (critical path first). Ties: recipe order, step order.
    bounded.sort((x, y) => {
      const byBound = dir === "back" ? y.b - x.b : x.b - y.b;
      if (Math.abs(byBound) > EPS) return byBound;
      const byPath = dir === "back" ? y.n.head - x.n.head : y.n.tail - x.n.tail;
      if (Math.abs(byPath) > EPS) return byPath;
      return x.n.recipeIdx - y.n.recipeIdx || x.n.stepIdx - y.n.stepIdx;
    });
    const first = bounded[0];
    if (!first) break;
    const { n, b } = first;
    const need = needFor(n, w);
    const t = fit(need, allSlots, dir, b, n.dur);
    const s = dir === "back" ? t - n.dur : t;
    const e = s + n.dur;
    if (dir === "back") {
      if (s < notBefore - EPS) ok = false;
      for (const p of n.preds) {
        const fp = placed.get(p);
        if (fp && fp.e > s + EPS) ok = false; // fixed predecessor still running
      }
    }
    // choose members
    let slot: Resource | undefined;
    if (need.slots) {
      slot = need.slots.find((m) => freeAt(m, allSlots, need.tempF, s, e));
      if (!slot) throw new ScheduleError(`no free ${n.step.tool} for ${n.taskId}`);
      slot.busy.push({ s, e, tempF: need.tempF });
      w.usedLanes.add(slot.lane);
    }
    let person: Resource | undefined;
    if (need.persons) {
      const free = need.persons.filter((m) => freeAt(m, allSlots, undefined, s, e));
      const prefer = recipeCook.get(n.recipe.id);
      free.sort((a, c) => Number(c.key === prefer) - Number(a.key === prefer) || load(a) - load(c));
      person = free[0];
      if (!person) throw new ScheduleError(`no free cook for ${n.taskId}`);
      person.busy.push({ s, e });
      recipeCook.set(n.recipe.id, person.key);
      w.usedLanes.add(person.lane);
    }
    let lane: string;
    let sub: string | undefined;
    if (slot) {
      lane = slot.lane;
      sub = slot.sub;
    } else if (person) {
      lane = person.lane;
    } else {
      lane = w.waitLane;
      w.usedLanes.add(lane);
    }
    placed.set(n.taskId, { s, e, lane, sub, who: person?.lane, slotKey: slot?.key, personKey: person?.key });
    todo.delete(n.taskId);
  }
  return { placed, ok };
}

function deriveFrees(tasks: readonly PlanTask[], afterDeps: readonly { from: string; to: string }[]): { from: string; to: string; type: "frees" }[] {
  const resKeys = (t: PlanTask): string[] => {
    const keys: string[] = [];
    if (t.lane.startsWith("tool:")) keys.push(t.sub ? `${t.lane}/${t.sub}` : t.lane);
    const p = t.who ?? (t.lane.startsWith("cook:") ? t.lane : undefined);
    if (p && !t.passive) keys.push(p);
    return keys;
  };
  const byRes = new Map<string, PlanTask[]>();
  for (const t of tasks) for (const k of resKeys(t)) byRes.set(k, [...(byRes.get(k) ?? []), t]);
  const have = new Set(afterDeps.map((d) => `${d.from}>${d.to}`));
  const out: { from: string; to: string; type: "frees" }[] = [];
  for (const k of [...byRes.keys()].sort()) {
    const list = (byRes.get(k) ?? []).slice().sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      if (!a || !b || a.recipeId === b.recipeId || a.dur === 0) continue;
      if (Math.abs(b.start - (a.start + a.dur)) > 0.5) continue; // b only "waits for" a when it starts the moment a frees it
      const key = `${a.id}>${b.id}`;
      if (have.has(key)) continue;
      have.add(key);
      out.push({ from: a.id, to: b.id, type: "frees" });
    }
  }
  return out;
}

const round = (x: number): number => Math.round(x * 100) / 100;

/** Build a Plan. Throws ScheduleError on malformed recipes. */
export function schedule(input: ScheduleInput): Plan {
  const nodes = buildGraph(input.recipes, input.durations ?? {});
  const fixed = input.fixed ?? [];
  const fixedIds = new Set(fixed.map((f) => f.task.id));
  for (const id of fixedIds) if (!nodes.has(id)) throw new ScheduleError(`fixed task ${id} is not in the recipes`);
  const serve = Date.parse(input.serveAt);
  if (Number.isNaN(serve)) throw new ScheduleError(`bad serveAt ${input.serveAt}`);
  const serveMin = serve / MIN;
  const notBefore = input.now ? Date.parse(input.now) / MIN : Number.NEGATIVE_INFINITY;

  let res = runPass(nodes, input.kitchen, input.cooks, fixed, "back", serveMin, notBefore);
  let serveOut = serveMin;
  if (!res.ok) {
    // too late to make the requested time: find the earliest feasible dinner, then pull dishes late again
    const fwd = runPass(nodes, input.kitchen, input.cooks, fixed, "fwd", serveMin, notBefore);
    const makespan = Math.max(...[...fwd.placed.entries()].filter(([id]) => !fixedIds.has(id)).map(([, p]) => p.e), notBefore);
    const retry = runPass(nodes, input.kitchen, input.cooks, fixed, "back", Math.ceil(makespan), notBefore);
    if (retry.ok) {
      res = retry;
      serveOut = Math.ceil(makespan);
    } else {
      res = fwd;
      serveOut = Math.ceil(makespan);
    }
  }

  const origin = input.startAt ? Date.parse(input.startAt) / MIN : Math.floor(Math.min(...[...res.placed.values()].map((p) => p.s), serveOut));
  const w = buildWorld(input.kitchen, input.cooks);
  const used = new Set([...res.placed.values()].flatMap((p) => [p.lane, p.who ?? p.lane]));
  const lanes: Lane[] = [...w.lanes, ...w.toolLanes.filter((l) => used.has(l.id))];
  if (used.has(WAIT_LANE)) lanes.push({ id: WAIT_LANE, label: "Waiting", kind: "tool", sub: [] });

  const tasks: PlanTask[] = [];
  for (const n of [...nodes.values()].sort((a, b) => a.recipeIdx - b.recipeIdx || a.stepIdx - b.stepIdx)) {
    const p = res.placed.get(n.taskId);
    if (!p) continue;
    const t: PlanTask = {
      id: n.taskId,
      recipeId: n.recipe.id,
      stepId: n.step.id,
      label: n.step.title,
      lane: p.lane,
      start: round(p.s - origin),
      dur: round(p.e - p.s),
      passive: n.step.passive,
    };
    if (p.sub !== undefined) t.sub = p.sub;
    if (p.who !== undefined) t.who = p.who;
    if (n.step.heat !== undefined) t.heat = n.step.heat;
    if (n.step.tempF !== undefined) t.tempF = n.step.tempF;
    tasks.push(t);
  }
  tasks.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  const after = [...nodes.values()].flatMap((n) => n.preds.map((p) => ({ from: p, to: n.taskId, type: "after" as const })));
  const deps = [...after, ...deriveFrees(tasks, after)];

  return {
    id: input.id,
    title: input.title,
    recipeIds: input.recipes.map((r) => r.id),
    profileIds: [...input.profileIds],
    startAt: new Date(origin * MIN).toISOString(),
    serveAt: new Date(serveOut * MIN).toISOString(),
    lanes,
    tasks,
    deps,
  };
}

// ---------- replanning ----------
export interface ReplanPatch {
  /** new dinner time (ISO) */
  serveAt?: string;
  /** push dinner later (or earlier, negative) by N minutes */
  delayMin?: number;
  /** replace the dish list */
  recipeIds?: string[];
  /** "the turkey needs 20 more minutes": remaining minutes for an active task, or a new duration for a pending one */
  extend?: { taskId: string; minutes: number }[];
  /** active tasks that start from now (the cook is picking up from here), not from when they were scheduled */
  restart?: string[];
}

export interface ReplanInput {
  plan: Plan;
  recipes: readonly Recipe[];
  kitchen: Kitchen;
  cooks: readonly Profile[];
  /** task states from the cook session */
  steps: Readonly<Record<string, "pending" | "active" | "paused" | "done" | "skipped" | "blocked">>;
  now: string;
  patch: ReplanPatch;
}

/**
 * Re-run the scheduler mid-cook. Done/skipped tasks keep their times; active/paused tasks stay where they are
 * (stretched to now + remaining); everything else is rescheduled no earlier than `now`.
 */
export function replan(input: ReplanInput): Plan {
  const { plan, patch } = input;
  const origin = Date.parse(plan.startAt) / MIN;
  const nowMin = Date.parse(input.now) / MIN;
  const ext = new Map((patch.extend ?? []).map((e) => [e.taskId, e.minutes]));
  const wanted = new Set(patch.recipeIds ?? plan.recipeIds);
  const recipes = input.recipes.filter((r) => wanted.has(r.id));
  const fixed: FixedTask[] = [];
  const durations: Record<string, number> = {};
  for (const t of plan.tasks) {
    if (!wanted.has(t.recipeId)) continue;
    const st = input.steps[t.id] ?? "pending";
    const s = origin + t.start;
    if (st === "done" || st === "skipped") {
      fixed.push({ task: t, startAbs: s, endAbs: Math.min(s + t.dur, Math.max(s, nowMin)) });
    } else if (st === "active" || st === "paused") {
      const remaining = ext.get(t.id) ?? Math.max(0, s + t.dur - nowMin);
      const startAbs = patch.restart?.includes(t.id) ? nowMin : Math.min(s, nowMin);
      const endAbs = nowMin + remaining;
      fixed.push({ task: { ...t, dur: endAbs - startAbs }, startAbs, endAbs });
    } else {
      const m = ext.get(t.id);
      if (m !== undefined) durations[t.id] = m;
    }
  }
  const serveAt = patch.serveAt ?? new Date((Date.parse(plan.serveAt) / MIN + (patch.delayMin ?? 0)) * MIN).toISOString();
  const out = schedule({
    id: plan.id,
    title: plan.title,
    recipes,
    kitchen: input.kitchen,
    cooks: input.cooks,
    profileIds: plan.profileIds,
    serveAt,
    now: input.now,
    fixed,
    durations,
  });
  // keep the original origin when it is earlier, so done tasks keep their place on the timeline
  const newOrigin = Date.parse(out.startAt) / MIN;
  if (newOrigin <= origin) return out;
  const shift = newOrigin - origin;
  return { ...out, startAt: plan.startAt, tasks: out.tasks.map((t) => ({ ...t, start: round(t.start + shift) })) };
}

export type { KitchenTool };
