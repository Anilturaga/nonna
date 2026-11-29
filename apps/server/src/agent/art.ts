// The picture catalogue Nonna can search: our built-in kit (the same code the web draws with) plus the parts she drew
// herself (scene_part docs). `example` shows her one as SVG so a new drawing can match the look.
import { resolve } from "node:path";
import { docs } from "../repo";

// the bits of web/src/art/kit we use (typed by hand so the server's type build doesn't pull the web app in)
type Kit = {
  items: { ITEM_NAMES: string[]; resolveItem(n: string): string; itemParts(n: string, seed?: number): { defs: string; body: string } };
  custom: {
    setCustom(list: { id: string; role: "item" | "vessel" | "utensil" | "plated"; label: string; svg: string }[]): void;
    customFor(name: string, role: "item" | "plated"): { id: string } | undefined;
  };
  dishes: { PLATED: Record<string, (seed?: number) => string>; platedFor(k: string): ((seed?: number) => string) | undefined };
};
// loaded by path at startup
const dir = resolve(import.meta.dir, "../../../web/src/art/kit");
const kit: Kit | null = await Promise.all([import(resolve(dir, "items.ts")), import(resolve(dir, "dishes.ts")), import(resolve(dir, "custom.ts"))])
  .then(([items, dishes, custom]) => ({ items, dishes, custom }) as Kit)
  .catch((err) => { console.warn("[art] built-in kit not found; only Nonna's own drawings are listed", err); return null; });

export interface PartInfo { id: string; role: "item" | "plated" | "vessel" | "utensil"; label: string; mine: boolean }
const MAX_EXAMPLE = 16_000;

function all(): PartInfo[] {
  const builtIn: PartInfo[] = kit
    ? [...kit.items.ITEM_NAMES.filter((n) => n !== "jar").map((id) => ({ id, role: "item" as const, label: id, mine: false })),
       ...Object.keys(kit.dishes.PLATED).map((id) => ({ id, role: "plated" as const, label: id.replace(/_/g, " "), mine: false }))]
    : [];
  const mine: PartInfo[] = docs.list("scene_part").map((d) => ({ id: d.body.id, role: d.body.role, label: d.body.label, mine: true }));
  return [...mine, ...builtIn];
}

/** pictures whose id or label matches any word of the query; also what a name would be drawn as today */
export function findParts(query?: string, role?: PartInfo["role"]): { matches: PartInfo[]; drawnAs?: string } {
  const list = all().filter((p) => !role || p.role === role);
  kit?.custom.setCustom(docs.list("scene_part").map((d) => d.body)); // so drawnAs sees her drawings the way the web does
  if (!query?.trim()) return { matches: list };
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const hit = (p: PartInfo): boolean => words.some((w) => p.id.includes(w) || p.label.toLowerCase().includes(w) || w.includes(p.id));
  const matches = list.filter(hit);
  // the web falls back to a near match ("shallot" is drawn as an onion; an unknown dish gets a plain plate)
  const drawnAs = role === "plated"
    ? platedName(query)
    : kit ? itemName(query) : undefined;
  return { matches, ...(drawnAs ? { drawnAs: drawnAs === "jar" ? "a plain jar (no picture)" : drawnAs } : {}) };
}

/** which picture an ingredient name gets today: ours, hers, or the plain jar */
function itemName(name: string): string {
  const k = name.toLowerCase().trim();
  const mine = kit!.items.ITEM_NAMES.includes(k) ? undefined : kit!.custom.customFor(name, "item");
  return mine ? `${mine.id} (yours)` : kit!.items.resolveItem(name);
}

/** which picture a dish name gets today: ours, hers, or none */
function platedName(name: string): string {
  const f = kit?.dishes.platedFor(name);
  if (!f) return "a plain plate (no picture)";
  const ours = Object.entries(kit!.dishes.PLATED).find(([, g]) => g === f)?.[0];
  return ours ?? "one you drew";
}

/** one existing picture as SVG to learn the style from */
export function examplePart(id: string, role?: "item" | "plated"): { id: string; role: string; canvas: string; filters: string; svg: string } | { id: string; note: string } {
  const filters = "blur filters you can use without defining: url(#b05) url(#b1) url(#b3) url(#b6)";
  const mine = docs.get("scene_part", id)?.body;
  if (mine && (!role || mine.role === role)) return { id, role: mine.role, canvas: canvasFor(mine.role), filters, svg: mine.svg };
  if (role !== "plated" && kit?.items.ITEM_NAMES.includes(id)) {
    const p = kit.items.itemParts(id, 3);
    return { id, role: "item", canvas: canvasFor("item"), filters, svg: `${p.defs ? `<defs>${p.defs}</defs>` : ""}${p.body}` };
  }
  const plated = kit?.dishes.PLATED[id];
  if (plated) {
    const full = plated(3);
    if (full.length > MAX_EXAMPLE) {
      const small = Object.keys(kit!.dishes.PLATED).filter((k) => kit!.dishes.PLATED[k]!(3).length <= MAX_EXAMPLE);
      return { id, note: `that one is too detailed to show; look at ${small.join(", ")}` };
    }
    // the inner markup, without our wrapper and the shared filters
    const inner = full.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "").replace(/<filter id="b(6|3|1|05)"[\s\S]*?<\/filter>/g, "");
    return { id, role: "plated", canvas: canvasFor("plated"), filters, svg: inner };
  }
  return { id, note: "no picture with that id; search with scene.parts(query)" };
}

const canvasFor = (role: string): string => role === "item"
  ? "inner SVG drawn around 0,0 in a ~40-unit box (about -18..18), overhead, light from the top left"
  : "inner SVG in a 300x300 box: the dish on its plate or in its dish, centred on 150,150, overhead, light from the top left";

/** what a recipe is missing: a dish picture, and pictures for ingredients that would show as a plain jar */
export function missingPictures(r: { title: string; art: { plated?: string | undefined; scene?: unknown; imageAssetId?: string | undefined }; ingredients: { item: string }[] }): { dish: boolean; items: string[] } {
  if (!kit) return { dish: false, items: [] };
  kit.custom.setCustom(docs.list("scene_part").map((d) => d.body));
  const dish = !r.art.imageAssetId && !r.art.scene && !(r.art.plated && kit.dishes.platedFor(r.art.plated));
  const items = [...new Set(r.ingredients.map((i) => i.item.toLowerCase().trim()))].filter((n) => itemName(n) === "jar");
  return { dish, items };
}
