// Allowlist SVG sanitiser for agent-made scene parts. Input is the *inner* SVG markup (no <svg> wrapper needed).
// Anything not on the allowlist is dropped: no scripts, no event handlers, no external hrefs, no foreignObject.
// Strategy: tokenise into tags/text, rebuild only allowed elements with allowed attributes; text is escaped.

const ELEMENTS = new Set([
  "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "defs", "lineargradient", "radialgradient",
  "stop", "clippath", "mask", "use", "title", "desc", "filter", "fegaussianblur", "feoffset", "feblend", "fecolormatrix",
  "femerge", "femergenode", "feflood", "fecomposite", "pattern", "symbol", "text", "tspan", "svg",
]);
const CANON: Record<string, string> = {
  lineargradient: "linearGradient", radialgradient: "radialGradient", clippath: "clipPath", fegaussianblur: "feGaussianBlur",
  feoffset: "feOffset", feblend: "feBlend", fecolormatrix: "feColorMatrix", femerge: "feMerge", femergenode: "feMergeNode",
  feflood: "feFlood", fecomposite: "feComposite",
};
const ATTRS = new Set([
  "id", "class", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points", "fill",
  "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "stroke-dasharray",
  "opacity", "transform", "offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform", "fx", "fy",
  "clip-path", "clip-rule", "mask", "viewbox", "preserveaspectratio", "stddeviation", "dx", "dy", "in", "in2", "mode", "result",
  "values", "type", "flood-color", "flood-opacity", "operator", "k1", "k2", "k3", "k4", "patternunits", "filter",
  "href", "xlink:href", "font-size", "font-family", "font-weight", "text-anchor", "dominant-baseline", "mix-blend-mode",
]);
const CANON_ATTR: Record<string, string> = {
  gradientunits: "gradientUnits", gradienttransform: "gradientTransform", viewbox: "viewBox",
  preserveaspectratio: "preserveAspectRatio", stddeviation: "stdDeviation", patternunits: "patternUnits",
};

const escText = (s: string): string => s.replace(/&(?!(?:#\d+|#x[0-9a-f]+|[a-z]+);)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** values that could smuggle a URL or script */
function safeValue(name: string, v: string): boolean {
  const lower = v.toLowerCase().replace(/\s+/g, "");
  if (lower.includes("javascript:") || lower.includes("data:") || lower.includes("expression(") || lower.includes("@import")) return false;
  if (name === "href" || name === "xlink:href") return /^#[\w-]+$/.test(v.trim()); // local fragment refs only
  // url(...) only to local fragments, e.g. fill="url(#g1)"
  for (const m of v.matchAll(/url\(([^)]*)\)/gi)) if (!/^\s*['"]?#[\w-]+['"]?\s*$/.test(m[1] ?? "")) return false;
  return true;
}

export interface SanitizeResult {
  svg: string;
  dropped: string[];
}

export function sanitizeSvg(input: string): SanitizeResult {
  const dropped = new Set<string>();
  // strip comments, CDATA, processing instructions and doctype up front
  const src = input.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!DOCTYPE[\s\S]*?>/gi, "");
  const out: string[] = [];
  const stack: string[] = [];
  /** depth of a dropped element whose content we skip (script/style/foreignObject) */
  let skipping: { tag: string; depth: number } | null = null;
  const tagRe = /<\s*(\/)?\s*([a-zA-Z][\w:.-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/)?\s*>/g;
  let last = 0;
  for (let m = tagRe.exec(src); m; m = tagRe.exec(src)) {
    const text = src.slice(last, m.index);
    last = tagRe.lastIndex;
    if (!skipping && text.trim()) out.push(escText(text));
    const closing = !!m[1];
    const raw = (m[2] ?? "").toLowerCase();
    const selfClose = !!m[4];
    if (skipping) {
      if (raw === skipping.tag) {
        if (closing) skipping.depth--;
        else if (!selfClose) skipping.depth++;
        if (skipping.depth === 0) skipping = null;
      }
      continue;
    }
    if (!ELEMENTS.has(raw)) {
      dropped.add(`<${raw}>`);
      if (!closing && !selfClose) skipping = { tag: raw, depth: 1 };
      continue;
    }
    const tag = CANON[raw] ?? raw;
    if (closing) {
      const idx = stack.lastIndexOf(tag);
      if (idx === -1) continue;
      while (stack.length > idx) out.push(`</${stack.pop() ?? tag}>`);
      continue;
    }
    const attrs: string[] = [];
    const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    for (let a = attrRe.exec(m[3] ?? ""); a; a = attrRe.exec(m[3] ?? "")) {
      const name = (a[1] ?? "").toLowerCase();
      const value = a[2] ?? a[3] ?? a[4] ?? "";
      if (name.startsWith("on") || name === "style" || !ATTRS.has(name) || !safeValue(name, value)) {
        dropped.add(`@${name}`);
        continue;
      }
      attrs.push(`${CANON_ATTR[name] ?? name}="${escAttr(value)}"`);
    }
    const open = `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}`;
    if (selfClose) out.push(`${open}/>`);
    else {
      out.push(`${open}>`);
      stack.push(tag);
    }
  }
  const tail = src.slice(last);
  if (!skipping && tail.trim()) out.push(escText(tail));
  while (stack.length) out.push(`</${stack.pop() ?? "g"}>`);
  return { svg: out.join(""), dropped: [...dropped] };
}
