// Pantry: append-only events; current stock is derived at read time with age-decayed confidence.
import { PantryEvent, type PantryItem } from "@nonna/shared";
import { z } from "zod";
import { bus } from "../bus";
import { db, sqlite } from "../db/client";
import { pantryEvents } from "../db/schema";
import { type Actor, nowIso } from "./actor";

const DAY = 86_400_000;
/** leftovers and cooked food: decay to 0 over this many days, then drop off */
export const PERISHABLE_DAYS = 5;
/** shop/manual/photo staples: slow decay, floored, never dropped by age */
const STAPLE_DAYS = 60;
const STAPLE_FLOOR = 0.4;

export function decayedConfidence(base: number, ageMs: number, perishable: boolean): number {
  const days = Math.max(0, ageMs) / DAY;
  // convex: stays high for a day or two (last night's leftovers ~0.9), then falls to 0 at PERISHABLE_DAYS
  if (perishable) return days >= PERISHABLE_DAYS ? 0 : base * (1 - (days / PERISHABLE_DAYS) ** 1.5);
  return base * Math.max(STAPLE_FLOOR, 1 - days / STAPLE_DAYS);
}

interface EvRow {
  item: string;
  qty: number;
  unit: string;
  source: string;
  confidence: number;
  at: string;
}
const qAll = sqlite.query<EvRow, [string]>(`SELECT item, qty, unit, source, confidence, at FROM pantry_events WHERE at <= ? ORDER BY at, seq`);

/** pure derivation, exported for tests */
export function derivePantry(events: readonly EvRow[], at: Date): PantryItem[] {
  const groups = new Map<string, { item: string; unit: string; qty: number; lastSeen: string; conf: number; leftover: boolean }>();
  for (const e of events) {
    const key = `${e.item.trim().toLowerCase()}|${e.unit.trim().toLowerCase()}`;
    const g = groups.get(key);
    if (!g) {
      groups.set(key, { item: e.item.trim(), unit: e.unit.trim(), qty: Math.max(0, e.qty), lastSeen: e.at, conf: e.confidence, leftover: e.source === "leftover" || e.source === "cook" });
      continue;
    }
    // stock never goes below zero: a double "take out" can't hide the item forever
    g.qty = Math.max(0, g.qty + e.qty);
    if (e.at >= g.lastSeen) g.lastSeen = e.at;
    // a positive sighting resets confidence and perishability; a removal keeps the earlier sighting
    if (e.qty > 0) {
      g.conf = e.confidence;
      g.leftover = e.source === "leftover" || e.source === "cook";
    }
  }
  const out: PantryItem[] = [];
  for (const g of groups.values()) {
    if (g.qty <= 1e-9) continue;
    const confidence = decayedConfidence(g.conf, at.getTime() - Date.parse(g.lastSeen), g.leftover);
    if (confidence <= 0.01) continue;
    out.push({ item: g.item, qty: Math.round(g.qty * 1000) / 1000, unit: g.unit, lastSeen: g.lastSeen, confidence: Math.round(confidence * 100) / 100, leftover: g.leftover });
  }
  return out.sort((a, b) => Number(b.leftover) - Number(a.leftover) || b.confidence - a.confidence || a.item.localeCompare(b.item));
}

export const pantry = {
  current(at: Date = new Date()): PantryItem[] {
    return derivePantry(qAll.all(at.toISOString()), at);
  },
  log(raw: unknown, actor: Actor): number {
    const events = z.array(PantryEvent).min(1).max(200).parse(raw);
    const now = nowIso();
    db.insert(pantryEvents)
      .values(
        events.map((e) => ({
          item: e.item,
          qty: e.qty,
          unit: e.unit,
          source: e.source,
          confidence: e.confidence,
          note: e.note ?? null,
          at: e.at ? new Date(e.at).toISOString() : now,
          author: actor.author,
          runId: actor.runId,
        })),
      )
      .run();
    bus.emit({ type: "pantry" });
    return events.length;
  },
};
