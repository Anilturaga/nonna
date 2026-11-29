// The dock: what Nonna is doing (mode) × how much room the pill takes (size).
// Touching elsewhere collapses it to mic + camera; 4s without touches brings it back. It never disappears.
import { assign, setup } from "xstate";
import type { Mood } from "../art";

export type DockEvent =
  | { type: "LISTEN"; on: boolean }
  | { type: "REC"; on: boolean }
  | { type: "ENGINE"; ready: boolean; progress: number; detail: string }
  | { type: "RUN"; status: "started" | "thinking" | "tool" | "done" | "error" }
  /** something you said is on its way to Nonna or she's still working on it (from send until her run ends) */
  | { type: "BUSY"; on: boolean }
  | { type: "SPEAK"; on: boolean }
  | { type: "CAMERA"; open: boolean }
  | { type: "HEARD"; text: string; final: boolean }
  | { type: "SAID"; text: string }
  | { type: "HINT"; text: string }
  | { type: "CAPTION"; text: string; final: boolean }
  | { type: "TOUCH_OUTSIDE" }
  | { type: "TOUCH_DOCK" };

export interface DockContext {
  /** the line shown in the pill: what you said last, or what Nonna said */
  line: { who: "you" | "nonna" | "hint"; text: string };
  listening: boolean;
  /** "Hey Nonna" heard: gathering what the user says until they pause */
  recording: boolean;
  /** live caption: whatever the mic is hearing right now (wake word or not) */
  caption: { text: string; final: boolean; at: number };
  /** voice models: until ready the mic is off and the dock shows the download */
  engine: { ready: boolean; progress: number; detail: string };
  /** Nonna is working on something you asked: the dock stays "thinking" until it's done, even after she speaks */
  busy: boolean;
  /** when the last hint arrived (hints show in the bar for a few seconds) */
  hintAt: number;
  /** when Nonna's last line arrived (it shows in the bar while it's fresh) */
  saidAt: number;
}

export const dockMachine = setup({
  types: { context: {} as DockContext, events: {} as DockEvent },
  guards: {
    listenOn: ({ event }) => event.type === "LISTEN" && event.on,
    listenOff: ({ event }) => event.type === "LISTEN" && !event.on,
    runBusy: ({ event }) => event.type === "RUN" && (event.status === "started" || event.status === "thinking" || event.status === "tool"),
    speakOn: ({ event }) => event.type === "SPEAK" && event.on,
    speakOff: ({ event }) => event.type === "SPEAK" && !event.on,
    cameraOpen: ({ event }) => event.type === "CAMERA" && event.open,
    cameraClosed: ({ event }) => event.type === "CAMERA" && !event.open,
    isListening: ({ context }) => context.listening,
    isBusy: ({ context }) => context.busy,
    busyOn: ({ event }) => event.type === "BUSY" && event.on,
    busyOff: ({ event }) => event.type === "BUSY" && !event.on,
  },
  actions: {
    heard: assign({ line: ({ event, context }) => (event.type === "HEARD" && event.text.trim() ? { who: "you" as const, text: event.text } : context.line) }),
    said: assign({ line: ({ event, context }) => (event.type === "SAID" ? { who: "nonna" as const, text: event.text } : context.line), saidAt: () => Date.now() }),
    hint: assign({ line: ({ event, context }) => (event.type === "HINT" ? { who: "hint" as const, text: event.text } : context.line), hintAt: () => Date.now() }),
    busy: assign({ busy: ({ event, context }) => (event.type === "BUSY" ? event.on : context.busy) }),
    listen: assign({ listening: ({ event, context }) => (event.type === "LISTEN" ? event.on : context.listening) }),
    caption: assign({ caption: ({ event, context }) => (event.type === "CAPTION" ? { text: event.text, final: event.final, at: Date.now() } : context.caption) }),
    engine: assign({ engine: ({ event, context }) => (event.type === "ENGINE" ? { ready: event.ready, progress: event.progress, detail: event.detail } : context.engine) }),
    rec: assign({
      recording: ({ event, context }) => (event.type === "REC" ? event.on : context.recording),
      line: ({ event, context }) => (event.type === "REC" && event.on ? { who: "you" as const, text: "" } : context.line),
    }),
  },
}).createMachine({
  id: "dock",
  type: "parallel",
  context: { line: { who: "hint", text: "" }, caption: { text: "", final: true, at: 0 }, listening: false, recording: false, engine: { ready: false, progress: 0, detail: "" }, busy: false, hintAt: 0, saidAt: 0 },
  on: {
    HEARD: { actions: "heard" },
    SAID: { actions: "said" },
    HINT: { actions: "hint" },
    LISTEN: { actions: "listen" },
    REC: { actions: "rec" },
    ENGINE: { actions: "engine" },
    CAPTION: { actions: "caption" },
  },
  states: {
    mode: {
      initial: "idle",
      states: {
        idle: {
          on: {
            LISTEN: { guard: "listenOn", target: "listening" },
            RUN: { guard: "runBusy", target: "thinking" },
            BUSY: [{ guard: "busyOn", target: "thinking", actions: "busy" }, { actions: "busy" }],
            SPEAK: { guard: "speakOn", target: "speaking" },
            CAMERA: { guard: "cameraOpen", target: "camera" },
          },
        },
        listening: {
          on: {
            LISTEN: { guard: "listenOff", target: "idle" },
            RUN: { guard: "runBusy", target: "thinking" },
            BUSY: [{ guard: "busyOn", target: "thinking", actions: "busy" }, { actions: "busy" }],
            SPEAK: { guard: "speakOn", target: "speaking" },
            CAMERA: { guard: "cameraOpen", target: "camera" },
          },
        },
        thinking: {
          on: {
            // stays until everything you asked is done (BUSY off), not until the first run event that says "done"
            BUSY: [{ guard: "busyOff", target: "back", actions: "busy" }, { actions: "busy" }],
            SPEAK: { guard: "speakOn", target: "speaking" },
            CAMERA: { guard: "cameraOpen", target: "camera" },
          },
        },
        speaking: {
          on: {
            SPEAK: { guard: "speakOff", target: "back" },
            BUSY: { actions: "busy" },
            CAMERA: { guard: "cameraOpen", target: "camera" },
          },
        },
        camera: {
          on: { CAMERA: { guard: "cameraClosed", target: "back" }, BUSY: { actions: "busy" } },
        },
        /** transient: back to thinking if she's still working, else listening if the mic is on */
        back: { always: [{ guard: "isBusy", target: "thinking" }, { guard: "isListening", target: "listening" }, { target: "idle" }] },
      },
    },
    size: {
      initial: "expanded",
      states: {
        expanded: { on: { TOUCH_OUTSIDE: "collapsed" } },
        collapsed: {
          after: { 4000: "expanded" },
          on: {
            TOUCH_OUTSIDE: { target: "collapsed", reenter: true },
            TOUCH_DOCK: "expanded",
            SPEAK: { guard: "speakOn", target: "expanded" },
          },
        },
      },
    },
  },
});

export type DockMode = "idle" | "listening" | "thinking" | "speaking" | "camera";
export const moodFor = (mode: DockMode): Mood =>
  mode === "speaking" ? "talk" : mode === "listening" ? "listen" : mode === "thinking" ? "think" : "idle";
