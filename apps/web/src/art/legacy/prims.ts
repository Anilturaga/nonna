// Typed port of mockups/v3/prims.js: line-and-wash SVG composed from string parts.
// Placeholder until the hi-fi art lands; keep it boring.
import type { SceneContent, SceneSpec } from "@nonna/shared";

export const INK = "#4a3f38";
let seed = 7;
const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hex = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number): string => {
  const hb = hex(b);
  return "#" + hex(a).map((v, i) => Math.round(v + ((hb[i] ?? 0) - v) * t).toString(16).padStart(2, "0")).join("");
};
const brown = (c: string, b = 0): string => mix(c, "#7a4a22", Math.min(1, b) * 0.8);
const light = (c: string, t = 0.35): string => mix(c, "#ffffff", t);
const S = `stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`;
const s = `stroke="${INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"`;

export const DEFS = `<defs>
  <filter id="wob" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.4"/></filter>
  <filter id="wc" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="9" result="t"/>
    <feDisplacementMap in="SourceGraphic" in2="t" scale="5" result="d"/>
    <feGaussianBlur in="d" stdDeviation="1.6" result="b"/>
    <feComposite in="d" in2="b" operator="arithmetic" k2="1.9" k3="-0.9" result="edge"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="3" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.45 1.12" result="ga"/>
    <feComposite in="edge" in2="ga" operator="in"/>
  </filter>
  <filter id="pencil" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" result="d"/><feComponentTransfer in="d"><feFuncA type="table" tableValues="0 .55 .8"/></feComponentTransfer></filter>
  <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><line x1="0" y1="0" x2="0" y2="5" stroke="${INK}" stroke-width=".9" opacity=".32"/></pattern>
  <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1.5 L8.5 5 L1 8.5" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/></marker>
</defs>`;

type ItemDraw = (c?: string) => string;
const items: Record<string, ItemDraw> = {
  carrot: (c) => `<path d="M-16 8 L14 -6 Q20 -6 18 0 Z" fill="${c || "#ec9a55"}" ${S}/><path d="M-6 3 l3 3 M2 -1 l3 3" ${s} fill="none"/><path d="M17 -4 q6 -8 10 -6 M17 -3 q8 -2 10 2" fill="none" stroke="#7d9471" stroke-width="2.2" stroke-linecap="round"/>`,
  potato: (c) => `<path d="M-17 2 Q-18 -11 -2 -12 Q16 -13 17 -1 Q18 11 2 11 Q-15 13 -17 2Z" fill="${c || "#d9b57e"}" ${S}/><circle cx="-6" cy="-3" r="1.2" fill="${INK}"/><circle cx="6" cy="3" r="1.2" fill="${INK}"/><circle cx="2" cy="-6" r="1" fill="${INK}"/>`,
  onion: (c) => `<path d="M0 -16 Q3 -9 12 -2 Q18 8 8 13 Q0 16 -8 13 Q-18 8 -12 -2 Q-3 -9 0 -16Z" fill="${c || "#e9c39a"}" ${S}/><path d="M0 -13 Q-6 0 -3 13 M0 -13 Q6 0 3 13" fill="none" ${s} opacity=".6"/>`,
  garlic: (c) => `<path d="M0 -14 Q2 -8 9 -3 Q15 5 8 11 Q0 14 -8 11 Q-15 5 -9 -3 Q-2 -8 0 -14Z" fill="${c || "#f4efe4"}" ${S}/><path d="M0 -10 Q-3 2 0 12 M-5 -4 Q-9 4 -5 10 M5 -4 Q9 4 5 10" fill="none" ${s} opacity=".55"/>`,
  beans: (c) => [0, 1, 2].map((i) => `<path transform="translate(${i * 6 - 6},${i * 3 - 3}) rotate(${-20 + i * 12})" d="M-16 0 Q0 -6 16 -1 Q0 4 -16 0Z" fill="${c || "#9cbf7e"}" ${s}/>`).join(""),
  tomato: (c) => `<circle r="13" fill="${c || "#e0705a"}" ${S}/><path d="M-6 -12 l6 3 l6 -3 l-3 5 l-3 -2 l-3 2Z" fill="#7d9471" ${s}/>`,
  cranberry: (c) => [[-6, 2], [5, 4], [0, -6], [8, -5], [-9, -6]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${c || "#c2475a"}" ${s}/><circle cx="${(x ?? 0) - 1.5}" cy="${(y ?? 0) - 1.5}" r="1.3" fill="#fff" opacity=".7"/>`).join(""),
  herb: (c) => `<path d="M-10 14 Q0 0 8 -14" fill="none" ${S}/>` + [[-6, 6, -40], [-2, 0, 30], [2, -5, -40], [5, -10, 30]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="3" transform="rotate(${r} ${x} ${y})" fill="${c || "#8fb37a"}" ${s}/>`).join(""),
  mushroom: (c) => `<path d="M-15 0 Q-14 -14 0 -14 Q14 -14 15 0 Z" fill="${c || "#c9a27e"}" ${S}/><path d="M-5 0 L-6 12 Q0 14 6 12 L5 0" fill="#f1e6d4" ${S}/>`,
  egg: (c) => `<path d="M0 -15 Q12 -14 12 2 Q12 14 0 14 Q-12 14 -12 2 Q-12 -14 0 -15Z" fill="${c || "#fbf3e4"}" ${S}/>`,
  butter: (c) => `<path d="M-16 -2 L4 -8 L18 -2 L18 8 L-2 14 L-16 8Z" fill="${c || "#f6dd86"}" ${S}/><path d="M-16 -2 L-2 4 L18 -2 M-2 4 L-2 14" fill="none" ${s}/>`,
  turkey: (c) => `<path d="M-20 6 Q-24 -10 -6 -14 Q14 -18 20 -4 Q24 10 6 13 Q-14 16 -20 6Z" fill="${c || "#e2a868"}" ${S}/><path d="M14 -6 L24 -14 Q28 -14 27 -10 L20 0" fill="${c || "#e2a868"}" ${S}/><circle cx="26" cy="-13" r="3" fill="#fbf3e4" ${s}/><path d="M-10 -6 q6 -4 14 -2" fill="none" stroke="#fff" stroke-width="2.2" opacity=".55" stroke-linecap="round"/>`,
  chicken: (c) => `<path d="M-14 4 Q-16 -10 0 -12 Q14 -12 14 0 Q12 12 -2 12 Q-12 12 -14 4Z" fill="${c || "#eab184"}" ${S}/><path d="M10 -6 L20 -12" ${S}/><circle cx="21" cy="-13" r="3" fill="#fbf3e4" ${s}/>`,
  fish: (c) => `<path d="M-18 0 Q-4 -12 12 -4 L20 -10 L18 0 L20 10 L12 4 Q-4 12 -18 0Z" fill="${c || "#f0a48a"}" ${S}/>`,
  pie: (c) => `<path d="M-20 2 Q0 -12 20 2 L18 10 Q0 16 -18 10Z" fill="${c || "#e7a25e"}" ${S}/><path d="M-20 2 Q0 8 20 2" fill="none" ${S}/><path d="M-10 0 q2 -3 4 0 M2 -2 q2 -3 4 0" fill="none" ${s}/>`,
  roll: (c) => `<path d="M-14 6 Q-16 -10 0 -10 Q16 -10 14 6 Z" fill="${c || "#e9b878"}" ${S}/><path d="M-6 -7 q2 6 0 12 M4 -7 q2 6 0 12" fill="none" ${s} opacity=".6"/>`,
  flour: (c) => `<path d="M-12 -14 L12 -14 L14 14 L-14 14Z" fill="${c || "#f3ecdf"}" ${S}/><path d="M-12 -14 L-8 -18 L8 -18 L12 -14" fill="none" ${s}/><path d="M-6 0 h12" ${s}/>`,
  stock: (c) => `<path d="M-10 -16 L10 -16 L12 14 L-12 14Z" fill="${c || "#e8c58a"}" ${S}/><rect x="-8" y="-4" width="16" height="9" fill="#fbf6ec" ${s}/>`,
  milk: (c) => `<path d="M-10 -8 L0 -18 L10 -8 L10 16 L-10 16Z" fill="${c || "#fbf8f1"}" ${S}/><path d="M-10 -8 L10 -8" ${s}/>`,
  pumpkin: (c) => `<path d="M-16 2 Q-18 -12 -4 -11 Q0 -14 4 -11 Q18 -12 16 2 Q16 14 0 14 Q-16 14 -16 2Z" fill="${c || "#e8904e"}" ${S}/><path d="M0 -12 q2 -4 5 -6" fill="none" stroke="#7d9471" stroke-width="2.2"/><path d="M-6 -10 Q-9 2 -6 13 M6 -10 Q9 2 6 13" fill="none" ${s} opacity=".55"/>`,
  sugar: (c) => `<path d="M-12 -10 L12 -10 L12 14 L-12 14Z" fill="${c || "#fbf8f1"}" ${S}/><path d="M-12 -10 L-6 -16 L18 -16 L12 -10 M12 14 L18 8 L18 -16" fill="none" ${s}/>`,
  lemon: (c) => `<ellipse rx="15" ry="11" fill="${c || "#f3d36b"}" ${S}/><path d="M15 0 l4 -1 M-15 0 l-4 1" ${s}/>`,
  rice: (c) => [[-8, 2], [-2, -3], [4, 1], [9, -2], [0, 5], [-5, 7], [6, 7]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="1.7" fill="${c || "#f6f0e2"}" ${s}/>`).join(""),
  salmon: (c) => `<path d="M-18 -6 L16 -10 Q20 0 16 10 L-18 6Z" fill="${c || "#f0a07a"}" ${S}/><path d="M-8 -6 q3 6 0 12 M2 -8 q3 8 0 16" fill="none" stroke="#fff" stroke-width="1.6" opacity=".6"/>`,
};
const ALIASES: Record<string, string> = {
  potatoes: "potato", "green beans": "beans", "green_beans": "beans", onions: "onion", eggs: "egg", herbs: "herb", thyme: "herb", sage: "herb", rosemary: "herb", parsley: "herb",
  cranberries: "cranberry", mushrooms: "mushroom", carrots: "carrot", tomatoes: "tomato", "turkey breast": "turkey", turkey_breast: "turkey", "chicken stock": "stock", broth: "stock",
  cream: "milk", "pie crust": "pie", crust: "pie", "pumpkin puree": "pumpkin", "dinner rolls": "roll", rolls: "roll", fish: "fish", lemons: "lemon",
};
export function itemKey(name: string): string {
  const n = name.toLowerCase().trim();
  if (items[n]) return n;
  const a = ALIASES[n];
  if (a) return a;
  const hit = Object.keys(items).find((k) => n.includes(k));
  return hit ?? "potato";
}
export function hasItem(name: string): boolean {
  const n = name.toLowerCase().trim();
  return Boolean(items[n] || ALIASES[n] || Object.keys(items).some((k) => n.includes(k)));
}

export const icons: Record<string, () => string> = {
  hand: () => `<path d="M-10 14 Q-16 2 -14 -4 Q-12 -8 -9 -4 L-7 2 L-7 -14 Q-5 -18 -3 -14 L-2 -2 L-1 -17 Q1 -20 3 -17 L3 -2 L5 -15 Q7 -18 9 -15 L8 0 L11 -9 Q14 -11 15 -7 L10 10 Q6 16 -10 14Z" fill="#f2c4a0" ${S}/>`,
  oven: () => `<rect x="-18" y="-16" width="36" height="32" rx="4" fill="#e3d9c8" ${S}/><rect x="-13" y="-5" width="26" height="16" rx="3" fill="#f0b27a" ${S}/><circle cx="-10" cy="-11" r="2" fill="${INK}"/><circle cx="-3" cy="-11" r="2" fill="${INK}"/>`,
  flame: () => `<path d="M0 -18 Q12 -4 9 6 Q7 15 0 16 Q-7 15 -9 6 Q-11 -4 -2 -10 Q-2 -2 2 0 Q4 -8 0 -18Z" fill="#ec9a64" ${S}/><path d="M0 4 Q4 8 2 12 Q0 14 -2 12 Q-4 8 0 4Z" fill="#f6d27a" ${s}/>`,
  fryer: () => `<path d="M-14 -14 Q0 -18 14 -14 L16 14 Q0 18 -16 14Z" fill="#7d7570" ${S}/><rect x="-9" y="-6" width="18" height="10" rx="3" fill="#a9c48c" ${s}/>`,
  board: () => `<path d="M-18 -6 Q0 -10 18 -6 L16 10 Q0 13 -16 10Z" fill="#dcb88d" ${S}/><circle cx="14" cy="-2" r="2" fill="none" ${s}/>`,
  bowl: () => `<path d="M-16 -2 Q-14 14 0 14 Q14 14 16 -2Z" fill="#e7b3b0" ${S}/><ellipse cx="0" cy="-2" rx="16" ry="4" fill="#f3ebdc" ${S}/>`,
  basket: () => `<path d="M-16 -4 L16 -4 L12 14 L-12 14Z" fill="#e3c08f" ${S}/><path d="M-10 -4 Q0 -20 10 -4" fill="none" ${S}/>`,
  users: () => `<circle cx="-6" cy="-6" r="6" fill="#f2c4a0" ${S}/><circle cx="8" cy="-4" r="5" fill="#a8b99a" ${S}/><path d="M-16 12 Q-6 -2 4 12Z" fill="#9fb7c9" ${S}/><path d="M2 12 Q8 2 16 12Z" fill="#e7b3b0" ${S}/>`,
  microwave: () => `<rect x="-18" y="-12" width="36" height="24" rx="3" fill="#d9d3cb" ${S}/><rect x="-14" y="-8" width="20" height="16" rx="2" fill="#a9b8c4" ${s}/><circle cx="12" cy="-4" r="1.6" fill="${INK}"/>`,
  pot: () => `<path d="M-15 -6 L-13 12 Q0 16 13 12 L15 -6 Z" fill="#9fb7c9" ${S}/><ellipse cx="0" cy="-6" rx="15" ry="4" fill="#4f4843" ${s}/>`,
  grill: () => `<path d="M-16 -4 Q0 12 16 -4Z" fill="#4f4843" ${S}/><path d="M-12 -8 h24 M-12 -12 h24" ${s}/><path d="M-8 6 l-4 10 M8 6 l4 10" ${S}/>`,
  gear: () => `<circle r="9" fill="#d9d3cb" ${S}/><circle r="3.5" fill="#f5eee0" ${s}/>`,
};
const TOOL_ICON: Record<string, string> = {
  oven: "oven", burner: "flame", stove: "flame", air_fryer: "fryer", fryer: "fryer", microwave: "microwave", slow_cooker: "pot", pressure_cooker: "pot",
  grill: "grill", board: "board", counter: "board", custom: "gear", person: "hand", hand: "hand", bowl: "bowl", basket: "basket", users: "users", pot: "pot",
};
export const toolIconKey = (tool: string): string => TOOL_ICON[tool] ?? (icons[tool] ? tool : "gear");

export const item = (name: string, x = 0, y = 0, sc = 1, rot = 0, color?: string): string =>
  `<g transform="translate(${x},${y}) rotate(${rot}) scale(${sc})">${(items[itemKey(name)] ?? items.potato!)(color)}</g>`;

interface Vessel { area: [number, number, number, number]; back: string; front: string }
const skillet: Vessel = {
  area: [100, 78, 52, 14],
  back: `<ellipse cx="100" cy="78" rx="66" ry="22" fill="#5f5752" ${S}/><ellipse cx="100" cy="79" rx="58" ry="17" fill="#6f6761"/>`,
  front: `<path d="M34 78 C36 96 70 104 100 104 C130 104 164 96 166 78 C150 93 128 98 100 98 C72 98 50 93 34 78Z" fill="#4f4843" ${S}/><path d="M165 84 L198 74 Q202 76 199 81 L167 92Z" fill="#8a6a4f" ${S}/>`,
};
const pot: Vessel = {
  area: [100, 54, 44, 10],
  back: `<ellipse cx="100" cy="46" rx="54" ry="15" fill="#4f4843" ${S}/>`,
  front: `<path d="M46 46 L50 110 Q100 126 150 110 L154 46 Q100 64 46 46Z" fill="#9fb7c9" ${S}/><path d="M60 62 L62 104" stroke="#fff" stroke-width="3" opacity=".45" stroke-linecap="round"/><path d="M46 56 q-10 0 -10 7 q0 6 11 5 M154 56 q10 0 10 7 q0 6 -11 5" fill="none" ${S}/>`,
};
const sheetpan: Vessel = {
  area: [100, 82, 66, 11],
  back: `<path d="M28 68 L172 68 L190 98 L10 98Z" fill="#d6d1c7" ${S}/><path d="M36 72 L164 72 L178 94 L22 94Z" fill="#c4beb2"/>`,
  front: `<path d="M10 98 L190 98 L190 104 L10 104Z" fill="#bcb5a8" ${S}/>`,
};
const bowl: Vessel = {
  area: [100, 70, 50, 11],
  back: `<ellipse cx="100" cy="68" rx="60" ry="16" fill="#f3ebdc" ${S}/>`,
  front: `<path d="M40 68 Q44 116 100 118 Q156 116 160 68 Q100 92 40 68Z" fill="#e7b3b0" ${S}/><path d="M56 84 Q70 104 92 108" fill="none" stroke="#fff" stroke-width="3" opacity=".5" stroke-linecap="round"/>`,
};
const board: Vessel = {
  area: [100, 84, 58, 12],
  back: `<path d="M18 70 Q100 60 182 70 L176 104 Q100 112 24 104Z" fill="#dcb88d" ${S}/><path d="M40 78 Q100 72 160 78 M44 92 Q100 88 150 94" fill="none" stroke="#b98d5f" stroke-width="1.2" opacity=".7"/>`,
  front: ``,
};
const basket: Vessel = {
  area: [100, 74, 46, 12],
  back: `<path d="M42 50 L158 50 L152 108 Q100 116 48 108Z" fill="#3f3b38" ${S}/><ellipse cx="100" cy="56" rx="54" ry="10" fill="#575250"/>`,
  front: `<path d="M48 96 Q100 104 152 96" fill="none" stroke="#6b6662" stroke-width="1.2"/><path d="M152 70 L190 66 Q194 72 188 76 L150 82Z" fill="#2f2b29" ${S}/>`,
};
const plate: Vessel = {
  area: [100, 76, 48, 12],
  back: `<ellipse cx="100" cy="78" rx="70" ry="20" fill="#fbf6ec" ${S}/><ellipse cx="100" cy="78" rx="50" ry="13" fill="none" stroke="${INK}" stroke-width="1" opacity=".35"/>`,
  front: ``,
};
const pieDish: Vessel = {
  area: [100, 74, 52, 12],
  back: `<ellipse cx="100" cy="76" rx="64" ry="20" fill="#f3ebdc" ${S}/>`,
  front: `<path d="M36 76 Q40 98 100 100 Q160 98 164 76 Q100 96 36 76Z" fill="#9fb7c9" ${S}/>`,
};
const roastingPan: Vessel = {
  area: [100, 72, 56, 12],
  back: `<path d="M30 62 L170 62 L176 70 L24 70Z" fill="#7d7570" ${S}/>`,
  front: `<path d="M24 70 L176 70 L166 104 L34 104Z" fill="#8f8780" ${S}/><path d="M24 74 l-10 -4 M176 74 l10 -4" ${S}/>`,
};
const vessels: Record<string, Vessel> = {
  skillet, pot, sheetpan, bowl, board, basket, plate, wok: skillet, saucepan: pot, dutch_oven: pot, pie_dish: pieDish, roasting_pan: roastingPan,
};

function scatter(area: [number, number, number, number], n: number, draw: (x: number, y: number, i: number) => string): string {
  const [cx, cy, rx, ry] = area;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.92;
    pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]);
  }
  return pts.sort((a, b) => a[1] - b[1]).map(([x, y], i) => draw(x, y, i)).join("");
}

function contents(c: SceneContent, area: [number, number, number, number], extraBrown: number): string {
  const col = brown(c.color || "#e9c39a", (c.browning ?? 0) + extraBrown);
  const [cx, cy, rx, ry] = area;
  const f = (v: number): string => v.toFixed(1);
  switch (c.kind) {
    case "liquid": case "sauce": case "batter": {
      let out = `<ellipse cx="${cx}" cy="${cy}" rx="${rx + 4}" ry="${ry + 2}" fill="${col}" ${s}/><ellipse cx="${cx - rx * 0.3}" cy="${cy - ry * 0.3}" rx="${rx * 0.35}" ry="${ry * 0.25}" fill="${light(col, 0.4)}" opacity=".7"/>`;
      if (c.bubbling) out += scatter(area, 7, (x, y, i) => `<circle class="bub" style="animation-delay:${(i * 0.23).toFixed(2)}s" cx="${f(x)}" cy="${f(y)}" r="${(1.5 + rnd() * 2).toFixed(1)}" fill="none" stroke="${light(col, 0.6)}" stroke-width="1.3"/>`);
      return out;
    }
    case "mash":
      return `<path d="M${cx - rx} ${cy + 2} Q${cx - rx * 0.6} ${cy - ry * 1.6} ${cx - 10} ${cy - ry} Q${cx} ${cy - ry * 2} ${cx + 12} ${cy - ry * 0.9} Q${cx + rx * 0.6} ${cy - ry * 1.5} ${cx + rx} ${cy + 2} Z" fill="${col}" ${s}/><path d="M${cx - 18} ${cy - 4} q6 -4 12 0 M${cx + 6} ${cy - 6} q5 -3 10 1" fill="none" ${s} opacity=".5"/>`;
    case "diced": case "grains":
      return scatter(area, c.count ?? (c.kind === "grains" ? 40 : 22), (x, y) => {
        const z = (c.kind === "grains" ? 3 : 5) + rnd() * 3;
        return `<rect x="${f(x - z / 2)}" y="${f(y - z / 2)}" width="${f(z)}" height="${f(z * 0.8)}" rx="1.5" transform="rotate(${(rnd() * 60 - 30).toFixed(0)} ${f(x)} ${f(y)})" fill="${col}" ${s}/>`;
      });
    case "sliced":
      return scatter(area, c.count ?? 14, (x, y) => `<path d="M${f(x - 6)} ${f(y)} a6 3.6 0 0 1 12 0Z" transform="rotate(${(rnd() * 50 - 25).toFixed(0)} ${f(x)} ${f(y)})" fill="${col}" ${s}/>`);
    case "pieces":
      return scatter(area, c.count ?? 8, (x, y) => {
        const w = 9 + rnd() * 5;
        return `<path d="M${f(x - w)} ${f(y)} q${w * 0.2} -${w * 0.7} ${w} -${w * 0.55} q${w * 0.9} 0 ${w} ${w * 0.5} q-${w * 0.3} ${w * 0.6} -${w} ${w * 0.45} q-${w * 0.8} -.1 -${w} -${w * 0.4}Z" fill="${col}" ${s}/>`;
      });
    case "leaves":
      return scatter(area, c.count ?? 10, (x, y) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="5" ry="2.4" transform="rotate(${(rnd() * 180).toFixed(0)} ${f(x)} ${f(y)})" fill="${col}" ${s}/>`);
    case "item": {
      const n = c.count ?? 1, sc = c.scale ?? 1.1;
      return Array.from({ length: n }, (_, i) => item(c.item ?? "potato", cx + (i - (n - 1) / 2) * 26 * sc, cy - 4, sc, rnd() * 16 - 8, c.browning ? col : undefined)).join("");
    }
  }
}

const utensils: Record<string, string> = {
  spatula: `<path d="M118 20 L104 60" ${S} stroke-width="4.5" stroke="#8a6a4f"/><path d="M96 58 L112 62 L108 80 L90 76Z" fill="#c9b9a6" ${S}/>`,
  spoon: `<path d="M126 14 L106 62" stroke="#a87a50" stroke-width="5" stroke-linecap="round"/><ellipse cx="103" cy="70" rx="8" ry="11" transform="rotate(22 103 70)" fill="#c9965f" ${S}/>`,
  ladle: `<path d="M130 10 L108 58" stroke="#9aa4ac" stroke-width="4" stroke-linecap="round"/><ellipse cx="104" cy="66" rx="12" ry="8" fill="#9aa4ac" ${S}/>`,
  whisk: `<path d="M124 10 L110 40" stroke="#8a6a4f" stroke-width="5" stroke-linecap="round"/><path d="M110 40 Q86 66 100 80 Q114 86 116 44 M110 40 Q94 72 108 80 M110 40 Q120 70 104 82" fill="none" stroke="#7a8590" stroke-width="1.8"/>`,
  knife: `<path d="M60 70 L150 50 L156 58 Q110 76 62 76Z" fill="#dfe4e6" ${S}/><path d="M150 50 L182 42 L186 50 L156 58Z" fill="#4f4843" ${S}/>`,
  peeler: `<path d="M150 40 L120 62" stroke="#a87a50" stroke-width="5" stroke-linecap="round"/><path d="M120 62 L104 74" stroke="#9aa4ac" stroke-width="3"/>`,
  tongs: `<path d="M150 14 L104 66 M158 20 L112 70" fill="none" stroke="#7a8590" stroke-width="3" stroke-linecap="round"/><path d="M150 14 L158 20" ${S}/>`,
  masher: `<path d="M100 8 L100 50" stroke="#a87a50" stroke-width="5" stroke-linecap="round"/><path d="M82 52 Q100 46 118 52 L118 58 Q100 52 82 58Z" fill="#9aa4ac" ${S}/>`,
  thermometer: `<path d="M124 6 L108 70" stroke="#e8e4dc" stroke-width="5" stroke-linecap="round"/><circle cx="128" cy="2" r="9" fill="#fbf6ec" ${S}/><path d="M128 2 l4 -4" ${s}/>`,
  rolling_pin: `<rect x="50" y="40" width="100" height="14" rx="7" fill="#dcb88d" ${S}/><path d="M50 47 h-16 M150 47 h16" stroke="#a87a50" stroke-width="5" stroke-linecap="round"/>`,
};
const motionFor: Record<string, string> = { stir: "m-stir", whisk: "m-whisk", chop: "m-chop", mash: "m-mash", flip: "m-toss", pour: "m-stir", baste: "m-stir" };

function heat(level: number): string {
  if (!level) return `<path d="M30 124 L170 124" ${s} opacity=".4"/>`;
  const out = [`<path d="M30 124 L170 124" ${s}/>`];
  for (let i = 0; i < 6; i++) {
    const x = 52 + i * 19, h = 6 + level * 4;
    out.push(`<path class="flame" style="animation-delay:${(i * 0.13).toFixed(2)}s" d="M${x - 4} 122 Q${x - 5} ${122 - h * 0.6} ${x} ${122 - h} Q${x + 5} ${122 - h * 0.6} ${x + 4} 122Z" fill="${level > 2 ? "#e8885c" : "#9fb7c9"}" stroke="${INK}" stroke-width="1"/>`);
  }
  return out.join("");
}
const effects: Record<string, () => string> = {
  steam: () => `<g class="steam" fill="none" stroke="#b9ab9c" stroke-width="2" stroke-linecap="round">${[80, 100, 122].map((x) => `<path d="M${x} 44 q-6 -7 0 -14 q6 -7 0 -14"/>`).join("")}</g>`,
  smoke: () => `<g class="steam" fill="none" stroke="#8a7c70" stroke-width="3" stroke-linecap="round">${[86, 112].map((x) => `<path d="M${x} 44 q-8 -7 0 -14 q8 -7 0 -14"/>`).join("")}</g>`,
  sizzle: () => `<g class="sizzle" stroke="${INK}" stroke-width="1.3" stroke-linecap="round">${[[36, 60, -1], [44, 52, -1], [164, 58, 1], [156, 50, 1]].map(([x, y, d]) => `<path d="M${x} ${y} l${(d ?? 1) * 5} -5"/>`).join("")}</g>`,
  sparkle: () => `<g class="glow" fill="#f3dc9a" stroke="${INK}" stroke-width="1">${[[150, 30], [46, 36]].map(([x = 0, y = 0]) => `<path d="M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2}Z"/>`).join("")}</g>`,
  bubbles: () => `<g fill="none" stroke="#b9ab9c" stroke-width="1.3">${[[90, 50], [104, 44], [116, 52]].map(([x, y], i) => `<circle class="bub" style="animation-delay:${i * 0.4}s" cx="${x}" cy="${y}" r="3"/>`).join("")}</g>`,
  drip: () => `<path class="bub" d="M100 108 q-3 6 0 8 q3 -2 0 -8Z" fill="#9fb7c9" stroke="${INK}" stroke-width="1"/>`,
};

/** line-and-wash: watercolour fills (no strokes) + a misregistered sepia pencil layer (no fills) */
export function paint(svg: string): string {
  const wash = svg.replace(/stroke="[^"]*"/g, 'stroke="none"').replace(/stroke-width="[^"]*"/g, "");
  const line = svg
    .replace(/fill="(?!none|url)[^"]*"/g, 'fill="none"')
    .replace(/stroke="#4a3f38"/g, 'stroke="#6b5444"')
    .replace(/stroke-width="([\d.]+)"/g, (_m, w: string) => `stroke-width="${(Number(w) * 0.62).toFixed(2)}"`);
  return `<g filter="url(#wc)" style="mix-blend-mode:multiply" opacity=".92">${wash}</g><g filter="url(#pencil)" transform="translate(.7,-.5)">${line}</g>`;
}

export function sceneSvg(spec: SceneSpec, progress = 0): string {
  seed = spec.seed ?? 11;
  const v = vessels[spec.vessel] ?? plate;
  const extra = Math.max(0, Math.min(1, progress)) * 0.25;
  const inner = (spec.contents ?? []).map((c) => contents(c, v.area, extra)).join("");
  const ut = spec.utensil && utensils[spec.utensil] ? `<g class="${motionFor[spec.motion ?? ""] ?? ""}">${utensils[spec.utensil]}</g>` : "";
  const body = `${heat(spec.heat ?? 0)}${v.back}<g class="${spec.motion === "toss" ? "m-toss" : ""}">${inner}</g>${v.front}`;
  const fx = (spec.effects ?? []).map((e) => effects[e]?.() ?? "").join("");
  return `<svg viewBox="0 0 200 135" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">${paint(body + ut)}<g filter="url(#pencil)">${fx}</g></svg>`;
}

export function itemSvg(name: string, color?: string): string {
  return `<svg viewBox="-30 -22 60 44" width="100%" height="100%">${paint(item(name, 0, 0, 1, 0, color))}</svg>`;
}
export function iconSvg(key: string): string {
  return `<svg viewBox="-22 -22 44 44" width="100%" height="100%">${paint((icons[key] ?? icons.gear!)())}</svg>`;
}

export type FaceMood = "idle" | "talk" | "listen" | "think" | "happy";
export function nonnaSvg(mood: FaceMood): string {
  const mouth =
    mood === "talk"
      ? `<ellipse cx="50" cy="66" rx="5" ry="3.6" fill="#b8574a" ${s}><animate attributeName="ry" values="1.2;4;2;3.6;1.2" dur=".9s" repeatCount="indefinite"/></ellipse>`
      : mood === "think"
        ? `<path d="M45 66 Q50 64 55 66" fill="none" ${S}/>`
        : mood === "listen"
          ? `<ellipse cx="50" cy="66" rx="3" ry="2" fill="#b8574a" ${s}/>`
          : `<path d="M43 64 Q50 ${mood === "happy" ? 72 : 70} 57 64" fill="none" ${S}/>`;
  const eyes = mood === "think" ? `<g class="blink" transform="translate(2,-2)">` : `<g class="blink">`;
  return `<svg viewBox="0 0 100 100" width="100%" height="100%">${paint(`
    <circle cx="50" cy="16" r="12" fill="#d9d3cb" ${S}/><path d="M44 12 q6 -4 12 1" fill="none" ${s}/>
    <path d="M18 54 Q16 24 50 22 Q84 24 82 54 Q82 86 50 88 Q18 86 18 54Z" fill="#f6d2b4" ${S}/>
    <path d="M18 52 Q18 24 50 23 Q82 24 82 52 Q74 34 60 30 Q50 40 30 36 Q22 42 18 52Z" fill="#e2ddd5" ${S}/>
    <circle cx="38" cy="54" r="9" fill="none" ${s}/><circle cx="62" cy="54" r="9" fill="none" ${s}/><path d="M47 54 h6" ${s}/>
    <ellipse cx="30" cy="66" rx="6" ry="3.5" fill="#ec9a8c" opacity=".55"/><ellipse cx="70" cy="66" rx="6" ry="3.5" fill="#ec9a8c" opacity=".55"/>
  `)}${eyes}<circle cx="38" cy="54" r="2.6" fill="${INK}"/><circle cx="62" cy="54" r="2.6" fill="${INK}"/></g>${mouth}</svg>`;
}

/** Plated-dish ids → a scene composition. */
export const PLATED: Record<string, SceneSpec> = {
  roast_turkey: { vessel: "board", contents: [{ kind: "item", item: "turkey", scale: 1.9 }, { kind: "leaves", color: "#8fb37a", count: 6 }] },
  mashed_potatoes: { vessel: "pot", contents: [{ kind: "mash", color: "#f1e1b8" }], utensil: "masher", effects: ["steam"] },
  green_beans: { vessel: "basket", contents: [{ kind: "item", item: "beans", count: 2, scale: 1.1 }] },
  gravy: { vessel: "saucepan", contents: [{ kind: "sauce", color: "#b9855a" }], utensil: "whisk" },
  cranberry_sauce: { vessel: "bowl", contents: [{ kind: "item", item: "cranberry", count: 3, scale: 1 }] },
  pumpkin_pie: { vessel: "pie_dish", contents: [{ kind: "liquid", color: "#e39a52" }] },
  dinner_rolls: { vessel: "sheetpan", contents: [{ kind: "item", item: "roll", count: 4, scale: 1 }] },
  mushroom_pot_pie: { vessel: "skillet", heat: 1, contents: [{ kind: "pieces", color: "#c9a27e", browning: 0.3, count: 9 }], utensil: "spoon" },
  miso_salmon: { vessel: "sheetpan", contents: [{ kind: "item", item: "salmon", count: 2 }] },
  fried_rice: { vessel: "skillet", contents: [{ kind: "grains", color: "#f4e6c4", count: 30 }, { kind: "diced", color: "#9cbf7e", count: 8 }] },
  tomato_soup: { vessel: "pot", contents: [{ kind: "liquid", color: "#d2603f" }] },
  stuffing: { vessel: "roasting_pan", contents: [{ kind: "diced", color: "#d6a86a", browning: 0.3, count: 26 }, { kind: "leaves", color: "#8fb37a", count: 5 }] },
};

export const parts = {
  items: Object.keys(items),
  vessels: Object.keys(vessels),
  utensils: Object.keys(utensils),
  plated: Object.keys(PLATED),
};
