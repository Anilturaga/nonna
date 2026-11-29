// Pictures Nonna drew herself (`scene.addPart`): ingredients drawn around 0,0 in a ~40-unit box, plated dishes in
// the same 300x300 box as ours (centred on 150,150). They join the built-in kit: an ingredient or dish with a
// matching name uses her drawing. Shared by the web (to draw them) and the server (to list them alongside ours).
export interface CustomPart { id: string; role: "item" | "vessel" | "utensil" | "plated"; label: string; svg: string }

let parts = new Map<string, CustomPart>();
export function setCustom(list: CustomPart[]): void {
  parts = new Map(list.map((p) => [p.id, p]));
}
const norm = (s: string): string => s.toLowerCase().replace(/[_\s-]+/g, " ").trim();

/** her drawing for this ingredient or dish name: exact id or label first, then a name that contains hers */
export function customFor(name: string, role: CustomPart["role"]): CustomPart | undefined {
  const k = norm(name);
  const mine = [...parts.values()].filter((p) => p.role === role);
  return mine.find((p) => norm(p.id) === k || norm(p.label) === k)
    ?? mine.filter((p) => new RegExp(`\\b${norm(p.id).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(k)).sort((a, b) => b.id.length - a.id.length)[0];
}
