import type { createBrowserInspector } from "@statelyai/inspect";

type Inspect = ReturnType<typeof createBrowserInspector>["inspect"];

/** Stately browser inspector, enabled only in dev when VITE_XSTATE_INSPECT=true. */
export const inspect: Inspect | undefined =
  import.meta.env.DEV && import.meta.env.VITE_XSTATE_INSPECT === "true"
    ? (await import("@statelyai/inspect")).createBrowserInspector().inspect
    : undefined;
