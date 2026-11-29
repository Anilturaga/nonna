// Overhead art kit: core geometry, light and vessels.
// Rules (see art/STYLE.md): one camera (straight down), one light (top-left), no outlines,
// form from soft emboss (shadow down-right, highlight up-left), detail from many small parts.

export type Rng = () => number;
export type Pt = readonly [number, number];
type Stop = readonly [number, string, number?];

let uid = 0;
/** unique ids for gradients/clips; each rendered SVG string is self-consistent */
export const id = (p: string): string => `nk${p}${(++uid).toString(36)}`;

export const rng = (seed: number): Rng => {
  let s = seed | 0 || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 1 | s);
    s ^= s + Math.imul(s ^ (s >>> 7), 61 | s);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
};
export const hashSeed = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

const hx = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
export const mix = (a: string, b: string, t: number): string => {
  const A = hx(a), B = hx(b), k = Math.max(0, Math.min(1, t));
  return "#" + A.map((v, i) => Math.round(v + ((B[i] ?? 0) - v) * k).toString(16).padStart(2, "0")).join("");
};
export const dk = (c: string, t: number): string => mix(c, "#2e1c10", t);
export const lt = (c: string, t: number): string => mix(c, "#fffcf4", t);
/** browning: towards a toasted brown, used for progress-driven colour */
export const brown = (c: string, t: number): string => mix(c, "#7a4520", t * 0.85);
export const f = (n: number): number => +n.toFixed(2);
export const LIGHT: Pt = [-0.6, -0.8];
export const pick = <T,>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length)] as T;

const stops = (s: readonly Stop[]): string => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("");
export const radial = (g: string, s: readonly Stop[], cx = 0.38, cy = 0.34, r = 0.75): string =>
  `<radialGradient id="${g}" cx="${cx}" cy="${cy}" r="${r}">${stops(s)}</radialGradient>`;
export const radialU = (g: string, s: readonly Stop[], cx: number, cy: number, r: number): string =>
  `<radialGradient id="${g}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops(s)}</radialGradient>`;
export const linear = (g: string, s: readonly Stop[], x1 = 0, y1 = 0, x2 = 1, y2 = 1): string =>
  `<linearGradient id="${g}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;

export const circ = (cx: number, cy: number, r: number, a = ""): string => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" ${a}/>`;
export const blob = (pts: readonly Pt[]): string => {
  const n = pts.length, P = (i: number): Pt => pts[((i % n) + n) % n] as Pt;
  let d = `M${f(P(0)[0])} ${f(P(0)[1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + "Z";
};
/** tapered limb/handle from (x1,y1,r1) to (x2,y2,r2) with rounded ends */
export const taper = (x1: number, y1: number, r1: number, x2: number, y2: number, r2: number, bulge = 0.25): string => {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, rm = ((r1 + r2) / 2) * (1 + bulge);
  return blob([[x1 - ux * r1, y1 - uy * r1], [x1 + nx * r1, y1 + ny * r1], [mx + nx * rm, my + ny * rm], [x2 + nx * r2, y2 + ny * r2],
    [x2 + ux * r2, y2 + uy * r2], [x2 - nx * r2, y2 - ny * r2], [mx - nx * rm, my - ny * rm], [x1 - nx * r1, y1 - ny * r1]]);
};
export const roundRect = (x: number, y: number, w: number, h: number, r: number): string =>
  `M${f(x + r)} ${f(y)} H${f(x + w - r)} Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)} V${f(y + h - r)} Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)} H${f(x + r)} Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)} V${f(y + r)} Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Z`;

export const FILTERS = `
<filter id="b6" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="b3" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="b1" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.1"/></filter>
<filter id="b05" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation=".5"/></filter>`;
export const svg = (defs: string, body: string, vb = "0 0 300 300"): string =>
  `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg"><defs>${FILTERS}${defs}</defs>${body}</svg>`;

export interface EmbossOpts { sh?: number; hl?: number; o?: number; extra?: string }
export const emboss = (d: string, fill: string, { sh = 0.28, hl = 0.55, o = 1.2, extra = "" }: EmbossOpts = {}): string =>
  `<path d="${d}" fill="#3a2414" opacity="${sh}" transform="translate(${f(o * 0.7)},${f(o)})" filter="url(#b05)"/>` +
  `<path d="${d}" fill="#fffaf0" opacity="${hl}" transform="translate(${f(-o * 0.5)},${f(-o * 0.7)})" filter="url(#b05)"/>` +
  `<path d="${d}" fill="${fill}" ${extra}/>`;
export const drop = (cx: number, cy: number, r: number, o = 0.3): string => circ(cx + 7, cy + 10, r, `fill="#5a3f2a" opacity="${o}" filter="url(#b6)"`);
export const shadowOf = (d: string, o = 0.4, dx = 2, dy = 3, b = "b1"): string =>
  `<path d="${d}" fill="#3a1606" opacity="${o}" transform="translate(${dx},${dy})" filter="url(#${b})"/>`;
export const scatter = (r: Rng, n: number, cx: number, cy: number, R: number, fn: (x: number, y: number, i: number) => string): string => {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R;
    s += fn(cx + Math.cos(a) * d, cy + Math.sin(a) * d, i);
  }
  return s;
};
export const steam = (cx: number, cy: number, n = 3, spread = 22): string =>
  `<g class="nk-steam" filter="url(#b3)" opacity=".45">${Array.from({ length: n }, (_, i) =>
    `<path style="animation-delay:${f(i * 1.3)}s" d="M${f(cx - spread + i * spread)} ${f(cy)} c-8 -10 8 -18 0 -30 c-6 -10 4 -14 2 -24" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>`).join("")}</g>`;

// ---------- vessels: each returns defs, body, and the inner (contents) disc ----------
export interface Vessel { defs: string; body: string; cx: number; cy: number; inner: number; /** drawn above contents (rims, handles that overlap) */ over?: string; rect?: { x: number; y: number; w: number; h: number } }

export function plate(cx: number, cy: number, R: number, glaze = "#f4efe5", band = "#b9a68e", well = 0.74): Vessel {
  const g = id("pg"), w = id("pw"), wr = R * well;
  return {
    cx, cy, inner: wr,
    defs: radial(g, [[0, lt(glaze, 0.7)], [0.8, glaze], [1, dk(glaze, 0.1)]], 0.35, 0.3, 0.85) +
      radial(w, [[0.8, glaze], [0.93, dk(glaze, 0.05)], [1, dk(glaze, 0.16)]], 0.56, 0.6, 0.62),
    body: drop(cx, cy, R) + circ(cx, cy, R, `fill="url(#${g})"`) +
      circ(cx, cy, R - 1, `fill="none" stroke="${dk(glaze, 0.14)}" stroke-width="1" opacity=".6"`) +
      circ(cx, cy, R * 0.9, `fill="none" stroke="${band}" stroke-width="1.6" opacity=".7"`) +
      circ(cx, cy, R * 0.87, `fill="none" stroke="${band}" stroke-width=".6" opacity=".55"`) +
      circ(cx, cy, wr, `fill="url(#${w})"`) +
      `<path d="M${f(cx + wr * 0.2)} ${f(cy + wr * 0.98)} A${f(wr)} ${f(wr)} 0 0 0 ${f(cx + wr * 0.98)} ${f(cy + wr * 0.2)}" stroke="#fff" stroke-width="1.4" fill="none" opacity=".7"/>` +
      `<path d="M${f(cx - R * 0.7)} ${f(cy - R * 0.7)} A${f(R - 2)} ${f(R - 2)} 0 0 1 ${f(cx + R * 0.1)} ${f(cy - R * 0.99)}" stroke="#fff" stroke-width="2" fill="none" opacity=".8" filter="url(#b05)"/>`,
  };
}
export function bowl(cx: number, cy: number, R: number, glaze = "#9fb5c6", inner = "#f3ede2"): Vessel {
  const g = id("bg"), w = id("bw"), ir = R * 0.86;
  return {
    cx, cy, inner: ir,
    defs: radial(g, [[0, lt(glaze, 0.45)], [0.75, glaze], [1, dk(glaze, 0.2)]], 0.35, 0.3, 0.85) +
      radial(w, [[0, inner], [0.7, inner], [1, dk(inner, 0.3)]], 0.58, 0.62, 0.6),
    body: drop(cx, cy, R, 0.34) + circ(cx, cy, R, `fill="url(#${g})"`) +
      `<path d="M${f(cx - R * 0.75)} ${f(cy - R * 0.62)} A${f(R - 2)} ${f(R - 2)} 0 0 1 ${f(cx)} ${f(cy - R + 2)}" stroke="#fff" stroke-width="2.4" fill="none" opacity=".8" filter="url(#b05)"/>` +
      circ(cx, cy, ir, `fill="url(#${w})"`),
  };
}
/** long-handled pan: cast iron skillet, wok, saucepan (steel) */
export function pan(cx: number, cy: number, R: number, kind: "skillet" | "wok" | "saucepan" = "skillet"): Vessel {
  const g = id("kg"), w = id("kw");
  const steel = kind === "saucepan";
  const outer: Stop[] = steel ? [[0, "#e9e7e3"], [0.8, "#b9b6b1"], [1, "#8d8984"]] : [[0, "#6e6763"], [0.8, "#3e3835"], [1, "#262120"]];
  const inn: Stop[] = steel ? [[0, "#d6d3ce"], [0.85, "#b3afa9"], [1, "#8e8a85"]] : [[0, "#3a3431"], [0.85, "#2a2523"], [1, "#1a1615"]];
  const handleCol = steel ? "#9a958f" : kind === "wok" ? "#6b4a30" : "#332d2a";
  const hl = R * (kind === "wok" ? 1.6 : 1.75);
  return {
    cx, cy, inner: R * (kind === "wok" ? 0.92 : 0.88),
    defs: radial(g, outer, 0.35, 0.3, 0.85) + radial(w, inn, 0.55, 0.6, 0.6),
    body: drop(cx, cy, R, 0.38) +
      `<path d="M${f(cx + R * 0.9)} ${f(cy - 11)} L${f(cx + hl)} ${f(cy - 8)} Q${f(cx + hl + R * 0.1)} ${f(cy)} ${f(cx + hl)} ${f(cy + 8)} L${f(cx + R * 0.9)} ${f(cy + 11)}Z" fill="${handleCol}" filter="url(#b05)"/>` +
      `<path d="M${f(cx + R * 1.0)} ${f(cy - 8)} L${f(cx + hl - 3)} ${f(cy - 5.5)}" stroke="${lt(handleCol, 0.4)}" stroke-width="1.4" stroke-linecap="round"/>` +
      circ(cx + hl - 6, cy, 3, 'fill="#171312"') +
      circ(cx, cy, R, `fill="url(#${g})"`) +
      `<path d="M${f(cx - R * 0.72)} ${f(cy - R * 0.66)} A${f(R - 1.5)} ${f(R - 1.5)} 0 0 1 ${f(cx + R * 0.05)} ${f(cy - R + 1.5)}" stroke="${steel ? "#fff" : "#bdb3ab"}" stroke-width="1.6" fill="none" opacity=".6"/>` +
      circ(cx, cy, R * (kind === "wok" ? 0.92 : 0.88), `fill="url(#${w})"`),
  };
}
/** stock pot / dutch oven: two side loop handles */
export function pot(cx: number, cy: number, R: number, enamel = "#c8553d"): Vessel {
  const g = id("og"), w = id("ow"), ir = R * 0.86;
  const lug = (k: number): string => `<path d="M${f(cx + k * R * 0.92)} ${f(cy - 14)} C${f(cx + k * (R + 20))} ${f(cy - 16)} ${f(cx + k * (R + 20))} ${f(cy + 16)} ${f(cx + k * R * 0.92)} ${f(cy + 14)}" stroke="${dk(enamel, 0.25)}" stroke-width="7" fill="none" stroke-linecap="round" filter="url(#b05)"/>` +
    `<path d="M${f(cx + k * R * 0.95)} ${f(cy - 12)} C${f(cx + k * (R + 16))} ${f(cy - 14)} ${f(cx + k * (R + 17))} ${f(cy)} ${f(cx + k * (R + 15))} ${f(cy + 4)}" stroke="${lt(enamel, 0.35)}" stroke-width="1.6" fill="none" opacity=".7"/>`;
  return {
    cx, cy, inner: ir,
    defs: radial(g, [[0, lt(enamel, 0.35)], [0.75, enamel], [1, dk(enamel, 0.3)]], 0.35, 0.3, 0.85) +
      radial(w, [[0, "#3b3634"], [0.85, "#2b2624"], [1, "#151211"]], 0.55, 0.6, 0.6),
    body: drop(cx, cy, R, 0.36) + lug(-1) + lug(1) + circ(cx, cy, R, `fill="url(#${g})"`) +
      circ(cx, cy, R * 0.93, `fill="#e9e2d6"`) +
      `<path d="M${f(cx - R * 0.72)} ${f(cy - R * 0.66)} A${f(R - 2)} ${f(R - 2)} 0 0 1 ${f(cx + R * 0.05)} ${f(cy - R + 2)}" stroke="#fff" stroke-width="2" fill="none" opacity=".6" filter="url(#b05)"/>` +
      circ(cx, cy, ir, `fill="url(#${w})"`),
  };
}
/** sheet pan / roasting pan: rounded rectangle tray */
export function tray(cx: number, cy: number, w: number, h: number, kind: "sheet" | "roast" = "sheet"): Vessel {
  const g = id("tg"), gi = id("ti"), x = cx - w / 2, y = cy - h / 2, rim = kind === "roast" ? 14 : 9;
  const metal: Stop[] = kind === "roast" ? [[0, "#8c8580"], [1, "#4d4744"]] : [[0, "#e4e1dc"], [1, "#a9a49d"]];
  const inner: Stop[] = kind === "roast" ? [[0, "#3d3735"], [1, "#2a2523"]] : [[0, "#c9c5bf"], [1, "#a29d96"]];
  return {
    cx, cy, inner: Math.min(w, h) / 2 - rim, rect: { x: x + rim, y: y + rim, w: w - rim * 2, h: h - rim * 2 },
    defs: linear(g, metal) + linear(gi, inner, 0, 0, 1, 1),
    body: `<path d="${roundRect(x + 6, y + 9, w, h, 14)}" fill="#5a3f2a" opacity=".32" filter="url(#b6)"/>` +
      `<path d="${roundRect(x, y, w, h, 14)}" fill="url(#${g})"/>` +
      `<path d="${roundRect(x + 2, y + 2, w - 4, h - 4, 12)}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".55"/>` +
      `<path d="${roundRect(x + rim, y + rim, w - rim * 2, h - rim * 2, 8)}" fill="url(#${gi})"/>` +
      `<path d="${roundRect(x + rim, y + rim, w - rim * 2, h - rim * 2, 8)}" fill="none" stroke="#000" stroke-opacity=".18" stroke-width="3" filter="url(#b1)"/>`,
  };
}
export function board(cx: number, cy: number, w: number, h: number, r: Rng): Vessel {
  const g = id("wb"), x = cx - w / 2, y = cy - h / 2;
  let grain = "";
  for (let i = 0; i < 26; i++) {
    const yy = y + 8 + r() * (h - 16), amp = 1 + r() * 3;
    grain += `<path d="M${f(x + 10)} ${f(yy)} q${f(w * 0.25)} ${f(-amp)} ${f(w * 0.5)} 0 t${f(w * 0.45)} 0" stroke="#8a5a32" stroke-width="${f(0.4 + r() * 0.8)}" fill="none" opacity="${f(0.12 + r() * 0.2)}"/>`;
  }
  return {
    cx, cy, inner: Math.min(w, h) / 2 - 12, rect: { x: x + 12, y: y + 12, w: w - 24, h: h - 24 },
    defs: linear(g, [[0, "#e7c18f"], [0.6, "#d6a66e"], [1, "#bf8a52"]]),
    body: `<path d="${roundRect(x + 6, y + 9, w, h, 16)}" fill="#5a3f2a" opacity=".32" filter="url(#b6)"/>` +
      `<path d="${roundRect(x, y, w, h, 16)}" fill="url(#${g})"/>${grain}` +
      `<path d="${roundRect(x + 2, y + 2, w - 4, h - 4, 14)}" fill="none" stroke="#fff3df" stroke-width="1.5" opacity=".6"/>` +
      circ(x + w - 22, y + 20, 6, 'fill="#9a6a3c" opacity=".5"') + circ(x + w - 23, y + 19, 5, 'fill="#5a3a20" opacity=".35"'),
  };
}
export function basket(cx: number, cy: number, R: number): Vessel {
  const g = id("bk");
  let weave = "";
  for (let ring = R * 0.98; ring > R * 0.78; ring -= 5) for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + ring * 0.05;
    weave += `<ellipse cx="${f(cx + Math.cos(a) * ring)}" cy="${f(cy + Math.sin(a) * ring)}" rx="5" ry="2.6" transform="rotate(${f((a * 180) / Math.PI + 90)} ${f(cx + Math.cos(a) * ring)} ${f(cy + Math.sin(a) * ring)})" fill="#c9965a" opacity=".55"/>`;
  }
  return {
    cx, cy, inner: R * 0.8,
    defs: radial(g, [[0, "#e7c38c"], [0.8, "#c99456"], [1, "#9a6a34"]], 0.35, 0.3, 0.85),
    body: drop(cx, cy, R, 0.34) + circ(cx, cy, R, `fill="url(#${g})"`) + weave + circ(cx, cy, R * 0.8, 'fill="#f6efe0"') +
      circ(cx, cy, R * 0.8, 'fill="none" stroke="#7a5020" stroke-opacity=".3" stroke-width="4" filter="url(#b1)"'),
  };
}
export function pieDish(cx: number, cy: number, R: number, glaze = "#d7d2c8"): Vessel {
  const g = id("pd");
  return {
    cx, cy, inner: R - 12,
    defs: radial(g, [[0, lt(glaze, 0.3)], [1, dk(glaze, 0.25)]], 0.35, 0.3, 0.85),
    body: drop(cx, cy, R, 0.34) + circ(cx, cy, R, `fill="url(#${g})"`) + circ(cx, cy, R - 1, 'fill="none" stroke="#fff" stroke-width="1" opacity=".5"'),
  };
}

// ---------- garnish & small parts ----------
export const pepper = (r: Rng, n: number, cx: number, cy: number, R: number): string =>
  scatter(r, n, cx, cy, R, (x, y) => circ(x, y, 0.45 + r() * 0.55, `fill="#2e2018" opacity="${f(0.45 + r() * 0.45)}"`));
export const herbFleck = (r: Rng, n: number, cx: number, cy: number, R: number, c: readonly string[] = ["#4f7a36", "#6b9548", "#3f6a2c"]): string =>
  scatter(r, n, cx, cy, R, (x, y) => `<rect x="${f(x)}" y="${f(y)}" width="${f(1.2 + r() * 2)}" height="${f(0.9 + r() * 0.8)}" rx=".4" fill="${pick(r, c)}" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})"/>`);
export const chive = (r: Rng, n: number, cx: number, cy: number, R: number): string =>
  scatter(r, n, cx, cy, R, (x, y) => {
    const l = 3 + r() * 3;
    return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(r() * 180)})"><rect x="${f(-l / 2)}" y="-1" width="${f(l)}" height="2" rx="1" fill="#4f8a3a"/><rect x="${f(-l / 2 + 0.3)}" y="-.9" width="${f(l - 0.6)}" height=".6" rx=".3" fill="#b8dc98"/></g>`;
  });
export function rosemary(x: number, y: number, len: number, ang: number, r: Rng): string {
  const dx = Math.cos(ang), dy = Math.sin(ang);
  let s = `<path d="M${f(x)} ${f(y)} l${f(dx * len)} ${f(dy * len)}" stroke="#6f5a3a" stroke-width="1.1" stroke-linecap="round"/>`;
  for (let t = 0.05; t < 0.98; t += 0.055) for (const side of [-1, 1]) {
    const px = x + dx * len * t, py = y + dy * len * t, a = ang + side * (1.05 + r() * 0.25) - 0.35, l = 7 * (1 - t * 0.45) + r() * 1.5;
    s += `<path d="M${f(px)} ${f(py)} l${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}" stroke="#2f4a2a" stroke-opacity=".35" stroke-width="2.4" stroke-linecap="round" transform="translate(.8,1.1)"/>` +
      `<path d="M${f(px)} ${f(py)} l${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}" stroke="${r() > 0.5 ? "#56764a" : "#64855a"}" stroke-width="2" stroke-linecap="round"/>` +
      `<path d="M${f(px)} ${f(py)} l${f(Math.cos(a) * l * 0.8)} ${f(Math.sin(a) * l * 0.8)}" stroke="#a9bf98" stroke-width=".5" stroke-linecap="round"/>`;
  }
  return s;
}
export function sage(x: number, y: number, s: number, a: number): string {
  const d = "M0 0 C5 -6.5 17 -7 24 0 C17 7 5 6.5 0 0Z";
  return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(a)}) scale(${s})">${emboss(d, "#8ea47e", { sh: 0.3, hl: 0.25, o: 1 })}<path d="M1 0 L22 0" stroke="#c9d6b8" stroke-width=".7"/>${[5, 10, 15].map((u) => `<path d="M${u} 0 l3 -3.5 M${u} 0 l3 3.5" stroke="#b5c6a3" stroke-width=".5"/>`).join("")}</g>`;
}
export function lemonHalf(x: number, y: number, R: number, r: Rng): string {
  let segs = "";
  for (let i = 0; i < 9; i++) {
    const a0 = (i / 9) * Math.PI * 2 + 0.2, a1 = a0 + (Math.PI * 2) / 9 - 0.09;
    segs += `<path d="M${f(x + Math.cos(a0) * R * 0.12)} ${f(y + Math.sin(a0) * R * 0.12)} L${f(x + Math.cos(a0) * R * 0.78)} ${f(y + Math.sin(a0) * R * 0.78)} A${f(R * 0.78)} ${f(R * 0.78)} 0 0 1 ${f(x + Math.cos(a1) * R * 0.78)} ${f(y + Math.sin(a1) * R * 0.78)}Z" fill="#f7dc6a" opacity="${f(0.85 + r() * 0.15)}"/>`;
  }
  return circ(x + 3, y + 4, R, 'fill="#5a3f2a" opacity=".25" filter="url(#b3)"') + circ(x, y, R, 'fill="#e9bf2e"') + circ(x, y, R * 0.9, 'fill="#fbf2cf"') + segs + circ(x, y, R * 0.1, 'fill="#fbf2cf"') +
    `<path d="M${f(x - R * 0.5)} ${f(y - R * 0.45)} q${f(R * 0.3)} ${f(-R * 0.2)} ${f(R * 0.6)} ${f(-R * 0.15)}" stroke="#fff" stroke-width="1.2" fill="none" opacity=".8" stroke-linecap="round"/>`;
}
export function berry(x: number, y: number, br: number, c = "#a8213a"): string {
  return circ(x + br * 0.25, y + br * 0.35, br, 'fill="#3a0a14" opacity=".35" filter="url(#b05)"') + circ(x, y, br, `fill="${c}"`) +
    `<path d="M${f(x - br * 0.1)} ${f(y + br)} A${f(br)} ${f(br)} 0 0 0 ${f(x + br)} ${f(y + br * 0.1)}" stroke="${dk(c, 0.4)}" stroke-width="${f(br * 0.45)}" fill="none" opacity=".55"/>` +
    circ(x - br * 0.38, y - br * 0.38, br * 0.2, 'fill="#fff" opacity=".7"');
}
/** clip a body to a disc or the vessel's inner rect */
export function innerClip(v: Vessel): { defs: string; open: string; close: string } {
  const c = id("ic");
  const shape = v.rect ? `<path d="${roundRect(v.rect.x, v.rect.y, v.rect.w, v.rect.h, 8)}"/>` : circ(v.cx, v.cy, v.inner);
  return { defs: `<clipPath id="${c}">${shape}</clipPath>`, open: `<g clip-path="url(#${c})">`, close: "</g>" };
}
