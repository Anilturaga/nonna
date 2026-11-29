// Fixtures for a fresh database: a default kitchen (onboarding replaces it), the recipe book and the fridge.
// The cook is created by onboarding; the kitchen table starts empty.
export { kitchen } from "./kitchen";
export { recipes } from "./recipes";
export { pantrySeed } from "./pantry";

/** none: favourites are the cook's own, starred from the book */
export const favoriteIds: readonly string[] = [];
