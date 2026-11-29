// The fridge page: the fridge's shelves and the cupboard. Changes are logged as signed deltas, never overwritten.
import { useState, type FormEvent } from "react";
import { Minus, Plus, X } from "@phosphor-icons/react";
import type { PantryItem } from "@nonna/shared";
import { ItemIcon, listParts } from "../../art";
import { useData } from "../../data/hooks";
import { dataStore } from "../../data/store";
import { api } from "../../lib/api";


const FRIDGE = /turkey|chicken|salmon|fish|beef|pork|bacon|butter|cream|milk|cheese|egg|yogurt|bean|cranberr|mushroom|leek|carrot|celery|lemon|lime|orange|herb|sage|thyme|rosemary|parsley|pastry|crust|lettuce|spinach|apple|berr|leftover|boiled/;
const shelfOf = (p: PantryItem): "fridge" | "cupboard" => (FRIDGE.test(p.item) && !/stock|puree|evaporated|sugar|flour/.test(p.item) ? "fridge" : "cupboard");
const step = (unit: string, qty: number): number => (["lb", "cup", "gallon", "stick", "bottle"].includes(unit) ? (qty <= 1 ? 0.25 : 0.5) : 1);
const fmt = (n: number): string => String(Math.round(n * 100) / 100);

/** One thing on a shelf: tap it for − and + (how much there is), and an ✕ to take it out. Every change is logged. */
function Jar({ p, open, onOpen }: { p: PantryItem; open: boolean; onOpen: () => void }) {
  const log = (qty: number, note: string): void => {
    void api.act("fridge.log", [{ item: p.item, qty, unit: p.unit, source: "manual", note }]).then(() => dataStore.loadPantry()).catch(console.warn);
  };
  const d = step(p.unit, p.qty);
  const tilt = ((p.item.length * 37) % 7) - 3;
  return (
    <li className={`jar${open ? " open" : ""}`}>
      <button type="button" className="jar-b" onClick={onOpen}>
        <span className="jar-ic"><ItemIcon item={p.item} size={40} /></span>
        <span className="jar-label" style={{ transform: `rotate(${tilt}deg)` }}>{p.item}<small>{fmt(p.qty)}{p.unit && p.unit !== "whole" ? ` ${p.unit}` : ""}</small></span>
      </button>
      {open && (
        <>
          <button type="button" className="jar-x" aria-label={`take out the ${p.item}`} onClick={() => log(-p.qty, "taken out")}><X size={12} weight="bold" /></button>
          <span className="jar-qty">
            <button type="button" className="round" aria-label="less" onClick={() => log(-Math.min(d, p.qty), "less")}><Minus size={14} /></button>
            <button type="button" className="round" aria-label="more" onClick={() => log(d, "more")}><Plus size={14} /></button>
          </span>
        </>
      )}
    </li>
  );
}

/** the usual unit for something you'd put away */
const UNIT: Record<string, string> = { potato: "lb", carrot: "lb", beans: "lb", onion: "whole", garlic: "head", turkey: "whole", chicken: "lb", fish: "lb", butter: "stick", milk: "cup", cream: "cup", stock: "cup", flour: "cup", sugar: "cup", rice: "cup", oil: "bottle", wine: "bottle", cranberry: "cup", cheese: "oz", herb: "bunch", sage: "bunch", celery: "bunch", pastry: "sheet", bread: "whole" };

/** An empty jar at the end of a shelf: tap it, then tap what you're putting away (or write it on the label). */
function EmptyJar({ where, open, onOpen }: { where: "fridge" | "cupboard"; open: boolean; onOpen: () => void }) {
  const pantry = useData((s) => s.pantry);
  const [v, setV] = useState("");
  const items = listParts().items.filter((i) => i !== "jar" && shelfOf({ item: i } as PantryItem) === where);
  const put = (item: string): void => {
    const had = pantry.find((p) => p.item === item);
    const unit = had?.unit ?? UNIT[item] ?? "whole";
    void api.act("fridge.log", [{ item, qty: had ? step(unit, had.qty) : unit === "cup" ? 2 : 1, unit, source: "manual", note: "put away" }]).then(() => dataStore.loadPantry()).catch(console.warn);
  };
  const write = (e: FormEvent): void => {
    e.preventDefault();
    const m = v.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)?\s*(?:(lb|lbs|oz|cup|cups|g|kg|whole|bunch|stick|sticks|can|cans|bottle|packet|head|sheet)\s+)?(.+)$/);
    if (!m || !m[3]) return;
    void api.act("fridge.log", [{ item: m[3].trim(), qty: m[1] ? Number(m[1]) : 1, unit: (m[2] ?? "whole").replace(/s$/, ""), source: "manual", note: "put away" }]).then(() => dataStore.loadPantry()).catch(console.warn);
    setV("");
  };
  return (
    <li className={`jar empty-jar${open ? " open" : ""}`}>
      <button type="button" className="jar-b" onClick={onOpen} aria-label={`put something in the ${where}`}>
        <span className="jar-ic"><span className="jar-ghost"><Plus size={18} /></span></span>
      </button>
      {open && (
        <div className="jar-tray">
          {items.map((i) => (
            <button type="button" key={i} className="tray-item" onClick={() => put(i)} aria-label={i}>
              <ItemIcon item={i} size={38} />
              <small>{i}</small>
            </button>
          ))}
          <form className="tray-write" onSubmit={write}>
            <input value={v} onChange={(e) => setV(e.target.value)} placeholder="something else" aria-label="write on a label" />
          </form>
        </div>
      )}
    </li>
  );
}

export function FridgePage() {
  const pantry = useData((s) => s.pantry);
  const [open, setOpen] = useState<string | null>(null);
  const items = pantry.filter((p) => p.qty > 0);
  const on = (id: string): PantryItem[] => items.filter((p) => shelfOf(p) === id).sort((a, b) => a.item.localeCompare(b.item));
  const toggle = (k: string): void => setOpen(open === k ? null : k);
  const jar = (p: PantryItem) => { const k = `${p.item}|${p.unit}`; return <Jar key={k} p={p} open={open === k} onOpen={() => toggle(k)} />; };
  const fridge = on("fridge");
  const third = Math.ceil(fridge.length / 3);
  return (
    <div className="fridge-open">
      <div className="fridge-in">
        <i className="fridge-light" />
        <section className="glass"><ul>{fridge.slice(0, third).map(jar)}{fridge.length < 3 && <EmptyJar where="fridge" open={open === "+fridge"} onOpen={() => toggle("+fridge")} />}</ul></section>
        <section className="glass"><ul>{fridge.slice(third, third * 2).map(jar)}</ul></section>
        <section className="glass crisper"><ul>{fridge.slice(third * 2).map(jar)}{fridge.length >= 3 && <EmptyJar where="fridge" open={open === "+fridge"} onOpen={() => toggle("+fridge")} />}</ul></section>
      </div>
      <div className="cupboard">
        <h3>Cupboard</h3>
        <section className="plank"><ul>{on("cupboard").map(jar)}<EmptyJar where="cupboard" open={open === "+cupboard"} onOpen={() => toggle("+cupboard")} /></ul></section>
      </div>
    </div>
  );
}
