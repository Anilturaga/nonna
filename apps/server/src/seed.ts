// Seed a fresh database: a default set of appliances (onboarding asks the cook to confirm them) and a recipe book
// to start from. The fridge and the table start empty: the cook fills them, with Nonna's help.
import { favoriteIds, kitchen, recipes } from "@nonna/shared/seed";
import { putDoc } from "./ops";
import { KITCHEN_ID, SETTINGS_ID, SYSTEM, docs } from "./repo";

function ensure(kind: Parameters<typeof putDoc>[0], id: string, body: unknown): boolean {
  if (docs.get(kind, id, { includeDeleted: true })) return false;
  putDoc(kind, id, body, SYSTEM, "seed");
  return true;
}

export function seed(): { seeded: boolean } {
  const a = ensure("settings", SETTINGS_ID, { onboarded: false });
  const b = ensure("kitchen", KITCHEN_ID, kitchen);
  const fav = new Set<string>(favoriteIds);
  let c = false;
  for (const r of recipes) c = ensure("recipe", r.id, fav.has(r.id) ? { ...r, favorite: true } : r) || c;
  return { seeded: a || b || c };
}
