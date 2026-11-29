// The TypeScript declaration shown to the model in the `run` tool description. Keep it compact.
export const API_DECLARATION = `// Your code runs as the body of an async function in a sandbox (no fs, network or timers; ~5s).
// All calls are synchronous (await is harmless). Use \`return\` for a value; console.log works. Errors throw.
// Every write is versioned and shows up on screen at once (the object that changed glows).
type Id = string; type ISO = string;
type Version = { kind: string; id: Id; v: number };
type Page = "table" | "book" | \`recipe:\${Id}\` | "fridge" | "stove" | "oven" | "cook" | \`tool:\${Id}\` | null;   // null = just the kitchen
type Scene = { vessel: "skillet"|"pot"|"sheetpan"|"bowl"|"board"|"basket"|"plate"|"dutch_oven"|"roasting_pan"|"pie_dish"|"saucepan"|"wok";
  heat?: 0|1|2|3; contents?: { kind: "liquid"|"sauce"|"mash"|"diced"|"sliced"|"pieces"|"leaves"|"item"|"batter"|"grains"; item?: string; color?: string; count?: number; browning?: number; bubbling?: boolean }[];
  utensil?: string; motion?: "stir"|"whisk"|"chop"|"flip"|"pour"|"mash"|"toss"|"baste"|"rest"|"none"; effects?: ("steam"|"sizzle"|"sparkle"|"smoke"|"bubbles"|"drip")[] };
type Cook = { id: Id; name: string; color: string; skill: "new"|"comfortable"|"confident"; prefs: string /* food likes, allergies, diets: free text */; notes: string };
type Tool = { id: Id; kind: "oven"|"burner"|"air_fryer"|"microwave"|"slow_cooker"|"pressure_cooker"|"grill"|"board"|"counter"|"custom"; label: string; slots: { id: Id; label: string }[]; convection?: boolean; maxTempF?: number; note?: string };
type FridgeItem = { item: string; qty: number; unit: string; lastSeen: ISO };
type FridgeEvent = { item: string; qty: number /* signed delta */; unit: string; source: "cook"|"shop"|"photo"|"manual"; note?: string };
type Signal = { kind: "color"|"texture"|"sound"|"temperature"|"time"|"smell"|"look"; text: string; from?: string; to?: string; value?: number };
type Step = { id: Id; title: string; task: string; purpose?: string; outcome?: string; signals: Signal[]; minutes: number; passive: boolean;
  tool?: Tool["kind"]; heat?: number; tempF?: number; after: Id[]; scene?: Scene };
type Recipe = { id: Id; title: string; blurb?: string; servings: number; totalMin: number; handsMin: number; ingredients: { item: string; qty?: number; unit?: string; note?: string }[];
  tools: string[]; tags: string[]; allergens: string[]; art: { plated?: Id; scene?: Scene; wash?: string }; steps: Step[]; favorite?: boolean; source?: string };
type StepView = { id: Id /* "<recipeId>.<stepId>" */; label: string; recipeId: Id; where: string /* "stove/fl", "oven/top", "hands" */; startsAt: ISO; endsAt: ISO; passive: boolean; state: string };
type Table = { dishes: { id: Id; title: string; done: number; steps: number }[]; readyAt: ISO; minutesToReady: number; active: StepView[]; next: StepView[]; timers: { taskId: Id; endsAt: ISO; label: string }[] } | null;
type Changed = { readyAt: ISO; dishes: Id[]; steps: number } | { table: "empty" };

declare const kitchen: {
  setUpDone(): string;   // first visit: call once the cook's card and appliances are filled in; the rest of the kitchen appears
  startOver(): { fridge: number };   // only when the cook clearly asks: clears the table, the cook, the fridge and the stars (all undoable)
  look(): { page: Page; onboarded: boolean; cook: Cook; appliances: { id: Id; kind: string; label: string; slots: Id[] }[]; table: Table; fridge: string[]; book: string[] };
};
declare const ui: {
  say(line: string, focus?: string): void;              // rarely: one line (≤8 words, once per turn) in the bar. focus glows something: "table", "book", "fridge", "stove", "oven", "cook", "step:<taskId>", "timer"
  ask(question: string, options: string[]): void;       // your main way to talk: a short question above the mic with up to 4 tappable answers; the answer is the cook's next message
  open(page: Page, o?: { step?: Id }): void;            // open a page over the kitchen (recipe pages can jump to a step); null goes back to the kitchen
};
declare const table: {                                  // the kitchen table: every dish in prep, scheduled around the cook and appliances
  get(): Table;
  plan(): unknown;                                      // the full timeline (lanes, tasks, deps) when you need detail
  add(recipeIds: Id | Id[], readyAt?: ISO): Changed;     // put dishes on the table (any time, even mid-cook); default: ready as soon as it can be
  remove(recipeIds: Id | Id[]): Changed;
  readyAt(t: ISO): Changed;  delay(minutes: number): Changed;
  extend(taskId: Id, minutes: number): Changed;         // "the turkey needs 20 more minutes"
  step(taskId: Id, state?: "pending"|"active"|"paused"|"done"|"skipped"|"blocked"): unknown;   // default "done"
  resume(taskId: Id, minutesLeft?: number): Changed;    // "I'm on the gravy now" / back after a break: carry on from this step (earlier steps done, the rest replanned from now)
  timer(taskId: Id, seconds: number, label?: string): unknown;                       // seconds = 0 cancels
  note(text: string): void;
  clear(): unknown;                                     // dinner's over: clear the table
};
declare const book: {                                   // the recipe book
  search(q?: string): { id: Id; title: string; blurb?: string; favorite: boolean; tags: string[]; allergens: string[]; totalMin: number }[];
  get(id: Id): Recipe; put(r: Recipe): Version; favorite(id: Id, on?: boolean): Version;
  remove(id: Id): Version;    // takes it out of the book (not while it's on the table); restore(id) brings it back
  restore(id: Id): Version;
};
declare const fridge: { list(): FridgeItem[]; log(events: FridgeEvent[]): { logged: number } };   // stock is derived from the log
declare const cook: {                                   // one cook at a time
  get(): Cook; update(p: Partial<Omit<Cook, "id">>): Version;   // write what you learn about them into prefs / notes
  list(): Cook[]; add(p: Partial<Omit<Cook, "id">> & { name: string }): { id: Id }; switch(id: Id): Cook;
};
declare const appliances: { get(): { tools: Tool[] }; set(tools: Tool[]): Version };
declare const history: { versions(kind: string, id: Id): { v: number; author: string; createdAt: ISO; note: string|null }[]; restore(kind: string, id: Id, v: number): Version };
declare const scene: {                                  // pictures for dishes (art.plated) and ingredients (by name)
  parts(query?: string, role?: "item"|"plated"): { matches: { id: Id; role: string; label: string; mine: boolean }[]; drawnAs?: string };
  example(id: Id, role?: "item"|"plated"): { id: Id; role: string; canvas: string; filters: string; svg: string } | { id: Id; note: string };  // an existing picture to copy the style of
  addPart(p: { id: Id; role: "item"|"plated"; label: string; svg: string /* inner SVG, see example().canvas; max 20k chars */ }): Version };
declare const photo: { view(id?: Id): { id: Id; createdAt: ISO } };   // attaches the photo so you can SEE it (default: this turn's photo, else the latest)
declare const runs: { recent(n?: number): { id: string; text: string; status: string; startedAt: ISO; touched: number }[]; undo(runId: string): { restored: number } };`;

/** flat names exposed by the host, grouped into the globals above by the sandbox prelude */
export const HOST_FUNCTIONS = [
  "kitchen.look", "kitchen.setUpDone", "kitchen.startOver",
  "ui.say", "ui.ask", "ui.open",
  "table.get", "table.plan", "table.add", "table.remove", "table.readyAt", "table.delay", "table.extend", "table.step", "table.resume", "table.timer", "table.note", "table.clear",
  "book.search", "book.get", "book.put", "book.favorite", "book.remove", "book.restore",
  "fridge.list", "fridge.log",
  "cook.get", "cook.list", "cook.update", "cook.add", "cook.switch",
  "appliances.get", "appliances.set",
  "history.versions", "history.restore",
  "scene.parts", "scene.example", "scene.addPart",
  "photo.view",
  "runs.recent", "runs.undo",
] as const;
