// Ingredient icons, overhead, drawn around (0,0) in a ~40-unit box. Same light/no-outline rules.
import { berry, blob, circ, dk, emboss, f, id, lt, radial, rng, rosemary, sage, scatter, shadowOf, taper, type Rng } from "./core";
import { bean, roll } from "./dishes";
import { customFor } from "./custom";

type Item = (r: Rng, c?: string) => { defs: string; body: string };
const solid = (d: string, c: string, g = id("it")): { defs: string; body: string } => ({
  defs: radial(g, [[0, lt(c, 0.35)], [0.65, c], [1, dk(c, 0.25)]], 0.35, 0.3, 0.8),
  body: shadowOf(d, 0.35, 1.5, 2.2, "b05") + `<path d="${d}" fill="url(#${g})"/>`,
});
const round = (R: number, c: string): { defs: string; body: string } => solid(`M${-R} 0 a${R} ${R} 0 1 1 ${2 * R} 0 a${R} ${R} 0 1 1 ${-2 * R} 0`, c);
const add = (a: { defs: string; body: string }, body: string, defs = ""): { defs: string; body: string } => ({ defs: a.defs + defs, body: a.body + body });

const ITEMS: Record<string, Item> = {
  carrot: (_r, c = "#ec8a3a") => add(solid(taper(-17, 0, 6, 15, 0, 1.6, 0.05), c), `<path d="M-10 -3 l2 3 M-3 -4 l2 3 M4 -3 l2 2.5" stroke="${dk(c, 0.3)}" stroke-width=".8" opacity=".6"/>` +
    [-0.5, 0, 0.5].map((a) => `<path d="M-17 0 l${f(-9 * Math.cos(a))} ${f(-9 * Math.sin(a))}" stroke="#5f9a40" stroke-width="2" stroke-linecap="round"/>`).join("")),
  potato: (r, c = "#d6b07a") => add(solid(blob([[-16, 0], [-10, -11], [4, -12], [16, -5], [15, 7], [2, 12], [-12, 9]]), c), scatter(r, 5, 0, 0, 10, (x, y) => circ(x, y, 0.9, `fill="${dk(c, 0.45)}" opacity=".6"`))),
  onion: (_r, c = "#e2b27a") => add(round(13, c), [5, 9].map((rr) => circ(0, 0, rr, `fill="none" stroke="${dk(c, 0.2)}" stroke-width=".7" opacity=".5"`)).join("") + `<path d="M0 -13 l1 -5" stroke="#a8874a" stroke-width="1.6" stroke-linecap="round"/>`),
  garlic: (_r, c = "#f3ede0") => add(round(12, c), [0, 72, 144, 216, 288].map((a) => `<path d="M0 0 L${f(Math.cos((a * Math.PI) / 180) * 11)} ${f(Math.sin((a * Math.PI) / 180) * 11)}" stroke="#d9cdb6" stroke-width=".8"/>`).join("") + circ(0, 0, 2, 'fill="#c8b48e"')),
  beans: (r) => ({ defs: "", body: [0, 1, 2].map((i) => bean({ x: -2 + i * 2, y: -6 + i * 6, rot: -20 + i * 8, l: 34, c: ["#4f8a34", "#5f9a40", "#6aa449"][i] ?? "#5f9a40" }, r)).join("") }),
  tomato: (_r, c = "#d9452e") => add(round(13, c), `<path d="M0 0 l-5 -3 M0 0 l5 -3 M0 0 l0 6 M0 0 l-5 3 M0 0 l5 3" stroke="#4f7a36" stroke-width="2" stroke-linecap="round"/>` + circ(-5, -5, 2.2, 'fill="#fff" opacity=".5"')),
  cranberry: (r) => ({ defs: "", body: ([[-6, -3, 6], [5, -5, 5.5], [0, 6, 6], [-9, 8, 4.5], [10, 6, 5]] as const).map(([x, y, b]) => berry(x, y, b, r() > 0.5 ? "#a51e38" : "#bf2f46")).join("") }),
  herb: (r) => ({ defs: "", body: rosemary(-14, 10, 30, -0.8, r) }),
  sage: () => ({ defs: "", body: sage(-12, 0, 1, -10) + sage(-10, 2, 0.8, 30) }),
  mushroom: (_r, c = "#c9a27e") => add(round(13, c), `${circ(0, 0, 4, `fill="${lt(c, 0.4)}"`)}<path d="M-9 -7 q4 -4 9 -5" stroke="#fff" stroke-width="1.4" opacity=".5" fill="none"/>`),
  egg: (_r, c = "#f6ead6") => solid(blob([[0, -15], [10, -8], [11, 5], [0, 14], [-11, 5], [-10, -8]]), c),
  butter: (_r, c = "#f6dd86") => add({ defs: "", body: emboss("M-15 -9 L15 -9 L15 9 L-15 9Z", c, { sh: 0.35, hl: 0.5, o: 1.4 }) }, '<path d="M-14 -8 L14 -8" stroke="#fffbe6" stroke-width="1.4"/>'),
  turkey: (_r, c = "#e8b38a") => add(solid(blob([[-16, -6], [-4, -14], [12, -10], [17, 2], [8, 12], [-10, 11]]), c), `<path d="M-8 -6 q8 4 16 0" stroke="#fff" stroke-width="1.6" opacity=".5" fill="none"/>`),
  chicken: (_r, c = "#eeb898") => add(solid(blob([[-14, -6], [-2, -12], [12, -8], [15, 4], [4, 12], [-10, 9]]), c), `<path d="M-6 -6 q6 3 12 0" stroke="#fff" stroke-width="1.4" opacity=".5" fill="none"/>`),
  fish: (_r, c = "#f08a62") => add(solid(blob([[-18, -2], [-6, -9], [12, -7], [18, 0], [12, 7], [-6, 9]]), c), [-8, -2, 4, 10].map((x) => `<path d="M${x} -7 q3 7 0 14" stroke="#ffe3cf" stroke-width="1.4" fill="none" opacity=".6"/>`).join("")),
  lemon: (r) => ({ defs: "", body: `<g>${circ(0, 0, 13, 'fill="#e9bf2e"')}${circ(0, 0, 11.5, 'fill="#fbf2cf"')}${Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * 6.283; return `<path d="M0 0 L${f(Math.cos(a) * 9.5)} ${f(Math.sin(a) * 9.5)} A9.5 9.5 0 0 1 ${f(Math.cos(a + 0.7) * 9.5)} ${f(Math.sin(a + 0.7) * 9.5)}Z" fill="#f7dc6a" opacity="${f(0.85 + r() * 0.15)}"/>`; }).join("")}</g>` }),
  flour: (r) => add(round(15, "#d9cfc0"), circ(0, 0, 12, 'fill="#fbf8f2"') + scatter(r, 12, 0, 0, 10, (x, y) => circ(x, y, 1.6, 'fill="#fff" opacity=".8" filter="url(#b05)"'))),
  sugar: (r) => add(round(15, "#d9cfc0"), circ(0, 0, 12, 'fill="#fdfcf8"') + scatter(r, 18, 0, 0, 10, (x, y) => `<rect x="${f(x)}" y="${f(y)}" width="1.4" height="1.4" fill="#e8e2d6"/>`)),
  salt: (r) => add(round(11, "#cfc6b8"), circ(0, 0, 8.5, 'fill="#fbfaf6"') + scatter(r, 10, 0, 0, 7, (x, y) => `<rect x="${f(x)}" y="${f(y)}" width="1.6" height="1.6" fill="#ddd6ca"/>`)),
  pepper: (r) => add(round(11, "#cfc6b8"), circ(0, 0, 8.5, 'fill="#efe9de"') + scatter(r, 14, 0, 0, 7, (x, y) => circ(x, y, 1.1, 'fill="#2e2018"'))),
  stock: (_r) => add(round(14, "#d4d0ca"), circ(0, 0, 11, 'fill="#d9a85a"') + '<ellipse cx="-4" cy="-4" rx="4" ry="2" fill="#fff" opacity=".45"/>'),
  milk: (_r) => add(round(14, "#d4d0ca"), circ(0, 0, 11, 'fill="#fbfaf5"') + '<ellipse cx="-4" cy="-4" rx="4" ry="2" fill="#fff"/>'),
  cream: (_r) => add(round(14, "#d4d0ca"), circ(0, 0, 11, 'fill="#fbf3de"') + '<ellipse cx="-4" cy="-4" rx="4" ry="2" fill="#fff"/>'),
  oil: (_r) => add(round(13, "#e7e1d6"), circ(0, 0, 9.5, 'fill="#e3b53a" opacity=".9"') + '<ellipse cx="-3" cy="-3" rx="3" ry="1.6" fill="#fff" opacity=".7"/>'),
  pumpkin: (_r, c = "#e3853a") => add(solid(blob([[-16, 0], [-12, -12], [0, -15], [12, -12], [16, 0], [12, 12], [0, 15], [-12, 12]]), c),
    [0, 60, 120, 180, 240, 300].map((a) => `<path d="M0 0 L${f(Math.cos((a * Math.PI) / 180) * 14)} ${f(Math.sin((a * Math.PI) / 180) * 14)}" stroke="${dk(c, 0.3)}" stroke-width="1.4" opacity=".5"/>`).join("") + circ(0, 0, 3, 'fill="#6b5233"')),
  pastry: (_r) => add(round(14, "#f3e2bf"), '<path d="M-8 -6 q8 -4 16 0" stroke="#fff" stroke-width="1.4" opacity=".6" fill="none"/>'),
  bread: (r) => ({ defs: "", body: roll(0, 0, 0.75, r) }),
  rice: (r) => add(round(14, "#2f4a5a"), circ(0, 0, 11, 'fill="#efe6d4"') + scatter(r, 30, 0, 0, 10, (x, y) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="1.8" ry=".9" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})" fill="#fbf4e2" stroke="#c9b48a" stroke-width=".2"/>`)),
  celery: (_r) => add(solid(taper(-16, 0, 4.2, 16, 0, 3.6, 0.02), "#a9c97a"), '<path d="M-14 -1.5 L14 -1.5 M-14 1.5 L14 1.5" stroke="#d9ecbe" stroke-width=".7"/>'),
  peas: (_r) => ({ defs: "", body: ([[-6, -4], [3, -6], [7, 3], [-2, 5], [-9, 4]] as const).map(([x, y]) => circ(x + 0.6, y + 0.8, 4, 'fill="#2a3a10" opacity=".35"') + circ(x, y, 4, 'fill="#7bb04f"') + circ(x - 1.3, y - 1.3, 1.2, 'fill="#e2f4c8"')).join("") }),
  cheese: (_r) => add(solid("M-15 8 L14 -10 L16 8Z", "#f2cf6a"), circ(4, 2, 2, 'fill="#d9ae3a"') + circ(10, 5, 1.4, 'fill="#d9ae3a"')),
  apple: (_r, c = "#c8402e") => add(round(13, c), `<path d="M0 -2 l2 -6" stroke="#6b5233" stroke-width="1.6" stroke-linecap="round"/>` + sage(1, -7, 0.4, -30) + circ(-5, -5, 2.4, 'fill="#fff" opacity=".4"')),
  cinnamon: (_r) => ({ defs: "", body: [-4, 4].map((y) => emboss(`M-15 ${y - 2.6} L15 ${y - 2.6} L15 ${y + 2.6} L-15 ${y + 2.6}Z`, "#9a5a2a", { sh: 0.4, hl: 0.25, o: 1 })).join("") }),
  almond: (_r) => ({ defs: "", body: [[-5, -3, 20], [6, 4, -30]].map(([x, y, a]) => `<g transform="translate(${x},${y}) rotate(${a})">${emboss("M-8 0 Q0 -5 8 0 Q0 4 -8 0Z", "#c8925a", { sh: 0.35, hl: 0.3, o: 1 })}</g>`).join("") }),
  wine: (_r) => add(round(13, "#d4d0ca"), circ(0, 0, 10, 'fill="#7a1a2a"') + '<ellipse cx="-3" cy="-3" rx="3" ry="1.6" fill="#fff" opacity=".5"/>'),
  jar: (_r) => add(round(13, "#cfc3ae"), circ(0, 0, 9, 'fill="#efe7d8"') + circ(0, 0, 9, 'fill="none" stroke="#b9ab94" stroke-width="1.2"')),
};

const ALIASES: Array<[RegExp, string]> = [
  [/carrot/, "carrot"], [/potato/, "potato"], [/shallot|onion|leek/, "onion"], [/garlic/, "garlic"], [/green bean|bean/, "beans"],
  [/tomato/, "tomato"], [/cranberr/, "cranberry"], [/sage/, "sage"], [/rosemary|thyme|parsley|herb|chive|basil|dill|scallion/, "herb"],
  [/mushroom/, "mushroom"], [/egg/, "egg"], [/butter/, "butter"], [/turkey/, "turkey"], [/chicken/, "chicken"], [/salmon|fish|cod/, "fish"],
  [/lemon|lime|orange|zest/, "lemon"], [/flour|cornstarch/, "flour"], [/sugar|syrup|honey/, "sugar"], [/salt/, "salt"], [/pepper/, "pepper"],
  [/stock|broth/, "stock"], [/milk/, "milk"], [/cream/, "cream"], [/oil/, "oil"], [/pumpkin|squash/, "pumpkin"], [/pastry|dough|crust|puff/, "pastry"],
  [/bread|roll|bun|yeast/, "bread"], [/rice/, "rice"], [/celery/, "celery"], [/\bpeas?\b/, "peas"], [/cheese|parmesan/, "cheese"], [/apple/, "apple"],
  [/cinnamon|nutmeg|spice|clove/, "cinnamon"], [/almond|pecan|nut/, "almond"], [/wine|vinegar|soy|miso/, "wine"],
];
export const ITEM_NAMES = Object.keys(ITEMS);
export function resolveItem(name: string): string {
  const k = name.toLowerCase().trim();
  if (ITEMS[k]) return k;
  for (const [re, v] of ALIASES) if (re.test(k)) return v;
  return "jar";
}
/** inner SVG (no <svg>) for an item drawn around 0,0, plus any defs it needs */
export function itemParts(name: string, seed = 1, color?: string): { defs: string; body: string } {
  // a built-in exact match wins; otherwise one Nonna drew; otherwise the nearest built-in
  if (!ITEMS[name.toLowerCase().trim()]) { const c = customFor(name, "item"); if (c) return { defs: "", body: c.svg }; }
  const fn = ITEMS[resolveItem(name)] ?? ITEMS["jar"];
  return fn ? fn(rng(seed), color) : { defs: "", body: "" };
}
