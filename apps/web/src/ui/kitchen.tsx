// The one page: a kitchen seen from above. The table in the middle holds everything in prep (now card + timeline);
// the book, fridge, stove, oven and other appliances sit around it, show live state, and open their page on tap.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, Plus, X } from "@phosphor-icons/react";
import type { Recipe } from "@nonna/shared";
import { DishArt, KitchenArt, Scene, warmArt, type KitchenKind } from "../art";
import { useData, useNow } from "../data/hooks";
import { activeCook } from "../data/store";
import { atMin, clock, currentTask, mmss, planMin, stepOf } from "../data/derive";
import { toolLive, type ToolLive } from "../data/appliances";
import { useView } from "../stores/view";
import { useNonna } from "../shell/nonna";
import { NowCard, useStatus } from "./components/cook";
import { Timeline } from "./components/timeline";
import { BookPage, RecipePage } from "./pages/book";
import { RecipeEditor } from "./pages/recipe-edit";
import { FridgePage } from "./pages/fridge";
import { AppliancePage } from "./pages/appliance";
import { CookPage, Gadget } from "./pages/cook";

/** an object on the counter: tap to open its page; glows when Nonna changes it or talks about it */
function Thing({ id, page, className, label, sub, children, style }: { id: string; page: string; className: string; label: string; sub?: string | undefined; children: ReactNode; style?: CSSProperties | undefined }) {
  const open = useView((v) => v.open);
  const cur = useView((v) => v.page);
  const glowAt = useView((v) => v.glow[id] ?? 0);
  const now = useNow(1000);
  const glow = now - glowAt < 2600;
  return (
    <button type="button" style={style} className={`thing ${className}${glow ? " glow" : ""}${cur === page ? " open" : ""}`} data-focus={id} data-page={page} onClick={() => open(cur === page ? null : page)} aria-label={label}>
      <span className="thing-art">{children}</span>
      <span className="tag"><b>{label}</b>{sub && <small>{sub}</small>}</span>
    </button>
  );
}

const SMALL: KitchenKind[] = ["air_fryer", "microwave", "slow_cooker", "pressure_cooker", "grill"];

function useTools(): ToolLive[] {
  const tools = useData((s) => s.kitchen.tools);
  const plan = useData((s) => s.plan);
  const recipes = useData((s) => s.recipes);
  const now = useNow(5000);
  const status = useStatus(plan ?? undefined, now);
  return tools.map((t) => toolLive(t, plan, status, recipes, now));
}

const VESSELS = new Set(["pot", "skillet", "saucepan", "wok", "dutch_oven"]);

/**
 * Edge layout. Objects line the left and right edges, poking in from off-screen: the first in each column bleeds off
 * the top, the last off the bottom, the rest spread evenly between. Small appliances go to whichever side has more
 * room, and a crowded column shrinks its objects rather than overlapping them. The table pokes down from the top.
 */
interface Slot { key: string; side: "left" | "right"; w: number; h: number; poke: number; small?: boolean }
const LOOK: Record<string, { w: number; h: number; poke: number }> = {
  book: { w: 232, h: 274, poke: 0.2 }, stove: { w: 250, h: 450, poke: 0.37 }, cook: { w: 176, h: 150, poke: -0.12 },
  fridge: { w: 250, h: 400, poke: 0.38 }, oven: { w: 270, h: 225, poke: 0.24 }, mini: { w: 108, h: 108, poke: 0.22 },
};
function layoutEdges(room: { w: number; h: number }, left: string[], right: string[], minis: string[]): Record<string, CSSProperties> {
  const col = { left: left.map((k) => ({ key: k, side: "left" as const, ...LOOK[k]! })), right: right.map((k) => ({ key: k, side: "right" as const, ...LOOK[k]! })) };
  const need = (c: Slot[]): number => c.reduce((a, x) => a + x.h, 0);
  for (const m of minis) {
    const side = need(col.right) <= need(col.left) ? "right" : "left";
    const c: Slot[] = col[side];
    c.splice(Math.max(1, c.length - 1), 0, { key: m, side, ...LOOK.mini!, small: true }); // before the last (corner) object
  }
  const out: Record<string, CSSProperties> = {};
  for (const c of [col.left, col.right] as Slot[][]) {
    if (!c.length) continue;
    const top = -0.14 * c[0]!.h;
    const bottom = room.h + 0.12 * c[c.length - 1]!.h;
    const total = need(c);
    const gaps = Math.max(1, c.length - 1);
    // shrink the whole column if it can't breathe
    const k = Math.min(1, (bottom - top - gaps * 14) / total);
    const gap = c.length > 1 ? (bottom - top - total * k) / gaps : 0;
    let y = top;
    c.forEach((x, i) => {
      const tilt = (x.side === "left" ? 1 : -1) * (i % 2 ? -1 : 1) * (x.small ? 9 : 6);
      out[x.key] = {
        top: Math.round(y),
        [x.side]: Math.round(-x.poke * x.w * k),
        ["--k" as string]: k.toFixed(3),
        ["--r" as string]: `${tilt}deg`,
        ["--in" as string]: `${x.side === "left" ? 22 : -22}px 0px`,
        transformOrigin: x.side === "left" ? "left center" : "right center",
      };
      y += x.h * k + gap;
    });
  }
  return out;
}

function Objects({ room, onboarded }: { room: { w: number; h: number }; onboarded: boolean }) {
  const tools = useTools();
  const plan = useData((s) => s.plan);
  const nRecipes = useData((s) => s.recipeOrder.length);
  const pantry = useData((s) => s.pantry);
  const fridge = pantry.filter((p) => p.qty > 0);
  const cook = useData(activeCook);
  const stove = tools.find((t) => t.tool.kind === "burner");
  const oven = tools.find((t) => t.tool.kind === "oven");
  const small = tools.filter((t) => SMALL.includes(t.tool.kind as KitchenKind) || t.tool.kind === "custom");
  const at = (ms: number): string => clock(ms);
  // before set-up, only the book and a blank card are on the counter; the rest arrives once the cook has told Nonna
  const pos = onboarded
    ? layoutEdges(room, ["book", ...(stove ? ["stove"] : []), "cook"], ["fridge", ...(oven ? ["oven"] : [])], small.map((t) => `tool:${t.tool.id}`))
    : layoutEdges(room, ["book", "cook"], [], []);
  const name = "About you"; // always, set up or not; the card page holds the name
  const card = (
    <Thing id="cook" page="cook" style={pos.cook} className="t-cook" label={name}>
      <span className="note-card" style={{ ["--c" as string]: cook?.color ?? "#c8734a" }}>
        <b>{name}</b>
      </span>
    </Thing>
  );
  const book = (
    <Thing id="book" page="book" style={pos.book} className="t-book" label="Recipes" sub={String(nRecipes)}>
      <KitchenArt kind="book" />
    </Thing>
  );
  if (!onboarded) return <>{book}{card}</>;
  return (
    <>
      <Thing id="table" page="table" className="t-table" label="Kitchen table" sub={plan && plan.recipeIds.length ? `ready at ${clock(new Date(plan.serveAt).getTime())}` : undefined}>
        <KitchenArt kind="table" state={{ w: 340, h: 240 }} />
        <TableTop />
      </Thing>
      {book}
      {stove && (
        <Thing id="stove" page={`tool:${stove.tool.id}`} style={pos.stove} className="t-stove" label="Stove" sub={stove.on ? `${stove.slots.filter((s) => s.now).length} of ${stove.slots.length} on`  : undefined}>
          <KitchenArt kind="stove" state={{ burners: stove.slots.map((s) => ({ heat: s.heat, ...(s.vessel && VESSELS.has(s.vessel) && s.now ? { vessel: s.vessel as "pot" } : {}) })) }} />
        </Thing>
      )}
      <Thing id="fridge" page="fridge" style={pos.fridge} className="t-fridge" label="Fridge" sub={String(fridge.length)}>
        <KitchenArt kind="fridge" />
      </Thing>
      {oven && (
        <Thing id="oven" page={`tool:${oven.tool.id}`} style={pos.oven} className="t-oven" label="Oven" sub={oven.on ? `${oven.tempF ?? ""}°${plan && oven.now[0] ? ` till ${at(new Date(plan.startAt).getTime() + (oven.now[0].start + oven.now[0].dur) * 60_000)}` : ""}` : undefined}>
          <KitchenArt kind="oven" state={{ on: oven.on, ...(oven.tempF ? { tempF: oven.tempF } : {}) }} />
          {oven.on && oven.tempF && <span className="oven-temp">{oven.tempF}°</span>}
        </Thing>
      )}
      {small.map((t) => (
          <Thing key={t.tool.id} id={`tool:${t.tool.id}`} page={`tool:${t.tool.id}`} style={pos[`tool:${t.tool.id}`]} className="t-mini" label={t.tool.label} sub={t.on ? "on" : undefined}>
            {t.tool.kind === "custom" ? <Gadget kind="custom" label={t.tool.label} /> : <KitchenArt kind={t.tool.kind as "air_fryer"} state={{ on: t.on }} />}
          </Thing>
        ))}
      {card}
    </>
  );
}

/** the dishes in prep, along the top of the table; + opens the book to tick more */
function Dishes() {
  const plan = useData((s) => s.plan);
  const recipes = useData((s) => s.recipes);
  const now = useNow(15_000);
  const status = useStatus(plan ?? undefined, now);
  const open = useView((v) => v.open);
  const { table } = useNonna();
  const [busy, setBusy] = useState<string | null>(null);
  if (!plan) return null;
  const remove = (id: string): void => {
    setBusy(id);
    void table({ remove: [id] }).finally(() => setBusy(null));
  };
  const ready = new Date(plan.serveAt).getTime();
  return (
    <div className="dishes" data-focus="table">
      {plan.recipeIds.map((id) => {
        const r = recipes[id];
        if (!r) return null;
        const mine = plan.tasks.filter((t) => t.recipeId === id);
        const done = mine.filter((t) => status[t.id] === "done").length;
        return (
          <div key={id} className={`dish${busy === id ? " busy" : ""}`} data-focus={`recipe:${id}`}>
            <button type="button" className="d-open" onClick={() => open(`recipe:${id}`)}>
              <span className="d-art"><DishArt art={r.art} /></span>
              <span className="d-t"><b>{r.title}</b><small>{done === mine.length ? "ready" : `${done} of ${mine.length} steps`}</small></span>
            </button>
            <button type="button" className="d-x" aria-label={`take ${r.title} off the table`} onClick={() => remove(id)}><X size={12} weight="bold" /></button>
            <i className="d-bar"><i style={{ width: `${mine.length ? (done / mine.length) * 100 : 0}%` }} /></i>
          </div>
        );
      })}
      <button type="button" className="dish add" onClick={() => open("book")} aria-label="add dishes from the book"><Plus size={18} /></button>
      <div className="ready">
        <small>ready by</small>
        <b>{clock(ready)}</b>
      </div>
    </div>
  );
}

/** a tick on a dish: ticked dishes wait above the mic for "Cook" */
export function Tick({ id }: { id: string }) {
  const on = useView((v) => v.picked.includes(id));
  return <span className={`tick${on ? " on" : ""}`} aria-hidden><Check size={14} weight="bold" /></span>;
}

/** nothing cooking, under Nonna: favourites (or the first few) to tick and cook */
function Favourites() {
  const byId = useData((s) => s.recipes);
  const order = useData((s) => s.recipeOrder);
  const recipes = order.map((id) => byId[id]).filter((r): r is Recipe => !!r);
  const picked = useView((v) => v.picked);
  const pick = useView((v) => v.pick);
  const open = useView((v) => v.open);
  const fav = recipes.filter((r) => r.favorite);
  const show = fav.length ? fav.slice(0, 4) : recipes.slice(0, 4);
  return (
    <div className="empty-table">
      <div className="plates">
        {show.map((r) => (
          <button type="button" key={r.id} className={`plate${picked.includes(r.id) ? " picked" : ""}`} aria-pressed={picked.includes(r.id)} onClick={() => pick(r.id)}>
            <span className="p-art"><DishArt art={r.art} /></span>
            <b>{r.title}</b>
            <Tick id={r.id} />
          </button>
        ))}
        {recipes.length > 0 && <button type="button" className="plate more" onClick={() => open("book")}><span className="p-art"><KitchenArt kind="book" /></span><b>The book</b></button>}
      </div>
    </div>
  );
}

/** the table page with nothing on it: dishes come from the book */
function EmptyTable() {
  const open = useView((v) => v.open);
  return (
    <div className="empty-table">
      <h2>Nothing cooking yet</h2>
      <div className="plates">
        <button type="button" className="plate more" onClick={() => open("book")}><span className="p-art"><KitchenArt kind="book" /></span><b>Open the book</b></button>
      </div>
    </div>
  );
}

/** a page opens in the style of the thing it came from: the book's spread, the fridge's insides, the cooktop… */
function Sheet() {
  const page = useView((v) => v.page);
  const open = useView((v) => v.open);
  const toolKind = useData((s) => (page?.startsWith("tool:") ? s.kitchen.tools.find((t) => t.id === page.slice(5))?.kind : undefined));
  // opening from the counter: the page grows out of the widget it came from; moving between pages just fades
  const ref = useRef<HTMLElement>(null);
  const prev = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const from = prev.current;
    prev.current = page;
    if (!el || !page) return;
    if (from) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" }); return; }
    const home = page.startsWith("recipe:") || page.startsWith("edit:") || page === "write" ? "book" : page;
    const src = document.querySelector(`.thing[data-page="${CSS.escape(home)}"] .thing-art`) ?? document.querySelector(`.thing[data-page="${CSS.escape(home)}"]`);
    const a = el.getBoundingClientRect();
    const b = src?.getBoundingClientRect();
    const start = b && b.width > 4
      ? `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width}, ${b.height / a.height})`
      : `translate(${a.width * 0.05}px, ${a.height * 0.05}px) scale(.9)`;
    el.animate([{ transform: start, opacity: 0.35, borderRadius: "28px" }, { transform: "none", opacity: 1 }], { duration: 460, easing: "cubic-bezier(.2,.8,.2,1)" });
    for (const c of el.children) (c as HTMLElement).animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: 460, easing: "ease-out" });
  }, [page]);
  useEffect(() => {
    const fn = (e: KeyboardEvent): void => { if (e.key === "Escape") open(null); };
    addEventListener("keydown", fn);
    return () => removeEventListener("keydown", fn);
  }, [open]);
  if (!page) return null;
  let body: ReactNode = null;
  let kind = "appliance";
  if (page === "table") { body = <TablePage />; kind = "table"; }
  else if (page === "book") { body = <BookPage />; kind = "book"; }
  else if (page.startsWith("recipe:")) { body = <RecipePage id={page.slice(7)} />; kind = "book"; }
  else if (page === "write" || page.startsWith("edit:")) { body = <RecipeEditor key={page} id={page === "write" ? null : page.slice(5)} />; kind = "book"; }
  else if (page === "fridge") { body = <FridgePage />; kind = "fridge"; }
  else if (page === "cook") { body = <CookPage />; kind = "card"; }
  else if (page.startsWith("tool:")) { body = <AppliancePage toolId={page.slice(5)} />; kind = toolKind === "burner" ? "stove" : toolKind === "oven" ? "oven" : "appliance"; }
  else if (page === "stove" || page === "oven") { body = <ToolByKind kind={page === "stove" ? "burner" : "oven"} />; kind = page; }
  return (
    <section ref={ref} className={`sheet sheet-${kind}`} role="dialog" key={page} style={{ transformOrigin: "0 0" }}>
      {body}
      {(page.startsWith("recipe:") || page === "write") && <button type="button" className="sheet-back" onClick={() => open("book")}>← contents</button>}
      {page.startsWith("edit:") && <button type="button" className="sheet-back" onClick={() => open(`recipe:${page.slice(5)}`)}>← back</button>}
      <button type="button" className="sheet-x" aria-label="close" onClick={() => open(null)}><X size={18} /></button>
    </section>
  );
}

function ToolByKind({ kind }: { kind: string }) {
  const id = useData((s) => s.kitchen.tools.find((t) => t.kind === kind)?.id);
  return id ? <AppliancePage toolId={id} /> : null;
}

/** the table widget's top: a sheet of paper with the dishes on it as little plates */
function TableTop() {
  const plan = useData((s) => s.plan);
  const recipes = useData((s) => s.recipes);
  const ids = plan?.recipeIds ?? [];
  return (
    <span className="tabletop">
      <span className="tt-paper">{ids.length > 0 && <i className="tt-lines" />}</span>
      <span className="tt-plates">{ids.slice(0, 4).map((id) => { const r = recipes[id]; return r ? <span key={id} className="tt-plate"><DishArt art={r.art} /></span> : null; })}</span>
    </span>
  );
}

/** the table's page: the dishes in prep and the whole timeline, on paper on the wood */
function TablePage() {
  const plan = useData((s) => s.plan);
  return (
    <div className="table-page">
      <span className="table-wood"><KitchenArt kind="table" state={{ w: 1140, h: 720 }} /></span>
      <div className="paper">
        {plan && plan.recipeIds.length ? (
          <>
            <Dishes />
            <NowCard />
            <Timeline />
          </>
        ) : (
          <EmptyTable />
        )}
      </div>
    </div>
  );
}

/** a small note on the counter: the step in your hands and how long it has left; opens the table */
function StepNote() {
  const plan = useData((s) => s.plan) ?? undefined;
  const recipes = useData((s) => s.recipes);
  const now = useNow(1000);
  const status = useStatus(plan, now);
  const open = useView((v) => v.open);
  if (!plan) return null;
  const task = currentTask(plan, status, planMin(plan, now));
  if (!task) return null;
  const { step, recipe } = stepOf(recipes, task);
  const live = status[task.id] === "active" || status[task.id] === "paused" || task.start <= planMin(plan, now);
  const ends = atMin(plan, live ? task.start + task.dur : task.start);
  const over = live && ends < now;
  return (
    <button type="button" className="step-note" onClick={() => open("table")} data-focus="table">
      <i className="tape tn1" />
      <span className="sn-art">{step?.scene && <Scene spec={step.scene} live />}</span>
      <span className="sn-t">
        <small>{live ? recipe?.title : `Next, for the ${recipe?.title.toLowerCase() ?? "dish"}`}</small>
        <b>{step?.title ?? task.label}</b>
      </span>
      {over ? (
        <span className="sn-time over"><b>done?</b><small>{Math.max(1, Math.round((now - ends) / 60_000))}m over</small></span>
      ) : (
        <span className="sn-time"><b>{mmss(ends - now)}</b><small>{live ? "left" : "to go"}</small></span>
      )}
    </button>
  );
}

/** the middle of the counter: a spot for Nonna and her input (the dock rises into it on the home screen), then
 *  the dishes to pick or the step your hands are on */
function Centre() {
  const plan = useData((s) => s.plan);
  const now = useNow(30_000);
  const cooking = !!plan && plan.tasks.length > 0 && planMin(plan, now) < plan.tasks.reduce((x, t) => Math.max(x, t.start + t.dur), 0) + 120;
  const onboarded = useData((s) => s.settings.onboarded);
  const ready = useData((s) => s.ready);
  if (!ready) return null;
  return (
    <div className={`centre${onboarded ? "" : " welcome"}`}>
      <div className="nonna-spot" />
      {onboarded && cooking ? <StepNote /> : <Favourites />}
    </div>
  );
}

/** the stage's own size in stage pixels (the window's shape at the stage's scale), so the counter fills it */
function useRoom(): { w: number; h: number } {
  const get = (): { w: number; h: number } => {
    const s = Math.min(innerWidth / 1194, innerHeight / 834);
    return { w: Math.round(innerWidth / s), h: Math.round(innerHeight / s) };
  };
  const [room, setRoom] = useState(get);
  useEffect(() => {
    const fn = (): void => setRoom(get());
    addEventListener("resize", fn);
    return () => removeEventListener("resize", fn);
  }, []);
  return room;
}

export function Kitchen() {
  const room = useRoom();
  // paint every recipe's pictures in the background, so pages open with all their pictures at once
  const recipeMap = useData((s) => s.recipes);
  useEffect(() => { warmArt(Object.values(recipeMap)); }, [recipeMap]);
  const paging = useView((v) => !!v.page);
  const open = useView((v) => v.open);
  const onboarded = useData((s) => s.settings.onboarded);
  // with a page open, a tap anywhere off it goes back to the kitchen (a tap on another widget opens that one instead)
  const away = (e: React.MouseEvent): void => {
    if (!paging) return;
    const t = e.target as HTMLElement;
    if (t.closest(".thing") || (t.closest(".sheet") && !t.classList.contains("sheet"))) return;
    open(null);
  };
  return (
    <main className={`kitchen-room${paging ? " paging" : ""}`} onClick={away}>
      <span className="counter-bg"><KitchenArt kind="counter" state={room} /></span>
      <Objects room={room} onboarded={onboarded} />
      <Centre />
      <div className="sheet-area"><Sheet /></div>
    </main>
  );
}
