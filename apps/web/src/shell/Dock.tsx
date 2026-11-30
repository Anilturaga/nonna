// The dock: Nonna sits inside the bar on the left, the mic on the right. On the home screen it sits in the middle of the counter; when a
// page opens it slides down to the bottom. Small until used: type to Nonna, or talk (it widens to show what you're
// saying), camera, mic. Her questions sit just above it with tappable answers, so nothing ever covers the kitchen.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSelector } from "@xstate/react";
import { ArrowCounterClockwise, Camera, CookingPot, Microphone, PaperPlaneRight, X } from "@phosphor-icons/react";
import { moodFor, type DockMode } from "../machines/dock";
import { NonnaFace } from "../art";
import { useNow } from "../data/hooks";
import { dataStore } from "../data/store";
import { api } from "../lib/api";
import { useView } from "../stores/view";
import { useNonna } from "./nonna";
import { readMs } from "./chime";
import { useData } from "../data/hooks";

const BARS = 7;
const FACE = { home: 72, low: 40 }; // Nonna's size in the bar: in the middle of the counter, and down at the bottom
const BAR_PAD = 4; // the bar's padding around her
const BOTTOM = 14; // the dock's gap from the bottom of the screen

/** on the home screen, how far up the dock has to rise to sit on the centre's spot (screen px) */
function useRise(home: boolean): number {
  const [dy, setDy] = useState(0);
  useLayoutEffect(() => {
    if (!home) return setDy(0);
    let raf = 0;
    const measure = (): void => {
      const spot = document.querySelector(".nonna-spot");
      if (!spot) { raf = requestAnimationFrame(measure); return; } // the centre appears once the data is in
      const s = Number(getComputedStyle(document.documentElement).getPropertyValue("--s")) || 1;
      const r = spot.getBoundingClientRect();
      setDy(r.top + r.height / 2 - (innerHeight - BOTTOM - ((FACE.home + 2 * BAR_PAD) * s) / 2));
    };
    measure();
    addEventListener("resize", measure);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", measure); };
  }, [home]);
  return dy;
}

/** Mic waveform: bars follow the live rms (read per frame from a ref, not React state). */
function Wave() {
  const { level } = useNonna();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    let smooth = 0;
    const tick = (t: number): void => {
      smooth += (level.current - smooth) * 0.25;
      const bars = ref.current?.children;
      if (bars) for (let i = 0; i < bars.length; i++) {
        const el = bars[i] as HTMLElement;
        const idle = 0.12 + 0.1 * Math.sin(t / 260 + i * 0.9);
        const v = Math.max(idle, Math.min(1, smooth * 6 * (0.6 + 0.4 * Math.sin(t / 90 + i * 1.7))));
        el.style.transform = `scaleY(${v.toFixed(3)})`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [level]);
  return <span className="wave" ref={ref} aria-hidden>{Array.from({ length: BARS }, (_, i) => <i key={i} />)}</span>;
}

function AskCard() {
  const ask = useView((v) => v.ask);
  const set = useView((v) => v.set);
  const { say } = useNonna();
  if (!ask) return null;
  return (
    <section className="ask" role="dialog" aria-label={ask.question}>
      <p>{ask.question}</p>
      {ask.options.length > 0 && (
        <div className="ask-opts">
          {ask.options.map((o) => <button type="button" key={o} className="chip" onClick={() => void say(o)}>{o}</button>)}
        </div>
      )}
      <button type="button" className="ask-x" aria-label="dismiss" onClick={() => set({ ask: null })}><X size={14} /></button>
    </section>
  );
}

function UndoChip() {
  const runId = useView((v) => v.undoRun);
  const recipeIds = useView((v) => v.undoRecipe);
  const set = useView((v) => v.set);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!runId && !recipeIds) return;
    const t = setTimeout(() => set({ undoRun: null, undoRecipe: null }), 15_000);
    return () => clearTimeout(t);
  }, [runId, recipeIds, set]);
  if (!runId && !recipeIds) return null;
  return (
    <button
      type="button"
      className="undo"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          // a recipe taken out by a tap comes back with book.restore; Nonna's changes undo by run
          if (recipeIds) for (const id of recipeIds) await api.act("book.restore", id);
          else await api.act("runs.undo", runId);
          await dataStore.resync();
        } catch (err) {
          console.warn(err);
        } finally {
          setBusy(false);
          set({ undoRun: null, undoRecipe: null });
        }
      }}
    >
      <ArrowCounterClockwise size={14} weight="light" /> undo
    </button>
  );
}

/** dishes ticked under Nonna or in the book: one button cooks them all and opens the table */
function CookChip() {
  const picked = useView((v) => v.picked);
  const set = useView((v) => v.set);
  const open = useView((v) => v.open);
  const recipes = useData((s) => s.recipes);
  const { table } = useNonna();
  const [busy, setBusy] = useState(false);
  if (!picked.length) return null;
  const names = picked.map((id) => recipes[id]?.title).filter(Boolean);
  return (
    <div className="cook-chip">
      <button
        type="button"
        className="cook-go"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            // only clear the ticks once the dishes are really on the table
            if (await table({ add: picked })) {
              set({ picked: [] });
              open("table");
            }
          } finally {
            setBusy(false);
          }
        }}
      >
        <CookingPot size={18} weight="light" /> Cook {names.length === 1 ? names[0] : `${names.length} dishes`}
      </button>
      <button type="button" className="cook-x" aria-label="untick all" onClick={() => set({ picked: [] })}><X size={13} /></button>
    </div>
  );
}

export function Dock() {
  const { dock, toggleMic, say } = useNonna();
  const mode = useSelector(dock, (s) => (typeof s.value === "object" && "mode" in s.value ? String(s.value.mode) : "idle")) as DockMode | "back";
  const caption = useSelector(dock, (s) => s.context.caption);
  const line = useSelector(dock, (s) => s.context.line);
  const hintAt = useSelector(dock, (s) => s.context.hintAt);
  const saidAt = useSelector(dock, (s) => s.context.saidAt);
  const [dismissed, setDismissed] = useState(0);
  const listening = useSelector(dock, (s) => s.context.listening);
  const recording = useSelector(dock, (s) => s.context.recording);
  const engine = useSelector(dock, (s) => s.context.engine);
  const set = useView((v) => v.set);
  const paging = useView((v) => !!v.page);
  const ready = useData((s) => s.ready);
  const home = ready && !paging;
  const dy = useRise(home);
  const now = useNow(500);
  const [typed, setTyped] = useState("");
  const [focus, setFocus] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const m: DockMode = mode === "back" ? "idle" : mode;
  const loading = !engine.ready;

  // small until it's used: it widens for typing, or to show what you're saying as you say it
  const live = caption.text && (!caption.final || now - caption.at < 3500) ? caption.text : "";
  const hearing = recording || !!live;
  // while you talk, keep the newest words in view: the line scrolls to its end
  const liveLine = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { const el = liveLine.current; if (el) el.scrollLeft = el.scrollWidth; }, [live]);
  // what Nonna just said shows in the bar while it's fresh (tap it to type instead)
  const said = line.who === "nonna" && line.text && saidAt !== dismissed && now - saidAt < readMs(line.text) ? line.text : "";
  const showSaid = !!said && !hearing && !focus && !typed;
  const wide = !loading && (focus || !!typed || hearing || showSaid);
  const send = (): void => {
    const t = typed.trim();
    if (!t) return;
    setTyped("");
    input.current?.blur();
    void say(t);
  };

  return (
    <div className={`dock-slot${home ? " home" : ""}`} style={{ ["--dy" as string]: `${home ? dy : 0}px` }}>
      <div className="dock-above">
        <CookChip />
        <AskCard />
        <UndoChip />
      </div>
      <div className={`dock m-${m}${loading ? " loading" : ""}${recording ? " rec" : ""}${wide ? " wide" : ""}`} role="region" aria-label={loading ? "Nonna's voice is getting ready" : "Nonna"} style={{ ["--p" as string]: `${Math.max(2, engine.progress * 100)}%` }}>
        <span className="dock-nonna" aria-hidden><NonnaFace mood={moodFor(m)} size={FACE.home} /></span>
        {hearing ? (
          <div className="say live" aria-live="polite">
            <span className="line" ref={liveLine}>{live ? `“${live}”` : "I’m listening…"}</span>
          </div>
        ) : (
          <form className="type" onSubmit={(e) => { e.preventDefault(); send(); }}>
            {showSaid && <button type="button" className="said" onClick={() => { setDismissed(saidAt); input.current?.focus(); }}><span>{said}</span></button>}
            <input
              ref={input}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onFocus={() => setFocus(true)}
              onBlur={() => setFocus(false)}
              placeholder={showSaid ? "" : line.who === "hint" && line.text && now - hintAt < 6000 ? line.text : "Say “Hey Nonna”"}
              aria-label="type to Nonna"
              enterKeyHint="send"
            />
          </form>
        )}
        {recording && <Wave />}
        <button type="button" className="cam" aria-label="show Nonna" onClick={() => set({ cameraOpen: true })}><Camera size={22} weight="light" /></button>
        {/* with something typed, the mic becomes send */}
        {typed.trim() && !hearing ? (
          <button type="button" className="mic send-mode" aria-label="send" onPointerDown={(e) => e.preventDefault()} onClick={send}><PaperPlaneRight size={22} weight="fill" /></button>
        ) : (
          <button type="button" disabled={loading} className={`mic${listening ? " on" : ""}${recording ? " rec" : ""}`} aria-label={recording ? "send to Nonna" : "talk to Nonna"} onClick={() => void toggleMic()}><Microphone size={24} weight="regular" /></button>
        )}
      </div>
    </div>
  );
}
