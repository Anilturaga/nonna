// Application operations shared by REST handlers and the codemode API.
// The only write paths: they validate, attribute (author/run), and emit SSE via the repo.
//
// The kitchen table is one plan (settings.planId). Dishes join and leave it at any time; every change reschedules
// what isn't done yet around the active cook and the appliances. Clearing the table starts a fresh plan next time.
import { type DocKind, type DocBody, Kitchen, type Plan, type Profile, type Recipe, ScenePart, Settings, type TableChange, type VersionInfo } from "@nonna/shared";
import { type Actor, KITCHEN_ID, SETTINGS_ID, ValidationFailure, cook, docs, newId, pantry } from "./repo";
import { replan, schedule } from "./scheduler";
import { sanitizeSvg } from "./ui/svg";

/** put with kind-specific checks: scene parts get their SVG sanitised */
export function putDoc(kind: DocKind, id: string, raw: unknown, actor: Actor, note: string | null = null): VersionInfo {
  if (kind === "scene_part") {
    const p = ScenePart.parse(raw);
    const { svg, dropped } = sanitizeSvg(p.svg);
    if (!svg.trim()) throw new ValidationFailure("scene part SVG is empty after sanitising");
    return docs.put("scene_part", id, { ...p, svg }, actor, dropped.length ? `sanitised: dropped ${dropped.join(", ")}` : note);
  }
  return docs.put(kind, id, raw, actor, note);
}

export const kitchenDoc = (): Kitchen => docs.get("kitchen", KITCHEN_ID)?.body ?? { tools: [], utensils: [] };
export const settings = (): Settings => docs.get("settings", SETTINGS_ID)?.body ?? { onboarded: false };
export function patchSettings(p: Partial<Settings>, actor: Actor): Settings {
  const next = Settings.parse({ ...settings(), ...p });
  docs.put("settings", SETTINGS_ID, next, actor);
  return next;
}

/** the one cook at the stove */
export function activeCook(): Profile {
  const id = settings().cookId;
  const p = id ? docs.get("profile", id)?.body : undefined;
  return p ?? docs.list("profile")[0]?.body ?? { id: "me", name: "You", color: "#c8734a", skill: "comfortable", prefs: "", notes: "" };
}

/** the plan on the table, if any */
export function tablePlan(): Plan | null {
  const id = settings().planId;
  return id ? (docs.get("plan", id)?.body ?? null) : null;
}

const MIN = 60_000;

/** steps that need an appliance this kitchen doesn't have borrow the nearest one (air fryer -> oven, ...) */
const STAND_IN: Record<string, string[]> = {
  air_fryer: ["oven", "burner"], oven: ["air_fryer", "burner"], grill: ["oven", "burner"], microwave: ["burner"],
  slow_cooker: ["oven", "burner"], pressure_cooker: ["burner"], burner: ["oven"], board: ["counter"], counter: ["board"],
};
export function fitToKitchen(recipes: Recipe[], k: Kitchen): Recipe[] {
  const have = new Set(k.tools.map((t) => t.kind));
  return recipes.map((r) => ({
    ...r,
    steps: r.steps.map((st) => {
      if (!st.tool || have.has(st.tool)) return st;
      const alt = (STAND_IN[st.tool] ?? []).find((x) => have.has(x as typeof st.tool & string));
      const { tool: _drop, ...rest } = st;
      return alt ? { ...st, tool: alt as typeof st.tool } : rest;
    }),
  }));
}

/** add/remove dishes, move the ready time, stretch a step. Reschedules everything not yet done. */
export function changeTable(change: TableChange, actor: Actor, now: Date = new Date()): Plan | null {
  if (change.clear) {
    const cur = tablePlan();
    if (cur) cook.append(cur.id, { type: "finish" }, actor);
    patchSettings({ planId: undefined }, actor);
    return null;
  }
  const cur = tablePlan();
  const ids = new Set(cur?.recipeIds ?? []);
  for (const id of change.add ?? []) {
    docs.require("recipe", id);
    ids.add(id);
  }
  for (const id of change.remove ?? []) ids.delete(id);
  const recipeIds = [...ids];
  const recipes = fitToKitchen(recipeIds.map((id) => docs.require("recipe", id).body), kitchenDoc());
  const readyAt = change.readyAt ? new Date(change.readyAt) : null;
  if (readyAt && Number.isNaN(readyAt.getTime())) throw new ValidationFailure(`bad readyAt "${change.readyAt}"`);
  const who = [activeCook()];

  const fresh = !cur || cook.state(cur.id).finished;
  if (fresh && !recipeIds.length) return null;
  if (fresh) {
    // a fresh table: as soon as possible unless a time was asked for
    const plan = schedule({
      id: newId("table"),
      title: "On the table",
      recipes,
      kitchen: kitchenDoc(),
      cooks: who,
      profileIds: [],
      serveAt: (readyAt ?? now).toISOString(),
      now: now.toISOString(),
    });
    putDoc("plan", plan.id, plan, actor, "table");
    patchSettings({ planId: plan.id }, actor);
    cook.append(plan.id, { type: "start", planId: plan.id }, actor);
    return plan;
  }

  const added = (change.add ?? []).filter((id) => !cur.recipeIds.includes(id));
  // a new dish on a busy table: keep the ready time if it can make it, else the scheduler pushes it to the earliest
  const serveAt = readyAt
    ? readyAt.toISOString()
    : change.delayMin !== undefined
      ? new Date(Date.parse(cur.serveAt) + change.delayMin * MIN).toISOString()
      : added.length && Date.parse(cur.serveAt) < now.getTime()
        ? now.toISOString()
        : cur.serveAt;
  const next = replan({
    plan: cur,
    recipes,
    kitchen: kitchenDoc(),
    cooks: who,
    steps: cook.state(cur.id).steps,
    now: now.toISOString(),
    patch: { recipeIds, serveAt, ...(change.extend ? { extend: change.extend } : {}), ...(change.restart ? { restart: change.restart } : {}) },
  });
  putDoc("plan", cur.id, next, actor, added.length ? `added ${added.join(", ")}` : "replanned");
  return next;
}

/** shallow-merge patch for docs whose body is an object */
export function patchDoc<K extends "profile" | "kitchen" | "settings">(kind: K, id: string, patch: Record<string, unknown>, actor: Actor): VersionInfo {
  const cur = docs.get(kind, id);
  const base: Record<string, unknown> = cur ? { ...(cur.body as DocBody<K> & Record<string, unknown>) } : {};
  return putDoc(kind, id, { ...base, ...patch, ...(kind === "profile" ? { id } : {}) }, actor);
}

/**
 * Start over: a new cook, an empty fridge and table, and onboarding again; the recipe book stays. Nothing is
 * destroyed: cooks get tombstone versions (restorable from history), the fridge is counted down to zero with logged
 * events, the table is cleared.
 */
export function startOver(actor: Actor): { fridge: number } {
  changeTable({ clear: true }, actor);
  for (const p of docs.list("profile")) docs.remove("profile", p.id, actor, "start over");
  const stock = pantry.current(new Date()).filter((p) => p.qty !== 0);
  if (stock.length) pantry.log(stock.map((p) => ({ item: p.item, qty: -p.qty, unit: p.unit, source: "manual" as const, confidence: 1, note: "start over" })), actor);
  // favourites belong to the cook: un-star them (a new version each, so it's undoable)
  for (const r of docs.list("recipe")) if (r.body.favorite) docs.put("recipe", r.id, { ...r.body, favorite: false }, actor, "start over");
  docs.put("settings", SETTINGS_ID, { onboarded: false }, actor, "start over");
  return { fridge: stock.length };
}
