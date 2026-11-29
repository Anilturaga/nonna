// Plated dishes, overhead. Each returns a complete 300x300 SVG string.
import {
  basket, berry, blob, bowl, chive, circ, dk, drop, emboss, f, herbFleck, id, innerClip, lemonHalf, lt, mix, pan, pepper,
  pick, pieDish, plate, radial, radialU, rng, rosemary, sage, scatter, shadowOf, steam, svg, taper, LIGHT, type Rng,
} from "./core";
import { customFor } from "./custom";

export function turkey(seed = 4, bare = false): string {
  const r = rng(seed), cx = 150, cy = 150, P = plate(cx, cy, 138, "#f4efe5", "#b9a68e", 0.76), gS = id("ts"), gE = id("te"), clip = id("tc"), gM = id("tm");
  const body = blob([[0, -68], [-30, -64], [-50, -46], [-58, -14], [-64, 20], [-56, 50], [-34, 66], [0, 72], [34, 66], [56, 50], [64, 20], [58, -14], [50, -46], [30, -64]]);
  const lobe = (k: number): string => blob([[0, -62], [k * 26, -58], [k * 40, -36], [k * 42, 0], [k * 34, 30], [k * 16, 46], [0, 48]]);
  const drum = (k: number): string => taper(k * 46, 22, 18, k * 11, 77, 8, 0.12);
  let cells = "";
  for (let i = 0; i < 380; i++) {
    const x = -62 + r() * 124, y = -66 + r() * 140;
    cells += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(1.4 + r() * 3.4)}" ry="${f(1 + r() * 2)}" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})" fill="${r() > 0.5 ? "#6e2e0c" : "#ffd08a"}" opacity="${f(0.1 + r() * 0.2)}"/>`;
  }
  let glints = "";
  for (let i = 0; i < 50; i++) glints += circ(-46 + r() * 56, -56 + r() * 60, 0.35 + r() * 0.75, `fill="#fff" opacity="${f(0.35 + r() * 0.5)}"`);
  const roast = `<g transform="translate(${cx - 2},${cy - 22}) rotate(-6)">
    <ellipse cx="8" cy="16" rx="74" ry="84" fill="#4a2410" opacity=".42" filter="url(#b6)"/>
    <path d="${body}" fill="url(#${gS})"/><g clip-path="url(#${clip}b)">${cells}${glints}${herbFleck(r, 40, 0, 0, 64)}${pepper(r, 70, 0, 0, 64)}</g>
    ${shadowOf(lobe(-1), 0.28, 2, 3, "b3")}${shadowOf(lobe(1), 0.28, 2, 3, "b3")}
    <path d="${lobe(-1)}" fill="url(#${gS})"/><path d="${lobe(1)}" fill="url(#${gS})"/>
    <g clip-path="url(#${clip})">${cells}${herbFleck(r, 60, 0, -8, 44)}${pepper(r, 80, 0, -8, 46)}${glints}
      <path d="M0 -62 C2 -20 2 20 0 48" stroke="#5a240a" stroke-width="4" opacity=".45" fill="none" filter="url(#b1)"/>
      <path d="M-1.5 -60 C.5 -20 .5 18 -1.5 46" stroke="#ffe3ad" stroke-width="1" opacity=".5" fill="none"/>
      <path d="M-30 -30 C-26 -46 -16 -56 -6 -58" stroke="#fff6e0" stroke-width="3.2" opacity=".55" fill="none" stroke-linecap="round" filter="url(#b1)"/>
      <path d="M22 -50 C32 -40 38 -26 39 -12" stroke="#fff6e0" stroke-width="2.2" opacity=".3" fill="none" stroke-linecap="round" filter="url(#b1)"/>
    </g>
    <path d="${body}" fill="url(#${gE})"/>
    ${[-1, 1].map((k) => `${shadowOf(drum(k), 0.55, 2.5, 3.5, "b05")}${shadowOf(drum(k), 0.3, 4, 6, "b3")}<path d="${drum(k)}" fill="url(#${gS})"/><path d="${drum(k)}" fill="#8a3e10" opacity=".18"/><g clip-path="url(#${clip}d${k > 0 ? "r" : "l"})">${cells}<path d="${drum(k)}" fill="url(#${gE})"/></g>
      <path d="M${k * 30} 14 C${k * 26} 34 ${k * 16} 56 ${k * 4} 72" stroke="#4a1a04" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".5" filter="url(#b05)"/>
      <path d="M${k * 62} 30 C${k * 56} 50 ${k * 40} 66 ${k * 22} 78" stroke="#4a1a04" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".35" filter="url(#b05)"/>
      <path d="M${k * 46} 18 C${k * 38} 34 ${k * 26} 54 ${k * 16} 66" stroke="#fff3d6" stroke-width="3" opacity="${k < 0 ? 0.6 : 0.35}" fill="none" stroke-linecap="round" filter="url(#b05)"/>`).join("")}
    ${circ(-9.5, 79, 5.6, 'fill="#d8b27e"')}${circ(9.5, 79, 5.6, 'fill="#d1a56e"')}${circ(-10.5, 78, 2, 'fill="#f6ead2"')}${circ(8.5, 78, 2, 'fill="#f1e2c6"')}
    <path d="M-14 71 C-6 75 6 75 14 71 M-14 74 C-6 78 6 78 14 74" stroke="#efe6d4" stroke-width="1.3" fill="none" stroke-linecap="round"/>
  </g>`;
  let slices = "";
  for (let i = 0; i < 4; i++) {
    const a = ((8 + i * 15) * Math.PI) / 180, x = cx + Math.cos(a) * 96, y = cy + Math.sin(a) * 96 - 2, rot = 20 + i * 17 + 90;
    slices += `<g transform="translate(${f(x)},${f(y)}) rotate(${f(rot)})"><ellipse cx="1.2" cy="2" rx="22" ry="13" fill="#4a2a14" opacity=".3" filter="url(#b1)"/>
      <ellipse rx="22" ry="13" fill="#c98a4a"/><ellipse rx="21" ry="12" cy=".3" fill="url(#${gM})"/>
      ${[-11, -5, 1, 7, 13].map((u) => `<path d="M${u} -9 q2 9 ${u > 0 ? 1.5 : -1} 18" stroke="#e5cba6" stroke-width=".6" fill="none" opacity=".9"/>`).join("")}
      <path d="M-13 -6 q10 -5 22 -2" stroke="#fff" stroke-width="1.4" opacity=".7" fill="none" stroke-linecap="round"/></g>`;
  }
  const d = P.defs + radialU(gS, [[0, "#f8cd84"], [0.3, "#e3963f"], [0.68, "#b55e1e"], [1, "#7a3a10"]], -30, -40, 120) +
    radialU(gE, [[0, "#000", 0], [0.55, "#000", 0], [1, "#4a1c06", 0.5]], -26, -36, 110) +
    radial(gM, [[0, "#fdf4e6"], [0.75, "#f4e1c6"], [1, "#e2c094"]], 0.4, 0.35, 0.75) +
    `<clipPath id="${clip}"><path d="${lobe(-1)}"/><path d="${lobe(1)}"/></clipPath><clipPath id="${clip}b"><path d="${body}"/></clipPath><clipPath id="${clip}dl"><path d="${drum(-1)}"/></clipPath><clipPath id="${clip}dr"><path d="${drum(1)}"/></clipPath>`;
  if (bare) return svg(d, roast);
  return svg(d, P.body + circ(cx, cy, 86, 'fill="#a85a1e" opacity=".22" filter="url(#b3)"') + roast + slices +
    rosemary(cx - 104, cy - 12, 50, -0.95, r) + rosemary(cx - 92, cy + 50, 40, -1.35, r) +
    sage(cx + 62, cy - 92, 1, 30) + sage(cx + 76, cy - 76, 0.85, 60) + sage(cx + 52, cy - 100, 0.8, 0) + lemonHalf(cx - 62, cy + 92, 15, r) +
    ([[cx + 96, cy - 44], [cx + 103, cy - 34], [cx + 92, cy - 32], [cx + 101, cy - 22], [cx - 30, cy + 102], [cx - 20, cy + 106], [cx - 38, cy + 108]] as const).map(([x, y]) => berry(x, y, 4.4)).join(""));
}

/** mash surface (spoon swipes, butter well) inside any disc; reused by cook scenes */
export function mashSurface(r: Rng, cx: number, cy: number, R: number, base = "#f6e8c8", butter = true): { defs: string; body: string } {
  const gM = id("mm"), gB = id("mb"), gW = id("mw");
  const crescent = (rr: number, a0: number, span: number, t: number): string => {
    const o: string[] = [], inn: string[] = [];
    for (let u = 0; u <= 1.0001; u += 0.05) {
      const a = a0 + span * u, w = t * Math.sin(Math.PI * u) ** 0.8, rad = rr + 4 * u;
      o.push(`${f(cx + Math.cos(a) * (rad + w / 2))} ${f(cy + Math.sin(a) * (rad + w / 2))}`);
      inn.unshift(`${f(cx + Math.cos(a) * (rad - w / 2))} ${f(cy + Math.sin(a) * (rad - w / 2))}`);
    }
    return `M${o.join(" L")} L${inn.join(" L")}Z`;
  };
  let ridges = "";
  const k = R / 110;
  for (const [ring, n, t] of [[R * 0.78, 5, 20 * k], [R * 0.54, 4, 17 * k], [R * 0.34, 3, 12 * k]] as const) for (let i = 0; i < n; i++) {
    const d = crescent(ring + (r() - 0.5) * 6 * k, (i / n) * Math.PI * 2 + ring * 0.03 + (r() - 0.5) * 0.3, 1.1 + r() * 0.5, t * (0.8 + r() * 0.4));
    ridges += `<path d="${d}" fill="${dk(base, 0.45)}" opacity=".26" transform="translate(3,4)" filter="url(#b3)"/><path d="${d}" fill="#fffef8" opacity=".95" transform="translate(-1.5,-2)" filter="url(#b1)"/><path d="${d}" fill="${lt(base, 0.15)}" filter="url(#b1)"/>`;
  }
  const lumps = scatter(r, Math.round(60 * k), cx, cy, R * 0.92, (x, y) => {
    const b = (1.2 + r() * 2.6) * Math.max(0.6, k);
    return circ(x + 0.8, y + 1, b, `fill="${dk(base, 0.4)}" opacity=".16" filter="url(#b05)"`) + circ(x - 0.5, y - 0.6, b * 0.7, 'fill="#fffdf5" opacity=".55" filter="url(#b05)"');
  });
  const s = 0.27 * R;
  const pool = blob([[cx - s * 0.75, cy - s * 0.07], [cx - s * 0.4, cy - s * 0.6], [cx + s * 0.27, cy - s * 0.67], [cx + s * 0.73, cy - s * 0.27], [cx + s * 0.67, cy + s * 0.4], [cx + s * 0.13, cy + s * 0.67], [cx - s * 0.47, cy + s * 0.53]]);
  const defs = radial(gM, [[0, lt(base, 0.6)], [0.6, base], [1, dk(base, 0.12)]], 0.4, 0.36, 0.7) +
    radial(gW, [[0, dk(base, 0.1)], [0.7, dk(base, 0.04)], [1, lt(base, 0.5)]], 0.62, 0.64, 0.6) +
    radial(gB, [[0, "#fff6c2", 0.95], [0.6, "#f5d660", 0.9], [1, "#e2ac2c", 0.75]], 0.35, 0.3, 0.8);
  const body = circ(cx, cy, R, `fill="url(#${gM})"`) + lumps + ridges +
    circ(cx + 8, cy + 10, R, `fill="none" stroke="${dk(base, 0.5)}" stroke-width="16" opacity=".18" filter="url(#b3)"`) +
    (butter ? circ(cx, cy, s * 1.1, `fill="url(#${gW})"`) +
      `<path d="${pool}" fill="#8a6a20" opacity=".22" transform="translate(1,1.5)" filter="url(#b1)"/><path d="${pool}" fill="url(#${gB})"/>` +
      `<g transform="translate(${f(cx + 3)},${f(cy - 3)}) rotate(-18) scale(${f(k)})">${emboss("M-7 -5.5 L7 -5.5 L7 5.5 L-7 5.5Z", "#fbe7a2", { sh: 0.35, hl: 0.5, o: 1.4 })}<path d="M-6 -4.5 L6 -4.5" stroke="#fffbe6" stroke-width="1.3"/></g>` : "");
  return { defs, body };
}

export function mash(seed = 9): string {
  const r = rng(seed), B = bowl(150, 150, 128, "#a3b8c8", "#f2ead8"), c = innerClip(B), m = mashSurface(r, 150, 150, B.inner);
  return svg(B.defs + c.defs + m.defs, B.body + c.open + m.body + chive(r, 40, 150, 150, B.inner * 0.85) + pepper(r, 36, 150, 150, B.inner * 0.8) + c.close);
}

export function bean(b: { x: number; y: number; rot: number; l: number; c: string }, r: Rng, browning = 0): string {
  const h = b.l / 2, c = mix(b.c, "#5a4a1a", browning * 0.6);
  const d = `M${f(-h)} 0 C${f(-h + 3)} -4.6 ${f(h - 4)} -4.8 ${f(h)} -.6 C${f(h + 1)} 1.2 ${f(h - 3)} 4.4 ${f(h - 6)} 4.4 C${f(-h / 2)} 4.9 ${f(-h + 2)} 3.6 ${f(-h)} 0Z`;
  return `<g transform="translate(${f(b.x)},${f(b.y)}) rotate(${f(b.rot)})">${emboss(d, c, { sh: 0.42, hl: 0.15, o: 1.6 })}
    <path d="M${f(-h + 3)} 2.4 C${f(-h / 2)} 3.8 ${f(h / 2)} 3.8 ${f(h - 5)} 2.4" stroke="${dk(c, 0.35)}" stroke-width="1.4" fill="none" opacity=".6"/>
    ${[-0.55, -0.15, 0.25, 0.6].map((t) => `<ellipse cx="${f(t * h * 1.7)}" cy="${f((r() - 0.5) * 1.5)}" rx="${f(1.6 + r() * 2)}" ry="1.2" fill="#2c3a14" opacity="${f(0.2 + r() * 0.35 + browning * 0.3)}"/>`).join("")}
    <path d="M${f(-h + 4)} -2.2 C${f(-h / 2)} -3.4 ${f(h / 3)} -3.4 ${f(h - 7)} -2.3" stroke="#d9efbe" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".8"/>
    <path d="M${f(h)} -.6 l3.5 -1.2" stroke="#7d6a2e" stroke-width="1" stroke-linecap="round"/></g>`;
}
export function beans(seed = 21): string {
  const r = rng(seed), cx = 150, cy = 150, P = plate(cx, cy, 136, "#f2ece1", "#c4a27c", 0.74), W = P.inner - 14;
  const list = Array.from({ length: 46 }, () => {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * W;
    return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, rot: -35 + (r() - 0.5) * 70, l: 44 + r() * 18, c: pick(r, ["#4f8a34", "#5f9a40", "#6aa449", "#47792e"]) };
  }).sort((p, q) => p.y - q.y);
  const almonds = scatter(r, 22, cx, cy, W, (x, y) => `<g transform="translate(${f(x)},${f(y)}) rotate(${f(r() * 180)})">${emboss("M-6 0 Q0 -3.6 6 0 Q0 2.8 -6 0Z", "#efd3a0", { sh: 0.35, hl: 0.3, o: 1 })}<path d="M-4 -.2 Q0 -1.8 4 -.2" stroke="#c18f52" stroke-width=".7" fill="none"/></g>`);
  const zest = scatter(r, 18, cx, cy, W, (x, y) => `<path d="M${f(x)} ${f(y)} q${f(2 + r() * 2)} -2 ${f(4 + r() * 3)} ${f(r() * 2)}" stroke="#f2c636" stroke-width="1.1" fill="none" stroke-linecap="round"/>`);
  const salt = scatter(r, 40, cx, cy, W, (x, y) => `<rect x="${f(x)}" y="${f(y)}" width="1.5" height="1.5" fill="#fff" opacity=".95" transform="rotate(${f(r() * 90)} ${f(x)} ${f(y)})"/>`);
  return svg(P.defs, P.body + circ(cx + 4, cy + 6, W + 6, 'fill="#3d4a1e" opacity=".14" filter="url(#b3)"') + list.map((b) => bean(b, r)).join("") + almonds + zest + salt + lemonHalf(cx + 88, cy + 70, 15, r));
}

/** whisk seen from above, collar at (x,y), pointing along `ang` degrees; dipped tip tinted with `dip` */
export function whiskTop(x: number, y: number, ang: number, dip?: string, handleAng = ang - 180): string {
  const WL = 74, ws = [19, 13, 7, 0];
  const tear = (w: number): string => `M0 0 C18 ${f(w * 0.55)} 48 ${f(w * 1.08)} ${WL - 6} ${f(w * 0.62)} Q${WL + 2} 0 ${WL - 6} ${f(-w * 0.62)} C48 ${f(-w * 1.08)} 18 ${f(-w * 0.55)} 0 0`;
  const hr = (handleAng * Math.PI) / 180, hx1 = x + Math.cos(hr) * 98, hy1 = y + Math.sin(hr) * 98;
  const handle = taper(x + Math.cos(hr) * 8, y + Math.sin(hr) * 8, 4.2, hx1, hy1, 6.2, 0.05);
  return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(ang)})">
      ${ws.map((w) => `<path d="${tear(w)}" fill="none" stroke="#2a1608" stroke-opacity=".28" stroke-width="2.2" transform="translate(-3,-4)" filter="url(#b1)"/>`).join("")}
      ${dip ? `<ellipse cx="${WL - 14}" cy="0" rx="18" ry="17" fill="${dip}" opacity=".55"/>` : ""}
      ${ws.map((w) => `<path d="${tear(w)}" fill="none" stroke="#77736f" stroke-width="1.5"/><path d="${tear(w)}" fill="none" stroke="#f4f2ee" stroke-width=".55" transform="translate(-.4,.5)"/>`).join("")}
      ${dip ? `<ellipse cx="${WL - 12}" cy="0" rx="14" ry="14" fill="none" stroke="${lt(dip, 0.4)}" stroke-width="1.2" opacity=".7"/>` : ""}
    </g>
    <path d="${handle}" fill="#2a1608" opacity=".3" transform="translate(-2,7)" filter="url(#b1)"/><path d="${handle}" fill="#94704e"/>
    <path d="M${f(x + Math.cos(hr) * 12)} ${f(y + Math.sin(hr) * 12 - 2.4)} L${f(hx1 - 4)} ${f(hy1 - 4.6)}" stroke="#c9a47c" stroke-width="1.6" stroke-linecap="round"/>
    ${circ(hx1 - 1, hy1, 1.8, 'fill="#4a3220"')}
    <rect x="${f(x - 3)}" y="${f(y - 5)}" width="13" height="10" rx="2.5" transform="rotate(${f(handleAng)} ${f(x)} ${f(y)})" fill="#b0aca8"/>`;
}

/** liquid surface (sauce, soup, gravy) inside a disc; colour & bubbling driven by state */
export function liquidSurface(r: Rng, cx: number, cy: number, R: number, col: string, opts: { bubbling?: boolean; trails?: boolean; skin?: number } = {}): { defs: string; body: string } {
  const g = id("lq"), gd = dk(col, 0.3), gl = lt(col, 0.4);
  let trails = "";
  if (opts.trails !== false) for (let i = 0; i < 7; i++) {
    const rr = R * (0.2 + i * 0.1), a = r() * 6.28, sweep = 1.6 + r();
    const dd = `M${f(cx + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)} A${f(rr)} ${f(rr)} 0 0 1 ${f(cx + Math.cos(a + sweep) * rr)} ${f(cy + Math.sin(a + sweep) * rr)}`;
    trails += `<path d="${dd}" stroke="${gd}" stroke-width="6" fill="none" stroke-linecap="round" opacity=".35" transform="translate(1.5,2)" filter="url(#b1)"/><path d="${dd}" stroke="${gl}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".6" filter="url(#b1)"/>`;
  }
  let bubbles = "";
  if (opts.bubbling) for (let i = 0; i < 22; i++) {
    const a = r() * 6.28, d = (0.25 + r() * 0.68) * R, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, b = 1.2 + r() * 2.6;
    bubbles += `<g class="nk-bub" style="animation-delay:${f(r() * 2)}s">${circ(x, y, b, `fill="${gd}" opacity=".45"`)}${circ(x - b * 0.1, y - b * 0.1, b * 0.78, `fill="${gl}" opacity=".7"`)}${circ(x - b * 0.35, y - b * 0.35, b * 0.25, 'fill="#fff" opacity=".9"')}</g>`;
  }
  return {
    defs: radial(g, [[0, gl], [0.6, col], [1, gd]], 0.38, 0.34, 0.72),
    body: circ(cx, cy, R, `fill="url(#${g})"`) + circ(cx + 6, cy + 8, R, `fill="none" stroke="${dk(col, 0.5)}" stroke-width="12" opacity=".3" filter="url(#b3)"`) + trails + bubbles +
      `<ellipse cx="${f(cx - R * 0.3)}" cy="${f(cy - R * 0.4)}" rx="${f(R * 0.4)}" ry="${f(R * 0.15)}" transform="rotate(-30 ${f(cx - R * 0.3)} ${f(cy - R * 0.4)})" fill="#fff" opacity=".22" filter="url(#b3)"/>` +
      `<path d="M${f(cx - R * 0.6)} ${f(cy - R * 0.25)} q${f(R * 0.16)} ${f(-R * 0.3)} ${f(R * 0.5)} ${f(-R * 0.37)}" stroke="#fff" stroke-width="1.4" fill="none" opacity=".7" stroke-linecap="round"/>`,
  };
}

export function gravy(progress = 0.45, seed = 2): string {
  const r = rng(seed), S = pan(118, 150, 96, "skillet"), c = innerClip(S), col = mix("#e3c389", "#7a4520", progress);
  const L = liquidSurface(r, 118, 150, S.inner, col, { bubbling: true });
  return svg(S.defs + c.defs + L.defs, S.body + c.open + L.body + c.close + `<g class="nk-m-whisk">${whiskTop(160, 132, 200, col)}</g>`);
}
/** gravy served: in a small boat-like bowl */
export function gravyServed(seed = 6): string {
  const r = rng(seed), B = bowl(150, 150, 112, "#efe8dc", "#efe8dc"), c = innerClip(B), L = liquidSurface(r, 150, 150, B.inner, "#a4693a", { trails: true });
  return svg(B.defs + c.defs + L.defs, B.body + c.open + L.body + herbFleck(r, 40, 150, 150, B.inner * 0.75) + pepper(r, 50, 150, 150, B.inner * 0.8) + c.close +
    `<path d="M${150 + B.inner * 0.75} 92 q28 -16 44 -4" stroke="#c9b9a2" stroke-width="12" fill="none" stroke-linecap="round" filter="url(#b05)"/>` + steam(150, 120));
}

function crimpRing(cx: number, cy: number, R: number, n = 46, crust = "#e6a456"): string {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, lit = -(Math.cos(a) * LIGHT[0] + Math.sin(a) * LIGHT[1]);
    s += `<g transform="translate(${f(x)},${f(y)}) rotate(${f((a * 180) / Math.PI)})">${emboss("M-5.5 -5 C-3 -8.5 3 -8.5 5.5 -5 C6.5 0 4 6 0 7 C-4 6 -6.5 0 -5.5 -5Z", mix(crust, dk(crust, 0.4), 0.5 - lit * 0.4), { sh: 0.3, hl: 0.35, o: 1.1 })}<path d="M-3 -5.5 C-1 -7 1 -7 3 -5.5" stroke="#ffe0a6" stroke-width="1" fill="none" opacity=".7"/></g>`;
  }
  return s;
}
export function potpie(seed = 13): string {
  const r = rng(seed), cx = 150, cy = 150, R = 118, gC = id("pc"), clip = id("pk"), D = pieDish(cx, cy, R + 12);
  const leaf = (x: number, y: number, a: number, s: number): string => `<g transform="translate(${x},${y}) rotate(${a}) scale(${s})">${emboss("M0 0 C8 -9 24 -9 32 0 C24 9 8 9 0 0Z", "#eaae62", { sh: 0.35, hl: 0.45, o: 1.5 })}<path d="M2 0 L29 0" stroke="#b0682a" stroke-width="1"/>${[8, 14, 20].map((u) => `<path d="M${u} 0 l4 -4.5 M${u} 0 l4 4.5" stroke="#c07a38" stroke-width=".7"/>`).join("")}</g>`;
  const vents = [0, 1, 2].map((i) => {
    const a = i * 2.09 + 0.5, x = cx + Math.cos(a) * 34, y = cy + Math.sin(a) * 34;
    return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(a * 57.3)})"><path d="M-9 0 Q0 -3 9 0 Q0 3 -9 0Z" fill="#5a2c10"/><path d="M-6 .3 Q0 -1 6 .3" stroke="#c9884a" stroke-width=".8" fill="none"/></g>`;
  }).join("");
  let blister = "";
  for (let i = 0; i < 160; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * (R - 16), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    blister += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(1.5 + r() * 4)}" ry="${f(1 + r() * 2.5)}" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})" fill="${r() > 0.45 ? "#9a531c" : "#ffe2a8"}" opacity="${f(0.1 + r() * 0.2)}"/>`;
  }
  const d = D.defs + radial(gC, [[0, "#f9d08c"], [0.6, "#e8a65a"], [0.9, "#c77a34"], [1, "#a35d22"]], 0.4, 0.36, 0.72) + `<clipPath id="${clip}">${circ(cx, cy, R - 12)}</clipPath>`;
  return svg(d, D.body + circ(cx, cy, R - 6, 'fill="#c77a34"') + circ(cx, cy, R - 12, `fill="url(#${gC})"`) +
    `<g clip-path="url(#${clip})">${blister}${circ(cx + 10, cy + 12, R - 10, 'fill="none" stroke="#6a3410" stroke-width="18" opacity=".18" filter="url(#b3)"')}
      <ellipse cx="${cx - 40}" cy="${cy - 46}" rx="44" ry="20" transform="rotate(-38 ${cx - 40} ${cy - 46})" fill="#fff8e6" opacity=".25" filter="url(#b3)"/></g>` +
    vents + leaf(cx - 10, cy - 14, -40, 1.1) + leaf(cx - 4, cy - 10, 30, 1) + leaf(cx - 14, cy - 4, 160, 0.9) + crimpRing(cx, cy, R - 6) + steam(cx, cy - 10));
}

export function cranberry(seed = 31): string {
  const r = rng(seed), cx = 150, cy = 150, B = bowl(cx, cy, 110, "#e9e1d2", "#7a1424"), R = B.inner, c = innerClip(B), gJ = id("cj");
  const tones = ["#6e0c1e", "#8a1428", "#a51e38", "#bf2f46", "#cf4558"];
  const pts = Array.from({ length: 150 }, () => {
    const a = r() * 6.28, d = Math.sqrt(r()) * (R - 4);
    return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, b: 4 + r() ** 1.4 * 4.5, c: pick(r, tones), sunk: r() < 0.5, burst: r() < 0.18, a: r() * 6.28 };
  }).sort((p, q) => (p.sunk === q.sunk ? p.y - q.y : p.sunk ? -1 : 1));
  const one = (p: (typeof pts)[number]): string => berry(p.x, p.y, p.b, p.c) +
    (p.burst ? `<path d="M${f(p.x + Math.cos(p.a) * p.b * 0.7)} ${f(p.y + Math.sin(p.a) * p.b * 0.7)} Q${f(p.x)} ${f(p.y)} ${f(p.x + Math.cos(p.a + 1.6) * p.b * 0.7)} ${f(p.y + Math.sin(p.a + 1.6) * p.b * 0.7)}" stroke="#4a0612" stroke-width="1.1" fill="none" opacity=".6"/>` : "") +
    (p.sunk ? circ(p.x + p.b * 0.25, p.y + p.b * 0.3, p.b * 1.05, 'fill="#7a1022" opacity=".62" filter="url(#b05)"') : "");
  const sheen = scatter(r, 12, cx, cy, R * 0.75, (x, y) => `<path d="M${f(x)} ${f(y)} q${f(4 + r() * 5)} ${f(-3 - r() * 2)} ${f(9 + r() * 6)} -1" stroke="#ffd0d6" stroke-width=".9" fill="none" opacity=".55" stroke-linecap="round"/>`);
  return svg(B.defs + c.defs + radial(gJ, [[0, "#b52a42"], [0.7, "#86162a"], [1, "#560a18"]], 0.4, 0.36, 0.7),
    B.body + c.open + circ(cx, cy, R, `fill="url(#${gJ})"`) + pts.map(one).join("") + sheen +
    scatter(r, 10, cx, cy, R * 0.8, (x, y) => `<path d="M${f(x)} ${f(y)} q${f(2 + r() * 2)} -2 ${f(5 + r() * 2)} ${f(r() * 2)}" stroke="#f0a030" stroke-width="1" fill="none" stroke-linecap="round" opacity=".9"/>`) +
    `<ellipse cx="${cx - 32}" cy="${cy - 36}" rx="34" ry="12" transform="rotate(-38 ${cx - 32} ${cy - 36})" fill="#fff" opacity=".16" filter="url(#b3)"/>` +
    circ(cx + 6, cy + 8, R, 'fill="none" stroke="#2a0008" stroke-width="12" opacity=".32" filter="url(#b3)"') + c.close + sage(cx + 70, cy - 82, 0.9, 40));
}

/** a glazed dinner roll seen from above */
export function roll(x: number, y: number, s: number, r: Rng, a = 0, browning = 1): string {
  const g = id("rl"), d = blob([[-20, -2], [-14, -16], [2, -20], [17, -12], [21, 3], [12, 17], [-4, 19], [-17, 12]]);
  const top = mix("#f4d9a6", "#c8783a", 0.55 * browning), deep = mix("#e9c28a", "#8e4a1e", 0.7 * browning);
  return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(a)}) scale(${f(s)})"><defs>${radial(g, [[0, lt(top, 0.35)], [0.55, top], [1, deep]], 0.36, 0.3, 0.8)}</defs>
    ${shadowOf(d, 0.4, 2.5, 3.5, "b1")}<path d="${d}" fill="url(#${g})"/>
    <path d="M-10 -9 C-4 -3 4 3 9 10" stroke="${dk(deep, 0.2)}" stroke-width="3.2" fill="none" stroke-linecap="round" opacity=".55" filter="url(#b05)"/>
    <path d="M-9 -10 C-3 -4 4 2 9 8" stroke="#fff0cf" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".6"/>
    ${scatter(r, 7, 0, 0, 14, (px, py) => `<rect x="${f(px)}" y="${f(py)}" width="1.6" height="1.6" fill="#fff" opacity=".9" transform="rotate(${f(r() * 90)} ${f(px)} ${f(py)})"/>`)}
    <ellipse cx="-7" cy="-9" rx="7" ry="3.4" transform="rotate(-30 -7 -9)" fill="#fff" opacity=".35" filter="url(#b05)"/></g>`;
}
export function rolls(seed = 17): string {
  const r = rng(seed), cx = 150, cy = 150, K = basket(cx, cy, 132);
  const napkin = blob([[cx - 92, cy - 40], [cx - 40, cy - 96], [cx + 40, cy - 92], [cx + 96, cy - 30], [cx + 88, cy + 50], [cx + 30, cy + 96], [cx - 50, cy + 90], [cx - 98, cy + 30]]);
  const gN = id("nk");
  const spots: Array<[number, number, number]> = [[cx - 40, cy - 38, -10], [cx + 22, cy - 46, 25], [cx + 56, cy + 6, 70], [cx + 16, cy + 46, -30], [cx - 44, cy + 30, 40], [cx - 6, cy - 2, 5], [cx - 70, cy - 2, 85]];
  return svg(K.defs + radial(gN, [[0, "#fbf6ec"], [1, "#e7dccb"]], 0.35, 0.3, 0.85), K.body + `<path d="${napkin}" fill="url(#${gN})"/>` +
    `<path d="M${cx - 92} ${cy - 40} L${cx - 40} ${cy - 96} M${cx - 86} ${cy - 30} L${cx - 30} ${cy - 92}" stroke="#c96a5a" stroke-width="2.2" opacity=".55"/>` +
    spots.map(([x, y, a]) => roll(x, y, 1.35, r, a)).join(""));
}

export function pumpkinPie(seed = 19): string {
  const r = rng(seed), cx = 150, cy = 150, R = 118, D = pieDish(cx, cy, R + 12, "#e6ddd0"), g = id("pp");
  const dollop = (x: number, y: number, s: number): string => {
    let sw = "";
    for (let i = 0; i < 3; i++) sw += emboss(`M${f(x - (14 - i * 4) * s)} ${f(y + i * 2 * s)} a${f((14 - i * 4) * s)} ${f((12 - i * 4) * s)} 0 1 1 ${f((28 - i * 8) * s)} 0 a${f((14 - i * 4) * s)} ${f((12 - i * 4) * s)} 0 1 1 ${f(-(28 - i * 8) * s)} 0`, i % 2 ? "#fffaf0" : "#f8f1e2", { sh: 0.25, hl: 0.6, o: 1.4 });
    return sw;
  };
  return svg(D.defs + radial(g, [[0, "#e9a04e"], [0.7, "#d27c2c"], [1, "#a75a1a"]], 0.4, 0.36, 0.72),
    D.body + circ(cx, cy, R - 6, 'fill="#c77a34"') + circ(cx, cy, R - 12, `fill="url(#${g})"`) +
    scatter(r, 90, cx, cy, R - 16, (x, y) => circ(x, y, 0.6 + r() * 0.8, `fill="#6a3410" opacity="${f(0.15 + r() * 0.2)}"`)) +
    `<ellipse cx="${cx - 40}" cy="${cy - 46}" rx="44" ry="18" transform="rotate(-38 ${cx - 40} ${cy - 46})" fill="#fff" opacity=".22" filter="url(#b3)"/>` +
    crimpRing(cx, cy, R - 6) + dollop(cx - 8, cy - 4, 1.3) + scatter(r, 20, cx - 8, cy - 4, 16, (x, y) => circ(x, y, 0.6, 'fill="#8a4a1a" opacity=".6"')));
}

export function salmon(seed = 23): string {
  const r = rng(seed), cx = 150, cy = 150, P = plate(cx, cy, 136, "#eef0ec", "#8aa3a6", 0.76), g = id("sa"), clip = id("sc");
  const fillet = blob([[-62, -10], [-40, -30], [10, -34], [56, -22], [66, 0], [52, 22], [4, 32], [-46, 26], [-66, 8]]);
  let fat = "";
  for (let i = -5; i <= 5; i++) fat += `<path d="M${i * 11 - 8} -36 C${i * 11 + 6} -10 ${i * 11 - 6} 10 ${i * 11 + 8} 36" stroke="#ffe3cf" stroke-width="2.4" fill="none" opacity=".55"/>`;
  const glaze = scatter(r, 40, 0, 0, 50, (x, y) => `<ellipse cx="${f(x)}" cy="${f(y * 0.5)}" rx="${f(2 + r() * 5)}" ry="${f(1 + r() * 2)}" fill="#7a3a12" opacity="${f(0.15 + r() * 0.25)}"/>`);
  const sesame = scatter(r, 26, 0, 0, 44, (x, y) => `<ellipse cx="${f(x)}" cy="${f(y * 0.5)}" rx="1.8" ry="1" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y * 0.5)})" fill="#fbf2de"/>`);
  const scallion = scatter(r, 14, 0, 0, 40, (x, y) => `${circ(x, y * 0.5, 2.6, 'fill="none" stroke="#5f9a40" stroke-width="1.4"')}`);
  return svg(P.defs + radial(g, [[0, "#f6a07a"], [0.6, "#e07a52"], [1, "#b2522c"]], 0.38, 0.3, 0.8) + `<clipPath id="${clip}"><path d="${fillet}"/></clipPath>`,
    P.body + `<g transform="translate(${cx - 4},${cy}) rotate(-14) scale(1.45)">${shadowOf(fillet, 0.4, 3, 5, "b3")}<path d="${fillet}" fill="url(#${g})"/>
      <g clip-path="url(#${clip})">${fat}${glaze}<path d="${fillet}" fill="none" stroke="#6a2a0c" stroke-width="7" opacity=".35" filter="url(#b1)"/></g>${sesame}${scallion}
      <path d="M-40 -20 C-10 -28 20 -28 46 -16" stroke="#fff" stroke-width="2" opacity=".5" fill="none" stroke-linecap="round" filter="url(#b05)"/></g>` +
    lemonHalf(cx + 80, cy + 72, 15, r));
}

export function friedRice(seed = 29): string {
  const r = rng(seed), cx = 150, cy = 150, B = bowl(cx, cy, 128, "#2f4a5a", "#efe6d4"), c = innerClip(B), R = B.inner;
  let grains = "";
  for (let i = 0; i < 520; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * (R - 3), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, col = pick(r, ["#f6ecd2", "#f1e0b6", "#e9cf98", "#fbf4e2"]);
    grains += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="3.2" ry="1.6" transform="rotate(${f(r() * 180)} ${f(x)} ${f(y)})" fill="${col}" stroke="#b89a62" stroke-width=".3"/>`;
  }
  const peas = scatter(r, 26, cx, cy, R * 0.9, (x, y) => circ(x + 0.6, y + 0.8, 3, 'fill="#2a3a10" opacity=".35"') + circ(x, y, 3, 'fill="#7bb04f"') + circ(x - 1, y - 1, 1, 'fill="#e2f4c8"'));
  const carrot = scatter(r, 24, cx, cy, R * 0.9, (x, y) => emboss(`M${f(x - 2.4)} ${f(y - 2.4)} h4.8 v4.8 h-4.8Z`, "#ec8a3a", { sh: 0.4, hl: 0.3, o: 0.8 }));
  const egg = scatter(r, 14, cx, cy, R * 0.85, (x, y) => `<path d="${blob([[x - 6, y], [x - 2, y - 5], [x + 5, y - 3], [x + 6, y + 3], [x, y + 5]])}" fill="#f8d65a" opacity=".95"/>`);
  return svg(B.defs + c.defs, B.body + c.open + circ(cx, cy, R, 'fill="#e2c890"') + grains + carrot + peas + egg + chive(r, 30, cx, cy, R * 0.8) +
    circ(cx + 6, cy + 8, R, 'fill="none" stroke="#5a3a10" stroke-width="12" opacity=".2" filter="url(#b3)"') + c.close);
}

export function tomatoSoup(seed = 37): string {
  const r = rng(seed), cx = 150, cy = 150, B = bowl(cx, cy, 128, "#e8e3d8", "#e8e3d8"), c = innerClip(B), L = liquidSurface(r, cx, cy, B.inner, "#d0522e", { trails: false });
  const swirl: string[] = [];
  for (let t = 0; t <= 1; t += 0.02) { const a = t * 9, rr = 4 + t * 44; swirl.push(`${f(cx + Math.cos(a) * rr)} ${f(cy + Math.sin(a) * rr)}`); }
  const crouton = (x: number, y: number, a: number): string => `<g transform="translate(${f(x)},${f(y)}) rotate(${f(a)})">${emboss("M-6 -5 L6 -6 L7 5 L-5 6Z", "#e2b064", { sh: 0.4, hl: 0.4, o: 1.3 })}${circ(-2, -1, 0.8, 'fill="#8a5a20"')}${circ(2, 2, 0.7, 'fill="#8a5a20"')}</g>`;
  return svg(B.defs + c.defs + L.defs, B.body + c.open + L.body +
    `<path d="M${swirl.join(" L")}" stroke="#fbf3e6" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9" filter="url(#b05)"/>` +
    crouton(cx + 40, cy - 30, 20) + crouton(cx + 52, cy - 14, -15) + crouton(cx - 46, cy + 40, 40) +
    sage(cx - 10, cy - 52, 0.9, -20).replace("#8ea47e", "#4f8a3a") + pepper(r, 30, cx, cy, B.inner * 0.8) + c.close + steam(cx, cy - 20));
}

/** registry: plated dish ids (and keywords) -> renderer */
export const PLATED: Record<string, (seed?: number) => string> = {
  turkey, mash, beans, gravy: (s) => gravyServed(s), cranberry, potpie, rolls, pumpkin_pie: pumpkinPie, salmon, fried_rice: friedRice, tomato_soup: tomatoSoup,
};
const KEYWORDS: Array<[RegExp, keyof typeof PLATED]> = [
  [/turkey/, "turkey"], [/mash|potato/, "mash"], [/bean/, "beans"], [/gravy/, "gravy"], [/cranberr/, "cranberry"],
  [/pot.?pie|mushroom/, "potpie"], [/roll|bread|bun/, "rolls"], [/pumpkin|pie/, "pumpkin_pie"], [/salmon|fish/, "salmon"],
  [/rice/, "fried_rice"], [/soup|tomato/, "tomato_soup"],
];
export function platedFor(key: string): ((seed?: number) => string) | undefined {
  const k = key.toLowerCase();
  if (PLATED[k]) return PLATED[k];
  const mine = customFor(key, "plated");
  if (mine) return () => svg("", mine.svg);
  for (const [re, id2] of KEYWORDS) if (re.test(k)) return PLATED[id2];
  return undefined;
}
export { drop };
