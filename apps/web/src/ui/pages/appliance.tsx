// An appliance's page, drawn as the appliance: the stove as its glass cooktop (a ring per burner, glowing when on),
// the oven as its window with a rack per shelf, anything else as its own little panel.
import { DishArt, Scene } from "../../art";
import { useData, useNow } from "../../data/hooks";
import { clock, minutes, stepOf } from "../../data/derive";
import { endsAt, startsAt, toolLive } from "../../data/appliances";
import { useView } from "../../stores/view";
import { useStatus } from "../components/cook";

export function AppliancePage({ toolId }: { toolId: string }) {
  const tool = useData((s) => s.kitchen.tools.find((t) => t.id === toolId));
  const plan = useData((s) => s.plan);
  const recipes = useData((s) => s.recipes);
  const now = useNow(5000);
  const status = useStatus(plan ?? undefined, now);
  const open = useView((v) => v.open);
  if (!tool) return <p className="appl-empty">You don’t have that one. Tell Nonna if you do.</p>;
  const t = toolLive(tool, plan, status, recipes, now);
  const kind = tool.kind === "burner" ? "stove" : tool.kind === "oven" ? "oven" : "other";
  return (
    <div className={`appl appl-${kind}${t.on ? " on" : ""}`}>
      <header className="appl-h">
        <h2>{tool.label}</h2>
        {t.on && t.tempF ? <span className="appl-display">{t.tempF}°</span> : null}
      </header>
      <div className={`appl-slots n${Math.min(t.slots.length, 6)}`}>
        {t.slots.map((sl) => {
          const step = sl.now ? recipes[sl.now.recipeId]?.steps.find((s) => s.id === sl.now?.stepId) : undefined;
          const r = sl.now ? recipes[sl.now.recipeId] : undefined;
          const go = (): void => { if (sl.now) open(`recipe:${sl.now.recipeId}`, sl.now.stepId); };
          return (
            <section key={sl.id} className={`slot heat-${sl.heat}${sl.now ? " hot" : ""}`}>
              <button type="button" className="ring" onClick={go} disabled={!sl.now} aria-label={sl.label}>
                {sl.now && (step?.scene ? <Scene spec={step.scene} /> : r ? <DishArt art={r.art} /> : null)}
              </button>
              <div className="slot-txt">
                {sl.now && plan ? (
                  <>
                    <b>{step?.title ?? sl.now.label}</b>
                    <small className="left">{minutes((endsAt(plan, sl.now) - now) / 60_000)}{sl.tempF ? `, ${sl.tempF}°` : ""}</small>
                  </>
                ) : sl.next && plan ? (
                  <small className="slot-next">{(stepOf(recipes, sl.next).step?.title ?? sl.next.label)} at {clock(startsAt(plan, sl.next))}</small>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
