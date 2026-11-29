// Server data cache (not view state). Components read it through the hooks in ./hooks.ts.
// Refetches are driven by SSE `doc` / `pantry` / `cook` events and by resync after the iPad wakes.
import type { CookState, Kitchen, PantryItem, Plan, Profile, Recipe, Settings } from "@nonna/shared";
import { api } from "../lib/api";
import { setCustomParts } from "../art";

export interface DataState {
  ready: boolean;
  recipes: Record<string, Recipe>;
  recipeOrder: string[];
  profiles: Profile[];
  settings: Settings;
  kitchen: Kitchen;
  pantry: PantryItem[];
  /** the plan on the kitchen table */
  plan: Plan | null;
  cook: CookState | null;
  /** bumps when Nonna's own drawings change, so pictures redraw */
  artRev: number;
}

let state: DataState = {
  ready: false, recipes: {}, recipeOrder: [], profiles: [], settings: { onboarded: false }, kitchen: { tools: [], utensils: [] }, pantry: [], plan: null, cook: null, artRev: 0,
};
const subs = new Set<() => void>();
const set = (patch: Partial<DataState>): void => {
  state = { ...state, ...patch };
  for (const fn of subs) fn();
};

export const dataStore = {
  get: (): DataState => state,
  subscribe(fn: () => void): () => void {
    subs.add(fn);
    return () => subs.delete(fn);
  },
  async loadRecipes(): Promise<void> {
    const docs = await api.docs("recipe");
    set({ recipes: Object.fromEntries(docs.map((d) => [d.id, d.body])), recipeOrder: docs.map((d) => d.id) });
  },
  async loadParts(): Promise<void> {
    const docs = await api.docs("scene_part");
    setCustomParts(docs.map((d) => d.body));
    set({ artRev: state.artRev + 1 });
  },
  async loadProfiles(): Promise<void> {
    set({ profiles: (await api.docs("profile")).map((d) => d.body) });
  },
  async loadSettings(): Promise<void> {
    const [s] = (await api.docs("settings")).filter((d) => d.id === "app");
    set({ settings: s?.body ?? { onboarded: false } });
  },
  async loadKitchen(): Promise<void> {
    const [k] = await api.docs("kitchen");
    set({ kitchen: k?.body ?? { tools: [], utensils: [] } });
  },
  async loadPantry(): Promise<void> {
    set({ pantry: await api.pantry() });
  },
  async loadTable(): Promise<void> {
    const plan = await api.table();
    set({ plan, cook: plan ? await api.cook(plan.id) : null });
  },
  setPlan(plan: Plan | null): void {
    set({ plan });
  },
  setCook(s: CookState): void {
    if (state.plan && s.planId === state.plan.id) set({ cook: s });
  },
  async loadAll(): Promise<void> {
    await this.loadParts().catch(() => undefined); // her drawings first, so the first paint already uses them
    await Promise.allSettled([this.loadRecipes(), this.loadProfiles(), this.loadSettings(), this.loadKitchen(), this.loadPantry(), this.loadTable()]);
    set({ ready: true });
  },
  async resync(): Promise<void> {
    await this.loadAll();
  },
  async onDocChanged(kind: string): Promise<void> {
    if (kind === "recipe") await this.loadRecipes();
    else if (kind === "profile") await this.loadProfiles();
    else if (kind === "settings") await Promise.all([this.loadSettings(), this.loadTable()]);
    else if (kind === "kitchen") await this.loadKitchen();
    else if (kind === "plan") await this.loadTable();
    else if (kind === "scene_part") await this.loadParts();
  },
};

export const activeCook = (s: DataState): Profile | undefined => s.profiles.find((p) => p.id === s.settings.cookId) ?? s.profiles[0];
