// The codemode host API: every function the sandboxed agent code can call.
// Nonna's tools are the kitchen on screen: look at it, talk (say / ask above the mic), open a page, and change what's
// on the table, in the book, in the fridge, about the cook and the appliances. Each handler validates its arguments
// with Zod and writes as author "agent" with the run id, so every run can be undone.
import { CookEvent, Id, Kitchen, KitchenTool, PantryEvent, type Plan, Profile, Recipe, ScenePart, type DocKind, DocKind as DocKindSchema } from "@nonna/shared";
import { z } from "zod";
import { bus } from "../bus";
import { examplePart, findParts } from "./art";
import { sketcher } from "./sketcher";
import { activeCook, changeTable, kitchenDoc, patchDoc, patchSettings, putDoc, settings, startOver, tablePlan } from "../ops";
import { type Actor, KITCHEN_ID, NotFoundError, ValidationFailure, agentActor, cook, docs, newId, pantry, photoStore, runs } from "../repo";

export interface RunContext {
  runId: string;
  page?: string | null | undefined;
  photoId?: string | undefined;
  /** this turn already put a line in the bar */
  said?: boolean;
  /** only these functions (the background sketcher); everything else is refused */
  allow?: ReadonlySet<string>;
  /** images the agent asked to see (photo.view) during the current codemode call; returned as MCP image blocks */
  images?: { mime: string; data: string }[];
}

type Handler = (ctx: RunContext, actor: Actor, args: unknown[]) => unknown;

/** define a handler with a Zod tuple for its positional args */
function fn<T extends z.ZodTuple>(args: T, impl: (ctx: RunContext, actor: Actor, a: z.infer<T>) => unknown): Handler {
  return (ctx, actor, raw) => {
    // trailing undefined args are dropped by JSON; pad to the tuple length so optional args parse
    const padded = [...raw];
    while (padded.length < args.def.items.length) padded.push(undefined);
    const r = args.safeParse(padded);
    if (!r.success) throw new ValidationFailure(z.prettifyError(r.error));
    return impl(ctx, actor, r.data);
  };
}

const vinfo = (v: { kind: string; id: string; v: number }): { kind: string; id: string; v: number } => ({ kind: v.kind, id: v.id, v: v.v });
const Opt = <T extends z.ZodType>(s: T) => s.optional();
const PAGE = /^(table|book|fridge|stove|oven|cook|kitchen|recipe:[\w-]+|tool:[\w-]+)$/;

function recipeCard(r: Recipe): Record<string, unknown> {
  return { id: r.id, title: r.title, blurb: r.blurb, favorite: !!r.favorite, servings: r.servings, totalMin: r.totalMin, handsMin: r.handsMin, tags: r.tags, allergens: r.allergens };
}

function requirePlan(): Plan {
  const p = tablePlan();
  if (!p || cook.state(p.id).finished) throw new NotFoundError("the table is empty: add a dish first");
  return p;
}

/** the table as the cook sees it: dishes, ready time, what's on now/next, timers */
function tableView(): Record<string, unknown> | null {
  const plan = tablePlan();
  if (!plan) return null;
  const state = cook.state(plan.id);
  if (state.finished) return null;
  const now = Date.now();
  const startMs = Date.parse(plan.startAt);
  const tasks = plan.tasks.map((t) => ({
      id: t.id,
      label: t.label,
      recipeId: t.recipeId,
      where: t.lane.startsWith("tool:") ? `${t.lane.slice(5)}${t.sub ? `/${t.sub}` : ""}` : "hands",
      startsAt: new Date(startMs + t.start * 60_000).toISOString(),
      endsAt: new Date(startMs + (t.start + t.dur) * 60_000).toISOString(),
      passive: t.passive,
      state: state.steps[t.id] ?? "pending",
    }));
  const recipes = plan.recipeIds.map((id) => docs.get("recipe", id)?.body).filter((r): r is Recipe => !!r);
  return {
    dishes: recipes.map((r) => {
      const mine = tasks.filter((t) => t.recipeId === r.id);
      return { id: r.id, title: r.title, done: mine.filter((t) => t.state === "done" || t.state === "skipped").length, steps: mine.length };
    }),
    readyAt: plan.serveAt,
    minutesToReady: Math.round((Date.parse(plan.serveAt) - now) / 60_000),
    active: tasks.filter((t) => t.state === "active" || t.state === "paused"),
    next: tasks.filter((t) => t.state === "pending").sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 5),
    timers: state.timers,
  };
}

function look(ctx: RunContext): Record<string, unknown> {
  const s = settings();
  const fridge = pantry.current(new Date()).filter((p) => p.qty > 0);
  return {
    page: ctx.page ?? null,
    onboarded: s.onboarded,
    cook: activeCook(),
    appliances: kitchenDoc().tools.map((t) => ({ id: t.id, kind: t.kind, label: t.label, slots: t.slots.map((x) => x.id) })),
    table: tableView(),
    fridge: fridge.map((p) => `${p.item} ${Math.round(p.qty * 100) / 100} ${p.unit}`),
    book: docs.list("recipe").map((d) => `${d.body.title} [${d.id}]${d.body.favorite ? " ★" : ""}`),
  };
}

const TableAdd = z.union([Id, z.array(Id).min(1)]);
const ids = (x: string | string[]): string[] => (Array.isArray(x) ? x : [x]);
const iso = (s: string): string => {
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) throw new ValidationFailure(`bad time "${s}"`);
  return d.toISOString();
};
const planSummary = (p: Plan | null): unknown => (p ? { readyAt: p.serveAt, dishes: p.recipeIds, steps: p.tasks.length } : { table: "empty" });

export const handlers: Record<string, Handler> = {
  // ---------- look ----------
  "kitchen.look": fn(z.tuple([]), (ctx) => look(ctx)),
  "kitchen.setUpDone": fn(z.tuple([]), (_c, actor) => {
    if (!docs.list("profile").length) throw new ValidationFailure("add the cook first: cook.add({ name })");
    patchSettings({ onboarded: true }, actor);
    return "the whole kitchen is on screen now";
  }),
  "kitchen.startOver": fn(z.tuple([]), (_c, actor) => startOver(actor)),
  // ---------- ui ----------
  "ui.say": fn(z.tuple([z.string().min(1).max(600), Opt(z.string().max(80))]), (ctx, _a, [line, focus]) => {
    // a glance, not a paragraph: the screen and questions do the talking
    if (line.trim().split(/\s+/).length > 12) throw new ValidationFailure("too long for the bar: say it in 8 words or fewer, or show it on screen instead");
    if (ctx.said) throw new ValidationFailure("one line per turn: you already said something; show the rest on screen or ask");
    ctx.said = true;
    bus.emit({ type: "say", runId: ctx.runId, text: line.trim(), ...(focus ? { focus } : {}) });
    return "spoken";
  }),
  "ui.ask": fn(z.tuple([z.string().min(1).max(300), z.array(z.string().min(1).max(60)).max(4).default([])]), (ctx, _a, [question, options]) => {
    bus.emit({ type: "ask", runId: ctx.runId, question: question.trim(), options });
    return "asked: the answer arrives as the cook's next message";
  }),
  "ui.open": fn(z.tuple([z.string().nullable(), Opt(z.object({ step: z.string().optional() }))]), (ctx, _a, [page, o]) => {
    if (page !== null && !PAGE.test(page)) throw new ValidationFailure(`unknown page "${page}": use table, book, recipe:<id>, fridge, stove, oven, cook, tool:<id> or null`);
    const p = page === "kitchen" ? null : page;
    if (p?.startsWith("recipe:")) docs.require("recipe", p.slice(7));
    ctx.page = p;
    bus.emit({ type: "open", page: p, ...(o?.step ? { step: o.step } : {}) });
    return true;
  }),
  // ---------- the kitchen table ----------
  "table.get": fn(z.tuple([]), () => tableView()),
  "table.plan": fn(z.tuple([]), () => requirePlan()),
  "table.add": fn(z.tuple([TableAdd, Opt(z.string())]), (_c, actor, [r, readyAt]) => planSummary(changeTable({ add: ids(r), ...(readyAt ? { readyAt: iso(readyAt) } : {}) }, actor))),
  "table.remove": fn(z.tuple([TableAdd]), (_c, actor, [r]) => planSummary(changeTable({ remove: ids(r) }, actor))),
  "table.readyAt": fn(z.tuple([z.string()]), (_c, actor, [t]) => planSummary(changeTable({ readyAt: iso(t) }, actor))),
  "table.delay": fn(z.tuple([z.number().min(-240).max(600)]), (_c, actor, [m]) => planSummary(changeTable({ delayMin: m }, actor))),
  "table.extend": fn(z.tuple([Id, z.number().min(0).max(600)]), (_c, actor, [taskId, minutes]) => planSummary(changeTable({ extend: [{ taskId, minutes }] }, actor))),
  "table.clear": fn(z.tuple([]), (_c, actor) => {
    changeTable({ clear: true }, actor);
    return { table: "cleared" };
  }),
  "table.step": fn(z.tuple([Id, Opt(z.enum(["pending", "active", "paused", "done", "skipped", "blocked"]))]), (_c, actor, [taskId, state]) => {
    const plan = requirePlan();
    const task = plan.tasks.find((x) => x.id === taskId);
    if (!task) throw new NotFoundError(`no step "${taskId}" on the table`);
    // a step can sit on two lanes (the cook's hands and the appliance): mark every copy
    let s;
    for (const t of plan.tasks.filter((x) => x.recipeId === task.recipeId && x.stepId === task.stepId)) s = cook.append(plan.id, CookEvent.parse({ type: "step", taskId: t.id, state: state ?? "done" }), actor);
    return { taskId, state: s?.steps[taskId] };
  }),
  "table.resume": fn(z.tuple([Id, Opt(z.number().min(0).max(600))]), (_c, actor, [taskId, minutesLeft]) => {
    // "carry on from here": the cook is on this step now. What it waits on is done, other hands-on work in progress
    // goes back to waiting, this step starts now, and everything after is planned again from here.
    const plan = requirePlan();
    const task = plan.tasks.find((x) => x.id === taskId);
    if (!task) throw new NotFoundError(`no step "${taskId}" on the table`);
    const state = cook.state(plan.id).steps;
    const twins = (t: { recipeId: string; stepId: string }) => plan.tasks.filter((x) => x.recipeId === t.recipeId && x.stepId === t.stepId);
    const recipe = docs.require("recipe", task.recipeId).body;
    const before = new Set<string>();
    const walk = (stepId: string): void => {
      for (const a of recipe.steps.find((s) => s.id === stepId)?.after ?? []) if (!before.has(a)) { before.add(a); walk(a); }
    };
    walk(task.stepId);
    const mark = (id: string, st: "pending" | "active" | "done"): void => { cook.append(plan.id, { type: "step", taskId: id, state: st }, actor); };
    for (const t of plan.tasks) {
      const st = state[t.id] ?? "pending";
      if (t.recipeId === task.recipeId && before.has(t.stepId)) { if (st !== "done" && st !== "skipped") mark(t.id, "done"); }
      else if ((st === "active" || st === "paused") && !t.passive && !(t.recipeId === task.recipeId && t.stepId === task.stepId)) mark(t.id, "pending");
    }
    const ids = twins(task).map((t) => t.id);
    for (const id of ids) mark(id, "active");
    return planSummary(changeTable({ extend: ids.map((id) => ({ taskId: id, minutes: minutesLeft ?? task.dur })), restart: ids }, actor));
  }),
  "table.timer": fn(z.tuple([Id, z.number().min(0).max(86_400), Opt(z.string())]), (_c, actor, [taskId, sec, label]) => {
    const plan = requirePlan();
    if (sec === 0) {
      cook.append(plan.id, { type: "timer_cancel", taskId }, actor);
      return { cancelled: taskId };
    }
    const endsAt = new Date(Date.now() + sec * 1000).toISOString();
    const t = plan.tasks.find((x) => x.id === taskId);
    cook.append(plan.id, { type: "timer", taskId, endsAt, label: label ?? t?.label ?? "Timer" }, actor);
    return { taskId, endsAt };
  }),
  "table.note": fn(z.tuple([z.string().min(1).max(1000)]), (ctx, actor, [text]) => {
    cook.append(requirePlan().id, { type: "note", text, ...(ctx.photoId ? { photoId: ctx.photoId } : {}) }, actor);
    return true;
  }),
  // ---------- the recipe book ----------
  "book.search": fn(z.tuple([Opt(z.string())]), (_c, _a, [q]) => {
    const terms = (q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    return docs
      .list("recipe")
      .map((d) => d.body)
      .filter((r) => {
        const hay = [r.title, r.blurb ?? "", ...r.tags, ...r.ingredients.map((i) => i.item)].join(" ").toLowerCase();
        return terms.every((t) => hay.includes(t));
      })
      .map(recipeCard);
  }),
  "book.get": fn(z.tuple([Id]), (_c, _a, [id]) => docs.require("recipe", id).body),
  "book.put": fn(z.tuple([Recipe]), (ctx, actor, [r]) => {
    const v = vinfo(putDoc("recipe", r.id, r, actor));
    sketcher.consider(r, ctx.runId || null); // no picture yet? the sketcher draws one in the background
    return v;
  }),
  "book.favorite": fn(z.tuple([Id, Opt(z.boolean())]), (_c, actor, [id, on]) => {
    const r = docs.require("recipe", id).body;
    return vinfo(putDoc("recipe", id, { ...r, favorite: on ?? true }, actor));
  }),
  // a soft remove: the book keeps every version, and book.restore brings it back
  "book.remove": fn(z.tuple([Id]), (_c, actor, [id]) => {
    const r = docs.require("recipe", id).body;
    if (tablePlan()?.recipeIds.includes(id)) throw new ValidationFailure(`${r.title} is on the table; take it off first`);
    return vinfo(docs.remove("recipe", id, actor, "removed from the book"));
  }),
  "book.restore": fn(z.tuple([Id]), (_c, actor, [id]) => {
    if (docs.get("recipe", id)) return { restored: false, note: "it's already in the book" };
    const live = docs.versions("recipe", id).filter((v) => !v.deleted).sort((a, b) => b.v - a.v)[0];
    if (!live) throw new NotFoundError(`no recipe "${id}" to bring back`);
    return vinfo(docs.restore("recipe", id, live.v, actor, "back in the book"));
  }),
  // ---------- the fridge (and cupboard) ----------
  "fridge.list": fn(z.tuple([]), () => pantry.current(new Date())),
  "fridge.log": fn(z.tuple([z.array(PantryEvent).min(1).max(200)]), (_c, actor, [events]) => ({ logged: pantry.log(events, actor) })),
  // ---------- the cook ----------
  "cook.get": fn(z.tuple([]), () => activeCook()),
  "cook.list": fn(z.tuple([]), () => docs.list("profile").map((d) => d.body)),
  "cook.update": fn(z.tuple([Profile.omit({ id: true }).partial()]), (_c, actor, [p]) => vinfo(patchDoc("profile", activeCook().id, p, actor))),
  "cook.add": fn(z.tuple([Profile.omit({ id: true }).partial().extend({ name: z.string().min(1) })]), (_c, actor, [p]) => {
    const id = newId("cook");
    putDoc("profile", id, Profile.parse({ ...p, id }), actor);
    patchSettings({ cookId: id }, actor);
    return { id };
  }),
  "cook.switch": fn(z.tuple([Id]), (_c, actor, [id]) => {
    docs.require("profile", id);
    patchSettings({ cookId: id }, actor);
    return activeCook();
  }),
  // ---------- appliances ----------
  "appliances.get": fn(z.tuple([]), () => kitchenDoc()),
  "appliances.set": fn(z.tuple([z.array(KitchenTool)]), (_c, actor, [tools]) => vinfo(putDoc("kitchen", KITCHEN_ID, Kitchen.parse({ ...kitchenDoc(), tools }), actor))),
  // ---------- history ----------
  "history.versions": fn(z.tuple([DocKindSchema, Id]), (_c, _a, [kind, id]) => docs.versions(kind as DocKind, id).slice(0, 30)),
  "history.restore": fn(z.tuple([DocKindSchema, Id, z.number().int().min(1)]), (_c, actor, [kind, id, v]) => vinfo(docs.restore(kind as DocKind, id, v, actor))),
  // ---------- scene parts ----------
  "scene.parts": fn(z.tuple([Opt(z.string()), Opt(z.enum(["item", "plated", "vessel", "utensil"]))]), (_c, _a, [q, role]) => findParts(q, role)),
  "scene.example": fn(z.tuple([Id, Opt(z.enum(["item", "plated"]))]), (_c, _a, [id, role]) => examplePart(id, role)),
  "scene.addPart": fn(z.tuple([ScenePart]), (_c, actor, [p]) => {
    const v = putDoc("scene_part", p.id, p, actor);
    return { ...vinfo(v), note: v.note };
  }),
  // ---------- photo ----------
  "photo.view": fn(z.tuple([Opt(z.string())]), (ctx, _a, [id]) => {
    const f = id ? photoStore.get(id) : ctx.photoId ? photoStore.get(ctx.photoId) : photoStore.latest();
    if (!f) throw new NotFoundError(id ? `no photo ${id}` : "no photos yet");
    if (f.file.size > 3_700_000) return `photo ${f.id} is too large to view`;
    (ctx.images ??= []).push({ mime: f.mime, data: f.readSync().toString("base64") });
    return { id: f.id, createdAt: f.createdAt, note: "the image is attached to this tool result; look at it" };
  }),
  // ---------- runs ----------
  "runs.recent": fn(z.tuple([Opt(z.number().int().min(1).max(30))]), (_c, _a, [n]) => runs.recent(n ?? 10)),
  "runs.undo": fn(z.tuple([z.string()]), (ctx, actor, [runId]) => {
    if (runId === ctx.runId) throw new ValidationFailure("can't undo the run in progress");
    return runs.undo(runId, actor);
  }),
};

/** the cook's taps go through the very same functions as Nonna's code (minus talking and looking at photos) */
const NOT_FOR_TAPS = new Set(["ui.say", "ui.ask", "ui.open", "photo.view"]);
export function callAsUser(name: string, args: unknown[], actor: Actor): unknown {
  const h = handlers[name];
  if (!h || NOT_FOR_TAPS.has(name)) throw new NotFoundError(`unknown action ${name}`);
  return h({ runId: "" }, actor, args);
}

export function callHost(ctx: RunContext, name: string, args: unknown[]): unknown {
  const h = handlers[name];
  if (!h) throw new Error(`unknown function ${name}`);
  if (ctx.allow && !ctx.allow.has(name)) throw new Error(`${name} isn't available here; use ${[...ctx.allow].join(", ")}`);
  return h(ctx, agentActor(ctx.runId), args);
}
