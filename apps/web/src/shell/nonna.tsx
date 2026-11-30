// The app's controller: voice ⇄ turns ⇄ SSE ⇄ dock / data / view / cook session.
// Components reach it through useNonna(); they never talk to fetch or the voice engine directly.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useActorRef, useSelector } from "@xstate/react";
import type { ActorRefFrom } from "xstate";
import type { ServerEvent, TableChange } from "@nonna/shared";
import { api, Unauthorized } from "../lib/api";
import { loadVoice } from "../lib/voice";
import type { VoiceEngine } from "../voice/types";
import { dataStore } from "../data/store";
import { useData } from "../data/hooks";
import { useView } from "../stores/view";
import { claimVoice, isVoiceLeader, onVoiceLeader } from "../lib/leader";
import { dockMachine } from "../machines/dock";
import { sessionMachine } from "../machines/session";
import { cookSessionMachine } from "../machines/cookSession";
import { inspect } from "../inspector";
import { beats } from "../stores/beats";
import { chime, readMs } from "./chime";
import { ttsEnabled } from "../voice/config";

interface Nonna {
  dock: ActorRefFrom<typeof dockMachine>;
  cook: ActorRefFrom<typeof cookSessionMachine>;
  /** send words to Nonna as if spoken (buttons, option cards, typed) */
  say: (text: string, photoId?: string) => Promise<void>;
  /** "carry on from here": earlier steps done, this one starts now, the rest replanned (table.resume, like Nonna) */
  resume: (taskId: string) => Promise<void>;
  /** mark a step (table.step, the same as Nonna) */
  step: (taskId: string, state: "active" | "paused" | "done" | "skipped") => Promise<void>;
  /** add/remove dishes on the kitchen table, move the ready time */
  table: (c: Pick<TableChange, "add" | "remove" | "readyAt" | "delayMin">) => Promise<boolean>;
  /** wake the mic + audio (needs a user gesture on iPad) */
  wake: () => Promise<void>;
  toggleMic: () => Promise<void>;
  /** mic level 0..1, read every frame by the waveform (kept out of React state) */
  level: { current: number };
  unlocked: () => boolean;
}

const Ctx = createContext<Nonna | null>(null);
export const useNonna = (): Nonna => {
  const n = useContext(Ctx);
  if (!n) throw new Error("useNonna outside NonnaProvider");
  return n;
};

/** which kitchen object glows when a doc kind changes */
const GLOW: Record<string, string> = { recipe: "book", profile: "cook", kitchen: "stove", plan: "table", settings: "cook" };
/** a pause this long after you stop talking sends what you said; "never mind" throws it away */
const PAUSE_MS = 1500;
/** if you wake her and then say nothing, she stops listening quietly after this long */
const NOTHING_MS = 8000;
const DISCARD = /(^|[\s,.!?])(never ?mind|scratch that|forget it)[\s.!?]*$/i;
const opts = inspect ? { inspect } : {};

export function NonnaProvider({ children }: { children: ReactNode }) {
  const dock = useActorRef(dockMachine, opts);
  const cook = useActorRef(cookSessionMachine, opts);
  const voice = useRef<VoiceEngine | null>(null);
  const level = useRef(0);
  const unlocked = useRef(false);
  const runTouched = useRef(new Map<string, number>());
  // busy from the moment you send until every run you started has ended (so the dock never blinks out mid-work)
  const sending = useRef(0);
  const pending = useRef(new Set<string>());
  const ended = useRef(new Set<string>()); // runs that ended before /turn even answered (fast ones)
  const syncBusy = useCallback(() => dock.send({ type: "BUSY", on: sending.current > 0 || pending.current.size > 0 }), [dock]);

  const handleError = useCallback((err: unknown) => {
    if (err instanceof Unauthorized) useView.getState().set({ needPasscode: true });
    else console.warn(err);
  }, []);

  const say = useCallback(async (text: string, photoId?: string) => {
    const t = text.trim();
    if (!t) return;
    const { page, set } = useView.getState();
    set({ ask: null });
    beats.stop();
    dock.send({ type: "HEARD", text: t, final: true });
    sending.current++;
    syncBusy();
    try {
      const { runId } = await api.turn({ text: t, page, ...(photoId ? { photoId } : {}) });
      if (!ended.current.has(runId)) pending.current.add(runId);
    } catch (err) {
      handleError(err);
      dock.send({ type: "HINT", text: "Couldn’t reach Nonna. Try again" });
    } finally {
      sending.current--;
      syncBusy();
    }
  }, [dock, handleError, syncBusy]);

  const dispatch = useCallback((e: ServerEvent) => {
    const view = useView.getState();
    switch (e.type) {
      case "say":
        beats.line(e.text, e.focus);
        break;
      case "ask":
        view.set({ ask: { runId: e.runId, question: e.question, options: e.options } });
        // the question is on its card; with the voice on she also reads it out
        if (ttsEnabled()) beats.line(e.question);
        else if (isVoiceLeader()) chime("ask");
        break;
      case "open":
        view.open(e.page, e.step ?? null);
        break;
      case "doc":
        for (const [id, n] of runTouched.current) runTouched.current.set(id, n + 1);
        if (GLOW[e.kind]) view.touch(e.kind === "kitchen" ? "oven" : GLOW[e.kind]!);
        if (e.kind === "kitchen") view.touch("stove");
        void dataStore.onDocChanged(e.kind).catch(handleError);
        break;
      case "pantry":
        view.touch("fridge");
        void dataStore.loadPantry().catch(handleError);
        break;
      case "cook":
        dataStore.setCook(e.state);
        break;
      case "sketch": {
        const cur = view.sketching.filter((id) => id !== e.recipeId);
        view.set({ sketching: e.status === "queued" || e.status === "drawing" ? [...cur, e.recipeId] : cur });
        break;
      }
      case "run":
        dock.send({ type: "RUN", status: e.status });
        if (e.status === "started") { runTouched.current.set(e.runId, 0); pending.current.add(e.runId); syncBusy(); }
        if (e.status === "error") dock.send({ type: "HINT", text: "Something went wrong. Try again" });
        if (e.status === "done" || e.status === "error") {
          pending.current.delete(e.runId);
          ended.current.add(e.runId);
          if (ended.current.size > 50) ended.current.clear();
          syncBusy();
          const n = runTouched.current.get(e.runId) ?? 0;
          runTouched.current.delete(e.runId);
          if (n > 0) view.set({ undoRun: e.runId });
        }
        break;
    }
  }, [dock, handleError, syncBusy]);

  const session = useActorRef(
    sessionMachine.provide({
      actions: {
        dispatch: (_, ev: ServerEvent) => dispatch(ev),
        resync: () => {
          void dataStore.resync().catch(handleError);
          // if the run finished while we were away, don't stay "thinking"
          void api.agent().then((a) => {
            useView.getState().set({ sketching: a.sketching });
            if (!a.activeRun && !a.queued) { pending.current.clear(); syncBusy(); }
          }).catch(() => undefined);
        },
      },
    }),
    opts,
  );
  void session;

  // voice: "Hey Nonna" opens recording; a pause when you stop talking (or a tap on the mic) sends it
  const buffer = useRef("");
  const recording = useRef(false);
  /** woken before set-up: if nothing follows her name, the message is "Hello Nonna" */
  const hello = useRef(false);
  const pause = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopPause = (): void => { if (pause.current) clearTimeout(pause.current); pause.current = null; };
  const startRecording = useCallback(() => {
    beats.stop();
    buffer.current = "";
    recording.current = true;
    stopPause();
    pause.current = setTimeout(() => endRef.current(true), NOTHING_MS);
    voice.current?.setConversation(true);
    dock.send({ type: "REC", on: true });
  }, [dock]);
  const endRecording = useCallback((send: boolean) => {
    stopPause();
    const greeting = hello.current;
    hello.current = false;
    const text = buffer.current.trim() || (send && greeting ? "Hello Nonna" : "");
    buffer.current = "";
    recording.current = false;
    voice.current?.setConversation(false);
    dock.send({ type: "REC", on: false });
    if (send && text) void say(text);
    else if (!send) dock.send({ type: "HINT", text: "okay, never mind" });
  }, [dock, say]);
  const endRef = useRef(endRecording);
  endRef.current = endRecording;

  // voice engine readiness: the mic stays off until the speech models are in (or have failed, then Web Speech)
  const ready = useRef(false);
  const want = useRef(false);
  const startIfReady = useCallback(async () => {
    const v = voice.current;
    if (!v || !ready.current || !want.current || !isVoiceLeader() || v.getSnapshot().listening) return;
    try {
      await v.start();
      unlocked.current = true;
      dock.send({ type: "HINT", text: "say “Hey Nonna”" });
    } catch (err) {
      dock.send({ type: "HINT", text: "The mic is off. Tap it to start." });
      console.warn(err);
    }
  }, [dock]);

  useEffect(() => {
    let off: (() => void)[] = [];
    let alive = true;
    // ask for the mic straight away; the browser remembers the answer
    void navigator.mediaDevices?.getUserMedia({ audio: true }).then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => dock.send({ type: "HINT", text: "Nonna needs the microphone. Allow it in the address bar" }));
    void loadVoice().then((v) => {
      if (!alive) return;
      voice.current = v;
      beats.configure({
        // only the tab in front speaks (two open tabs = two voices otherwise)
        // no voice: a chime, and the line stays in the bar for as long as it takes to read
        speak: (t) => {
          if (ttsEnabled() && isVoiceLeader()) return v.speak(t);
          if (isVoiceLeader()) chime("say");
          return new Promise<void>((r) => setTimeout(r, readMs(t)));
        },
        cancel: () => v.cancelSpeech(),
        onLine: (t) => dock.send({ type: "SAID", text: t }),
      });
      const engine = (): void => {
        const s = v.getSnapshot();
        const m = s.status.models;
        const ok = s.preference === "webspeech" ? s.status.webspeech.phase !== "loading" : (m.phase === "ready" && s.active === "models") || m.phase === "error";
        const was = ready.current;
        ready.current = ok;
        dock.send({ type: "ENGINE", ready: ok, progress: m.progress, detail: m.detail });
        if (ok && !was) void startIfReady();
      };
      engine();
      want.current = true;
      void v.unlock();
      off = [
        v.subscribe(engine),
        v.on("wake", () => {
          // before set-up, her name on its own ("Hello Nonna") starts the welcome; anything said after it is an answer
          if (recording.current) return;
          hello.current = !dataStore.get().settings.onboarded;
          startRecording();
          // a greeting needs no long wait: if nothing follows, it goes as "Hello Nonna"
          if (hello.current) { stopPause(); pause.current = setTimeout(() => endRef.current(true), PAUSE_MS * 2); }
        }),
        v.on("transcript", ({ text, final }) => {
          if (!recording.current) return;
          // still talking: hold off sending
          stopPause();
          if (!final) {
            dock.send({ type: "HEARD", text: `${buffer.current} ${text}`.trim(), final: false });
            return;
          }
          const joined = `${buffer.current} ${text}`.trim();
          if (DISCARD.test(joined)) return endRecording(false);
          buffer.current = joined;
          dock.send({ type: "HEARD", text: joined, final: false });
          // a pause after this sends it
          pause.current = setTimeout(() => endRef.current(true), joined || hello.current ? PAUSE_MS : NOTHING_MS);
        }),
        v.on("heard", ({ text, final }) => dock.send({ type: "CAPTION", text, final })),
        v.on("speaking", ({ on }) => dock.send({ type: "SPEAK", on })),
        v.on("listening", ({ on }) => dock.send({ type: "LISTEN", on })),
        v.on("level", ({ rms, source }) => {
          if (source === "mic") level.current = rms;
        }),
      ];
    });
    return () => {
      alive = false;
      off.forEach((f) => f());
    };
  }, [dock, startRecording, endRecording, startIfReady]);

  /** audio needs a user gesture (iPad, Chrome autoplay): every touch re-tries until it's running */
  const wake = useCallback(async () => {
    const v = voice.current ?? (await loadVoice());
    voice.current = v;
    want.current = true;
    if (!v.getSnapshot().unlocked) await v.unlock();
    await startIfReady();
  }, [startIfReady]);

  /** mic button: idle → start recording; recording → send; Nonna talking → hush her */
  const toggleMic = useCallback(async () => {
    if (!ready.current) return;
    const v = voice.current ?? (await loadVoice());
    voice.current = v;
    await wake();
    if (!dataStore.get().settings.onboarded && !recording.current) return void say("Hello Nonna");
    if (recording.current) return endRecording(true);
    if (v.getSnapshot().speaking) return beats.stop();
    if (!v.getSnapshot().listening) await v.start();
    startRecording();
  }, [wake, startRecording, endRecording]);

  useEffect(() => {
    const fn = (): void => {
      if (!voice.current?.getSnapshot().unlocked) void wake();
    };
    addEventListener("pointerdown", fn);
    return () => removeEventListener("pointerdown", fn);
  }, [wake]);

  // recipes already being sketched when the page loads (later changes arrive as "sketch" events)
  useEffect(() => {
    void api.agent().then((a) => useView.getState().set({ sketching: a.sketching })).catch(() => undefined);
  }, []);

  // one tab owns the mic and the voice: the one most recently shown or touched
  useEffect(() => {
    claimVoice();
    const claim = (): void => { if (document.visibilityState === "visible") claimVoice(); };
    document.addEventListener("visibilitychange", claim);
    addEventListener("focus", claim);
    addEventListener("pointerdown", claim, { capture: true });
    const off = onVoiceLeader((lead) => {
      const v = voice.current;
      if (!v) return;
      if (lead) void startIfReady();
      else {
        beats.stop();
        v.stop();
        dock.send({ type: "HINT", text: "Nonna is listening in another tab" });
      }
    });
    return () => {
      off();
      document.removeEventListener("visibilitychange", claim);
      removeEventListener("focus", claim);
      removeEventListener("pointerdown", claim, { capture: true });
    };
  }, [dock, startIfReady]);

  const resume = useCallback(async (taskId: string) => {
    const plan = dataStore.get().plan;
    if (!plan) return;
    try {
      await api.act("table.resume", taskId);
      await dataStore.loadTable();
      useView.getState().set({ chainOf: null });
      useView.getState().touch("table");
    } catch (err) {
      handleError(err);
    }
  }, [handleError]);

  const step = useCallback(async (taskId: string, state: "active" | "paused" | "done" | "skipped") => {
    const plan = dataStore.get().plan;
    if (!plan) return;
    try {
      await api.act("table.step", taskId, state);
      dataStore.setCook(await api.cook(plan.id));
    } catch (err) {
      handleError(err);
    }
  }, [handleError]);

  /** the same table.* functions Nonna calls; resolves false (and logs) if the server said no */
  const table = useCallback(async (c: Pick<TableChange, "add" | "remove" | "readyAt" | "delayMin">): Promise<boolean> => {
    try {
      if (c.remove?.length) await api.act("table.remove", c.remove);
      if (c.add?.length) await api.act("table.add", c.add, c.readyAt);
      if (c.delayMin) await api.act("table.delay", c.delayMin);
      await dataStore.loadTable();
      useView.getState().touch("table");
      return true;
    } catch (err) {
      handleError(err);
      await dataStore.loadTable().catch(() => {});
      return false;
    }
  }, [handleError]);

  // timers ring through Nonna's voice
  useEffect(() => {
    const sub = cook.on("timerDone", ({ label }) => {
      beats.line(`That's the ${label} done, dear.`, "timer");
    });
    return () => sub.unsubscribe();
  }, [cook, dock]);

  // dev: ?say=… plays a turn after load (used for screenshots)
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("say");
    if (q) setTimeout(() => void say(q), 600);
  }, [say]);

  const value = useMemo<Nonna>(() => ({ dock, cook, say, step, resume, table, wake, toggleMic, level, unlocked: () => unlocked.current }), [dock, cook, say, step, resume, table, wake, toggleMic]);
  return (
    <Ctx.Provider value={value}>
      <CookSync />
      {children}
    </Ctx.Provider>
  );
}

/** Feeds the table's plan + server CookState into the cookSession actor (and re-evaluates every 20s). */
function CookSync() {
  const { cook } = useNonna();
  const plan = useData((s) => s.plan);
  const state = useData((s) => s.cook);
  useEffect(() => {
    if (!plan) return;
    const sync = (): void => cook.send({ type: "SYNC", plan, cook: state ?? undefined, now: Date.now() });
    sync();
    const t = setInterval(sync, 20_000);
    return () => clearInterval(t);
  }, [cook, plan, state]);
  return null;
}

export const useCookStatus = () => {
  const { cook } = useNonna();
  return useSelector(cook, (s) => s.context.status);
};
