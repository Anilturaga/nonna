// Writing a recipe into the book by hand: the same shape Nonna writes with book.put, on the same open spread.
// Left page: the dish (picture, name, serves) and what you'll need. Right page: the method, a step at a time.
import { useState } from "react";
import { Minus, Plus, X } from "@phosphor-icons/react";
import type { Recipe, RecipeStep } from "@nonna/shared";
import { DishArt, ItemIcon, listParts } from "../../art";
import { useData } from "../../data/hooks";
import { dataStore } from "../../data/store";
import { api } from "../../lib/api";
import { useView } from "../../stores/view";

type Tool = NonNullable<RecipeStep["tool"]>;
const TOOLS: { id: Tool | "hands"; label: string }[] = [
  { id: "hands", label: "by hand" }, { id: "board", label: "board" }, { id: "burner", label: "stove" }, { id: "oven", label: "oven" },
  { id: "air_fryer", label: "air fryer" }, { id: "microwave", label: "microwave" }, { id: "slow_cooker", label: "slow cooker" },
  { id: "pressure_cooker", label: "instant pot" }, { id: "grill", label: "grill" }, { id: "counter", label: "rest" },
];
const HEAT = ["off", "low", "medium", "high"];

const slug = (t: string): string => t.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "recipe";
const blankStep = (n: number): RecipeStep => ({ id: `s${n}`, title: "", task: "", signals: [], minutes: 5, passive: false, after: [] });
/** the form keeps amounts as typed ("1.", "0.25") and only turns them into numbers on save */
type Row = { item: string; qty: string; unit: string; note?: string | undefined };
type Draft = Omit<Recipe, "ingredients"> & { ingredients: Row[] };
const blank = (): Draft => ({ id: "", title: "", servings: 4, totalMin: 0, handsMin: 0, ingredients: [{ item: "", qty: "", unit: "" }], tools: [], tags: [], allergens: [], art: {}, steps: [blankStep(1)] });
const toDraft = (r: Recipe): Draft => ({ ...structuredClone(r), ingredients: r.ingredients.map((i) => ({ item: i.item, qty: i.qty === undefined ? "" : String(i.qty), unit: i.unit ?? "", note: i.note })) });
const fraction = (v: string): number | undefined => {
  const t = v.trim();
  if (!t) return undefined;
  const f = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  const n = f ? Number(f[1]) / Number(f[2]) : Number(t);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

function Num({ value, set, min = 0, step = 1, suffix }: { value: number; set: (n: number) => void; min?: number; step?: number; suffix?: string }) {
  return (
    <span className="num">
      <button type="button" className="round" aria-label="less" onClick={() => set(Math.max(min, value - step))}><Minus size={12} /></button>
      <b>{value}{suffix}</b>
      <button type="button" className="round" aria-label="more" onClick={() => set(value + step)}><Plus size={12} /></button>
    </span>
  );
}

/** `id` = the recipe to edit, or null for a new one. Waits for the book to load, so a reload never opens a blank copy. */
export function RecipeEditor({ id }: { id: string | null }) {
  const ready = useData((s) => s.ready);
  const existing = useData((s) => (id ? s.recipes[id] : undefined));
  if (!ready || (id && !existing)) return null;
  return <Editor existing={existing} />;
}

function Editor({ existing }: { existing: Recipe | undefined }) {
  const ids = useData((s) => s.recipeOrder);
  const open = useView((v) => v.open);
  const kit = useData((s) => s.kitchen.tools); // select the raw list; mapping inside the selector would loop
  const have: string[] = kit.map((t) => t.kind);
  const tools = TOOLS.filter((t) => t.id === "hands" || t.id === "board" || t.id === "counter" || have.includes(t.id));
  const [r, setR] = useState<Draft>(() => (existing ? toDraft(existing) : blank()));
  const [pickArt, setPickArt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (p: Partial<Draft>): void => setR({ ...r, ...p });
  const setIng = (i: number, p: Partial<Row>): void => set({ ingredients: r.ingredients.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const setStep = (i: number, p: Partial<RecipeStep>): void => set({ steps: r.steps.map((x, j) => (j === i ? { ...x, ...p } : x)) });

  const save = async (): Promise<void> => {
    const steps = r.steps.filter((s) => s.title.trim() || s.task.trim());
    if (!r.title.trim()) return setErr("It needs a name.");
    if (!steps.length) return setErr("Add at least one step.");
    let rid = r.id || slug(r.title);
    if (!r.id) for (let n = 2; ids.includes(rid); n++) rid = `${slug(r.title)}_${n}`;
    // new steps follow the one before; steps that came with the recipe keep what they wait on (minus removed steps)
    const kept = new Set(steps.map((s) => s.id));
    const was = new Set(existing?.steps.map((s) => s.id) ?? []);
    const clean = steps.map((s, i) => {
      const after = was.has(s.id) ? s.after.filter((a) => kept.has(a)) : i ? [steps[i - 1]!.id] : [];
      return { ...s, title: s.title.trim() || s.task.trim().split(/[.,]/)[0]!.slice(0, 40), task: s.task.trim() || s.title.trim(), after };
    });
    const next: Recipe = {
      ...r,
      id: rid,
      title: r.title.trim(),
      ...(r.blurb?.trim() ? { blurb: r.blurb.trim() } : { blurb: undefined }),
      ingredients: r.ingredients.filter((x) => x.item.trim()).map((x) => {
        const qty = fraction(x.qty);
        return { item: x.item.trim().toLowerCase(), ...(qty !== undefined ? { qty } : {}), ...(x.unit.trim() ? { unit: x.unit.trim() } : {}), ...(x.note ? { note: x.note } : {}) };
      }),
      steps: clean,
      totalMin: clean.reduce((a, s) => a + s.minutes, 0),
      handsMin: clean.filter((s) => !s.passive).reduce((a, s) => a + s.minutes, 0),
      tools: [...new Set(clean.map((s) => s.tool).filter((t): t is Tool => !!t))],
    };
    setBusy(true);
    try {
      await api.act("book.put", JSON.parse(JSON.stringify(next)));
      await dataStore.loadRecipes();
      open(`recipe:${rid}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn’t save that.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="spread recipe-spread editing" aria-label={r.title || "a new recipe"}>
      <div className="pg pg-l scroll">
        <div className="pg-list recipe">
          <div className="r-cover">
            <button type="button" className="r-photo" onClick={() => setPickArt(!pickArt)} aria-label="choose a picture"><DishArt art={r.art} /><i className="tape t1" /><i className="tape t2" /></button>
            {pickArt && (
              <div className="art-pick">
                {listParts().plated.map((p) => (
                  <button type="button" key={p} className={r.art.plated === p ? "on" : ""} onClick={() => { set({ art: { ...r.art, plated: p } }); setPickArt(false); }} aria-label={p}><DishArt art={{ plated: p }} /></button>
                ))}
              </div>
            )}
            <input className="ed-title" value={r.title} onChange={(e) => set({ title: e.target.value })} placeholder="Name of the dish" aria-label="name" />
            <textarea className="ed-blurb" rows={2} value={r.blurb ?? ""} onChange={(e) => set({ blurb: e.target.value })} placeholder="a line about it" aria-label="about it" />
            <p className="r-meta"><span>serves</span><Num value={r.servings} min={1} set={(n) => set({ servings: n })} /></p>
          </div>
          <h3 className="pg-sub">You’ll need</h3>
          {r.ingredients.map((x, i) => (
            <div key={i} className="ing ed-ing">
              <span className="ii"><ItemIcon item={x.item || "jar"} size={24} /></span>
              <input value={x.item} onChange={(e) => setIng(i, { item: e.target.value })} placeholder="ingredient" aria-label="ingredient" />
              <input className="q" inputMode="decimal" value={x.qty} onChange={(e) => setIng(i, { qty: e.target.value })} placeholder="2" aria-label="how much" />
              <input className="u" value={x.unit} onChange={(e) => setIng(i, { unit: e.target.value })} placeholder="cups" aria-label="unit" />
              <button type="button" className="ed-x" aria-label="remove" onClick={() => set({ ingredients: r.ingredients.filter((_, j) => j !== i) })}><X size={12} /></button>
            </div>
          ))}
          <button type="button" className="ed-add" onClick={() => set({ ingredients: [...r.ingredients, { item: "", qty: "", unit: "" }] })}><Plus size={14} /> ingredient</button>
        </div>
      </div>
      <div className="pg pg-r scroll">
        <div className="pg-list recipe">
          <h3 className="pg-sub">Method</h3>
          {r.steps.map((s, i) => (
            <div key={s.id} className="ed-step">
              <span className="st-n">{i + 1}</span>
              <div className="ed-step-b">
                <input className="ed-st-title" value={s.title} onChange={(e) => setStep(i, { title: e.target.value })} placeholder="Brown the onions" aria-label="step" />
                <textarea rows={2} value={s.task} onChange={(e) => setStep(i, { task: e.target.value })} placeholder="what to do" aria-label="what to do" />
                <div className="ed-chips">
                  {tools.map((t) => (
                    <button type="button" key={t.id} className={(s.tool ?? "hands") === t.id ? "on" : ""} onClick={() => setStep(i, t.id === "hands" ? { tool: undefined, heat: undefined, tempF: undefined } : { tool: t.id, ...(t.id === "burner" ? { heat: s.heat ?? 2 } : {}), ...(t.id === "oven" ? { tempF: s.tempF ?? 375 } : {}) })}>{t.label}</button>
                  ))}
                </div>
                <div className="ed-row">
                  <Num value={s.minutes} min={1} set={(n) => setStep(i, { minutes: n })} suffix="m" />
                  {s.tool === "burner" && <span className="ed-chips">{HEAT.slice(1).map((h, k) => <button type="button" key={h} className={s.heat === k + 1 ? "on" : ""} onClick={() => setStep(i, { heat: k + 1 })}>{h}</button>)}</span>}
                  {s.tool === "oven" && <Num value={s.tempF ?? 375} min={150} step={25} set={(n) => setStep(i, { tempF: n })} suffix="°" />}
                  <button type="button" className={`ed-toggle${s.passive ? " on" : ""}`} onClick={() => setStep(i, { passive: !s.passive })}>hands off</button>
                </div>
              </div>
              <button type="button" className="ed-x" aria-label="remove step" onClick={() => set({ steps: r.steps.filter((_, j) => j !== i) })}><X size={12} /></button>
            </div>
          ))}
          <button type="button" className="ed-add" onClick={() => set({ steps: [...r.steps, blankStep(Math.max(0, ...r.steps.map((x) => Number(x.id.replace(/\D/g, "")) || 0)) + 1)] })}><Plus size={14} /> step</button>
          <div className="ed-acts">
            <button type="button" className="stamp" disabled={busy} onClick={() => void save()}>{r.id ? "Save" : "Write it in"}</button>
            {err && <span className="ed-err">{err}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
