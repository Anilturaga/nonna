// Art module public interface. FROZEN: screens import only from here.
// Scene, DishArt, ItemIcon and listParts are the overhead hi-fi kit (./hifi, ./kit, STYLE.md).
// ToolIcon, NonnaFace and PaintDefs still delegate to ./legacy.
import type { ComponentType } from "react";
import type { DishArt as DishArtSpec, SceneSpec } from "@nonna/shared";
import * as legacy from "./legacy";
import * as hifi from "./hifi";

export type Mood = "idle" | "talk" | "listen" | "think" | "happy";

export interface SceneProps { spec: SceneSpec; className?: string; /** 0..1 progress of the current step, drives browning/reduction */ progress?: number; /** animate (the step under way) */ live?: boolean }
export interface DishArtProps { art: DishArtSpec; className?: string }
export interface ItemIconProps { item: string; size?: number; muted?: boolean }
export interface ToolIconProps { tool: string; size?: number }
export type KitchenKind = hifi.KitchenKind;
export type KitchenStateMap = hifi.KitchenStateMap;
/** { kind, state?, className? } with state typed per kind: stove {burners}, oven {on,tempF?,light?}, fridge {open?}, small appliances {on}, table/counter {w,h} */
export type KitchenArtProps = hifi.KitchenArtProps;
export interface NonnaFaceProps { mood: Mood; size?: number }

/** A cooking scene: vessel + contents + utensil + motion + effects. */
export const Scene: ComponentType<SceneProps> = hifi.Scene;
/** A plated dish for recipe cards / history. */
export const DishArt: ComponentType<DishArtProps> = hifi.DishArt;
/** Small ingredient icon. */
export const ItemIcon: ComponentType<ItemIconProps> = hifi.ItemIcon;
/** Appliance / lane icon (oven, burner, air_fryer, board, person...). */
export const ToolIcon: ComponentType<ToolIconProps> = legacy.ToolIcon;
export const NonnaFace: ComponentType<NonnaFaceProps> = hifi.NonnaFace;
/** Mount once at the app root: shared SVG <defs> (filters, gradients, markers). */
export const PaintDefs: ComponentType = legacy.PaintDefs;
/** Names the agent can use in scene specs (items, vessels, utensils, plated dishes). */
export { setCustomParts } from "./hifi";
export const listParts: () => { items: string[]; vessels: string[]; utensils: string[]; plated: string[] } = hifi.listParts;
/** Painted kitchen object for the one-page kitchen; svg fills its box (size with CSS). */
export const KitchenArt: ComponentType<KitchenArtProps> = hifi.KitchenArt;
export const warmArt: typeof hifi.warmArt = hifi.warmArt;
