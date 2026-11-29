// Pure derivations from contract data: what's missing, lane live-state, clock formatting.
import type { CookState, Lane, PantryItem, Plan, PlanTask, Recipe, RecipeStep } from "@nonna/shared";

const MIN = 60_000;
const norm = (s: string): string => s.toLowerCase().replace(/[^a-z ]/g, "").replace(/(es|s)$/, "").trim();

export function inPantry(item: string, pantry: PantryItem[]): boolean {
  const n = norm(item);
  return pantry.some((p) => p.qty > 0 && (norm(p.item) === n || norm(p.item).includes(n) || n.includes(norm(p.item))));
}

/** Everyday things nobody lists as "missing". */
const STAPLES = new Set(["salt", "pepper", "oil", "water", "drippings", "sugar"].map(norm));
export function missing(r: Recipe, pantry: PantryItem[]): string[] {
  return r.ingredients.map((i) => i.item).filter((i) => !STAPLES.has(norm(i)) && !inPantry(i, pantry));
}

export const usesLeftovers = (r: Recipe, pantry: PantryItem[]): boolean =>
  r.ingredients.some((i) => pantry.some((p) => p.leftover && norm(p.item) === norm(i.item)));

export function clock(d: Date | number): string {
  const t = new Date(d);
  const h = t.getHours() % 12 || 12;
  return `${h}:${String(t.getMinutes()).padStart(2, "0")}`;
}
export function minutes(m: number): string {
  const mm = Math.max(0, Math.round(m));
  if (mm < 60) return `${mm}m`;
  const h = Math.floor(mm / 60), r = mm % 60;
  return r ? `${h}h ${String(r).padStart(2, "0")}` : `${h}h`;
}
export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---------- plan time ----------
export const planMin = (plan: Plan, now: number): number => (now - new Date(plan.startAt).getTime()) / MIN;
export const atMin = (plan: Plan, m: number): number => new Date(plan.startAt).getTime() + m * MIN;
export const taskEnd = (t: PlanTask): number => t.start + t.dur;

export type TaskStatus = "pending" | "ready" | "active" | "paused" | "done" | "blocked";

/** Server CookState wins; without one, time decides. "ready" = pending with every `after` dep done. */
export function statusOf(plan: Plan, cook: CookState | undefined, nowMin: number): Record<string, TaskStatus> {
  const out: Record<string, TaskStatus> = {};
  for (const t of plan.tasks) {
    const s = cook?.steps[t.id];
    out[t.id] = s === "skipped" ? "done" : s ?? (taskEnd(t) <= nowMin ? "done" : t.start <= nowMin ? "active" : "pending");
  }
  for (const t of plan.tasks) {
    if (out[t.id] !== "pending") continue;
    const deps = plan.deps.filter((d) => d.to === t.id && d.type === "after");
    if (deps.length && deps.every((d) => out[d.from] === "done")) out[t.id] = "ready";
  }
  return out;
}

export function stepOf(recipes: Record<string, Recipe>, t: PlanTask): { recipe: Recipe | undefined; step: RecipeStep | undefined } {
  const recipe = recipes[t.recipeId];
  return { recipe, step: recipe?.steps.find((s) => s.id === t.stepId) };
}

/** The cook's own task: what their hands are on now, else the next thing they'll do. */
export function currentTask(plan: Plan, status: Record<string, TaskStatus>, _nowMin: number): PlanTask | undefined {
  const me = plan.lanes.find((l) => l.kind === "person");
  const mine = (t: PlanTask): boolean => t.lane === me?.id || t.who === me?.id;
  const live = plan.tasks.filter((t) => status[t.id] === "active" || status[t.id] === "paused");
  return (
    live.find((t) => mine(t) && !t.passive) ??
    live.find((t) => !t.passive) ??
    plan.tasks.filter((t) => mine(t) && status[t.id] !== "done").sort((a, b) => a.start - b.start)[0] ??
    live[0]
  );
}

export function upcoming(plan: Plan, status: Record<string, TaskStatus>, nowMin: number, exclude?: string, n = 2): PlanTask[] {
  const people = new Set(plan.lanes.filter((l) => l.kind === "person").map((l) => l.id));
  return plan.tasks
    .filter((t) => (people.has(t.lane) || (t.who !== undefined && people.has(t.who))) && t.id !== exclude && t.start > nowMin - 0.5 && status[t.id] !== "done" && status[t.id] !== "active")
    .sort((a, b) => a.start - b.start)
    .slice(0, n);
}

const HEAT = ["off", "low", "medium", "high"];
export const heatWord = (h: number | undefined): string | undefined => (h === undefined ? undefined : HEAT[h]);

/** "front right burner · medium" — where the step happens. */
export function whereOf(plan: Plan, task: PlanTask): string {
  const twin = plan.tasks.find((t) => t.id !== task.id && t.recipeId === task.recipeId && t.stepId === task.stepId && plan.lanes.find((l) => l.id === t.lane)?.kind === "tool");
  const at = twin ?? task;
  const lane = plan.lanes.find((l) => l.id === at.lane);
  if (!lane) return "";
  const sub = lane.sub.find((s) => s.id === at.sub)?.label;
  const place = lane.kind === "person" ? "by hand" : sub ? `${lane.label.toLowerCase()}, ${sub}` : lane.label.toLowerCase();
  const heat = heatWord(at.heat ?? task.heat);
  const temp = at.tempF ?? task.tempF;
  return [place, heat && heat !== "off" ? heat : undefined, temp ? `${temp}°` : undefined].filter(Boolean).join(", ");
}

/** The short live line under a lane label: "busy till 6:30", "free for 6m", "off · 375° at 6:36", "2 of 3 on". */
export function laneLive(plan: Plan, lane: Lane, nowMin: number): { text: string; tone: "busy" | "free" | "quiet" } {
  const tasks = plan.tasks.filter((t) => t.lane === lane.id).sort((a, b) => a.start - b.start);
  const cur = tasks.filter((t) => t.start <= nowMin && taskEnd(t) > nowMin);
  const next = tasks.find((t) => t.start > nowMin);
  const at = (m: number): string => clock(atMin(plan, m));
  if (lane.kind === "person") {
    if (cur.length) return { text: `busy till ${at(Math.max(...cur.map(taskEnd)))}`, tone: "busy" };
    if (next) return { text: `free for ${minutes(next.start - nowMin)}`, tone: "free" };
    return { text: "free", tone: "free" };
  }
  const hot = tasks.some((t) => t.tempF);
  if (hot) {
    const temp = cur.find((t) => t.tempF)?.tempF;
    if (temp) return { text: `${temp}° till ${at(Math.max(...cur.map(taskEnd)))}`, tone: "busy" };
    const nt = tasks.find((t) => t.start > nowMin && t.tempF);
    return { text: nt ? `${nt.tempF}° at ${at(nt.start)}` : "", tone: "quiet" };
  }
  if (cur.length && lane.sub.length > 1 && tasks.some((t) => t.heat !== undefined)) return { text: `${cur.length} on`, tone: "busy" };
  if (cur.length) return { text: `${(cur[0]?.label ?? "busy").toLowerCase()}`, tone: "busy" };
  if (next) return { text: `from ${at(next.start)}`, tone: "quiet" };
  return { text: "", tone: "quiet" };
}

/** The same recipe step appears on a person lane and a tool lane; they start, pause and finish together. */
export const twinsOf = (plan: Plan, task: PlanTask): PlanTask[] =>
  plan.tasks.filter((t) => t.recipeId === task.recipeId && t.stepId === task.stepId);
