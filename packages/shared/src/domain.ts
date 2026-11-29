// Domain contract shared by server, codemode sandbox API and web. Every agent-facing write is validated against these.
import { z } from "zod";

export const Id = z.string().min(1).max(80);

// ---------- scene primitives (what the agent composes; rendered by web/src/art) ----------
export const VesselKind = z.enum(["skillet", "pot", "sheetpan", "bowl", "board", "basket", "plate", "dutch_oven", "roasting_pan", "pie_dish", "saucepan", "wok"]);
export const ContentKind = z.enum(["liquid", "sauce", "mash", "diced", "sliced", "pieces", "leaves", "item", "batter", "grains"]);
export const UtensilKind = z.enum(["spatula", "spoon", "whisk", "knife", "tongs", "masher", "thermometer", "ladle", "peeler", "rolling_pin"]);
export const MotionKind = z.enum(["stir", "whisk", "chop", "flip", "pour", "mash", "toss", "baste", "rest", "none"]);
export const EffectKind = z.enum(["steam", "sizzle", "sparkle", "smoke", "bubbles", "drip"]);

export const SceneContent = z.object({
  kind: ContentKind,
  /** item name from the parts registry when kind is item/diced/sliced/pieces (e.g. "carrot") */
  item: z.string().optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  count: z.number().int().min(1).max(60).optional(),
  /** 0 raw .. 1 deeply browned */
  browning: z.number().min(0).max(1).optional(),
  bubbling: z.boolean().optional(),
  scale: z.number().min(0.2).max(4).optional(),
});
export const SceneSpec = z.object({
  vessel: VesselKind,
  heat: z.number().int().min(0).max(3).optional(),
  contents: z.array(SceneContent).max(6).default([]),
  utensil: UtensilKind.optional(),
  motion: MotionKind.optional(),
  effects: z.array(EffectKind).max(4).optional(),
  seed: z.number().int().optional(),
});
export type SceneSpec = z.infer<typeof SceneSpec>;
export type SceneContent = z.infer<typeof SceneContent>;

/** A part the agent built itself; auto-registered as a versioned `scene_part` doc. SVG is sanitised server-side. */
export const ScenePart = z.object({
  id: Id,
  role: z.enum(["item", "vessel", "utensil", "plated"]),
  label: z.string(),
  /** inner SVG drawn around 0,0 in a ~40px box (items), or in the 300x300 dish box centred on 150,150 (plated) */
  svg: z.string().max(20_000),
  defaultColor: z.string().optional(),
});
export type ScenePart = z.infer<typeof ScenePart>;

/** How a dish is pictured: a plated SVG composition, or a generated painting (asset id) with the SVG as fallback. */
export const DishArt = z.object({
  plated: z.string().optional(), // id of a plated-dish primitive, e.g. "roast_turkey"
  scene: SceneSpec.optional(),
  imageAssetId: z.string().optional(),
  wash: z.string().optional(), // background wash colour
});
export type DishArt = z.infer<typeof DishArt>;

// ---------- the cook & kitchen ----------
/** A cook. One cooks at a time (settings.cookId); notes hold anything Nonna should remember about them. */
export const Profile = z.object({
  id: Id,
  name: z.string(),
  color: z.string().default("#c8734a"),
  skill: z.enum(["new", "comfortable", "confident"]).default("comfortable"),
  /** food preferences, allergies, diets, dislikes — free text */
  prefs: z.string().default(""),
  /** anything else worth remembering about this cook */
  notes: z.string().default(""),
});
export type Profile = z.infer<typeof Profile>;

/** App-wide settings (doc id "app"). */
export const Settings = z.object({
  cookId: Id.optional(),
  /** the plan on the kitchen table right now */
  planId: Id.optional(),
  onboarded: z.boolean().default(false),
});
export type Settings = z.infer<typeof Settings>;

export const ToolKind = z.enum(["oven", "burner", "air_fryer", "microwave", "slow_cooker", "pressure_cooker", "grill", "board", "counter", "custom"]);
export const KitchenTool = z.object({
  id: Id,
  kind: ToolKind,
  label: z.string(),
  /** sub-slots: oven racks, burner positions, cutting boards */
  slots: z.array(z.object({ id: Id, label: z.string() })).default([]),
  convection: z.boolean().optional(),
  maxTempF: z.number().optional(),
  note: z.string().optional(),
});
export const Kitchen = z.object({ tools: z.array(KitchenTool), utensils: z.array(z.string()).default([]) });
export type Kitchen = z.infer<typeof Kitchen>;
export type KitchenTool = z.infer<typeof KitchenTool>;

// ---------- pantry (append-only events; current stock derived) ----------
export const PantryEvent = z.object({
  item: z.string(),
  qty: z.number(), // signed delta
  unit: z.string(),
  source: z.enum(["cook", "shop", "photo", "manual", "leftover"]),
  confidence: z.number().min(0).max(1).default(1),
  note: z.string().optional(),
  at: z.string().optional(), // ISO; defaults to now
});
export type PantryEvent = z.infer<typeof PantryEvent>;
export const PantryItem = z.object({
  item: z.string(),
  qty: z.number(),
  unit: z.string(),
  lastSeen: z.string(),
  /** decays with age since last seen; leftovers from last night ~0.9 */
  confidence: z.number(),
  leftover: z.boolean(),
});
export type PantryItem = z.infer<typeof PantryItem>;

// ---------- recipes ----------
export const Signal = z.object({
  kind: z.enum(["color", "texture", "sound", "temperature", "time", "smell", "look"]),
  text: z.string(),
  from: z.string().optional(), // colour hex for color signals
  to: z.string().optional(),
  value: z.number().optional(), // °F for temperature, seconds for time
});
export type Signal = z.infer<typeof Signal>;

export const RecipeStep = z.object({
  id: Id,
  title: z.string(), // "Whisk the gravy"
  task: z.string(), // one sentence, what to do
  purpose: z.string().optional(), // why
  outcome: z.string().optional(), // what done looks like
  signals: z.array(Signal).max(3).default([]),
  minutes: z.number().min(0),
  /** passive = unattended (oven, resting); frees the cook */
  passive: z.boolean().default(false),
  tool: ToolKind.optional(),
  heat: z.number().int().min(0).max(3).optional(),
  tempF: z.number().optional(),
  after: z.array(Id).default([]), // step ids within the recipe
  scene: SceneSpec.optional(),
});
export type RecipeStep = z.infer<typeof RecipeStep>;

export const Ingredient = z.object({ item: z.string(), qty: z.number().optional(), unit: z.string().optional(), note: z.string().optional() });
export const Recipe = z.object({
  id: Id,
  title: z.string(),
  blurb: z.string().optional(),
  servings: z.number().int().min(1),
  totalMin: z.number(),
  handsMin: z.number(),
  ingredients: z.array(Ingredient),
  tools: z.array(ToolKind).default([]),
  tags: z.array(z.string()).default([]), // vegetarian, gluten-free...
  allergens: z.array(z.string()).default([]),
  art: DishArt,
  steps: z.array(RecipeStep),
  source: z.string().optional(),
  favorite: z.boolean().optional(),
});
export type Recipe = z.infer<typeof Recipe>;

// ---------- plans (the timeline) ----------
export const Lane = z.object({
  id: Id,
  label: z.string(),
  kind: z.enum(["person", "tool"]),
  profileId: Id.optional(),
  toolId: Id.optional(),
  sub: z.array(z.object({ id: Id, label: z.string() })).default([]),
});
export const PlanTask = z.object({
  id: Id,
  recipeId: Id,
  stepId: Id,
  label: z.string(),
  lane: Id,
  sub: Id.optional(),
  /** person lane id doing an active task (lane/sub say where it happens: a tool slot, or the person lane itself) */
  who: Id.optional(),
  /** minutes from plan.startAt */
  start: z.number(),
  dur: z.number(),
  passive: z.boolean().default(false),
  heat: z.number().int().min(0).max(3).optional(),
  tempF: z.number().optional(),
});
export const PlanDep = z.object({ from: Id, to: Id, type: z.enum(["after", "frees"]).default("after") });
export const Plan = z.object({
  id: Id,
  title: z.string(),
  recipeIds: z.array(Id),
  profileIds: z.array(Id).default([]),
  startAt: z.string(), // ISO
  serveAt: z.string(), // ISO
  lanes: z.array(Lane),
  tasks: z.array(PlanTask),
  deps: z.array(PlanDep),
});
export type Plan = z.infer<typeof Plan>;
export type PlanTask = z.infer<typeof PlanTask>;
export type Lane = z.infer<typeof Lane>;

// ---------- cook session (derived from append-only cook_events) ----------
export const CookEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start"), planId: Id }),
  z.object({ type: z.literal("step"), taskId: Id, state: z.enum(["pending", "active", "paused", "done", "skipped", "blocked"]) }),
  z.object({ type: z.literal("timer"), taskId: Id, endsAt: z.string(), label: z.string() }),
  z.object({ type: z.literal("timer_cancel"), taskId: Id }),
  z.object({ type: z.literal("note"), text: z.string(), photoId: Id.optional() }),
  z.object({ type: z.literal("finish") }),
]);
export type CookEvent = z.infer<typeof CookEvent>;
export const CookState = z.object({
  planId: Id,
  startedAt: z.string(),
  steps: z.record(z.string(), z.enum(["pending", "active", "paused", "done", "skipped", "blocked"])),
  timers: z.array(z.object({ taskId: Id, endsAt: z.string(), label: z.string() })),
  finished: z.boolean(),
});
export type CookState = z.infer<typeof CookState>;

// ---------- versioned docs ----------
export const DocKind = z.enum(["profile", "kitchen", "recipe", "plan", "scene_part", "settings"]);
export type DocKind = z.infer<typeof DocKind>;
export const DocBodies = {
  profile: Profile,
  kitchen: Kitchen,
  recipe: Recipe,
  plan: Plan,
  scene_part: ScenePart,
  settings: Settings,
} as const satisfies Record<DocKind, z.ZodType>;
export type DocBody<K extends DocKind> = z.infer<(typeof DocBodies)[K]>;

export const VersionInfo = z.object({
  kind: DocKind,
  id: Id,
  v: z.number().int(),
  author: z.enum(["user", "agent", "system"]),
  runId: z.string().nullable(),
  deleted: z.boolean(),
  createdAt: z.string(),
  note: z.string().nullable(),
});
export type VersionInfo = z.infer<typeof VersionInfo>;
export type Doc<K extends DocKind = DocKind> = VersionInfo & { kind: K; body: DocBody<K> };
