# Sample wedding portraits

The built-in image generation tool produced one sheet of fictional portraits.
The app reads the sheet locally from [people.webp](../web/public/people.webp).
The image was encoded as WebP at quality 86. The first tile is unused.
The sample uses a monogram for the couple and the remaining tiles for fictional guest profiles. Imported weddings use initials.

## Generation prompt

```text
Create a square photographic contact sheet asset of EXACTLY 16 square photographs arranged edge to edge in an exact FOUR columns by FOUR rows regular grid. NO gaps, NO borders, NO text, NO graphics. The sheet will be used as a CSS sprite sheet of profile photos for a fictional Indian wedding seating planner app. Each square is an independent editorial color portrait with very softly blurred backgrounds, fine natural detail, rich, warm, luminous, flattering sunset light, some bokeh and a candid smile. The people look real, varied and individual, elegant and contemporary, Indian. Zoomed-in head-and-shoulders portraits, faces centered in the middle of each tile for circular cropping, no hands. High contrast against the background. No image should spill into another.
Row 1 from left to right: FIRST TILE special, a closeup JOINT couple portrait of a gorgeous young Indian bride on the left in rich red bridal dupatta and gold maang tikka and her handsome groom in ivory sherwani with short black hair and well trimmed dark beard on the right, their faces close together cheek to cheek and both smiling, golden bokeh, both faces very close to center so they both fit into a single circle crop. SECOND a beautiful young Indian woman with flowing black hair and pink sari. THIRD older man 65 with silver hair, black glasses, ivory kurta. FOURTH Indian young man late 20s with thick wavy dark hair and beard in dark navy.
Row 2: 1 Older woman in her 60s with gray hair and red bindi, maroon sari. 2 Radiant young woman 30 with dark updo, emerald green sari, gold earrings. 3 Clean shaven young man 25 in white dress shirt, outdoors. 4 Mature man in his 50s in maroon kurta with mustache and glasses.
Row 3: 1 young Indian woman with loose wavy dark brown hair in yellow dress. 2 smiling Sikh man in 60s in navy turban and white beard. 3 Indian woman in her 50s in a purple sari. 4 man late 20s in black suit, short stubble and lively smile.
Row 4: 1 woman in her 40s in turquoise kurta. 2 happy Indian man 45 wearing glasses in light blue shirt. 3 young Indian woman with wavy hair with hoop earrings and coral kurta. 4 young Indian man early 30s in beige linen suit.
Precisely 4x4 grid. Straight cuts and no typography, no outlines.
```
