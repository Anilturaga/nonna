// View state only: which page is open over the kitchen, what's highlighted, questions, overlays.
// Server data lives in data/store.ts; flows live in machines/.
import { create } from "zustand";

/** "book" | "recipe:<id>" | "fridge" | "stove" | "oven" | "cook" | "tool:<id>"; null = just the kitchen */
export type Page = string | null;
export interface Ask { runId: string; question: string; options: string[] }

interface ViewState {
  page: Page;
  /** recipe step to jump to on a recipe page */
  step: string | null;
  /** tapped timeline block: shown in the top band with its neighbours */
  chainOf: string | null;
  ask: Ask | null;
  /** run that changed docs; offers a quiet undo */
  undoRun: string | null;
  /** recipes just taken out of the book by a tap; offers a quiet undo */
  undoRecipe: string[] | null;
  /** recipes the background sketcher is drawing (or about to) */
  sketching: string[];
  /** objects that just changed (key -> time), so they glow for a moment */
  glow: Record<string, number>;
  cameraOpen: boolean;
  needPasscode: boolean;
  /** dishes ticked (under Nonna or in the book) waiting for "Cook" */
  picked: string[];
  pick: (id: string) => void;
  open: (page: Page, step?: string | null) => void;
  touch: (key: string) => void;
  set: (p: Partial<Omit<ViewState, "open" | "touch" | "set" | "pick">>) => void;
}

const parseHash = (): Page => location.hash.replace(/^#\/?/, "") || null;

export const useView = create<ViewState>()((set, get) => ({
  page: parseHash(),
  step: null,
  chainOf: null,
  ask: null,
  undoRun: null,
  undoRecipe: null,
  sketching: [],
  glow: {},
  cameraOpen: false,
  needPasscode: new URLSearchParams(location.search).has("gate"),
  picked: [],
  pick: (id) => { const p = get().picked; set({ picked: p.includes(id) ? p.filter((x) => x !== id) : [...p, id] }); },
  open: (page, step = null) => {
    if (get().page === page && get().step === step) return;
    set({ page, step });
    history.replaceState(null, "", page ? `#/${page}` : location.pathname + location.search);
  },
  touch: (key) => set({ glow: { ...get().glow, [key]: Date.now() } }),
  set: (p) => set(p),
}));

addEventListener("popstate", () => useView.setState({ page: parseHash() }));
