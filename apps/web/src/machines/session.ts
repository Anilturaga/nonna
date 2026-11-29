// The server session: one SSE stream of ServerEvent, with backoff reconnects.
// iPad Safari drops SSE while the screen sleeps, so on `visible` we reconnect and resync every doc we hold.
// Events are numbered; a reconnect asks for everything after the last one seen, so nothing Nonna did is missed.
import { assign, fromCallback, setup } from "xstate";
import { ServerEvent } from "@nonna/shared";

export type SessionEvent =
  | { type: "OPEN" }
  | { type: "ERROR" }
  | { type: "SERVER"; event: ServerEvent }
  | { type: "VISIBLE" }
  | { type: "HIDDEN" };

let lastId: number | null = null;
const stream = fromCallback<SessionEvent>(({ sendBack }) => {
  const es = new EventSource(lastId === null ? "/api/events" : `/api/events?since=${lastId}`, { withCredentials: true });
  es.addEventListener("hello", (m: MessageEvent<string>) => {
    // a fresh page starts from now; a reconnect keeps its place (the server replays what was missed)
    if (lastId === null) lastId = Number(m.data) || 0;
  });
  es.onopen = () => sendBack({ type: "OPEN" });
  es.onerror = () => {
    es.close();
    sendBack({ type: "ERROR" });
  };
  es.onmessage = (m: MessageEvent<string>) => {
    const id = Number(m.lastEventId);
    if (Number.isFinite(id) && id > 0) {
      if (lastId !== null && id <= lastId) return; // already handled
      lastId = id;
    }
    try {
      const r = ServerEvent.safeParse(JSON.parse(m.data));
      if (r.success) sendBack({ type: "SERVER", event: r.data });
      else console.warn("[session] unknown event", r.error.message);
    } catch {
      /* keep-alive comments, partial lines */
    }
  };
  return () => es.close();
});

const visibility = fromCallback<SessionEvent>(({ sendBack }) => {
  const fn = (): void => sendBack({ type: document.visibilityState === "visible" ? "VISIBLE" : "HIDDEN" });
  document.addEventListener("visibilitychange", fn);
  addEventListener("pageshow", fn);
  return () => {
    document.removeEventListener("visibilitychange", fn);
    removeEventListener("pageshow", fn);
  };
});

export const sessionMachine = setup({
  types: { context: {} as { retries: number }, events: {} as SessionEvent },
  actors: { stream, visibility },
  actions: {
    /** provided by the app: route a server event to the dock, data, voice, panels */
    dispatch: (_, _e: ServerEvent) => undefined,
    /** provided by the app: refetch everything we hold */
    resync: () => undefined,
  },
  delays: { backoff: ({ context }) => Math.min(30_000, 1000 * 2 ** context.retries) },
}).createMachine({
  id: "session",
  context: { retries: 0 },
  invoke: [{ src: "visibility" }],
  on: {
    SERVER: { actions: { type: "dispatch", params: ({ event }) => event.event } },
  },
  initial: "live",
  states: {
    live: {
      invoke: { src: "stream" },
      initial: "connecting",
      states: {
        connecting: { on: { OPEN: { target: "open", actions: assign({ retries: 0 }) } } },
        open: {},
      },
      on: {
        ERROR: "waiting",
        HIDDEN: "asleep",
        VISIBLE: { target: "live", reenter: true, actions: "resync" },
      },
    },
    waiting: {
      entry: assign({ retries: ({ context }) => context.retries + 1 }),
      after: { backoff: { target: "live", actions: "resync" } },
      on: { VISIBLE: { target: "live", actions: "resync" }, HIDDEN: "asleep" },
    },
    asleep: {
      on: { VISIBLE: { target: "live", actions: ["resync", assign({ retries: 0 })] } },
    },
  },
});
