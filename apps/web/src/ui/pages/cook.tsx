// The cook's card (name, skill, food preferences, notes) and the kitchen set-up. Also used for onboarding.
import { useState } from "react";
import { Check, Plus, X } from "@phosphor-icons/react";
import type { Kitchen, KitchenTool, Profile } from "@nonna/shared";
import { KitchenArt } from "../../art";
import { useData } from "../../data/hooks";
import { activeCook, dataStore } from "../../data/store";
import { api } from "../../lib/api";
import { useView } from "../../stores/view";

const SKILLS: { id: Profile["skill"]; label: string; sub: string }[] = [
  { id: "new", label: "New to this", sub: "walk me through it" },
  { id: "comfortable", label: "Comfortable", sub: "I know my way around" },
  { id: "confident", label: "Confident", sub: "just keep me on time" },
];

/** anything else the cook has: named by them; the kind is guessed so recipes can use it */
type Extra = { id: string; label: string; kind: KitchenTool["kind"] };
type Gear = { burners: 0 | 2 | 4 | 6; oven: boolean; air_fryer: boolean; microwave: boolean; slow_cooker: boolean; pressure_cooker: boolean; grill: boolean; extra: Extra[] };
const guessKind = (name: string): KitchenTool["kind"] =>
  /rice cooker|crock|slow/i.test(name) ? "slow_cooker" : /pressure|instant ?pot|multi.?cooker/i.test(name) ? "pressure_cooker" : /air ?fry/i.test(name) ? "air_fryer" : /micro/i.test(name) ? "microwave" : /grill|griddle|bbq|barbecue/i.test(name) ? "grill" : "custom";
const STANDARD = new Set(["burner", "oven", "board", "counter"]);
const SMALL = [
  { id: "air_fryer", label: "Air fryer" },
  { id: "microwave", label: "Microwave" },
  { id: "slow_cooker", label: "Slow cooker" },
  { id: "pressure_cooker", label: "Instant Pot" },
  { id: "grill", label: "Grill" },
] as const;
const BURNERS = [
  { id: "fl", label: "Front left" }, { id: "fr", label: "Front right" }, { id: "bl", label: "Back left" },
  { id: "br", label: "Back right" }, { id: "ml", label: "Middle left" }, { id: "mr", label: "Middle right" },
];

export function gearOf(k: Kitchen): Gear {
  const has = (kind: string): boolean => k.tools.some((t) => t.kind === kind);
  const stove = k.tools.find((t) => t.kind === "burner");
  const n = stove ? stove.slots.length : 0;
  return {
    burners: (n >= 6 ? 6 : n >= 4 ? 4 : n >= 2 ? 2 : 0) as Gear["burners"],
    oven: has("oven"), air_fryer: has("air_fryer"), microwave: has("microwave"), slow_cooker: has("slow_cooker"), pressure_cooker: has("pressure_cooker"), grill: has("grill"),
    // tools beyond the standard set: anything custom, or a second of a kind (e.g. a rice cooker next to a slow cooker)
    extra: k.tools.filter((t) => !STANDARD.has(t.kind) && (t.kind === "custom" || SMALL.every((s) => s.label.toLowerCase() !== t.label.toLowerCase()))).map((t) => ({ id: t.id, label: t.label, kind: t.kind })),
  };
}

function kitchenOf(g: Gear, prev: Kitchen): Kitchen {
  const keep = (kind: string): KitchenTool | undefined => prev.tools.find((t) => t.kind === kind);
  const tools: KitchenTool[] = [];
  if (g.burners) tools.push({ ...(keep("burner") ?? { id: "stove", kind: "burner", label: "Stovetop" }), slots: BURNERS.slice(0, g.burners) });
  if (g.oven) tools.push(keep("oven") ?? { id: "oven", kind: "oven", label: "Oven", slots: [{ id: "top", label: "Top rack" }, { id: "bottom", label: "Bottom rack" }], maxTempF: 550 });
  for (const s of SMALL) if (g[s.id]) tools.push(prev.tools.find((t) => t.kind === s.id && t.label.toLowerCase() === s.label.toLowerCase()) ?? { id: s.id.replace("_", ""), kind: s.id, label: s.label, slots: [] });
  for (const x of g.extra) tools.push(prev.tools.find((t) => t.id === x.id) ?? { id: x.id, kind: x.kind, label: x.label, slots: [] });
  // the board and counter are always there (prep and resting)
  tools.push(keep("board") ?? { id: "board", kind: "board", label: "Cutting board", slots: [] });
  tools.push(keep("counter") ?? { id: "counter", kind: "counter", label: "Counter", slots: [{ id: "rest", label: "Rest area" }, { id: "warm", label: "Warm spot" }] });
  return { ...prev, tools };
}

function GearPicker({ g, set }: { g: Gear; set: (f: (g: Gear) => Gear) => void }) {
  return (
    <div className="gear">
      <div className={`gear-item${g.burners ? " on" : ""}`}>
        <span className="g-art"><KitchenArt kind="stove" state={{ burners: Array.from({ length: g.burners || 4 }, () => ({ heat: 0 as const })) }} /></span>
        <b>Stove</b>
        <span className="seg">
          {([0, 2, 4, 6] as const).map((n) => <button type="button" key={n} className={g.burners === n ? "on" : ""} onClick={() => set((x) => ({ ...x, burners: n }))}>{n ? `${n}` : "none"}</button>)}
        </span>
      </div>
      <button type="button" className={`gear-item${g.oven ? " on" : ""}`} onClick={() => set((x) => ({ ...x, oven: !x.oven }))}>
        <span className="g-art"><KitchenArt kind="oven" state={{ on: false }} /></span>
        <b>Oven</b>{g.oven && <Check className="tick" size={16} weight="bold" />}
      </button>
      {SMALL.map((s) => (
        <button type="button" key={s.id} className={`gear-item small${g[s.id] ? " on" : ""}`} onClick={() => set((x) => ({ ...x, [s.id]: !x[s.id] }))}>
          <span className="g-art"><KitchenArt kind={s.id} state={{ on: false }} /></span>
          <b>{s.label}</b>{g[s.id] && <Check className="tick" size={16} weight="bold" />}
        </button>
      ))}
      {g.extra.map((e) => (
        <div key={e.id} className="gear-item small on">
          <span className="g-art"><Gadget kind={e.kind} label={e.label} /></span>
          <b>{e.label}</b>
          <button type="button" className="tick x" aria-label={`remove ${e.label}`} onClick={() => set((x) => ({ ...x, extra: x.extra.filter((y) => y.id !== e.id) }))}><X size={14} weight="bold" /></button>
        </div>
      ))}
      <AddGear onAdd={(label) => set((x) => ({ ...x, extra: [...x.extra, { id: `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36).slice(-4)}`, label, kind: guessKind(label) }] }))} />
    </div>
  );
}

/** the art for any appliance: painted when we have it, otherwise a little steel box with its name on tape */
export function Gadget({ kind, label }: { kind: string; label: string }) {
  if (["air_fryer", "microwave", "slow_cooker", "pressure_cooker", "grill"].includes(kind)) return <KitchenArt kind={kind as "air_fryer"} state={{ on: false }} />;
  return <span className="gadget"><i className="gadget-knob" /><span className="gadget-tape">{label}</span></span>;
}

function AddGear({ onAdd }: { onAdd: (label: string) => void }) {
  const [v, setV] = useState("");
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="gear-item add" onClick={() => setOpen(true)}><Plus size={22} /><b>Add another</b></button>;
  return (
    <form className="gear-item add on" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onAdd(v.trim()); setV(""); setOpen(false); }}>
      <input autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="rice cooker…" aria-label="appliance name" />
      <button type="submit" className="ink-btn" disabled={!v.trim()}>add</button>
    </form>
  );
}

/** skill is null until it's chosen: a new cook starts with nothing picked */
interface Draft { name: string; skill: Profile["skill"] | null; prefs: string; notes: string }

function CookForm({ d, set, notes }: { d: Draft; set: (d: Draft) => void; notes: boolean }) {
  return (
    <div className="cook-form">
      <label className="f"><span>Your name</span><input value={d.name} onChange={(e) => set({ ...d, name: e.target.value })} placeholder="What should I call you?" /></label>
      <div className="f">
        <span>How much do you cook?</span>
        <div className="skills">
          {SKILLS.map((s) => (
            <button type="button" key={s.id} className={d.skill === s.id ? "on" : ""} onClick={() => set({ ...d, skill: s.id })}><b>{s.label}</b><small>{s.sub}</small></button>
          ))}
        </div>
      </div>
      <label className="f"><span>Food you love, can’t eat, or won’t</span><textarea rows={2} value={d.prefs} onChange={(e) => set({ ...d, prefs: e.target.value })} placeholder="vegetarian, allergic to pecans, no coriander…" /></label>
      {notes && <label className="f"><span>Notes Nonna keeps about you</span><textarea rows={3} value={d.notes} onChange={(e) => set({ ...d, notes: e.target.value })} placeholder="anything worth remembering" /></label>}
    </div>
  );
}

/** the same calls Nonna makes when she fills the card in: cook.add / cook.update, appliances.set, kitchen.setUpDone */
async function save(d: Draft, g: Gear | null, cookId: string | undefined): Promise<void> {
  const p = { name: d.name.trim() || "Cook", skill: d.skill ?? "comfortable", prefs: d.prefs.trim(), notes: d.notes.trim() };
  const exists = !!cookId && dataStore.get().profiles.some((x) => x.id === cookId);
  await api.act(exists ? "cook.update" : "cook.add", p);
  // only when the gear actually changed: kitchenOf rebuilds from the picker's simpler model
  const k = dataStore.get().kitchen;
  if (g && JSON.stringify(g) !== JSON.stringify(gearOf(k))) await api.act("appliances.set", kitchenOf(g, k).tools);
  if (!dataStore.get().settings.onboarded) await api.act("kitchen.setUpDone");
  await dataStore.loadAll();
}

/** the cook's page: edit in place, saved when you're done */
function CookCard() {
  const cook = useData(activeCook);
  const onboarded = useData((s) => s.settings.onboarded);
  const kitchen = useData((s) => s.kitchen);
  const [d, setD] = useState<Draft>(() => ({ name: cook?.name ?? "", skill: cook?.skill ?? null, prefs: cook?.prefs ?? "", notes: cook?.notes ?? "" }));
  const [g, setG] = useState<Gear>(() => gearOf(kitchen));
  const [saved, setSaved] = useState(false);
  const [sure, setSure] = useState(false);
  const startOver = async (): Promise<void> => {
    if (!sure) { setSure(true); setTimeout(() => setSure(false), 4000); return; }
    await api.act("kitchen.startOver");
    useView.getState().open(null);
    await dataStore.loadAll();
  };
  return (
    <div className="cookpage">
      <i className="tape tc1" /><i className="tape tc2" />
      <h2 className="card-title">{d.name || "You"}<small>& your kitchen</small></h2>
      <CookForm d={d} set={(x) => { setD(x); setSaved(false); }} notes={onboarded} />
      <div className="f"><span>Your kitchen</span><GearPicker g={g} set={(f) => { setG(f); setSaved(false); }} /></div>
      <div className="r-acts">
        {onboarded ? (
          <button type="button" className="stamp" disabled={saved} onClick={() => void save(d, g, cook?.id).then(() => setSaved(true)).catch(console.warn)}>{saved ? "Saved" : "Save"}</button>
        ) : (
          <button type="button" className="stamp" disabled={!d.name.trim()} onClick={() => void save(d, g, cook?.id).then(() => useView.getState().open(null)).catch(console.warn)}>Let’s cook</button>
        )}
        {onboarded && <button type="button" className={`ink-btn over${sure ? " sure" : ""}`} onClick={() => void startOver().catch(console.warn)}>{sure ? "Tap again: new cook, empty fridge and table" : "Start over"}</button>}
      </div>
    </div>
  );
}

/** the card re-reads the cook whenever Nonna (or another screen) changes it, so her edits appear as she makes them */
export function CookPage() {
  const cook = useData(activeCook);
  const tools = useData((s) => s.kitchen.tools);
  return <CookCard key={`${JSON.stringify(cook ?? null)}|${tools.map((t) => t.id).join(",")}`} />;
}
