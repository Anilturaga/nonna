// What each appliance is doing right now, derived from the table's plan: the same data as the timeline, by appliance.
import type { KitchenTool, Plan, PlanTask, Recipe } from "@nonna/shared";
import { atMin, planMin, taskEnd, type TaskStatus } from "./derive";

export interface SlotLive {
  id: string;
  label: string;
  now?: PlanTask | undefined;
  next?: PlanTask | undefined;
  heat: 0 | 1 | 2 | 3;
  tempF?: number | undefined;
  vessel?: string | undefined;
}
export interface ToolLive { tool: KitchenTool; on: boolean; slots: SlotLive[]; tempF?: number | undefined; now: PlanTask[]; next: PlanTask[] }

const live = (st: TaskStatus | undefined): boolean => st === "active" || st === "paused";

export function toolLive(tool: KitchenTool, plan: Plan | null, status: Record<string, TaskStatus>, recipes: Record<string, Recipe>, now: number): ToolLive {
  const lane = `tool:${tool.id}`;
  const tasks = plan ? plan.tasks.filter((t) => t.lane === lane) : [];
  const nm = plan ? planMin(plan, now) : 0;
  const isNow = (t: PlanTask): boolean => live(status[t.id]) || (status[t.id] !== "done" && t.start <= nm && taskEnd(t) > nm);
  const cur = tasks.filter(isNow);
  const upcoming = tasks.filter((t) => !isNow(t) && status[t.id] !== "done" && t.start > nm).sort((a, b) => a.start - b.start);
  const slotsDef = tool.slots.length ? tool.slots : [{ id: "_", label: tool.label }];
  const slots = slotsDef.map((sl): SlotLive => {
    const mine = (t: PlanTask): boolean => !tool.slots.length || t.sub === sl.id;
    const n = cur.find(mine);
    const step = n ? recipes[n.recipeId]?.steps.find((s) => s.id === n.stepId) : undefined;
    return {
      id: sl.id,
      label: sl.label,
      now: n,
      next: upcoming.find(mine),
      heat: (n ? Math.max(1, Math.min(3, n.heat ?? 2)) : 0) as 0 | 1 | 2 | 3,
      tempF: n?.tempF,
      vessel: step?.scene?.vessel,
    };
  });
  return { tool, on: cur.length > 0, slots, tempF: cur.find((t) => t.tempF)?.tempF, now: cur, next: upcoming };
}

export const startsAt = (plan: Plan, t: PlanTask): number => atMin(plan, t.start);
export const endsAt = (plan: Plan, t: PlanTask): number => atMin(plan, taskEnd(t));
