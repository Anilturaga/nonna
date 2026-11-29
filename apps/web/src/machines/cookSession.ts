// A cook session: one child actor per plan task and one per running timer, all driven by the server's CookState.
//   task:  pending → ready → active ⇄ paused → done | blocked     (the server is the source of truth: SET jumps)
//   timer: running → done, delay computed from `endsAt` (never a local countdown), so sleep/wake can't drift it.
import { assign, emit, enqueueActions, sendParent, setup } from "xstate";
import type { CookState, Plan } from "@nonna/shared";
import { planMin, statusOf, type TaskStatus } from "../data/derive";

// ---------- task ----------
type TaskEv = { type: "SET"; status: TaskStatus };
const to = (s: TaskStatus) => ({ guard: ({ event }: { event: TaskEv }) => event.status === s, target: s });
const SET = { SET: [to("pending"), to("ready"), to("active"), to("paused"), to("done"), to("blocked")] };

export const taskMachine = setup({
  types: { context: {} as { taskId: string }, input: {} as { taskId: string }, events: {} as TaskEv },
  actions: {
    report: sendParent(({ context }, params: { status: TaskStatus }) => ({ type: "TASK" as const, taskId: context.taskId, status: params.status })),
  },
}).createMachine({
  id: "task",
  context: ({ input }) => ({ taskId: input.taskId }),
  initial: "pending",
  states: {
    pending: { entry: { type: "report", params: { status: "pending" } }, on: SET },
    ready: { entry: { type: "report", params: { status: "ready" } }, on: SET },
    active: { entry: { type: "report", params: { status: "active" } }, on: SET },
    paused: { entry: { type: "report", params: { status: "paused" } }, on: SET },
    done: { entry: { type: "report", params: { status: "done" } }, on: SET },
    blocked: { entry: { type: "report", params: { status: "blocked" } }, on: SET },
  },
});

// ---------- timer ----------
interface TimerCtx { taskId: string; endsAt: string; label: string }
export const timerMachine = setup({
  types: { context: {} as TimerCtx, input: {} as TimerCtx, events: {} as { type: "RESET"; endsAt: string } },
  delays: { remaining: ({ context }) => Math.max(0, new Date(context.endsAt).getTime() - Date.now()) },
}).createMachine({
  id: "timer",
  context: ({ input }) => input,
  initial: "running",
  states: {
    running: {
      after: { remaining: "done" },
      on: { RESET: { target: "running", reenter: true, actions: assign({ endsAt: ({ event }) => event.endsAt }) } },
    },
    done: {
      entry: sendParent(({ context }) => ({ type: "TIMER_DONE" as const, taskId: context.taskId, label: context.label })),
      on: { RESET: { target: "running", actions: assign({ endsAt: ({ event }) => event.endsAt }) } },
    },
  },
});

// ---------- session ----------
type CookEv =
  | { type: "SYNC"; plan: Plan; cook: CookState | undefined; now: number }
  | { type: "TASK"; taskId: string; status: TaskStatus }
  | { type: "TIMER_DONE"; taskId: string; label: string };

interface CookCtx {
  planId: string | null;
  /** task ids with a spawned child (`task:<id>`) */
  tasks: string[];
  /** running timers (`timer:<taskId>`) → endsAt */
  timers: Record<string, string>;
  /** latest status reported by each task child */
  status: Record<string, TaskStatus>;
}

export const cookSessionMachine = setup({
  types: { context: {} as CookCtx, events: {} as CookEv, emitted: {} as { type: "timerDone"; taskId: string; label: string } },
  actors: { task: taskMachine, timer: timerMachine },
  actions: {
    sync: enqueueActions(({ context, event, enqueue }) => {
      if (event.type !== "SYNC") return;
      const { plan, cook, now } = event;
      const fresh = context.planId !== plan.id;
      if (fresh) {
        for (const id of context.tasks) enqueue.stopChild(`task:${id}`);
        for (const id of Object.keys(context.timers)) enqueue.stopChild(`timer:${id}`);
      }
      const want = statusOf(plan, cook, planMin(plan, now));
      const have = new Set(fresh ? [] : context.tasks);
      for (const t of plan.tasks) {
        if (!have.has(t.id)) enqueue.spawnChild("task", { id: `task:${t.id}`, input: { taskId: t.id } });
        enqueue.sendTo(`task:${t.id}`, { type: "SET", status: want[t.id] ?? "pending" });
      }
      const timers: Record<string, string> = fresh ? {} : { ...context.timers };
      const live = new Map((cook?.timers ?? []).map((t) => [t.taskId, t] as const));
      for (const id of Object.keys(timers)) {
        if (!live.has(id)) {
          enqueue.stopChild(`timer:${id}`);
          delete timers[id];
        }
      }
      for (const t of live.values()) {
        if (timers[t.taskId] === undefined) enqueue.spawnChild("timer", { id: `timer:${t.taskId}`, input: { taskId: t.taskId, endsAt: t.endsAt, label: t.label } });
        else if (timers[t.taskId] !== t.endsAt) enqueue.sendTo(`timer:${t.taskId}`, { type: "RESET", endsAt: t.endsAt });
        timers[t.taskId] = t.endsAt;
      }
      enqueue.assign({ planId: plan.id, tasks: plan.tasks.map((t) => t.id), timers, status: { ...(fresh ? {} : context.status), ...want } });
    }),
  },
}).createMachine({
  id: "cookSession",
  context: { planId: null, tasks: [], timers: {}, status: {} },
  initial: "idle",
  states: {
    idle: { on: { SYNC: { target: "cooking", actions: "sync" } } },
    cooking: {
      on: {
        SYNC: { actions: "sync" },
        TASK: { actions: assign({ status: ({ context, event }) => ({ ...context.status, [event.taskId]: event.status }) }) },
        TIMER_DONE: { actions: emit(({ event }) => ({ type: "timerDone" as const, taskId: event.taskId, label: event.label })) },
      },
    },
  },
});
