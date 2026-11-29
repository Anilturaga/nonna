// Overhead hi-fi art (see STYLE.md). Generates SVG strings from the kit; memoised per props.
import { memo, useMemo } from "react";
import type { DishArt as DishArtSpec, SceneSpec } from "@nonna/shared";
import { hashSeed, svg } from "./kit/core";
import { platedFor, PLATED } from "./kit/dishes";
import { ITEM_NAMES, itemParts } from "./kit/items";
import { setCustom, type CustomPart } from "./kit/custom";
import { useData } from "../data/hooks";
import { sceneSvg } from "./kit/scene";
import { faceSvg, type FaceMood } from "./kit/face";
import { airFryerSvg, bookSvg, counterSvg, fridgeSvg, grillSvg, microwaveSvg, ovenSvg, pressureCookerSvg, slowCookerSvg, stoveSvg, tableSvg, type FridgeState, type OvenState, type StoveBurner } from "./kit/kitchen";
import "./art.css";

// Each painting is handed to the browser as an image, not live SVG: it's rasterised once and reused, instead of
// thousands of nodes and blur filters being repainted on every scroll and animation (very slow on an iPad).
const urls = new Map<string, string>();
const toUrl = (html: string): string => {
  let u = urls.get(html);
  if (!u) {
    u = URL.createObjectURL(new Blob([html.includes("xmlns=") ? html : html.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"')], { type: "image/svg+xml" }));
    if (urls.size > 600) urls.clear(); // a cooking session draws a few hundred at most
    urls.set(html, u);
  }
  return u;
};
const Html = ({ html, className, size, live }: { html: string; className: string; size?: number | undefined; live?: boolean | undefined }) =>
  live ? (
    // the one picture that moves (the step you're on): live SVG so its steam and stirring animate
    <span className={`nk ${className}`} style={size ? { width: size, height: size } : undefined} dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span className={`nk ${className}`} style={size ? { width: size, height: size } : undefined}>
      <img src={toUrl(html)} alt="" draggable={false} decoding="sync" />
    </span>
  );

// Each painting is drawn once and shared: the same spec always gives the same SVG, wherever it's shown.
const drawn = new Map<string, string>();
let customIds: string[] = [];
/** Nonna's own drawings (scene_part docs): pictures named like them redraw with hers */
export function setCustomParts(list: CustomPart[]): void {
  setCustom(list);
  customIds = list.map((p) => `${p.role}:${p.id}`);
  drawn.clear();
}
const once = (key: string, draw: () => string): string => {
  let h = drawn.get(key);
  if (h === undefined) { h = draw(); if (drawn.size > 1500) drawn.clear(); drawn.set(key, h); }
  return h;
};
const sceneHtml = (spec: SceneSpec, q?: number): string => once(`s${q ?? ""}${JSON.stringify(spec)}`, () => sceneSvg(spec, q));
const dishHtml = (art: DishArtSpec): string => once(`d${JSON.stringify(art)}`, () => {
  const plated = art.plated ? platedFor(art.plated) : undefined;
  return plated ? plated(art.plated ? (hashSeed(art.plated) % 97) + 1 : undefined) : sceneSvg(art.scene ?? { vessel: "plate", contents: [] });
});
const itemHtml = (item: string): string => once(`i${item}`, () => { const p = itemParts(item, hashSeed(item)); return svg(p.defs, `<g transform="translate(24,24)">${p.body}</g>`, "0 0 48 48"); });

/**
 * Paint and decode every recipe's pictures ahead of time (dishes, step scenes, ingredients), a few at a time while
 * the browser is idle, so opening the book or the table shows them all at once instead of popping in batches.
 */
const warmed = new Set<string>();
const keep: HTMLImageElement[] = [];
export function warmArt(recipes: { art: DishArtSpec; steps: { scene?: SceneSpec | undefined }[]; ingredients: { item: string }[] }[]): void {
  const jobs: (() => string)[] = [];
  for (const r of recipes) {
    if (!r.art.imageAssetId) jobs.push(() => dishHtml(r.art));
    for (const st of r.steps) if (st.scene) { const sc = st.scene; jobs.push(() => sceneHtml(sc)); }
    for (const i of r.ingredients) jobs.push(() => itemHtml(i.item));
  }
  const idle = (fn: () => void): void => { const w = window as Window & { requestIdleCallback?: (cb: () => void) => void }; if (w.requestIdleCallback) w.requestIdleCallback(fn); else setTimeout(fn, 30); };
  const step = (): void => {
    const t0 = performance.now();
    while (jobs.length && performance.now() - t0 < 12) {
      const html = jobs.shift()!();
      const url = toUrl(html);
      if (warmed.has(url)) continue;
      warmed.add(url);
      const im = new Image();
      im.src = url;
      void im.decode().catch(() => {});
      keep.push(im);
      if (keep.length > 800) keep.splice(0, 200);
    }
    if (jobs.length) idle(step);
  };
  idle(step);
}

export const Scene = memo(function Scene({ spec, className, progress, live }: { spec: SceneSpec; className?: string; progress?: number; live?: boolean }) {
  const key = JSON.stringify(spec);
  // progress is quantised so the SVG regenerates ~20 times across a step, not every frame
  const q = progress === undefined ? undefined : Math.round(progress * 20) / 20;
  const rev = useData((s) => s.artRev);
  const html = useMemo(() => sceneHtml(spec, q), [key, q, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Html html={html} className={`nk-scene ${className ?? ""}`} live={live} />;
});

export const DishArt = memo(function DishArt({ art, className }: { art: DishArtSpec; className?: string }) {
  const key = JSON.stringify(art);
  const rev = useData((s) => s.artRev);
  const html = useMemo(() => (art.imageAssetId ? "" : dishHtml(art)), [key, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  // an uploaded photo is already an image
  if (art.imageAssetId) return <span className={`nk nk-dish ${className ?? ""}`}><img src={`/api/assets/${encodeURIComponent(art.imageAssetId)}`} alt="" draggable={false} /></span>;
  return <Html html={html} className={`nk-dish ${className ?? ""}`} />;
});

export const ItemIcon = memo(function ItemIcon({ item, size, muted }: { item: string; size?: number; muted?: boolean }) {
  const rev = useData((s) => s.artRev);
  const html = useMemo(() => itemHtml(item), [item, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Html html={html} className={`nk-icon${muted ? " muted" : ""}`} size={size ?? 28} />;
});

export const listParts = (): { items: string[]; vessels: string[]; utensils: string[]; plated: string[] } => ({
  items: [...ITEM_NAMES, ...customIds.filter((k) => k.startsWith("item:")).map((k) => k.slice(5))],
  vessels: ["skillet", "wok", "saucepan", "pot", "dutch_oven", "sheetpan", "roasting_pan", "board", "basket", "plate", "pie_dish", "bowl"],
  utensils: ["whisk", "spoon", "spatula", "ladle", "tongs", "knife", "masher", "thermometer", "peeler", "rolling_pin"],
  plated: [...Object.keys(PLATED), ...customIds.filter((k) => k.startsWith("plated:")).map((k) => k.slice(7))],
});

/** Nonna's painted portrait (kit/face.ts). */
export const NonnaFace = memo(function NonnaFace({ mood, size }: { mood: FaceMood; size?: number }) {
  const s = size ?? 46;
  const html = useMemo(() => faceSvg(mood), [mood]);
  return <span className={`art-face nf mood-${mood}`} style={{ width: s, height: s, display: "block" }} dangerouslySetInnerHTML={{ __html: html }} />;
});

/** State per kitchen object kind (kit/kitchen.ts). */
export interface KitchenStateMap {
  stove: { burners: StoveBurner[] };
  oven: OvenState;
  fridge: FridgeState;
  book: Record<string, never> | undefined;
  air_fryer: { on: boolean };
  microwave: { on: boolean };
  slow_cooker: { on: boolean };
  pressure_cooker: { on: boolean };
  grill: { on: boolean };
  table: { w: number; h: number };
  counter: { w: number; h: number };
}
export type KitchenKind = keyof KitchenStateMap;
export type KitchenArtProps = { [K in KitchenKind]: { kind: K; state?: KitchenStateMap[K]; className?: string } }[KitchenKind];

function kitchenSvg(p: KitchenArtProps): string {
  switch (p.kind) {
    case "stove": return stoveSvg(p.state?.burners ?? [{ heat: 0 }, { heat: 0 }, { heat: 0 }, { heat: 0 }]);
    case "oven": return ovenSvg(p.state ?? { on: false });
    case "fridge": return fridgeSvg(p.state ?? {});
    case "book": return bookSvg();
    case "air_fryer": return airFryerSvg(!!p.state?.on);
    case "microwave": return microwaveSvg(!!p.state?.on);
    case "slow_cooker": return slowCookerSvg(!!p.state?.on);
    case "pressure_cooker": return pressureCookerSvg(!!p.state?.on);
    case "grill": return grillSvg(!!p.state?.on);
    case "table": return tableSvg(Math.round(p.state?.w ?? 820), Math.round(p.state?.h ?? 560));
    case "counter": return counterSvg(Math.round(p.state?.w ?? 1194), Math.round(p.state?.h ?? 834));
  }
}

/** Painted kitchen object (stove, oven, fridge, cookbook, small appliances, table, counter). The svg fills the box. */
export const KitchenArt = memo(function KitchenArt(props: KitchenArtProps) {
  const key = props.kind + JSON.stringify(props.state ?? null);
  const html = useMemo(() => once(`k${key}`, () => kitchenSvg(props)), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Html html={html} className={`nk-kitchen nk-${props.kind} ${props.className ?? ""}`} />;
});
