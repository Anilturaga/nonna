// Cook sessions: append-only cook_events per plan; CookState and recent cooks are derived.
import { CookEvent, type CookState } from "@nonna/shared";
import { bus } from "../bus";
import { db, sqlite } from "../db/client";
import { cookEvents } from "../db/schema";
import { type Actor, nowIso } from "./actor";
import { docs } from "./docs";

interface Row {
  body: string;
  at: string;
}
const qByPlan = sqlite.query<Row, [string]>(`SELECT body, at FROM cook_events WHERE plan_id = ? ORDER BY seq`);
const qLastStarted = sqlite.query<{ plan_id: string }, []>(`SELECT plan_id FROM cook_events WHERE type = 'start' ORDER BY seq DESC LIMIT 1`);

/** pure fold, exported for tests */
export function foldCook(planId: string, taskIds: readonly string[], events: readonly { e: CookEvent; at: string }[]): CookState {
  const state: CookState = { planId, startedAt: "", steps: {}, timers: [], finished: false };
  for (const t of taskIds) state.steps[t] = "pending";
  for (const { e, at } of events) {
    switch (e.type) {
      case "start":
        if (!state.startedAt) state.startedAt = at;
        state.finished = false;
        break;
      case "step":
        state.steps[e.taskId] = e.state;
        if (e.state === "done" || e.state === "skipped") state.timers = state.timers.filter((t) => t.taskId !== e.taskId);
        break;
      case "timer":
        state.timers = [...state.timers.filter((t) => t.taskId !== e.taskId), { taskId: e.taskId, endsAt: e.endsAt, label: e.label }];
        break;
      case "timer_cancel":
        state.timers = state.timers.filter((t) => t.taskId !== e.taskId);
        break;
      case "note":
        break;
      case "finish":
        state.finished = true;
        state.timers = [];
        break;
    }
  }
  return state;
}

export const cook = {
  events(planId: string): { e: CookEvent; at: string }[] {
    return qByPlan.all(planId).map((r) => ({ e: CookEvent.parse(JSON.parse(r.body)), at: r.at }));
  },
  state(planId: string): CookState {
    const plan = docs.get("plan", planId);
    return foldCook(planId, plan?.body.tasks.map((t) => t.id) ?? [], cook.events(planId));
  },
  append(planId: string, raw: unknown, actor: Actor, at: string = nowIso()): CookState {
    const e = CookEvent.parse(raw);
    if (e.type === "start" && e.planId !== planId) throw new Error(`start event planId ${e.planId} != ${planId}`);
    db.insert(cookEvents).values({ planId, type: e.type, body: JSON.stringify(e), at, author: actor.author, runId: actor.runId }).run();
    const state = cook.state(planId);
    bus.emit({ type: "cook", planId, state });
    return state;
  },
  /** the most recently started plan, if any */
  activePlanId(): string | null {
    return qLastStarted.get()?.plan_id ?? null;
  },
};
