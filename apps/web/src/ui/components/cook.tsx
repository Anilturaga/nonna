import type { ReactNode } from "react";
import { Check, Fire, Hand, Pause, Play } from "@phosphor-icons/react";
import type { Plan, PlanTask } from "@nonna/shared";
import { KitchenArt, Scene, ToolIcon } from "../../art";
import { useData, useNow } from "../../data/hooks";
import { atMin, currentTask, minutes, mmss, planMin, statusOf, stepOf, type TaskStatus } from "../../data/derive";
import { useCookStatus, useNonna } from "../../shell/nonna";
import { Quiet, Signals } from "../bits";
import { useView } from "../../stores/view";

/** Task statuses: the cookSession actor's view when it has one for this plan, else derived from time. */
export function useStatus(plan: Plan | undefined, now: number): Record<string, TaskStatus> {
  const fromActor = useCookStatus();
  const cook = useData((s) => s.cook ?? undefined);
  if (!plan) return {};
  const base = statusOf(plan, cook, planMin(plan, now));
  return plan.tasks.every((t) => fromActor[t.id]) ? { ...base, ...fromActor } : base;
}

function useTask(plan: Plan | undefined, taskId: string, now: number): { task: PlanTask | undefined; status: Record<string, TaskStatus> } {
  const status = useStatus(plan, now);
  if (!plan) return { task: undefined, status };
  const task = taskId === "current" ? currentTask(plan, status, planMin(plan, now)) : plan.tasks.find((t) => t.id === taskId);
  return { task, status };
}

/** Where a step happens, drawn: the stove with that burner lit, the oven with its temperature, the air fryer…;
 *  a hand for "by hand". No words. */
function Where({ plan, task }: { plan: Plan; task: PlanTask }) {
  const tools = useData((s) => s.kitchen.tools);
  const open = useView((v) => v.open);
  const twin = plan.tasks.find((t) => t.recipeId === task.recipeId && t.stepId === task.stepId && plan.lanes.find((l) => l.id === t.lane)?.kind === "tool") ?? task;
  const lane = plan.lanes.find((l) => l.id === twin.lane);
  const tool = lane?.toolId ? tools.find((t) => t.id === lane.toolId) : undefined;
  const heat = (twin.heat ?? task.heat ?? 0) as 0 | 1 | 2 | 3;
  const temp = twin.tempF ?? task.tempF;
  let art: ReactNode;
  if (tool?.kind === "burner") art = <KitchenArt kind="stove" state={{ burners: tool.slots.map((sl) => ({ heat: sl.id === twin.sub ? (heat || 2) as 1 | 2 | 3 : 0 })) }} />;
  else if (tool?.kind === "oven") art = <KitchenArt kind="oven" state={{ on: true, ...(temp ? { tempF: temp } : {}) }} />;
  else if (tool && ["air_fryer", "microwave", "slow_cooker", "pressure_cooker", "grill"].includes(tool.kind)) art = <KitchenArt kind={tool.kind as "air_fryer"} state={{ on: true }} />;
  else if (tool) art = <ToolIcon tool={tool.kind} size={44} />;
  else art = <Hand size={40} weight="light" />;
  return (
    <button type="button" className={`where-art k-${tool?.kind ?? "hands"}`} aria-label={tool?.label ?? "by hand"} disabled={!tool} onClick={() => tool && open(`tool:${tool.id}`)}>
      {art}
      {tool?.kind === "oven" && temp ? <b className="where-badge">{temp}°</b> : null}
      {tool?.kind === "burner" && heat ? <b className="where-flames">{Array.from({ length: heat }, (_, i) => <Fire key={i} size={12} weight="fill" />)}</b> : null}
    </button>
  );
}

/** The step card: the step's picture, the dish, what to do and how it should look. On the right, where it happens
 *  and how long: a countdown with pause and done for the live step, the length for one you tapped. */
export function NowCard() {
  const plan = useData((s) => s.plan) ?? undefined;
  const recipes = useData((s) => s.recipes);
  const now = useNow(1000);
  const cook = useData((s) => s.cook);
  const picked = useView((v) => v.chainOf);
  const { step: markStep, resume } = useNonna();
  const { task: curTask, status } = useTask(plan, "current", now);
  if (!plan) return null;
  const peek = picked ? plan.tasks.find((t) => t.id === picked) : undefined;
  const task = peek ?? curTask;
  if (!task) return <section className="now"><Quiet>All done. Go sit down, love.</Quiet></section>;
  const { step, recipe } = stepOf(recipes, task);
  const timer = cook?.timers.find((t) => t.taskId === task.id);
  const endsAt = timer ? new Date(timer.endsAt).getTime() : atMin(plan, task.start + task.dur);
  const remaining = endsAt - now;
  const progress = peek ? 0 : Math.min(1, Math.max(0, 1 - remaining / (task.dur * 60_000)));
  const st = status[task.id];
  const startsIn = task.start - planMin(plan, now);
  const mark = (state: "active" | "paused" | "done" | "skipped"): void => void markStep(task.id, state);
  const late = !peek && st !== "active" && st !== "paused" && atMin(plan, task.start + task.dur) < now - 5 * 60_000;
  return (
    <section className={`now${peek ? " peek" : ""}`} key={task.id}>
      <div className="now-scene" data-focus="scene">{step?.scene && <Scene spec={step.scene} progress={progress} live />}</div>
      <div className="now-body">
        <span className="now-dish">{recipe?.title ?? ""}</span>
        <h1>{step?.title ?? task.label}</h1>
        {step?.task && <p className="task">{step.task}</p>}
        <div data-focus="signals"><Signals signals={step?.signals ?? []} /></div>
      </div>
      <div className="now-side" data-focus="timer">
        <Where plan={plan} task={task} />
        {peek || startsIn > 0.5 ? (
          <div className="timer soon"><span>{minutes(peek ? task.dur : startsIn)}</span></div>
        ) : (
          <div className={`timer${st === "paused" ? " paused" : ""}${remaining < 60_000 ? " near" : ""}`}><span>{remaining >= 0 ? mmss(remaining) : `+${minutes(-remaining / 60_000)}`}</span></div>
        )}
        {(peek || late) && st !== "done" && (
          <div className="now-acts carry">
            <button type="button" className="carry-on" onClick={() => void resume(task.id)}>Carry on from here</button>
            {peek && st !== "active" && st !== "paused" && <button type="button" className="ink-btn" onClick={() => mark("skipped")}>skip</button>}
          </div>
        )}
        {!peek && !late && (
          <div className="now-acts">
            {st === "paused" ? (
              <button type="button" className="round" aria-label="resume" onClick={() => mark("active")}><Play size={22} weight="light" /></button>
            ) : (
              <button type="button" className="round" aria-label="pause" onClick={() => mark("paused")}><Pause size={22} weight="light" /></button>
            )}
            <button type="button" className="round done" aria-label="done" onClick={() => mark("done")}><Check size={22} weight="bold" /></button>
          </div>
        )}
      </div>
    </section>
  );
}
