// The table's plan as one diagram across every dish. Each dish is a row that flows left to right into dinner; a dish
// splits into extra rows only where two of its steps overlap. Columns are moments (something starts or ends), not
// minutes, so a 2-minute step still gets a readable box and boxes in the same column happen together. Columns are only
// as wide as their boxes need, and a box never spills into its neighbour. The step under way fills as it goes. Solid boxes
// need your hands; striped ones run by themselves. Finished steps fold into one narrow column on the left.
// Tap a box to see it in the card above (with "Carry on from here"); tap its appliance to open that appliance.
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Check } from "@phosphor-icons/react";
import type { Plan, PlanTask, Recipe, RecipeStep } from "@nonna/shared";
import { DishArt, Scene, ToolIcon } from "../../art";
import { useData, useNow } from "../../data/hooks";
import { atMin, clock, minutes, planMin, taskEnd } from "../../data/derive";
import { useView } from "../../stores/view";
import { useStatus } from "./cook";

const TINT = ["#f3d9d6", "#f6e2c4", "#e4ead6", "#dfe6ee", "#efdcea", "#e9e4d0"];

interface Item {
  task: PlanTask; // the copy that represents the step (the earliest; taps and the card use its id)
  recipe: Recipe;
  step: RecipeStep | undefined;
  start: number;
  end: number;
  passive: boolean;
  toolId: string | undefined;
  tint: string;
  state: "done" | "now" | "late" | "next";
}

const toolOf = (plan: Plan, t: PlanTask): string | undefined => {
  const lane = plan.lanes.find((l) => l.id === t.lane);
  return lane?.kind === "tool" ? lane.toolId : undefined;
};

export function Timeline() {
  const plan = useData((s) => s.plan) ?? undefined;
  const recipes = useData((s) => s.recipes);
  const tools = useData((s) => s.kitchen.tools);
  const now = useNow(5_000);
  const status = useStatus(plan, now);
  const chainId = useView((v) => v.chainOf);
  const set = useView((v) => v.set);
  const open = useView((v) => v.open);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { box.current?.scrollTo({ left: 0 }); }, [plan?.id]);
  if (!plan) return <div className="flowgrid-box" />;
  const nm = planMin(plan, now);
  const pick = (id: string): void => set({ chainOf: chainId === id ? null : id });

  // one item per recipe step, from its copies on the cook's lane and the appliance's
  const items: Item[] = [];
  plan.recipeIds.forEach((rid, di) => {
    const recipe = recipes[rid];
    if (!recipe) return;
    for (const step of recipe.steps) {
      const ts = plan.tasks.filter((t) => t.recipeId === rid && t.stepId === step.id).sort((a, b) => a.start - b.start);
      if (!ts.length) continue;
      const st = ts.map((t) => status[t.id]);
      const done = st.some((s) => s === "done");
      const live = st.some((s) => s === "active" || s === "paused");
      const start = ts[0]!.start, end = Math.max(...ts.map(taskEnd));
      const toolT = ts.find((t) => toolOf(plan, t));
      items.push({
        task: ts[0]!, recipe, step, start, end, passive: !!step.passive,
        toolId: toolT ? toolOf(plan, toolT) : undefined,
        tint: recipe.art.wash ?? TINT[di % TINT.length]!,
        state: done ? "done" : live || (start <= nm && end > nm) ? "now" : end <= nm ? "late" : "next",
      });
    }
  });
  const left = items.filter((it) => it.state !== "done");
  // a late step is still to do: it runs from now for at least a minute
  const span = (it: Item): [number, number] => [Math.max(it.start, nm), Math.max(it.end, nm + 1)];

  // columns: every moment something starts or ends, from now on (closer than a minute = the same moment)
  const evs = [nm, ...left.flatMap((it) => span(it))].sort((a, b) => a - b).filter((m, i, a) => i === 0 || m - a[i - 1]! >= 1);
  const colOf = (m: number): number => { let i = 0; while (i + 1 < evs.length && evs[i + 1]! <= m + 0.5) i++; return i; };
  const ncol = Math.max(1, evs.length - 1);
  const C0 = 3; // grid columns: 1 dish, 2 done, then the moments, then dinner
  // the axis shows clock times; each box already says how long it takes
  const label = (m: number): string => (m - nm < 0.5 ? "now" : clock(atMin(plan, m)));

  const cells: ReactNode[] = [];
  evs.slice(0, -1).forEach((m, i) => cells.push(<span key={`hd${i}`} className={`fg-hd${i === 0 ? " now" : ""}`} style={{ gridRow: 1, gridColumn: C0 + i }}>{label(m)}</span>));

  let row = 2;
  for (const rid of plan.recipeIds) {
    const recipe = recipes[rid];
    if (!recipe) continue;
    const mine = left.filter((it) => it.recipe.id === rid).sort((a, b) => span(a)[0] - span(b)[0]);
    const ends: number[] = [];
    const placed = mine.map((it) => {
      const [s, e] = span(it);
      let k = ends.findIndex((x) => x <= s + 0.5);
      if (k < 0) { k = ends.length; ends.push(0); }
      ends[k] = e;
      return { it, k };
    });
    const n = Math.max(1, ends.length);
    const rows = `${row} / ${row + n}`;
    cells.push(<span key={`band${rid}`} className="fg-band" style={{ gridRow: rows, gridColumn: "1 / -1" }} />);
    cells.push(
      <span key={`dish${rid}`} className="fg-dish" style={{ gridRow: rows, gridColumn: 1 }}>
        <span className="fg-dish-art"><DishArt art={recipe.art} /></span>
        <b>{recipe.title}</b>
      </span>,
    );
    const finished = items.filter((it) => it.recipe.id === rid && it.state === "done");
    if (finished.length) cells.push(
      <span key={`done${rid}`} className="fg-done" style={{ gridRow: rows, gridColumn: 2 }}>
        {finished.map((it) => (
          <button type="button" key={it.task.id} aria-label={`${it.step?.title ?? it.task.label}, done`} onClick={() => pick(it.task.id)}>
            {it.step?.scene ? <Scene spec={it.step.scene} /> : null}
            <Check size={10} weight="bold" />
          </button>
        ))}
      </span>,
    );
    for (const { it, k } of placed) {
      const [s, e] = span(it);
      const c0 = C0 + colOf(s), c1 = Math.max(c0 + 1, C0 + colOf(e));
      const tool = it.toolId ? tools.find((x) => x.id === it.toolId) : undefined;
      const temp = it.task.tempF ?? it.step?.tempF;
      const p = it.state === "late" ? 1 : it.state === "now" ? Math.min(1, Math.max(0.04, (nm - it.start) / Math.max(1, it.end - it.start))) : 0;
      cells.push(
        <div key={it.task.id} className="fg-cell" style={{ gridRow: row + k, gridColumn: `${c0} / ${c1}` }}>
          <button
            type="button"
            className={`fg-box ${it.passive ? "off" : "on"} ${it.state}${chainId === it.task.id ? " picked" : ""}`}
            style={{ "--tint": it.tint, "--p": `${Math.round(p * 100)}%` } as CSSProperties}
            data-focus={`task:${it.task.id}`}
            onClick={() => pick(it.task.id)}
          >
            <span className="fg-sc">{it.step?.scene && <Scene spec={it.step.scene} />}</span>
            <span className="fg-t">
              <b>{it.step?.title ?? it.task.label}</b>
              <small>
                {minutes(it.end - it.start)}{temp ? `, ${temp}°` : ""}
                {tool && <span role="button" tabIndex={0} className="fg-tool" aria-label={tool.label} onClick={(e) => { e.stopPropagation(); open(`tool:${tool.id}`); }}><ToolIcon tool={tool.kind} size={14} /></span>}
              </small>
            </span>
          </button>
        </div>,
      );
    }
    row += n;
  }
  const serve = planMin(plan, new Date(plan.serveAt).getTime());
  cells.push(
    <span key="dinner" className="fg-dinner" style={{ gridRow: `2 / ${row}`, gridColumn: C0 + ncol }}>
      <span className="fg-plates">{plan.recipeIds.map((id) => recipes[id] && <span key={id}><DishArt art={recipes[id]!.art} /></span>)}</span>
      <b>Dinner</b>
      <small>{clock(atMin(plan, Math.max(serve, evs[evs.length - 1]!)))}</small>
    </span>,
  );
  cells.push(<i key="now" className="fg-now" style={{ gridRow: `1 / ${row}`, gridColumn: C0 }} />);

  return (
    <div className="flowgrid-box" ref={box}>
      <div className="flowgrid" style={{ gridTemplateColumns: `118px 34px ${evs[1]! - nm > 0.5 && !left.some((it) => span(it)[0] <= nm + 0.5) ? "40px" : "min-content"}${ncol > 1 ? ` repeat(${ncol - 1}, min-content)` : ""} 70px`, gridTemplateRows: `20px repeat(${Math.max(1, row - 2)}, minmax(48px, auto))` }}>
        {cells}
      </div>
    </div>
  );
}
