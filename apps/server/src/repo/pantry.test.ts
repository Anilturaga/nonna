import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env["DATA_DIR"] = mkdtempSync(join(tmpdir(), "nonna-pantry-"));
const { derivePantry, decayedConfidence } = await import("./pantry");

const H = 3_600_000;
const now = new Date("2026-11-26T18:00:00Z");
const ago = (h: number): string => new Date(now.getTime() - h * H).toISOString();
const ev = (item: string, qty: number, source: string, hoursAgo: number, unit = "lb") => ({ item, qty, unit, source, confidence: 1, at: ago(hoursAgo) });

test("last night's leftovers are ~0.9, gone after 5 days", () => {
  expect(decayedConfidence(1, 22 * H, true)).toBeGreaterThan(0.88);
  expect(decayedConfidence(1, 22 * H, true)).toBeLessThan(0.95);
  expect(decayedConfidence(1, 5 * 24 * H, true)).toBe(0);
  expect(decayedConfidence(1, 60 * 24 * H, false)).toBeGreaterThan(0.3); // staples floor, never dropped by age
});

test("stock is summed from signed events; used-up and expired items drop off", () => {
  const items = derivePantry(
    [ev("potatoes", 3, "shop", 72), ev("Potatoes", -1, "cook", 20), ev("salmon", 2, "leftover", 22, "fillet"), ev("soup", 1, "leftover", 24 * 6, "qt"), ev("milk", 1, "shop", 48, "qt"), ev("milk", -1, "cook", 2, "qt")],
    now,
  );
  expect(items.map((i) => i.item)).toEqual(["salmon", "potatoes"]);
  expect(items.find((i) => i.item === "potatoes")?.qty).toBe(2);
  expect(items[0]?.leftover).toBe(true);
});
