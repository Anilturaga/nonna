import type { PantryEvent } from "../domain";

const HOUR = 3_600_000;

/** last night at 8pm local-ish: `now` minus enough hours to land on the previous evening */
function lastNight(now: Date): Date {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  d.setHours(20, 15, 0, 0);
  return d;
}

/** Pantry events relative to `now`: last night's leftovers plus staples bought this week. */
export function pantrySeed(now: Date): PantryEvent[] {
  const ln = lastNight(now).toISOString();
  const daysAgo = (n: number): string => new Date(now.getTime() - n * 24 * HOUR).toISOString();
  const shop = (item: string, qty: number, unit: string, at: string, note?: string): PantryEvent => ({
    item,
    qty,
    unit,
    source: "shop",
    confidence: 1,
    at,
    ...(note ? { note } : {}),
  });
  return [
    // last night's leftovers
    { item: "boiled potatoes", qty: 2, unit: "lb", source: "leftover", confidence: 1, at: ln, note: "from last night, in the fridge" },
    { item: "miso salmon", qty: 2, unit: "fillet", source: "leftover", confidence: 1, at: ln, note: "last night's dinner" },
    // the big shop, three days ago
    shop("turkey", 12, "lb", daysAgo(3), "thawing in the fridge"),
    shop("potatoes", 3, "lb", daysAgo(3), "Yukon gold"),
    shop("green beans", 1.5, "lb", daysAgo(3)),
    shop("cranberries", 12, "oz", daysAgo(3)),
    shop("carrots", 6, "whole", daysAgo(3)),
    shop("pie crust", 1, "whole", daysAgo(3)),
    shop("pumpkin puree", 15, "oz", daysAgo(3)),
    shop("evaporated milk", 12, "oz", daysAgo(3)),
    shop("butter", 4, "stick", daysAgo(3)),
    shop("cream", 1, "cup", daysAgo(3)),
    shop("milk", 0.5, "gallon", daysAgo(3)),
    shop("eggs", 12, "whole", daysAgo(3)),
    shop("lemons", 2, "whole", daysAgo(3)),
    shop("sage", 1, "bunch", daysAgo(3)),
    shop("thyme", 1, "bunch", daysAgo(3)),
    // staples, a couple of weeks old
    shop("flour", 5, "lb", daysAgo(14)),
    shop("sugar", 4, "lb", daysAgo(14)),
    shop("turkey stock", 4, "cup", daysAgo(10)),
    shop("olive oil", 1, "bottle", daysAgo(20)),
    shop("garlic", 1, "head", daysAgo(6)),
    shop("onions", 3, "whole", daysAgo(6)),
    // the eggs got used: shows a signed delta
    { item: "eggs", qty: -3, unit: "whole", source: "cook", confidence: 1, at: daysAgo(1), note: "breakfast" },
  ];
}
