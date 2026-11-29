// Kitchen objects for the one-page kitchen (see STYLE.md): countertop things straight down,
// tall units (fridge, oven, microwave) as flat front elevations. Same light (top-left), no outlines,
// form from soft emboss and many small parts. Every function returns a complete SVG string.
import { circ, dk, emboss, f, id, linear, lt, mix, radial, rng, roundRect, steam, svg, taper, type Rng } from "./core";

type Stop = readonly [number, string, number?];

/** collects gradient defs; returns `url(#id)` refs */
function kit() {
  const defs: string[] = [];
  return {
    rad(s: readonly Stop[], cx = 0.38, cy = 0.34, r = 0.75): string { const g = id("kr"); defs.push(radial(g, s, cx, cy, r)); return `url(#${g})`; },
    lin(s: readonly Stop[], x1 = 0, y1 = 0, x2 = 1, y2 = 1): string { const g = id("kl"); defs.push(linear(g, s, x1, y1, x2, y2)); return `url(#${g})`; },
    raw(d: string): void { defs.push(d); },
    get defs(): string { return defs.join(""); },
  };
}
type Kit = ReturnType<typeof kit>;

const path = (d: string, fill: string, a = ""): string => `<path d="${d}" fill="${fill}" ${a}/>`;
const rr = roundRect;
/** soft contact shadow for a box (light top-left → shadow down-right) */
const boxDrop = (x: number, y: number, w: number, h: number, r: number, o = 0.3, dx = 5, dy = 8): string =>
  path(rr(x + dx, y + dy, w, h, r), "#5a3f2a", `opacity="${o}" filter="url(#b6)"`);
/** thin highlight along top-left edges and shade along bottom-right edges of a rounded rect (front elevation) */
const bevel = (x: number, y: number, w: number, h: number, r: number, hl = 0.55, sh = 0.3, wdt = 1.4): string =>
  `<path d="M${f(x + 1)} ${f(y + h - r)} V${f(y + r)} Q${f(x + 1)} ${f(y + 1)} ${f(x + r)} ${f(y + 1)} H${f(x + w - r)}" stroke="#fffaf0" stroke-width="${wdt}" fill="none" opacity="${hl}" stroke-linecap="round"/>` +
  `<path d="M${f(x + w - 1)} ${f(y + r)} V${f(y + h - r)} Q${f(x + w - 1)} ${f(y + h - 1)} ${f(x + w - r)} ${f(y + h - 1)} H${f(x + r)}" stroke="#2e1c10" stroke-width="${wdt}" fill="none" opacity="${sh}" stroke-linecap="round"/>`;

/** a round control knob (seen face-on, so the same overhead or in elevation) */
function knob(k: Kit, cx: number, cy: number, r: number, angDeg: number, col = "#2d2a28", mark = "#ece4d6"): string {
  const a = (angDeg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  return circ(cx + r * 0.12, cy + r * 0.2, r * 1.04, `fill="#2a1a10" opacity=".4" filter="url(#b1)"`) +
    circ(cx, cy, r, `fill="${k.rad([[0, lt(col, 0.3)], [0.65, col], [1, dk(col, 0.35)]], 0.34, 0.3, 0.8)}"`) +
    circ(cx, cy, r * 0.74, `fill="none" stroke="${lt(col, 0.22)}" stroke-width="${f(r * 0.08)}" opacity=".6"`) +
    `<path d="M${f(cx - r * 0.75)} ${f(cy - r * 0.35)} A${f(r * 0.85)} ${f(r * 0.85)} 0 0 1 ${f(cx + r * 0.1)} ${f(cy - r * 0.84)}" stroke="#fff" stroke-width="${f(r * 0.12)}" fill="none" opacity=".45" stroke-linecap="round"/>` +
    `<path d="M${f(cx + ca * r * 0.25)} ${f(cy + sa * r * 0.25)} L${f(cx + ca * r * 0.8)} ${f(cy + sa * r * 0.8)}" stroke="${mark}" stroke-width="${f(r * 0.17)}" stroke-linecap="round" opacity=".9"/>`;
}
/** a small indicator lamp; warm and haloed when lit */
const lamp = (cx: number, cy: number, r: number, on: boolean, col = "#ff8a3c"): string =>
  on ? circ(cx, cy, r * 3.2, `fill="${col}" opacity=".35" filter="url(#b3)"`) + circ(cx, cy, r, `fill="${col}"`) + circ(cx - r * 0.3, cy - r * 0.3, r * 0.4, 'fill="#ffe7c8" opacity=".9"')
    : circ(cx, cy, r, 'fill="#3a2f2a"') + circ(cx - r * 0.3, cy - r * 0.3, r * 0.35, 'fill="#fff" opacity=".18"');

// ======================================================================= stove
export type StoveVessel = "pot" | "skillet" | "saucepan" | "wok" | "dutch_oven";
export interface StoveBurner { heat: 0 | 1 | 2 | 3; vessel?: StoveVessel }

/** overhead vessel on a burner; handle angle keeps long handles inside the cooktop */
function stoveVessel(k: Kit, cx: number, cy: number, R: number, kind: StoveVessel, hAng: number): string {
  const steel = kind === "saucepan" || kind === "pot";
  const enamel = kind === "dutch_oven" ? "#b5543e" : kind === "pot" ? "#c4ccd0" : "";
  const outer: Stop[] = kind === "dutch_oven" ? [[0, lt(enamel, 0.3)], [0.75, enamel], [1, dk(enamel, 0.3)]]
    : steel ? [[0, "#eceae6"], [0.75, "#bdb9b3"], [1, "#8a8680"]] : [[0, "#6e6763"], [0.8, "#3e3835"], [1, "#262120"]];
  const inner: Stop[] = steel ? [[0, "#dedbd6"], [0.8, "#b5b1ab"], [1, "#85817b"]] : kind === "dutch_oven" ? [[0, "#3b3634"], [0.85, "#2b2624"], [1, "#151211"]] : [[0, "#3a3431"], [0.85, "#2a2523"], [1, "#1a1615"]];
  const ir = R * (kind === "wok" ? 0.9 : kind === "dutch_oven" || kind === "pot" ? 0.86 : 0.87);
  let s = circ(cx + 5, cy + 7, R, 'fill="#120c08" opacity=".55" filter="url(#b3)"');
  const a = (hAng * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  if (kind === "pot" || kind === "dutch_oven") {
    const lugCol = kind === "pot" ? "#9b9791" : dk(enamel, 0.25);
    for (const sgn of [-1, 1]) {
      const x0 = cx + sgn * R * 0.9, x1 = cx + sgn * (R + R * 0.2);
      s += `<path d="M${f(x0)} ${f(cy - R * 0.22)} C${f(x1)} ${f(cy - R * 0.24)} ${f(x1)} ${f(cy + R * 0.24)} ${f(x0)} ${f(cy + R * 0.22)}" stroke="#1a100a" stroke-opacity=".5" stroke-width="${f(R * 0.12)}" fill="none" transform="translate(1.5,2)" filter="url(#b05)"/>` +
        `<path d="M${f(x0)} ${f(cy - R * 0.22)} C${f(x1)} ${f(cy - R * 0.24)} ${f(x1)} ${f(cy + R * 0.24)} ${f(x0)} ${f(cy + R * 0.22)}" stroke="${lugCol}" stroke-width="${f(R * 0.11)}" fill="none" stroke-linecap="round"/>` +
        `<path d="M${f(x0)} ${f(cy - R * 0.2)} C${f(x1 - sgn * 2)} ${f(cy - R * 0.22)} ${f(x1 - sgn * 1)} ${f(cy - R * 0.05)} ${f(x1 - sgn * 1.5)} ${f(cy)}" stroke="#fff" stroke-width="${f(R * 0.035)}" fill="none" opacity=".45"/>`;
    }
  } else {
    const L = R * (kind === "wok" ? 0.85 : kind === "saucepan" ? 1.0 : 0.95), w0 = R * 0.12, w1 = R * 0.085;
    const hx0 = cx + ca * R * 0.85, hy0 = cy + sa * R * 0.85, hx1 = cx + ca * (R + L), hy1 = cy + sa * (R + L);
    const hc = kind === "wok" ? "#7a5636" : kind === "saucepan" ? "#a29d96" : "#342e2b";
    s += path(taper(hx0, hy0, w0, hx1, hy1, w1, 0.05), "#1a100a", 'opacity=".5" transform="translate(2,3)" filter="url(#b1)"') +
      path(taper(hx0, hy0, w0, hx1, hy1, w1, 0.05), hc) +
      `<path d="M${f(hx0 + ca * 4 - sa * w0 * 0.5)} ${f(hy0 + sa * 4 + ca * w0 * -0.5)} L${f(hx1 - ca * 6 - sa * w1 * 0.5)} ${f(hy1 - sa * 6 - ca * w1 * 0.5)}" stroke="${lt(hc, 0.45)}" stroke-width="${f(R * 0.03)}" stroke-linecap="round" opacity=".7"/>` +
      circ(hx1 - ca * w1 * 1.6, hy1 - sa * w1 * 1.6, w1 * 0.42, 'fill="#120d0b" opacity=".8"');
  }
  s += circ(cx, cy, R, `fill="${k.rad(outer, 0.35, 0.3, 0.85)}"`) +
    `<path d="M${f(cx - R * 0.72)} ${f(cy - R * 0.66)} A${f(R - 1.5)} ${f(R - 1.5)} 0 0 1 ${f(cx + R * 0.05)} ${f(cy - R + 1.5)}" stroke="#fff" stroke-width="${f(R * 0.035)}" fill="none" opacity="${steel ? 0.75 : 0.35}"/>`;
  if (kind === "dutch_oven" || kind === "pot") s += circ(cx, cy, R * 0.93, `fill="${kind === "pot" ? "#d9d6d1" : "#e9e2d6"}"`);
  s += circ(cx, cy, ir, `fill="${k.rad(inner, 0.55, 0.6, 0.62)}"`) +
    `<path d="M${f(cx + ir * 0.15)} ${f(cy + ir * 0.97)} A${f(ir)} ${f(ir)} 0 0 0 ${f(cx + ir * 0.97)} ${f(cy + ir * 0.15)}" stroke="#fff" stroke-width="${f(R * 0.025)}" fill="none" opacity="${steel ? 0.5 : 0.18}"/>`;
  if (steel) for (let i = 1; i < 6; i++) s += circ(cx, cy, ir * (i / 6), `fill="none" stroke="#fff" stroke-width=".35" opacity=".18"`);
  return s;
}

/** radiant element under ceramic glass: dormant dark coil, or glowing orange coil with halo */
function burner(k: Kit, cx: number, cy: number, R: number, heat: number, r: Rng): string {
  let s = circ(cx, cy, R + 3, 'fill="none" stroke="#d9d3c8" stroke-width=".9" opacity=".28"') +
    circ(cx, cy, R - 1, 'fill="none" stroke="#d9d3c8" stroke-width=".5" opacity=".14"');
  const t = heat / 3;
  const coil = heat ? mix("#9a2e14", "#ff7a2e", t) : "#3d3533";
  if (heat) s += circ(cx, cy, R * 0.98, `fill="${k.rad([[0, "#ff9a4a", 0.35 + t * 0.3], [0.6, "#e8501e", 0.25 + t * 0.35], [1, "#a02a10", 0]], 0.5, 0.5, 0.5)}"`);
  for (let rad = R * 0.18; rad < R * 0.9; rad += 3.3) {
    const gap = r() * 360;
    s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rad)}" fill="none" stroke="${coil}" stroke-width="1.7" opacity="${heat ? f(0.55 + t * 0.4) : 0.55}" stroke-dasharray="${f(rad * 5.4)} ${f(rad * 0.9)}" transform="rotate(${f(gap)} ${f(cx)} ${f(cy)})"/>`;
  }
  if (heat) s += `<g class="nk-glow" style="animation-duration:${f(4 - heat * 0.6)}s">${circ(cx, cy, R * 0.75, `fill="none" stroke="#ffb070" stroke-width="${f(R * 0.4)}" opacity="${f(0.12 + t * 0.15)}" filter="url(#b3)"`)}</g>`;
  return s;
}

export function stoveSvg(burners: StoveBurner[]): string {
  const k = kit(), r = rng(7);
  const n = Math.max(2, Math.min(6, burners.length || 4)), rows = Math.ceil(n / 2);
  const X = 6, Y = 6, W = 188, H = 348;
  let b = boxDrop(X, Y, W, H, 14, 0.35);
  // steel frame + black ceramic glass
  b += path(rr(X, Y, W, H, 14), k.lin([[0, "#d9d6d0"], [0.5, "#b4b0aa"], [1, "#8f8b85"]]));
  b += bevel(X, Y, W, H, 14, 0.7, 0.35, 1.2);
  const gx = X + 6, gy = Y + 6, gw = W - 12, gh = H - 12;
  b += path(rr(gx, gy, gw, gh, 9), k.lin([[0, "#3a3533"], [0.45, "#221f1e"], [1, "#171514"]]));
  b += path(rr(gx, gy, gw, gh, 9), "none", 'stroke="#000" stroke-opacity=".5" stroke-width="2.4" filter="url(#b1)"');
  // burners
  const top = gy + 10, bot = gy + gh - 56, pitch = (bot - top) / rows;
  const xs = [gx + gw * 0.27, gx + gw * 0.73];
  const Rb = Math.min(40, pitch * 0.38);
  const pos: { x: number; y: number; R: number; col: number }[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 2), col = i % 2;
    const big = (row + col) % 2 === 0 ? 1 : 0.8;
    pos.push({ x: xs[col] as number, y: top + pitch * (row + 0.5), R: Rb * big, col });
  }
  pos.forEach((p, i) => { b += burner(k, p.x, p.y, p.R, burners[i]?.heat ?? 0, r); });
  // glass sheen (broad, soft, top-left)
  b += path(`M${gx} ${gy + 30} L${gx + 70} ${gy} L${gx + 120} ${gy} L${gx} ${gy + 110}Z`, "#fff", `opacity=".05"`) +
    path(`M${gx} ${gy + 140} L${gx + gw} ${gy + 40} L${gx + gw} ${gy + 52} L${gx} ${gy + 152}Z`, "#fff", `opacity=".025"`);
  // vessels (with spill-glow round the rim when the burner is on)
  pos.forEach((p, i) => {
    const bn = burners[i];
    if (!bn?.vessel) return;
    const vr = p.R * (bn.vessel === "saucepan" ? 0.92 : bn.vessel === "wok" ? 1.12 : 1.06);
    if (bn.heat) b += circ(p.x, p.y, vr + 2, `fill="none" stroke="#ff8a3c" stroke-width="${3 + bn.heat * 1.6}" opacity="${f(0.25 + bn.heat * 0.12)}" filter="url(#b3)"`);
    b += stoveVessel(k, p.x, p.y, vr, bn.vessel, p.col === 0 ? 132 : 48);
  });
  // control strip: one knob per burner + hot-surface lamps
  const ky = gy + gh - 24;
  b += path(rr(gx + 6, ky - 18, gw - 12, 36, 8), "#2a2625", 'opacity=".6"') + `<path d="M${gx + 12} ${ky - 17.5} H${gx + gw - 12}" stroke="#fff" stroke-width=".6" opacity=".12"/>`;
  const kr = Math.min(10, (gw - 30) / n / 2 - 3);
  for (let i = 0; i < n; i++) {
    const x = gx + 16 + kr + ((gw - 32 - kr * 2) * i) / Math.max(1, n - 1), h = burners[i]?.heat ?? 0;
    b += knob(k, x, ky, kr, -90 + h * 70, "#3a3634", "#e9e2d6");
    b += lamp(x, ky - kr - 6, 1.6, h > 0);
  }
  return svg(k.defs, b, "0 0 200 360");
}

// ======================================================================= oven (front elevation)
export interface OvenState { on: boolean; tempF?: number; light?: boolean }
export function ovenSvg(s: OvenState): string {
  const k = kit(), r = rng(11);
  const X = 6, Y = 4, W = 226, H = 188;
  let b = boxDrop(X, Y, W, H, 10, 0.32);
  b += path(rr(X, Y, W, H, 10), k.lin([[0, "#e3e0da"], [0.55, "#c7c3bc"], [1, "#a9a59e"]], 0, 0, 0.4, 1));
  // brushed steel: many fine horizontal strokes
  for (let i = 0; i < 70; i++) {
    const y = Y + 3 + r() * (H - 6), x0 = X + 4 + r() * 60, x1 = X + W - 4 - r() * 60;
    b += `<path d="M${f(x0)} ${f(y)} H${f(x1)}" stroke="${r() > 0.5 ? "#fff" : "#7d7871"}" stroke-width="${f(0.3 + r() * 0.4)}" opacity="${f(0.08 + r() * 0.12)}"/>`;
  }
  b += bevel(X, Y, W, H, 10, 0.8, 0.35, 1.4);
  // control panel (black glass)
  const px = X + 8, py = Y + 8, pw = W - 16, ph = 38;
  b += emboss(rr(px, py, pw, ph, 6), k.lin([[0, "#36312f"], [1, "#1c1918"]], 0, 0, 0, 1), { sh: 0.35, hl: 0.6, o: 1.2 });
  b += `<path d="M${px + 8} ${py + 1.5} H${px + pw - 8}" stroke="#fff" stroke-width=".8" opacity=".18"/>`;
  const on = s.on, t = on ? Math.max(0.45, Math.min(1, ((s.tempF ?? 350) - 150) / 350)) : 0;
  b += knob(k, px + 24, py + ph / 2, 11, on ? -90 + 40 + t * 160 : -90, "#cfcbc4", "#3a3230");
  b += knob(k, px + pw - 24, py + ph / 2, 11, on ? 30 : -90, "#cfcbc4", "#3a3230");
  // display well (temperature is overlaid in HTML)
  const dx = px + pw / 2 - 40, dy = py + 9, dw = 80, dh = 20;
  b += path(rr(dx, dy, dw, dh, 4), "#0f0d0c") + path(rr(dx, dy, dw, dh, 4), "none", 'stroke="#000" stroke-width="1.5" opacity=".6" filter="url(#b05)"');
  if (on) b += path(rr(dx + 2, dy + 2, dw - 4, dh - 4, 3), "#ff8a3c", 'opacity=".12"');
  b += lamp(px + 50, py + ph / 2, 2, on);
  // door
  const ox = X + 8, oy = Y + 54, ow = W - 16, oh = H - 62;
  b += `<path d="M${ox} ${oy - 3} H${ox + ow}" stroke="#4a4440" stroke-width="1.4" opacity=".55"/>`;
  b += emboss(rr(ox, oy, ow, oh, 6), k.lin([[0, "#dedad4"], [0.6, "#c3bfb8"], [1, "#aaa69f"]], 0, 0, 0.3, 1), { sh: 0.35, hl: 0.7, o: 1.4 });
  // window
  const wx = ox + 22, wy = oy + 28, ww = ow - 44, wh = oh - 40;
  b += path(rr(wx - 3, wy - 3, ww + 6, wh + 6, 8), "#2b2725");
  b += path(rr(wx, wy, ww, wh, 6), k.lin([[0, "#221d1b"], [1, "#151211"]], 0, 0, 0, 1));
  const clip = id("ow");
  k.raw(`<clipPath id="${clip}"><path d="${rr(wx, wy, ww, wh, 6)}"/></clipPath>`);
  let win = "";
  const lit = on || !!s.light;
  if (lit) {
    const glow = on ? 0.55 + t * 0.4 : 0.35;
    win += path(rr(wx, wy, ww, wh, 6), k.rad([[0, "#ffd08a", glow], [0.55, "#f09a48", glow * 0.75], [1, "#7a3414", glow * 0.5]], 0.5, 0.72, 0.75));
    if (s.light) win += path(rr(wx, wy, ww, wh, 6), k.rad([[0, "#fff1d0", 0.35], [1, "#fff1d0", 0]], 0.5, 0.3, 0.6));
    // heating element (top, zigzag) glowing
    if (on) {
      let z = `M${f(wx + 10)} ${f(wy + 7)}`;
      for (let i = 0; i < 10; i++) z += ` L${f(wx + 10 + ((ww - 20) * (i + 0.5)) / 10)} ${f(wy + (i % 2 ? 7 : 12))}`;
      win += `<path d="${z}" stroke="#ff6a24" stroke-width="2.2" fill="none" opacity="${f(0.5 + t * 0.4)}" filter="url(#b05)"/>`;
    }
    // rack silhouette
    const ry = wy + wh * 0.62;
    win += `<path d="M${wx} ${f(ry)} H${wx + ww}" stroke="#3a1e10" stroke-width="2" opacity=".55"/>`;
    for (let x = wx + 8; x < wx + ww - 4; x += 7) win += `<path d="M${f(x)} ${f(ry - 1)} V${f(ry + 9)}" stroke="#3a1e10" stroke-width=".9" opacity=".4"/>`;
    win += `<path d="M${wx} ${f(ry + 10)} H${wx + ww}" stroke="#3a1e10" stroke-width="1.4" opacity=".4"/>`;
    win += path(rr(wx + ww * 0.28, ry - 12, ww * 0.44, 11, 3), "#3a1e10", 'opacity=".32" filter="url(#b05)"');
  } else {
    // dim interior: rack edge and back wall barely visible
    win += `<path d="M${wx} ${f(wy + wh * 0.62)} H${wx + ww}" stroke="#4a4340" stroke-width="1.4" opacity=".35"/>`;
  }
  // glass reflection
  win += path(`M${wx} ${wy + wh * 0.55} L${wx + ww * 0.35} ${wy} L${wx + ww * 0.5} ${wy} L${wx} ${wy + wh * 0.95}Z`, "#fff", `opacity="${lit ? 0.07 : 0.06}"`);
  b += `<g clip-path="url(#${clip})">${win}</g>`;
  b += path(rr(wx, wy, ww, wh, 6), "none", 'stroke="#000" stroke-width="2.5" opacity=".45" filter="url(#b1)"');
  // handle: a steel tube on two standoffs
  const hy = oy + 13, hx0 = ox + 26, hx1 = ox + ow - 26;
  for (const x of [hx0 + 6, hx1 - 6]) b += path(rr(x - 3, hy - 2, 6, 9, 2), "#8f8b85") + `<path d="M${x - 2} ${hy - 1} V${hy + 5}" stroke="#fff" stroke-width=".8" opacity=".5"/>`;
  b += path(rr(hx0 + 2, hy + 3, hx1 - hx0, 8, 4), "#2a1a10", 'opacity=".35" filter="url(#b1)"');
  b += path(rr(hx0, hy - 1, hx1 - hx0, 8, 4), k.lin([[0, "#f6f4f0"], [0.45, "#c7c3bc"], [1, "#7f7b75"]], 0, 0, 0, 1));
  b += `<path d="M${hx0 + 4} ${hy + 0.8} H${hx1 - 4}" stroke="#fff" stroke-width="1" opacity=".8" stroke-linecap="round"/>`;
  // vent slots under door
  for (let i = 0; i < 14; i++) b += path(rr(ox + 40 + i * ((ow - 80) / 14), oy + oh - 6, 7, 2, 1), "#4a4440", 'opacity=".45"');
  return svg(k.defs, b, "0 0 240 200");
}

// ======================================================================= fridge (front elevation)
export interface FridgeState { open?: boolean }
export function fridgeSvg(s: FridgeState = {}): string {
  const k = kit(), r = rng(23);
  const enamel = "#dfe2d6";
  const X = 12, Y = 6, W = 176, H = 304;
  let b = boxDrop(X, Y, W, H, 18, 0.34);
  b += path(rr(X, Y, W, H, 18), dk(enamel, 0.18));
  // kick plate grille
  b += path(rr(X + 10, Y + H - 14, W - 20, 10, 3), "#3a3533");
  for (let x = X + 16; x < X + W - 16; x += 6) b += `<path d="M${x} ${Y + H - 11} V${Y + H - 7}" stroke="#151211" stroke-width="2" stroke-linecap="round"/>`;
  const door = (y: number, h: number, rTop: number, rBot: number): string => {
    const x = X + 4, w = W - 8;
    const d = `M${x + rTop} ${y} H${x + w - rTop} Q${x + w} ${y} ${x + w} ${y + rTop} V${y + h - rBot} Q${x + w} ${y + h} ${x + w - rBot} ${y + h} H${x + rBot} Q${x} ${y + h} ${x} ${y + h - rBot} V${y + rTop} Q${x} ${y} ${x + rTop} ${y}Z`;
    return emboss(d, k.lin([[0, lt(enamel, 0.45)], [0.5, enamel], [1, dk(enamel, 0.1)]], 0, 0, 0.5, 1), { sh: 0.4, hl: 0.8, o: 1.6 }) +
      `<path d="M${x + 3} ${y + h - rBot} V${y + rTop} Q${x + 3} ${y + 3} ${x + rTop} ${y + 3} H${x + w - rTop}" stroke="#fff" stroke-width="1.6" fill="none" opacity=".6" stroke-linecap="round"/>`;
  };
  const fy = Y + 4, fh = 92, ry = fy + fh + 6, rh = H - (ry - Y) - 20;
  b += door(fy, fh, 14, 5);
  // fridge door (ajar = shifted, light leaking along opening edge)
  if (s.open) {
    b += path(rr(X + 4, ry, W - 8, rh, 5), "#fff6dc", 'opacity=".95"');
    b += path(rr(X + W - 18, ry - 4, 22, rh + 8, 6), "#fff1c8", 'opacity=".7" filter="url(#b6)"');
    b += `<g transform="translate(-10,0)">${door(ry, rh, 5, 6)}</g>`;
    b += `<path d="M${X + W - 7} ${ry + 4} V${ry + rh - 4}" stroke="#fffbe8" stroke-width="2.4" opacity=".9" stroke-linecap="round"/>`;
  } else b += door(ry, rh, 5, 6);
  // long handles (steel tubes on standoffs), on the left/opening side
  const handle = (x: number, y0: number, y1: number): string =>
    [y0 + 5, y1 - 5].map((y) => path(rr(x - 1, y - 2.5, 9, 5, 1.5), "#8c8882")).join("") +
    path(rr(x + 3, y0 + 3, 8, y1 - y0, 4), "#2a1a10", 'opacity=".32" filter="url(#b1)"') +
    path(rr(x, y0, 8, y1 - y0, 4), k.lin([[0, "#f7f5f1"], [0.4, "#cbc7c0"], [1, "#807c76"]], 0, 0, 1, 0)) +
    `<path d="M${x + 2.2} ${y0 + 4} V${y1 - 4}" stroke="#fff" stroke-width="1.1" opacity=".85" stroke-linecap="round"/>`;
  const shift = s.open ? -10 : 0;
  b += handle(X + 14, fy + fh - 56, fy + fh - 8);
  b += `<g transform="translate(${shift},0)">${handle(X + 14, ry + 10, ry + 120)}`;
  // charm: a note under a magnet, a postcard, round magnets
  const note = (x: number, y: number, w: number, h: number, rot: number, paper: string, lines: boolean): string => {
    let n = path(rr(x + 2, y + 3, w, h, 1), "#2a1a10", 'opacity=".3" filter="url(#b1)"') + path(rr(x, y, w, h, 1), paper) +
      `<path d="M${x} ${y + 0.6} H${x + w}" stroke="#fff" stroke-width="1" opacity=".6"/>`;
    if (lines) {
      for (let ly = y + 12; ly < y + h - 4; ly += 6) n += `<path d="M${x + 3} ${ly} H${x + w - 3}" stroke="#8fb0c8" stroke-width=".45" opacity=".6"/>`;
      for (let ly = y + 11; ly < y + h - 6; ly += 6) {
        let d = `M${f(x + 5)} ${f(ly)}`, xx = x + 5;
        const end = x + w - 6 - r() * 14;
        while (xx < end) { const step = 1.4 + r() * 2; d += ` q${f(step / 2)} ${f(-1.6 - r())} ${f(step)} 0`; xx += step; if (r() < 0.12) { d += ` m${f(2 + r() * 2)} 0`; xx += 3; } }
        n += `<path d="${d}" stroke="#3b4a6b" stroke-width=".5" fill="none" opacity=".55" stroke-linecap="round"/>`;
      }
    }
    return `<g transform="rotate(${rot} ${x + w / 2} ${y + h / 2})">${n}</g>`;
  };
  const magnet = (x: number, y: number, R: number, col: string): string =>
    circ(x + 1.2, y + 2, R, 'fill="#2a1a10" opacity=".4" filter="url(#b05)"') + circ(x, y, R, `fill="${k.rad([[0, lt(col, 0.35)], [0.7, col], [1, dk(col, 0.3)]])}"`) +
    circ(x - R * 0.35, y - R * 0.35, R * 0.28, 'fill="#fff" opacity=".45"');
  b += note(X + 92, ry + 22, 58, 72, 4, "#f7f1e1", true) + magnet(X + 121, ry + 25, 6, "#b8432f");
  b += note(X + 40, ry + 104, 54, 40, -5, "#e9dcc0", false);
  // the postcard: a muted painted landscape band
  b += `<g transform="rotate(-5 ${X + 67} ${ry + 124})">${path(rr(X + 43, ry + 107, 48, 20, 1), "#8fa7b4")}${path(`M${X + 43} ${ry + 120} q12 -6 24 -2 t24 -3 V${ry + 127} H${X + 43}Z`, "#7f8f5a")}${path(`M${X + 43} ${ry + 124} q14 -3 26 0 t22 -1 V${ry + 127} H${X + 43}Z`, "#6a7748")}${circ(X + 80, ry + 112, 3, 'fill="#f0d79a"')}</g>`;
  b += magnet(X + 66, ry + 104, 4.5, "#c9a43a") + magnet(X + 140, ry + 150, 5, "#4f6f8a") + `</g>`;
  // freezer: small brand plate
  b += path(rr(X + W / 2 - 14, fy + 12, 28, 5, 2.5), "#b8b4ad") + `<path d="M${X + W / 2 - 12} ${fy + 12.8} H${X + W / 2 + 12}" stroke="#fff" stroke-width=".8" opacity=".8"/>`;
  return svg(k.defs, b, "0 0 200 320");
}

// ======================================================================= cookbook (overhead, closed)
export function bookSvg(): string {
  const k = kit(), r = rng(41);
  const X = 22, Y = 16, W = 170, H = 222, cloth = "#8a3d30";
  let b = boxDrop(X, Y, W, H, 6, 0.38, 6, 9);
  // ribbon bookmark spilling out at the foot of the page block
  b += `<path d="M${X + 46} ${Y + H - 4} C${X + 44} ${Y + H + 10} ${X + 30} ${Y + H + 12} ${X + 20} ${Y + H + 18}" stroke="#2a1a10" stroke-width="6" fill="none" opacity=".35" transform="translate(2,3)" filter="url(#b1)"/>`;
  b += `<path d="M${X + 46} ${Y + H - 4} C${X + 44} ${Y + H + 10} ${X + 30} ${Y + H + 12} ${X + 18} ${Y + H + 17}" stroke="#a8862f" stroke-width="5.5" fill="none"/>` +
    `<path d="M${X + 45} ${Y + H} C${X + 43} ${Y + H + 9} ${X + 31} ${Y + H + 10} ${X + 22} ${Y + H + 14}" stroke="#e3c46a" stroke-width="1" fill="none" opacity=".7"/>` +
    path(`M${X + 15} ${Y + H + 14.5} L${X + 20} ${Y + H + 17} L${X + 16} ${Y + H + 21}Z`, "#f4efe4", 'opacity=".9"');
  // paper slips tucked in the fore-edge and head
  const slip = (x: number, y: number, w: number, h: number, rot: number, col: string): string =>
    `<g transform="rotate(${rot} ${x} ${y})">${path(rr(x + 1.5, y + 2, w, h, 1), "#2a1a10", 'opacity=".3" filter="url(#b05)"')}${path(rr(x, y, w, h, 1), col)}<path d="M${x + 1} ${y + 0.6} H${x + w - 1}" stroke="#fff" stroke-width=".8" opacity=".6"/></g>`;
  b += slip(X + W - 20, Y + 40, 34, 13, -6, "#f3ead3") + slip(X + W - 18, Y + 118, 28, 10, 8, "#efe1a8") + slip(X + W - 24, Y + 160, 36, 15, 3, "#e9eef0");
  b += slip(X + 112, Y - 14, 12, 26, 4, "#f6f0dc");
  // page block (cream, fine edge lines) peeking at head, fore-edge and foot
  b += path(rr(X + 10, Y + 3, W - 8, H - 6, 3), "#efe6d0");
  for (let i = 0; i < 9; i++) b += `<path d="M${X + 14} ${f(Y + H - 3.8 + i * 0.35)} H${X + W + 1}" stroke="#c9bb9c" stroke-width=".25" opacity=".7"/>` + `<path d="M${f(X + W - 1 + i * 0.35)} ${Y + 6} V${Y + H - 4}" stroke="#c9bb9c" stroke-width=".25" opacity=".7"/>`;
  // cover board (cloth)
  const cw = W - 6, ch = H - 6;
  const corner = (cx: number, cy: number): string => circ(cx, cy, 7, `fill="${k.rad([[0, "#d6c2a0"], [0.6, "#b8936a", 0.7], [1, "#b8936a", 0]], 0.5, 0.5, 0.5)}"`);
  b += emboss(rr(X, Y, cw, ch, 5), k.lin([[0, lt(cloth, 0.12)], [0.5, cloth], [1, dk(cloth, 0.16)]]), { sh: 0.45, hl: 0.4, o: 1.6 });
  // cloth weave: many fine threads both ways
  const clip = id("bc");
  k.raw(`<clipPath id="${clip}"><path d="${rr(X, Y, cw, ch, 5)}"/></clipPath>`);
  let weave = "";
  for (let y = Y + 1; y < Y + ch; y += 1.6) weave += `<path d="M${X} ${f(y)} H${X + cw}" stroke="${r() > 0.5 ? "#2e1c10" : "#e8b8a0"}" stroke-width=".35" opacity="${f(0.05 + r() * 0.08)}"/>`;
  for (let x = X + 1; x < X + cw; x += 1.9) weave += `<path d="M${f(x)} ${Y} V${Y + ch}" stroke="${r() > 0.5 ? "#2e1c10" : "#e8b8a0"}" stroke-width=".3" opacity="${f(0.04 + r() * 0.06)}"/>`;
  // wear: rubbed patches, a faint cup ring, scuffs
  for (let i = 0; i < 26; i++) { const x = X + r() * cw, y = Y + r() * ch; weave += `<path d="M${f(x)} ${f(y)} l${f(4 + r() * 10)} ${f(-1 + r() * 2)}" stroke="#e9c2a8" stroke-width="${f(0.4 + r() * 0.6)}" opacity="${f(0.08 + r() * 0.12)}" stroke-linecap="round"/>`; }
  weave += circ(X + cw * 0.66, Y + ch * 0.72, 22, 'fill="none" stroke="#5a2018" stroke-width="2.4" opacity=".12" filter="url(#b05)"');
  weave += path(rr(X + 2, Y + 2, cw * 0.5, ch * 0.35, 6), k.rad([[0, "#fff", 0.1], [1, "#fff", 0]], 0.3, 0.3, 0.7));
  // spine hinge groove + spine band
  weave += path(rr(X, Y, 20, ch, 4), dk(cloth, 0.12), 'opacity=".55"');
  weave += `<path d="M${X + 21} ${Y} V${Y + ch}" stroke="#2e1c10" stroke-width="2.2" opacity=".35" filter="url(#b05)"/><path d="M${X + 23.5} ${Y} V${Y + ch}" stroke="#f0b8a0" stroke-width=".9" opacity=".3"/>`;
  for (const yy of [Y + 18, Y + 24, Y + ch - 24, Y + ch - 18]) weave += `<path d="M${X + 2} ${yy} H${X + 18}" stroke="#2e1c10" stroke-width="1.2" opacity=".25"/><path d="M${X + 2} ${yy - 1.2} H${X + 18}" stroke="#f0b8a0" stroke-width=".6" opacity=".25"/>`;
  // blind-stamped label panel (debossed: shadow top-left inside, light bottom-right)
  const lx = X + 50, ly = Y + 44, lw = cw - 76, lh = 62;
  weave += path(rr(lx, ly, lw, lh, 3), "none", 'stroke="#2e1c10" stroke-width="1.2" opacity=".35" transform="translate(-.6,-.8)"') +
    path(rr(lx, ly, lw, lh, 3), "none", 'stroke="#f0b8a0" stroke-width="1" opacity=".35" transform="translate(.6,.8)"');
  // worn corners showing the board
  weave += corner(X + cw, Y) + corner(X + cw, Y + ch) + corner(X + 1, Y + ch) + corner(X + 1, Y);
  b += `<g clip-path="url(#${clip})">${weave}</g>`;
  return svg(k.defs, b, "0 0 220 260");
}

// ======================================================================= small appliances (160×160)
/** overhead air fryer: rounded body, top vent grille, touch panel, basket handle */
export function airFryerSvg(on: boolean): string {
  const k = kit();
  const X = 26, Y = 16, W = 108, H = 116;
  let b = boxDrop(X, Y, W, H + 14, 34, 0.38);
  // basket handle protruding at the front
  b += path(rr(64, Y + H - 6, 32, 26, 7), "#1f1c1b") + path(rr(66, Y + H + 6, 28, 12, 5), "#2c2827") + `<path d="M68 ${Y + H + 7} H92" stroke="#fff" stroke-width=".8" opacity=".25"/>`;
  b += emboss(rr(X, Y, W, H, 34), k.rad([[0, "#4a4644"], [0.7, "#2d2a29"], [1, "#1c1a19"]], 0.35, 0.3, 0.9), { sh: 0.4, hl: 0.35, o: 1.6 });
  b += path(rr(X + 3, Y + 3, W - 6, H - 6, 31), "none", 'stroke="#fff" stroke-width="1" opacity=".12"');
  // vent grille: rings of small slots
  const cx = 80, cy = Y + 46;
  b += circ(cx, cy, 30, 'fill="#262322"') + circ(cx, cy, 30, 'fill="none" stroke="#000" stroke-width="2" opacity=".5" filter="url(#b05)"');
  for (const [R, n] of [[24, 22], [17, 16], [10, 10]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    b += `<rect x="${f(x - 2.4)}" y="${f(y - 0.9)}" width="4.8" height="1.8" rx=".9" fill="${on ? "#c4501e" : "#0d0b0a"}" opacity="${on ? 0.75 : 0.9}" transform="rotate(${f((a * 180) / Math.PI + 90)} ${f(x)} ${f(y)})"/>`;
  }
  if (on) b += circ(cx, cy, 26, 'fill="#ff7a30" opacity=".12" filter="url(#b3)"');
  b += circ(cx, cy, 4, 'fill="#3a3634"') + circ(cx - 1, cy - 1, 1.5, 'fill="#fff" opacity=".2"');
  // touch panel + dial
  const py = Y + 86;
  b += path(rr(48, py, 64, 20, 6), k.lin([[0, "#1b1918"], [1, "#0f0d0c"]], 0, 0, 0, 1)) + `<path d="M52 ${py + 1} H108" stroke="#fff" stroke-width=".7" opacity=".2"/>`;
  b += knob(k, 96, py + 10, 6.5, on ? 20 : -90, "#3d3937", "#e9e2d6");
  b += lamp(58, py + 10, 1.8, on);
  for (let i = 0; i < 3; i++) b += circ(68 + i * 7, py + 10, 1.4, `fill="#6f6964" opacity=".7"`);
  return svg(k.defs, b, "0 0 160 160");
}

/** front elevation microwave: mesh window, keypad, door handle */
export function microwaveSvg(on: boolean): string {
  const k = kit(), r = rng(5);
  const X = 8, Y = 30, W = 144, H = 96;
  let b = boxDrop(X, Y, W, H, 8, 0.32);
  b += path(`M${X + 8} ${Y + H} h6 v4 h-6Z M${X + W - 14} ${Y + H} h6 v4 h-6Z`, "#2b2725");
  b += path(rr(X, Y, W, H, 8), k.lin([[0, "#ebe7df"], [0.6, "#d4cfc6"], [1, "#b9b4ab"]], 0, 0, 0.3, 1));
  for (let i = 0; i < 30; i++) { const y = Y + 3 + r() * (H - 6); b += `<path d="M${X + 3} ${f(y)} H${X + W - 3}" stroke="${r() > 0.5 ? "#fff" : "#8a857c"}" stroke-width=".3" opacity="${f(0.06 + r() * 0.1)}"/>`; }
  b += bevel(X, Y, W, H, 8, 0.8, 0.35, 1.3);
  // door + window
  const dx = X + 6, dy = Y + 6, dw = 98, dh = H - 12;
  b += emboss(rr(dx, dy, dw, dh, 5), k.lin([[0, "#e7e3db"], [1, "#c8c3ba"]], 0, 0, 0.3, 1), { sh: 0.35, hl: 0.7, o: 1.2 });
  const wx = dx + 10, wy = dy + 10, ww = dw - 24, wh = dh - 20;
  b += path(rr(wx, wy, ww, wh, 4), "#181513");
  if (on) {
    b += path(rr(wx, wy, ww, wh, 4), k.rad([[0, "#ffe2a0", 0.85], [0.6, "#f0b860", 0.55], [1, "#9a5a20", 0.35]], 0.5, 0.6, 0.7));
    b += `<path d="M${wx + 8} ${wy + wh - 12} H${wx + ww - 8}" stroke="#fff4d8" stroke-width="2" opacity=".55" stroke-linecap="round"/>`;
    b += path(rr(wx + ww / 2 - 14, wy + wh - 24, 28, 11, 4), "#6a3e1e", 'opacity=".45" filter="url(#b05)"');
  }
  // perforated mesh: many tiny dots
  const mesh = id("mm");
  k.raw(`<pattern id="${mesh}" width="2.6" height="2.6" patternUnits="userSpaceOnUse"><circle cx="1.3" cy="1.3" r=".55" fill="#000"/></pattern>`);
  b += path(rr(wx, wy, ww, wh, 4), `url(#${mesh})`, `opacity="${on ? 0.35 : 0.5}"`);
  b += path(`M${wx} ${wy + wh * 0.7} L${wx + ww * 0.4} ${wy} L${wx + ww * 0.55} ${wy} L${wx} ${wy + wh}Z`, "#fff", 'opacity=".07"');
  b += path(rr(wx, wy, ww, wh, 4), "none", 'stroke="#000" stroke-width="2" opacity=".45" filter="url(#b05)"');
  // recessed door handle
  b += path(rr(dx + dw - 10, dy + 14, 5, dh - 28, 2.5), "#8f8a82", 'opacity=".6"') + `<path d="M${dx + dw - 8.6} ${dy + 16} V${dy + dh - 16}" stroke="#fff" stroke-width=".8" opacity=".6"/>`;
  // control panel
  const px = dx + dw + 5, pw = X + W - 6 - px;
  b += path(rr(px, dy, pw, dh, 4), k.lin([[0, "#2c2826"], [1, "#1a1716"]], 0, 0, 0, 1));
  b += path(rr(px + 4, dy + 6, pw - 8, 10, 2), "#0c0a09");
  if (on) b += path(rr(px + 5, dy + 7, pw - 10, 8, 2), "#7fd0a8", 'opacity=".25"');
  for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
    const x = px + 5 + col * ((pw - 10) / 3) + 0.6, y = dy + 22 + row * 9;
    b += path(rr(x, y, (pw - 10) / 3 - 1.6, 6, 1.5), "#4a4542") + `<path d="M${f(x + 1)} ${f(y + 0.6)} h${f((pw - 10) / 3 - 3.6)}" stroke="#fff" stroke-width=".5" opacity=".25"/>`;
  }
  b += path(rr(px + 5, dy + dh - 16, pw - 10, 9, 2), on ? "#5d8a6a" : "#465a4d") + `<path d="M${px + 6} ${dy + dh - 15.3} h${pw - 12}" stroke="#fff" stroke-width=".5" opacity=".3"/>`;
  b += lamp(px + pw / 2, dy + dh - 3.2, 1.4, on);
  return svg(k.defs, b, "0 0 160 160");
}

/** overhead round slow cooker: glass lid over stoneware, condensation when on */
export function slowCookerSvg(on: boolean): string {
  const k = kit(), r = rng(9);
  const cx = 78, cy = 76, R = 56;
  let b = circ(cx + 7, cy + 10, R + 8, 'fill="#5a3f2a" opacity=".36" filter="url(#b6)"');
  // side handles
  for (const s of [-1, 1]) b += emboss(rr(cx + s * (R + 4) - 9, cy - 13, 18, 26, 7), "#2b2725", { sh: 0.4, hl: 0.2, o: 1.4 });
  // front control panel
  b += emboss(`M${cx - 26} ${cy + R - 6} Q${cx} ${cy + R + 22} ${cx + 26} ${cy + R - 6}Z`, "#2b2725", { sh: 0.4, hl: 0.25, o: 1.4 });
  b += knob(k, cx, cy + R + 4, 6, on ? 30 : -90, "#bfbab2", "#2b2725") + lamp(cx + 15, cy + R + 2, 1.6, on);
  // body (brushed steel) and stoneware rim
  b += circ(cx, cy, R, `fill="${k.rad([[0, "#eeebe6"], [0.75, "#b9b5ae"], [1, "#7f7b75"]], 0.35, 0.3, 0.85)}"`);
  for (let i = 0; i < 10; i++) b += circ(cx, cy, R - 1 - i * 0.6, `fill="none" stroke="${i % 2 ? "#fff" : "#7d7871"}" stroke-width=".3" opacity=".25"`);
  b += circ(cx, cy, R * 0.9, 'fill="#3e2c22"') + circ(cx, cy, R * 0.9, 'fill="none" stroke="#6b4c3a" stroke-width="1.5" opacity=".7"');
  // interior seen through glass
  const g = R * 0.84;
  b += circ(cx, cy, g, `fill="${k.rad([[0, "#4a3428"], [0.8, "#2f211a"], [1, "#1b120d"]], 0.55, 0.6, 0.6)}"`);
  if (on) b += circ(cx, cy, g * 0.8, 'fill="#7a4428" opacity=".35" filter="url(#b3)"');
  // glass lid: rim ring, tint, sheen
  b += circ(cx, cy, g, 'fill="#dfe8ea" opacity=".14"') + circ(cx, cy, g, 'fill="none" stroke="#c9c5be" stroke-width="3"') +
    circ(cx, cy, g - 1, 'fill="none" stroke="#fff" stroke-width=".8" opacity=".6"');
  b += `<path d="M${f(cx - g * 0.75)} ${f(cy - g * 0.35)} A${f(g * 0.85)} ${f(g * 0.85)} 0 0 1 ${f(cx - g * 0.1)} ${f(cy - g * 0.84)}" stroke="#fff" stroke-width="4" fill="none" opacity=".22" stroke-linecap="round"/>`;
  if (on) for (let i = 0; i < 140; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (g - 4), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, dr = 0.4 + r() * 1.1;
    b += circ(x, y, dr, `fill="#fff" opacity="${f(0.18 + r() * 0.25)}"`);
  }
  // lid knob
  b += circ(cx + 2, cy + 3, 9, 'fill="#120c08" opacity=".45" filter="url(#b1)"') + emboss(rr(cx - 8, cy - 8, 16, 16, 8), k.rad([[0, "#4a4644"], [1, "#1c1a19"]]), { sh: 0.3, hl: 0.3, o: 1 });
  b += circ(cx - 2.5, cy - 2.5, 2.5, 'fill="#fff" opacity=".2"');
  return svg(k.defs, b, "0 0 160 160");
}

/** overhead electric pressure cooker: lathe-brushed steel lid, valve, handle, front panel */
export function pressureCookerSvg(on: boolean): string {
  const k = kit(), r = rng(13);
  const cx = 78, cy = 72, R = 58;
  let b = circ(cx + 7, cy + 10, R + 6, 'fill="#5a3f2a" opacity=".36" filter="url(#b6)"');
  // front panel lip
  b += emboss(`M${cx - 26} ${cy + R - 8} Q${cx} ${cy + R + 16} ${cx + 26} ${cy + R - 8}Z`, "#262322", { sh: 0.4, hl: 0.25, o: 1.4 });
  b += lamp(cx, cy + R + 3, 1.5, on);
  // side lugs
  for (const s of [-1, 1]) b += emboss(rr(cx + s * (R + 2) - 8, cy - 11, 16, 22, 6), "#2a2726", { sh: 0.4, hl: 0.2, o: 1.4 });
  // body + lid
  b += circ(cx, cy, R, 'fill="#2c2928"') + circ(cx, cy, R - 4, `fill="${k.rad([[0, "#f2f0ec"], [0.7, "#bcb8b1"], [1, "#85817b"]], 0.35, 0.3, 0.85)}"`);
  for (let i = 0; i < 46; i++) { const rr2 = 4 + r() * (R - 9); b += circ(cx, cy, rr2, `fill="none" stroke="${r() > 0.5 ? "#fff" : "#6f6a64"}" stroke-width="${f(0.25 + r() * 0.35)}" opacity="${f(0.1 + r() * 0.15)}"`); }
  b += `<path d="M${f(cx - R * 0.62)} ${f(cy - R * 0.5)} A${f(R * 0.78)} ${f(R * 0.78)} 0 0 1 ${f(cx)} ${f(cy - R * 0.78)}" stroke="#fff" stroke-width="3" fill="none" opacity=".35" stroke-linecap="round"/>`;
  b += circ(cx, cy, R - 4, 'fill="none" stroke="#fff" stroke-width=".8" opacity=".5"');
  // lid handle tab off the rim (back-right), steam valve beside it, small float pin
  const ta = -0.55, tx = cx + Math.cos(ta) * (R - 2), ty = cy + Math.sin(ta) * (R - 2);
  b += `<g transform="rotate(${f((ta * 180) / Math.PI)} ${f(tx)} ${f(ty)})">${path(rr(tx - 12, ty - 9, 24, 18, 7), "#120c08", 'opacity=".45" transform="translate(2,3)" filter="url(#b1)"')}${path(rr(tx - 12, ty - 9, 24, 18, 7), k.lin([[0, "#4a4644"], [1, "#1f1c1b"]], 0, 0, 0, 1))}<path d="M${f(tx - 9)} ${f(ty - 7.5)} H${f(tx + 9)}" stroke="#fff" stroke-width=".8" opacity=".25"/></g>`;
  const vx = cx - 8, vy = cy - 30;
  b += circ(vx + 1.5, vy + 2.5, 7, 'fill="#120c08" opacity=".4" filter="url(#b1)"') + circ(vx, vy, 7, `fill="${k.rad([[0, "#4a4644"], [1, "#151312"]])}"`) +
    `<g transform="rotate(35 ${vx} ${vy})">${path(rr(vx - 1.6, vy - 7, 3.2, 14, 1.6), "#2f2b2a")}<path d="M${vx - 0.8} ${vy - 6} V${vy + 5}" stroke="#fff" stroke-width=".6" opacity=".25"/></g>`;
  b += circ(cx + 6, cy - 38, 2.4, 'fill="#c9c5be"') + circ(cx + 5.5, cy - 38.5, 1, 'fill="#fff" opacity=".7"');
  if (on) b += steam(vx, vy - 4, 2, 8);
  return svg(k.defs, b, "0 0 160 160");
}

/** overhead kettle grill: grate over charcoal, glowing when on */
export function grillSvg(on: boolean): string {
  const k = kit(), r = rng(17);
  const cx = 78, cy = 76, R = 64;
  let b = circ(cx + 7, cy + 10, R + 2, 'fill="#5a3f2a" opacity=".38" filter="url(#b6)"');
  for (const s of [-1, 1]) b += emboss(rr(cx + s * (R + 2) - 7, cy - 14, 14, 28, 5), "#6b4a30", { sh: 0.4, hl: 0.3, o: 1.4 });
  b += circ(cx, cy, R, `fill="${k.rad([[0, "#4a4644"], [0.8, "#262322"], [1, "#151312"]], 0.35, 0.3, 0.85)}"`);
  b += `<path d="M${f(cx - R * 0.7)} ${f(cy - R * 0.62)} A${f(R - 2)} ${f(R - 2)} 0 0 1 ${f(cx + R * 0.05)} ${f(cy - R + 2)}" stroke="#fff" stroke-width="2" fill="none" opacity=".28"/>`;
  const ir = R - 7;
  b += circ(cx, cy, ir, `fill="${on ? "#2a120a" : "#1a1716"}"`);
  // charcoal briquettes
  for (let i = 0; i < 44; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (ir - 12), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, z = 4 + r() * 2.5, rot = r() * 90;
    const ember = on ? mix("#c4401a", "#ffa040", r()) : mix("#3a3634", "#6a6560", r());
    b += `<g transform="translate(${f(x)},${f(y)}) rotate(${f(rot)})">` + path(rr(-z + 1, -z * 0.8 + 1.5, z * 2, z * 1.6, z * 0.7), "#000", 'opacity=".5" filter="url(#b05)"') +
      path(rr(-z, -z * 0.8, z * 2, z * 1.6, z * 0.7), on ? "#8a8580" : "#2f2b29") + path(rr(-z * 0.7, -z * 0.55, z * 1.4, z * 1.1, z * 0.5), ember, `opacity="${on ? 0.9 : 0.6}"`) + `</g>`;
  }
  if (on) b += `<g class="nk-glow" style="animation-duration:3.5s">${circ(cx, cy, ir * 0.6, 'fill="#ff7a2e" opacity=".3" filter="url(#b6)"')}</g>`;
  // grate bars
  const gc = id("gc");
  k.raw(`<clipPath id="${gc}">${circ(cx, cy, ir)}</clipPath>`);
  let g = "";
  for (let y = cy - ir + 4; y < cy + ir; y += 7.5) {
    g += `<path d="M${cx - ir} ${f(y + 1.6)} H${cx + ir}" stroke="#000" stroke-width="2.4" opacity=".5"/>` +
      `<path d="M${cx - ir} ${f(y)} H${cx + ir}" stroke="#5e5955" stroke-width="2.4"/>` + `<path d="M${cx - ir} ${f(y - 0.7)} H${cx + ir}" stroke="#a9a39d" stroke-width=".7" opacity=".7"/>`;
  }
  g += `<path d="M${cx} ${cy - ir} V${cy + ir}" stroke="#4a4542" stroke-width="3"/>`;
  b += `<g clip-path="url(#${gc})">${g}</g>` + circ(cx, cy, ir, 'fill="none" stroke="#6a6560" stroke-width="2.6"') + circ(cx, cy, ir - 1.4, 'fill="none" stroke="#000" stroke-width="1" opacity=".5"');
  return svg(k.defs, b, "0 0 160 160");
}

// ======================================================================= table & counter
/** overhead wooden tabletop: horizontal planks, fine grain, soft edge shading */
export function tableSvg(w: number, h: number): string {
  const k = kit(), r = rng(Math.round(w * 7 + h * 13));
  const m = 8, X = m, Y = m, W = w - m * 2 - 4, H = h - m * 2 - 6;
  const tops = ["#dcb68a", "#d6ae80", "#e0bd92", "#d2a979", "#dab48a"];
  const clip = id("tc");
  k.raw(`<clipPath id="${clip}"><path d="${rr(X, Y, W, H, 14)}"/></clipPath>`);
  let b = path(rr(X + 6, Y + 10, W, H, 14), "#5a3f2a", 'opacity=".32" filter="url(#b6)"');
  b += path(rr(X, Y, W, H, 14), "#c9a67c");
  let t = "";
  const nP = Math.max(4, Math.round(H / 105)), ph = H / nP;
  for (let p = 0; p < nP; p++) {
    const y0 = Y + p * ph, base = tops[Math.floor(r() * tops.length)] as string, gcol = dk(base, 0.5);
    t += `<rect x="${X}" y="${f(y0)}" width="${W}" height="${f(ph)}" fill="${base}"/>`;
    t += `<rect x="${X}" y="${f(y0)}" width="${W}" height="${f(ph)}" fill="${k.lin([[0, "#fff", 0.12], [0.5, "#fff", 0], [1, "#5a3a20", 0.08]], 0, 0, 0, 1)}"/>`;
    // long grain lines
    const nL = Math.round((W / 1000) * 30 + ph / 6);
    for (let i = 0; i < nL; i++) {
      const y = y0 + 3 + r() * (ph - 6), x0 = X - 20 + r() * W * 0.5, len = W * (0.35 + r() * 0.8);
      let d = `M${f(x0)} ${f(y)}`, seg = 60 + r() * 80;
      d += ` q${f(seg / 2)} ${f((r() - 0.5) * 3)} ${f(seg)} ${f((r() - 0.5) * 1.6)}`;
      for (let x = seg; x < len; x += seg) d += ` t${f(seg)} ${f((r() - 0.5) * 1.6)}`;
      t += `<path d="${d}" stroke="${gcol}" stroke-width="${f(0.35 + r() * 0.9)}" fill="none" opacity="${f(0.1 + r() * 0.2)}"/>`;
    }
    // cathedral figure: nested arches
    if (r() < 0.75) {
      const cx = X + 80 + r() * (W - 160), cyy = y0 + ph * (0.35 + r() * 0.3), L = 120 + r() * 200, dir = r() > 0.5 ? 1 : -1;
      for (let j = 1; j <= 5; j++) {
        const hh = ph * 0.07 * j, ll = L * (0.35 + j * 0.13);
        t += `<path d="M${f(cx - dir * ll)} ${f(cyy - hh)} C${f(cx + dir * ll * 0.2)} ${f(cyy - hh)} ${f(cx + dir * ll * 0.35)} ${f(cyy - hh * 0.2)} ${f(cx + dir * ll * 0.4)} ${f(cyy)} C${f(cx + dir * ll * 0.35)} ${f(cyy + hh * 0.2)} ${f(cx + dir * ll * 0.2)} ${f(cyy + hh)} ${f(cx - dir * ll)} ${f(cyy + hh)}" stroke="${gcol}" stroke-width="${f(0.6 + r() * 0.6)}" fill="none" opacity="${f(0.13 + r() * 0.1)}"/>`;
      }
    }
    // short pore dashes
    for (let i = 0; i < Math.round(W / 14); i++) {
      const x = X + r() * W, y = y0 + 2 + r() * (ph - 4);
      t += `<path d="M${f(x)} ${f(y)} h${f(2 + r() * 6)}" stroke="${gcol}" stroke-width=".5" opacity="${f(0.08 + r() * 0.1)}"/>`;
    }
    // a knot now and then
    if (r() < 0.4) {
      const kx = X + 40 + r() * (W - 80), ky = y0 + ph * (0.3 + r() * 0.4), kr = 3 + r() * 3;
      for (let j = 4; j >= 1; j--) t += `<ellipse cx="${f(kx)}" cy="${f(ky)}" rx="${f(kr * (1 + j * 0.9))}" ry="${f(kr * 0.55 * (1 + j * 0.5))}" fill="none" stroke="${gcol}" stroke-width=".6" opacity="${f(0.1 + 0.03 * (4 - j))}"/>`;
      t += `<ellipse cx="${f(kx)}" cy="${f(ky)}" rx="${f(kr)}" ry="${f(kr * 0.6)}" fill="${dk(base, 0.45)}" opacity=".55"/>`;
    }
    // seam to the next plank: a groove (dark line, lit lower lip)
    if (p > 0) t += `<path d="M${X} ${f(y0)} H${X + W}" stroke="#6b4a2c" stroke-width="1.6" opacity=".45"/><path d="M${X} ${f(y0 + 1.5)} H${X + W}" stroke="#fff4e2" stroke-width=".9" opacity=".35"/>`;
    // a butt joint with two pegs
    if (r() < 0.7) {
      const jx = X + W * (0.15 + r() * 0.7);
      t += `<path d="M${f(jx)} ${f(y0 + 1)} V${f(y0 + ph - 1)}" stroke="#6b4a2c" stroke-width="1.3" opacity=".4"/><path d="M${f(jx + 1.3)} ${f(y0 + 1)} V${f(y0 + ph - 1)}" stroke="#fff4e2" stroke-width=".7" opacity=".3"/>`;
      for (const s of [-1, 1]) for (const yy of [0.3, 0.7]) t += circ(jx + s * 9, y0 + ph * yy, 2.2, `fill="${dk(base, 0.35)}" opacity=".45"`) + circ(jx + s * 9 - 0.5, y0 + ph * yy - 0.5, 1, 'fill="#fff" opacity=".18"');
    }
  }
  // edge shading: lighter top-left, soft darkening round the rim
  t += `<rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="${k.lin([[0, "#fffaf0", 0.18], [0.45, "#fffaf0", 0], [1, "#3a2414", 0.1]])}"/>`;
  t += `<rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="${k.rad([[0.6, "#3a2414", 0], [1, "#3a2414", 0.18]], 0.5, 0.5, 0.72)}"/>`;
  t += path(rr(X, Y, W, H, 14), "none", 'stroke="#3a2414" stroke-width="10" opacity=".14" filter="url(#b3)"');
  b += `<g clip-path="url(#${clip})">${t}</g>`;
  // rounded edge: highlight top-left lip, shade bottom-right
  b += bevel(X, Y, W, H, 14, 0.6, 0.35, 2);
  return svg(k.defs, b, `0 0 ${w} ${h}`);
}

/** subtle warm stone countertop for the page background */
export function counterSvg(w: number, h: number): string {
  const k = kit(), r = rng(Math.round(w * 3 + h * 5));
  const base = "#e6e0d5";
  const sp = id("sp");
  let tile = "";
  for (let i = 0; i < 90; i++) tile += circ(r() * 173, r() * 157, 0.3 + r() * 0.9, `fill="${pick3(r)}" opacity="${f(0.15 + r() * 0.35)}"`);
  k.raw(`<pattern id="${sp}" width="173" height="157" patternUnits="userSpaceOnUse">${tile}</pattern>`);
  let b = `<rect width="${w}" height="${h}" fill="${base}"/>`;
  // soft mottling: broad, blurred, low-contrast clouds
  for (let i = 0; i < Math.round((w * h) / 40000) + 6; i++) {
    const x = r() * w, y = r() * h, R = 60 + r() * 140;
    b += circ(x, y, R, `fill="${r() > 0.5 ? "#fffaf0" : "#c4b8a6"}" opacity="${f(0.04 + r() * 0.05)}" filter="url(#b6)"`);
  }
  // a few faint veins
  for (let i = 0; i < 4; i++) {
    let x = r() * w, y = r() * h, d = `M${f(x)} ${f(y)}`;
    const a = r() * Math.PI;
    for (let j = 0; j < 8; j++) { x += Math.cos(a) * 60 + (r() - 0.5) * 40; y += Math.sin(a) * 60 + (r() - 0.5) * 40; d += ` T${f(x)} ${f(y)}`; }
    b += `<path d="${d}" stroke="#a89a86" stroke-width="${f(0.6 + r())}" fill="none" opacity=".12" filter="url(#b05)"/>`;
  }
  b += `<rect width="${w}" height="${h}" fill="url(#${sp})"/>`;
  b += `<rect width="${w}" height="${h}" fill="${k.lin([[0, "#fffaf0", 0.25], [0.5, "#fffaf0", 0], [1, "#5a3f2a", 0.08]])}"/>`;
  return svg(k.defs, b, `0 0 ${w} ${h}`);
}
const pick3 = (r: Rng): string => (r() < 0.45 ? "#6f6455" : r() < 0.7 ? "#fffaf0" : "#9a8c78");
