// The recipe book (every recipe in a fixed order, then "add one") and a recipe's own page.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Hand, PencilSimple, Plus, Star, Timer, Trash } from "@phosphor-icons/react";
import type { Recipe } from "@nonna/shared";
import { DishArt, ItemIcon, Scene } from "../../art";
import { useData } from "../../data/hooks";
import { dataStore } from "../../data/store";
import { minutes, missing } from "../../data/derive";
import { api } from "../../lib/api";
import { useView } from "../../stores/view";
import { Quiet, Signals } from "../bits";

/** star or un-star a recipe (a new version of it, so it's undoable) */
export function toggleFavorite(r: Recipe): void {
  void api.act("book.favorite", r.id, !r.favorite).then(() => dataStore.loadRecipes()).catch(console.warn);
}

/** a contents line: tick it to cook, tap the name to read it, star it to keep it at the front */
function Entry({ r, onTable }: { r: Recipe; onTable: boolean }) {
  const open = useView((v) => v.open);
  const picked = useView((v) => v.picked.includes(r.id));
  const pick = useView((v) => v.pick);
  const sketching = useView((v) => v.sketching.includes(r.id));
  return (
    <div className={`entry${onTable ? " on" : ""}${picked ? " picked" : ""}`} data-focus={`recipe:${r.id}`}>
      {onTable ? (
        <span className="e-tick done" title="on the table"><Check size={13} weight="bold" /></span>
      ) : (
        <button type="button" className={`e-tick${picked ? " on" : ""}`} aria-pressed={picked} aria-label={`tick ${r.title} to cook`} onClick={() => pick(r.id)}><Check size={13} weight="bold" /></button>
      )}
      <button type="button" className="e-open" onClick={() => open(`recipe:${r.id}`)}>
        <span className={`e-art${sketching ? " sketching" : ""}`}><DishArt art={r.art} /></span>
        <span className="e-name">{r.title}</span>
        <span className="e-dots" />
        <span className="e-time">{onTable ? "cooking" : minutes(r.totalMin)}</span>
      </button>
      <button type="button" className={`e-star${r.favorite ? " on" : ""}`} aria-pressed={!!r.favorite} aria-label={r.favorite ? "un-star" : "star"} onClick={() => toggleFavorite(r)}><Star size={16} weight={r.favorite ? "fill" : "light"} /></button>
    </div>
  );
}

/** the last line of the contents: write a new recipe in by hand (or just tell Nonna about it). With dishes ticked, a
 *  bin beside it takes them out of the book: first tap asks, second removes them (undo just above the bar). */
function AddRecipe() {
  const open = useView((v) => v.open);
  const picked = useView((v) => v.picked);
  const set = useView((v) => v.set);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(t);
  }, [sure]);
  useEffect(() => setSure(false), [picked.length]);
  const bin = async (): Promise<void> => {
    if (!sure) return setSure(true);
    setSure(false);
    const ids = [...picked];
    const gone: string[] = [];
    for (const id of ids) {
      try { await api.act("book.remove", id); gone.push(id); } catch (e) { console.warn(e); }
    }
    set({ undoRecipe: gone.length ? gone : null, picked: useView.getState().picked.filter((x) => !gone.includes(x)) });
    await dataStore.loadRecipes();
  };
  return (
    <div className="radd-row">
      <button type="button" className="entry radd-new" onClick={() => open("write")}>
        <span className="e-tick add"><Plus size={13} weight="bold" /></span>
        <span className="e-name">a new recipe</span>
      </button>
      {picked.length > 0 && (
        <button type="button" className={`r-remove${sure ? " sure" : ""}`} aria-label={sure ? "yes, remove them" : `remove ${picked.length} ticked`} onClick={() => void bin()}>
          <Trash size={17} weight="light" />{sure && <span>remove {picked.length === 1 ? "it" : picked.length}?</span>}
        </button>
      )}
    </div>
  );
}

/** An open book: two pages at a time, never scrolled. Content is laid out into pages that fit the page size,
 *  and you turn them with the corners (or a swipe). `render` gets the page's inner size and returns the pages. */
function Book({ render, jump, label }: { render: (w: number, h: number) => { pages: ReactNode[]; find?: number }; jump?: string | null; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [i, setI] = useState(0);
  const x0 = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      // layout size, not the on-screen rect: the page opens with a grow-out animation, and measuring mid-scale
      // made the pages look tiny, so a short list got split across several pages
      setSize({ w: el.offsetWidth / 2, h: el.offsetHeight });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const laid = size ? render(size.w, size.h) : { pages: [] };
  const n = Math.max(1, Math.ceil(laid.pages.length / 2));
  useEffect(() => {
    if (laid.find !== undefined && laid.find >= 0) setI(Math.floor(laid.find / 2));
  }, [jump, laid.find, size?.h]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = Math.min(i, n - 1);
  const turn = (d: number): void => setI(Math.max(0, Math.min(n - 1, at + d)));
  return (
    <div
      className="spread"
      ref={ref}
      aria-label={label}
      onPointerDown={(e) => { x0.current = e.clientX; }}
      onPointerUp={(e) => { if (x0.current !== null && Math.abs(e.clientX - x0.current) > 60) turn(e.clientX < x0.current ? 1 : -1); x0.current = null; }}
    >
      {[0, 1].map((side) => {
        const k = at * 2 + side;
        return (
          <div key={`${side}-${k}`} className={`pg ${side ? "pg-r" : "pg-l"} turned`}>
            <div className="pg-in">{laid.pages[k]}</div>
            {laid.pages[k] !== undefined && <span className="pg-n">{k + 1}</span>}
            {side === 0 && at > 0 && <button type="button" className="corner cl" aria-label="previous page" onClick={() => turn(-1)} />}
            {side === 1 && at < n - 1 && <button type="button" className="corner cr" aria-label="next page" onClick={() => turn(1)} />}
          </div>
        );
      })}
    </div>
  );
}

/** greedy page filling: items with estimated heights go onto pages of height h */
function pack<T>(items: T[], height: (t: T) => number, h: number): T[][] {
  const pages: T[][] = [[]];
  let used = 0;
  for (const it of items) {
    const ih = height(it);
    if (used + ih > h && pages[pages.length - 1]!.length) {
      pages.push([]);
      used = 0;
    }
    pages[pages.length - 1]!.push(it);
    used += ih;
  }
  return pages;
}
const PAD_V = 74; // page padding top + bottom + page number

type ContentsItem = { k: "h"; text: string; sub?: string } | { k: "r"; r: Recipe } | { k: "add" } | { k: "empty" };

export function BookPage() {
  const byId = useData((s) => s.recipes);
  const order = useData((s) => s.recipeOrder);
  const plan = useData((s) => s.plan);
  const recipes = useMemo(() => order.map((id) => byId[id]).filter((r): r is Recipe => !!r), [order, byId]);
  const onTable = new Set(plan?.recipeIds ?? []);
  // one list: starred recipes sit at the top (in book order), then the rest
  const listed = [...recipes.filter((r) => r.favorite), ...recipes.filter((r) => !r.favorite)];
  const sections: ContentsItem[][] = [
    [{ k: "h" as const, text: "Recipes" }, ...(listed.length ? [] : [{ k: "empty" as const }]), ...listed.map((r) => ({ k: "r" as const, r })), { k: "add" as const }],
  ];
  return (
    <Book
      label="contents"
      render={(_w, h) => {
        const pages = sections.flatMap((sec) => pack(sec, (it) => (it.k === "h" ? 56 : it.k === "add" ? 60 : it.k === "empty" ? 96 : 60), h - PAD_V));
        return {
          pages: pages.map((pg, i) => (
            <div key={i} className="pg-list">
              {pg.map((it, j) =>
                it.k === "h" ? <h2 key={j} className="pg-title">{it.text}</h2> : it.k === "add" ? <AddRecipe key="add" /> : it.k === "empty" ? <p key="empty" className="pg-note">Nothing written in here yet. Tell Nonna a dish you love, paste a link, or describe how your mum made it, and she’ll write it in.</p> : <Entry key={it.r.id} r={it.r} onTable={onTable.has(it.r.id)} />,
              )}
            </div>
          )),
        };
      }}
    />
  );
}

const fmtQty = (q: number): string => (q >= 10 ? String(Math.round(q)) : String(Math.round(q * 4) / 4).replace(/\.25$/, "¼").replace(/\.5$/, "½").replace(/\.75$/, "¾").replace(/^0(?=[¼½¾])/, ""));

/** A recipe on an open spread: the dish and what you'll need on the left, the method on the right. Each page scrolls.
 *  The bubble on the photo ticks it to cook, like the plates under Nonna. */
export function RecipePage({ id }: { id: string }) {
  const r = useData((s) => s.recipes[id]);
  const pantry = useData((s) => s.pantry);
  const step = useView((v) => v.step);
  const picked = useView((v) => v.picked.includes(id));
  const pick = useView((v) => v.pick);
  const onTable = useData((s) => !!s.plan?.recipeIds.includes(id));
  const open = useView((v) => v.open);
  const sketching = useView((v) => v.sketching.includes(id));
  const right = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!step) return;
    right.current?.querySelector(`[data-step="${CSS.escape(step)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [step, id]);
  if (!r) return <Quiet>I can’t find that recipe, love.</Quiet>;
  const need = missing(r, pantry);
  return (
    <div className="spread recipe-spread" aria-label={r.title}>
      <div className="pg pg-l scroll">
        <div className="pg-list recipe">
          <div className="r-cover">
            <div className={`r-photo${sketching ? " sketching" : ""}`}>
              <DishArt art={r.art} />
              {sketching && <span className="sketch-note"><PencilSimple size={16} weight="light" /> sketching…</span>}<i className="tape t1" /><i className="tape t2" />
              {onTable ? (
                <span className="tick on done" title="cooking"><Check size={14} weight="bold" /></span>
              ) : (
                <button type="button" className={`tick${picked ? " on" : ""}`} aria-pressed={picked} aria-label={`tick ${r.title} to cook`} onClick={() => pick(id)}><Check size={14} weight="bold" /></button>
              )}
            </div>
            <h1 className="pg-title big">{r.title}</h1>
            {r.blurb && <p className="pg-note">{r.blurb}</p>}
            <p className="r-meta">
              <span><Timer size={14} weight="light" /> {minutes(r.totalMin)}</span>
              <span><Hand size={14} weight="light" /> {minutes(r.handsMin)} hands on</span>
              <span>serves {r.servings}</span>
              <button type="button" className={`r-star${r.favorite ? " on" : ""}`} aria-label="favourite" onClick={() => toggleFavorite(r)}><Star size={18} weight={r.favorite ? "fill" : "light"} /></button>
              <button type="button" className="r-edit" aria-label="edit this recipe" onClick={() => open(`edit:${r.id}`)}><PencilSimple size={17} weight="light" /></button>
            </p>
          </div>
          <h3 className="pg-sub">You’ll need</h3>
          {r.ingredients.map((i, k) => {
            const miss = need.includes(i.item);
            return (
              <div key={`${i.item}-${k}`} className={`ing${miss ? " miss" : ""}`}>
                <span className="ii"><ItemIcon item={i.item} size={24} muted={miss} /></span>
                <span className="iname">{i.item}{miss && <em>not in the fridge</em>}</span>
                <span className="iq">{i.qty !== undefined ? `${fmtQty(i.qty)}${i.unit ? ` ${i.unit}` : ""}` : ""}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="pg pg-r scroll" ref={right}>
        <div className="pg-list recipe">
          <h3 className="pg-sub">Method</h3>
          {r.steps.map((s, n) => (
            <div key={s.id} data-step={s.id} className={`stp${step === s.id ? " here" : ""}`}>
              <span className="st-n">{n + 1}</span>
              <div className="stp-t">
                <h4>{s.title} <small>{minutes(s.minutes)}{s.passive ? ", hands off" : ""}</small></h4>
                <p>{s.task}</p>
                <Signals signals={s.signals} />
              </div>
              {s.scene && <span className="st-art"><Scene spec={s.scene} /></span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
