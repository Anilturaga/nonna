// Cook-step scenes, overhead: vessel + contents + utensil + motion + effects, state-driven.
import type { SceneContent, SceneSpec } from "@nonna/shared";
import { basket, blob, board, bowl, brown, circ, dk, emboss, f, hashSeed, innerClip, lt, pan, pick, pieDish, plate, pot, rng, scatter, shadowOf, steam, svg, taper, tray, type Rng, type Vessel } from "./core";
import { bean, liquidSurface, mashSurface, turkey, whiskTop } from "./dishes";
import { itemParts } from "./items";

const C = 150;
function vesselFor(kind: SceneSpec["vessel"], r: Rng): Vessel {
  switch (kind) {
    case "skillet": return pan(128, C, 100, "skillet");
    case "wok": return pan(130, C, 104, "wok");
    case "saucepan": return pan(124, C, 86, "saucepan");
    case "pot": return pot(C, C, 104, "#9fb7c9");
    case "dutch_oven": return pot(C, C, 108, "#c8553d");
    case "sheetpan": return tray(C, C, 270, 200, "sheet");
    case "roasting_pan": return tray(C, C, 260, 210, "roast");
    case "board": return board(C, C, 270, 196, r);
    case "basket": return basket(C, C, 126);
    case "plate": return plate(C, C, 134);
    case "pie_dish": return pieDish(C, C, 128);
    case "bowl": return bowl(C, C, 126);
  }
}

/** random point inside the vessel's contents area */
function spot(v: Vessel, r: Rng, pad = 8): [number, number] {
  if (v.rect) return [v.rect.x + pad + r() * (v.rect.w - pad * 2), v.rect.y + pad + r() * (v.rect.h - pad * 2)];
  const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (v.inner - pad);
  return [v.cx + Math.cos(a) * d, v.cy + Math.sin(a) * d];
}

const DEFAULT_COL: Partial<Record<SceneContent["kind"], string>> = { liquid: "#e9c98a", sauce: "#d9b07a", mash: "#f6e8c8", batter: "#f1dba4", grains: "#f3e8cf", leaves: "#6a9a4a" };
function contentLayer(c: SceneContent, v: Vessel, r: Rng, browning: number): { defs: string; body: string } {
  const col0 = c.color ?? DEFAULT_COL[c.kind] ?? "#d9b57e", col = brown(col0, browning);
  const n = c.count;
  switch (c.kind) {
    case "liquid": case "sauce": case "batter": {
      const R = v.rect ? Math.min(v.rect.w, v.rect.h) : v.inner;
      return liquidSurface(r, v.cx, v.cy, v.rect ? R * 1.2 : R, col, { bubbling: c.bubbling ?? false, trails: c.kind === "sauce" });
    }
    case "mash": return mashSurface(r, v.cx, v.cy, v.inner, col, false);
    case "grains": {
      let s = "";
      s += v.rect ? "" : circ(v.cx, v.cy, v.inner, `fill="${dk(col, 0.15)}"`);
      for (let i = 0; i < (n ? n * 20 : 900); i++) { const [x, y] = spot(v, r, 3); s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="3" ry="1.5" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})" fill="${pick(r, [col, lt(col, 0.3), dk(col, 0.1)])}" stroke="${dk(col, 0.35)}" stroke-width=".3"/>`; }
      return { defs: "", body: s };
    }
    case "diced": {
      let s = "";
      for (let i = 0; i < (n ?? 34); i++) { const [x, y] = spot(v, r), z = (c.scale ?? 1) * (5.5 + r() * 2.5); s += `<g transform="translate(${f(x)},${f(y)}) rotate(${f(r() * 90)})">${emboss(`M${f(-z)} ${f(-z)} h${f(2 * z)} v${f(2 * z)} h${f(-2 * z)}Z`, pick(r, [col, lt(col, 0.15), dk(col, 0.1)]), { sh: 0.45, hl: 0.4, o: 1.4 })}${browning > 0.2 ? `<path d="M${f(-z)} ${f(z * 0.6)} h${f(2 * z)}" stroke="${dk(col, 0.5)}" stroke-width="2" opacity="${f(browning)}"/>` : ""}</g>`; }
      return { defs: "", body: s };
    }
    case "sliced": {
      let s = "";
      for (let i = 0; i < (n ?? 16); i++) { const [x, y] = spot(v, r, 14), R = (c.scale ?? 1) * (9 + r() * 3); s += shadowOf(`M${f(x - R)} ${f(y)} a${f(R)} ${f(R)} 0 1 1 ${f(2 * R)} 0 a${f(R)} ${f(R)} 0 1 1 ${f(-2 * R)} 0`, 0.4, 1.5, 2, "b05") + circ(x, y, R, `fill="${dk(col, 0.12)}"`) + circ(x, y, R * 0.82, `fill="${col}"`) + circ(x, y, R * 0.4, `fill="none" stroke="${lt(col, 0.35)}" stroke-width="1" opacity=".7"`) + circ(x - R * 0.35, y - R * 0.35, R * 0.18, 'fill="#fff" opacity=".35"'); }
      return { defs: "", body: s };
    }
    case "pieces": {
      let s = "";
      for (let i = 0; i < (n ?? 12); i++) { const [x, y] = spot(v, r, 18), z = (c.scale ?? 1) * (10 + r() * 6); const d = blob(Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * 6.283; return [x + Math.cos(a) * z * (0.75 + r() * 0.4), y + Math.sin(a) * z * (0.75 + r() * 0.4)] as const; })); s += emboss(d, pick(r, [col, dk(col, 0.08), lt(col, 0.08)]), { sh: 0.45, hl: 0.35, o: 2 }) + (browning > 0.15 ? `<path d="${d}" fill="none" stroke="${dk(col, 0.55)}" stroke-width="3" opacity="${f(browning * 0.7)}" filter="url(#b1)"/>` : ""); }
      return { defs: "", body: s };
    }
    case "leaves": {
      let s = "";
      for (let i = 0; i < (n ?? 18); i++) { const [x, y] = spot(v, r, 10), z = (c.scale ?? 1) * (0.8 + r() * 0.4); s += `<g transform="translate(${f(x)},${f(y)}) rotate(${f(r() * 360)}) scale(${f(z)})">${emboss("M0 0 C6 -8 20 -8 26 0 C20 8 6 8 0 0Z", pick(r, [col, lt(col, 0.15), dk(col, 0.12)]), { sh: 0.35, hl: 0.3, o: 1.2 })}<path d="M2 0 L24 0" stroke="${lt(col, 0.4)}" stroke-width=".8"/></g>`; }
      return { defs: "", body: s };
    }
    case "item": {
      const name = c.item ?? "potato", count = n ?? 1, sc = (c.scale ?? 1) * (count > 1 ? 1.5 : 3.2);
      let defs = "", s = "";
      if (name.includes("turkey") && count === 1) {
        const w = Math.min(v.rect ? v.rect.w : v.inner * 2, v.rect ? v.rect.h * 1.3 : v.inner * 2) * 1.05, inner = turkey(7, true).replace("<svg ", `<svg x="${f(v.cx - w / 2)}" y="${f(v.cy - w / 2 + 8)}" width="${f(w)}" height="${f(w)}" `);
        return { defs, body: browning < 0.3 ? `<g style="filter:saturate(${f(0.35 + browning * 2)}) brightness(${f(1.15 - browning * 0.3)})">${inner}</g>` : inner };
      }
      if (name.includes("bean") && count > 1) {
        for (let i = 0; i < count * 6; i++) { const [x, y] = spot(v, r, 20); s += bean({ x, y, rot: r() * 180, l: 40 + r() * 14, c: brown(pick(r, ["#4f8a34", "#5f9a40", "#6aa449"]), browning) }, r, browning); }
        return { defs, body: s };
      }
      for (let i = 0; i < count; i++) {
        const [x, y] = count === 1 ? [v.cx, v.cy] : spot(v, r, 26), p = itemParts(name, i + 1, c.color ? col : undefined);
        defs += p.defs;
        s += `<g transform="translate(${f(x)},${f(y)}) rotate(${f(count === 1 ? -8 : r() * 360)}) scale(${f(sc)})">${p.body}${browning > 0.1 ? `<g opacity="${f(browning * 0.6)}" style="mix-blend-mode:multiply">${circ(0, 0, 14, `fill="#a0561e"`)}</g>` : ""}</g>`;
      }
      return { defs, body: s };
    }
  }
}

function utensil(kind: NonNullable<SceneSpec["utensil"]>, v: Vessel, dip?: string): string {
  const x = v.cx + v.inner * 0.25, y = v.cy - v.inner * 0.15;
  const handle = (x1: number, y1: number, x2: number, y2: number, w1: number, w2: number, c = "#94704e"): string => {
    const d = taper(x1, y1, w1, x2, y2, w2, 0.05);
    return `<path d="${d}" fill="#2a1608" opacity=".3" transform="translate(-2,7)" filter="url(#b1)"/><path d="${d}" fill="${c}"/><path d="M${f(x1 + 2)} ${f(y1 - w1 * 0.5)} L${f(x2 - 2)} ${f(y2 - w2 * 0.6)}" stroke="${lt(c, 0.35)}" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>`;
  };
  switch (kind) {
    case "whisk": return whiskTop(x + 26, y - 14, 200, dip);
    case "spoon": return `<ellipse cx="${f(x - 18)}" cy="${f(y + 6)}" rx="20" ry="13" transform="rotate(20 ${f(x - 18)} ${f(y + 6)})" fill="#2a1608" opacity=".25" filter="url(#b1)"/>` + emboss(`M${f(x - 36)} ${f(y + 2)} a18 12 20 1 1 36 0 a18 12 20 1 1 -36 0`, "#c89a68", { sh: 0.3, hl: 0.4, o: 1.5 }) + `<ellipse cx="${f(x - 18)}" cy="${f(y + 2)}" rx="12" ry="7" transform="rotate(20 ${f(x - 18)} ${f(y + 2)})" fill="${dip ?? "#a87a4a"}" opacity=".5"/>` + handle(x, y - 2, x + 110, y - 80, 4, 6, "#b8885a");
    case "spatula": return emboss(`M${f(x - 40)} ${f(y - 10)} L${f(x)} ${f(y - 14)} L${f(x + 4)} ${f(y + 10)} L${f(x - 38)} ${f(y + 16)}Z`, "#c89a68", { sh: 0.35, hl: 0.4, o: 1.6 }) + handle(x + 2, y - 2, x + 110, y - 70, 4, 6, "#b8885a");
    case "ladle": return circ(x - 20, y + 8, 22, 'fill="#2a1608" opacity=".25" filter="url(#b1)"') + circ(x - 22, y + 4, 22, 'fill="#c9c6c1"') + circ(x - 22, y + 4, 18, `fill="${dip ?? "#b0aca6"}"`) + circ(x - 28, y - 2, 4, 'fill="#fff" opacity=".6"') + handle(x - 2, y - 6, x + 104, y - 84, 3, 4.5, "#bdb9b3");
    case "tongs": return [0, 9].map((o) => `<path d="M${f(x - 50)} ${f(y + o)} L${f(x + 90)} ${f(y - 60 + o * 0.4)}" stroke="#2a1608" stroke-width="6" opacity=".25" transform="translate(-2,6)" filter="url(#b1)"/><path d="M${f(x - 50)} ${f(y + o)} L${f(x + 90)} ${f(y - 60 + o * 0.4)}" stroke="#b8b4ae" stroke-width="5" stroke-linecap="round"/><path d="M${f(x - 48)} ${f(y + o - 1.5)} L${f(x + 88)} ${f(y - 61.5 + o * 0.4)}" stroke="#f1efeb" stroke-width="1.2"/>`).join("");
    case "knife": return `<path d="M${f(x - 70)} ${f(y + 30)} L${f(x + 10)} ${f(y - 4)} L${f(x + 14)} ${f(y + 6)} Q${f(x - 30)} ${f(y + 30)} ${f(x - 70)} ${f(y + 30)}Z" fill="#2a1608" opacity=".25" transform="translate(-2,6)" filter="url(#b1)"/>` + emboss(`M${f(x - 70)} ${f(y + 30)} L${f(x + 10)} ${f(y - 4)} L${f(x + 14)} ${f(y + 6)} Q${f(x - 30)} ${f(y + 30)} ${f(x - 70)} ${f(y + 30)}Z`, "#d9d7d3", { sh: 0.3, hl: 0.6, o: 1.2 }) + handle(x + 12, y + 1, x + 78, y - 26, 6, 6.5, "#3a2f2a");
    case "masher": {
      let holes = "";
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j <= 5) holes += circ(x - 22 + i * 6, y + 6 + j * 6, 1.8, 'fill="#5a5450"');
      return circ(x - 18, y + 12, 20, 'fill="#2a1608" opacity=".3" filter="url(#b1)"') + circ(x - 22, y + 6, 20, 'fill="#c9c6c1"') + circ(x - 22, y + 6, 18, 'fill="#dedbd6"') + holes +
        circ(x - 28, y, 4, 'fill="#fff" opacity=".5"') + handle(x - 4, y - 6, x + 96, y - 80, 4, 6.5, "#3a2f2a");
    }
    case "thermometer": return `<path d="M${f(v.cx)} ${f(v.cy)} L${f(x + 60)} ${f(y - 50)}" stroke="#bdb9b3" stroke-width="2.2"/>` + circ(x + 70, y - 58, 17, 'fill="#2a1608" opacity=".3" filter="url(#b1)"') + circ(x + 68, y - 62, 17, 'fill="#e6e3de"') + circ(x + 68, y - 62, 13, 'fill="#fbfaf7"') + `<path d="M${f(x + 68)} ${f(y - 62)} L${f(x + 76)} ${f(y - 69)}" stroke="#c2604a" stroke-width="1.6" stroke-linecap="round"/>`;
    case "peeler": return handle(x - 20, y, x + 70, y - 50, 5, 5.5, "#7d9471") + `<path d="M${f(x - 44)} ${f(y + 14)} L${f(x - 20)} ${f(y)}" stroke="#c9c6c1" stroke-width="7" stroke-linecap="round"/>`;
    case "rolling_pin": return handle(x - 90, y + 40, x + 90, y - 40, 13, 13, "#d9b07e") + handle(x - 120, y + 54, x - 92, y + 41, 5, 5, "#b8885a") + handle(x + 92, y - 41, x + 120, y - 54, 5, 5, "#b8885a");
  }
}

/** flame ring visible around the pan's rim, from above */
function heatRing(v: Vessel, level: number): string {
  if (!level) return "";
  const R = v.rect ? Math.max(v.rect.w, v.rect.h) / 2 + 20 : v.inner / 0.88 + 4;
  let s = "";
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = v.cx + Math.cos(a) * R, y = v.cy + Math.sin(a) * R, len = 3 + level * 3;
    s += `<path class="nk-flame" style="animation-delay:${f((i % 5) * 0.12)}s" d="M${f(x)} ${f(y)} l${f(Math.cos(a) * len)} ${f(Math.sin(a) * len)}" stroke="${level > 2 ? "#f08a3a" : "#5a8fd8"}" stroke-width="3.2" stroke-linecap="round" opacity=".75" filter="url(#b05)"/>`;
  }
  return `<g>${circ(v.cx, v.cy, R + 4, `fill="none" stroke="${level > 2 ? "#f6a050" : "#7aa8e6"}" stroke-width="${6 + level * 2}" opacity=".18" filter="url(#b3)"`)}${s}</g>`;
}

export function sceneSvg(spec: SceneSpec, progress?: number): string {
  const r = rng(spec.seed ?? hashSeed(JSON.stringify(spec)));
  const v = vesselFor(spec.vessel, r), clip = innerClip(v);
  let defs = v.defs + clip.defs, inner = "";
  let dip: string | undefined;
  for (const c of spec.contents ?? []) {
    const b = Math.max(0, (c.browning ?? 0) - (progress === undefined ? 0 : 0.35 * (1 - progress)));
    const L = contentLayer(c, v, r, b);
    defs += L.defs;
    inner += L.body;
    if (c.kind === "liquid" || c.kind === "sauce" || c.kind === "batter") dip = brown(c.color ?? DEFAULT_COL[c.kind] ?? "#d9b07a", b);
  }
  const fx = spec.effects ?? [];
  const motion = spec.motion && spec.motion !== "none" ? ` nk-m-${spec.motion}` : "";
  const ut = spec.utensil ? `<g class="nk-ut${motion}">${utensil(spec.utensil, v, dip)}</g>` : "";
  const content = spec.utensil ? inner : `<g class="${motion.trim()}">${inner}</g>`;
  const effects = (fx.includes("steam") ? steam(v.cx, v.cy - 10) : "") +
    (fx.includes("smoke") ? `<g opacity=".6">${steam(v.cx - 20, v.cy - 30, 2, 30).replace(/#fff/g, "#9a948e")}</g>` : "") +
    (fx.includes("sizzle") ? scatter(r, 14, v.cx, v.cy, v.inner * 0.95, (x, y) => `<circle class="nk-sizzle" style="animation-delay:${f(r() * 0.4)}s" cx="${f(x)}" cy="${f(y)}" r="1.4" fill="#fff8e0"/>`) : "") +
    (fx.includes("sparkle") ? scatter(r, 6, v.cx, v.cy, v.inner, (x, y) => `<path class="nk-glow" d="M${f(x)} ${f(y - 5)} L${f(x + 1.2)} ${f(y - 1.2)} L${f(x + 5)} ${f(y)} L${f(x + 1.2)} ${f(y + 1.2)} L${f(x)} ${f(y + 5)} L${f(x - 1.2)} ${f(y + 1.2)} L${f(x - 5)} ${f(y)} L${f(x - 1.2)} ${f(y - 1.2)}Z" fill="#fff"/>`) : "");
  return svg(defs, heatRing(v, spec.heat ?? 0) + v.body + clip.open + content + clip.close + (v.over ?? "") + ut + effects);
}
