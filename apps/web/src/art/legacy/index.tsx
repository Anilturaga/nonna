// Legacy art (port of mockups/v3/prims.js). Renders generated SVG strings. Replaced by hi-fi art later.
import { memo, useMemo } from "react";
import type { DishArt as DishArtSpec, SceneSpec } from "@nonna/shared";
import { DEFS, PLATED, iconSvg, itemSvg, nonnaSvg, parts, sceneSvg, toolIconKey, type FaceMood } from "./prims";
import "./legacy.css";

const Svg = ({ html, className, style }: { html: string; className?: string | undefined; style?: React.CSSProperties }) => (
  <span className={className ? `art ${className}` : "art"} style={style} dangerouslySetInnerHTML={{ __html: html }} />
);

export const Scene = memo(function Scene({ spec, className, progress }: { spec: SceneSpec; className?: string; progress?: number }) {
  const html = useMemo(() => sceneSvg(spec, progress ?? 0), [spec, progress]);
  return <Svg html={html} className={className ? `art-scene ${className}` : "art-scene"} />;
});

export const DishArt = memo(function DishArt({ art, className }: { art: DishArtSpec; className?: string }) {
  const spec: SceneSpec = art.scene ?? (art.plated ? PLATED[art.plated] : undefined) ?? { vessel: "plate", contents: [] };
  const html = useMemo(() => sceneSvg(spec), [spec]);
  return (
    <span className={className ? `art-dish ${className}` : "art-dish"} style={{ ["--wash" as string]: art.wash ?? "#efe0c4" }}>
      <Svg html={html} />
    </span>
  );
});

export const ItemIcon = memo(function ItemIcon({ item, size, muted }: { item: string; size?: number; muted?: boolean }) {
  const s = size ?? 28;
  return <Svg html={itemSvg(item)} className={muted ? "art-icon muted" : "art-icon"} style={{ width: s * 1.36, height: s }} />;
});

export const ToolIcon = memo(function ToolIcon({ tool, size }: { tool: string; size?: number }) {
  const s = size ?? 24;
  return <Svg html={iconSvg(toolIconKey(tool))} className="art-icon" style={{ width: s, height: s }} />;
});

export const NonnaFace = memo(function NonnaFace({ mood, size }: { mood: FaceMood; size?: number }) {
  const s = size ?? 46;
  return <Svg html={nonnaSvg(mood)} className={`art-face mood-${mood}`} style={{ width: s, height: s }} />;
});

export function PaintDefs() {
  return <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden dangerouslySetInnerHTML={{ __html: DEFS }} />;
}

export const listParts = (): { items: string[]; vessels: string[]; utensils: string[]; plated: string[] } => ({
  items: [...parts.items],
  vessels: [...parts.vessels],
  utensils: [...parts.utensils],
  plated: [...parts.plated],
});
