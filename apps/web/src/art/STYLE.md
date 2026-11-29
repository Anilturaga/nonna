# Nonna art rules (overhead kit)

Approved look: `mockups/v4/top.html`. Every dish, scene and icon follows these rules, including parts the agent adds at runtime (`scene.addPart`).

1. **Camera:** looking straight down. Plates, bowls, pans and pies are true circles. Never draw 3/4 views or ellipses that suggest perspective.
2. **Light:** one light, from the top-left.
   - Highlights sit up and to the left; shadows fall down and to the right.
   - Contact shadows are blurred and offset (+7, +10).
3. **No outlines.** Shapes are separated by tone, using the `emboss()` helper: a shadow copy below-right, a highlight copy above-left, then the fill.
4. **Detail comes from many small parts, not filters.**
   - Turkey skin is about 380 tiny cells, and beans each carry their own blisters.
   - Scatter garnish (pepper, herbs, salt) sparsely.
   - Never use displacement filters or texture noise to fake quality.
5. **Calm colour:** use the ingredient's real colours, slightly warm.
   - Vessels are muted glazes such as pale blue, cream, cast iron or steel.
   - Allow one saturated accent per dish (a lemon, berries).
6. **Natural over cute:**
   - Shapes vary a little, but rims and vessels stay geometric.
   - No faces and no cartoon glints.
   - Before anything ships, check it zoomed in.
7. **State is truth:** scene colour follows the step's progress (`browning`, the progress prop), bubbling follows heat, and steam follows temperature.
8. **Motion is slow and eased:** whisk and stir are small loops; steam rises and fades. Respect reduced-motion settings.

Code: `kit/core.ts` (geometry, light, vessels, garnish), `kit/dishes.ts` (plated dishes by id or keyword), `kit/scene.ts` (SceneSpec → overhead scene), `kit/items.ts` (ingredient icons and aliases).
