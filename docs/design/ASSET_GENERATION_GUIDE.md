# scalableAnnotations — asset generation guide

Checkpoint: **2026-12-16**. The office uses original procedural art. The pavilion on sign-in and overview is decorative. Never use that artwork as evidence of rendered office activity.

## Current asset approach

| Asset | Current source | Editing location |
| --- | --- | --- |
| Brand mark and wordmark | Official light and dark SVGs | `public/brand/` and `src/components/brand-mark.tsx` |
| Pavilion | Generated architectural artwork | Keep the same framing for day and dusk. Encode the original 2060 × 763 images as WebP and keep the text and buttons in HTML. Check the wide crop and the stacked phone layout. |
| Appearance studies | Simulated concepts | Keep concept PNGs in `docs/design/previews/`. Keep sign-in, overview and activity text in page markup. Use `src/app/glass.css` to style shared lighting. |
| Favicon | Original SVG | `src/app/icon.svg` |
| Office architecture and furniture | Original PixiJS `Graphics`, containers and text | `src/components/office/office-scene.ts` |
| Office employees | Procedural characters using recorded appearance fields | `src/components/office/office-scene.ts` and employee appearance data |
| Profile portraits | Original SVG geometry and appearance colors | Employee/profile avatar components |
| Interface icons | Installed Lucide package | Imports in interface components |
| Fonts | Local Inter Variable and system fallbacks | `src/app/layout.tsx` and `src/app/globals.css` |
| Sound | None | No audio pack or music dependency |

Keep procedural geometry as source code so scenes remain sharp, customizable and reproducible. Do not replace live status indicators with baked-in image text or scenes that imply work has occurred.

## Creating a new procedural office object

1. Define the object in office world coordinates and project it through the existing isometric helper.
2. Draw its floor footprint, visible faces and restrained shadows using the current timber/sage palette.
3. Add it to the correct scene layer. Verify depth ordering where it overlaps characters or desks.
4. Keep decorative objects noninteractive unless they have an actual supported action.
5. Check rendering at minimum and maximum zoom, daylight and evening, and reduced-motion settings.
6. Record any external source or copied geometry in [ASSET_LICENSES.md](ASSET_LICENSES.md); original project geometry requires no outside asset pack.

The current office editor relocates employee workstations only. A future furniture library needs persistent object records, collision rules, selection tools, undo/redo and layout validation before it becomes a supported editor capability.

## Character expansion

Employee identities remain independent of visual assets. Appearance edits should preserve the employee ID, memory, configuration history and completed work. Use the stored skin, hair, shirt and accessory fields to produce variations without model calls.

Full sprite sheets are a future milestone. If added, define an explicit action set, directions, frame size, origin, collision footprint and animation timings before drawing. Keep idle, walking, reading, writing, blocked and completed states mapped to real events. A status badge pulsing while a task works is not a complete animation system.

## Optional future decorative imagery

If the founder requests decorative imagery, use an available image-generation capability or original commissioned work without introducing mandatory paid services. Treat the result as an illustration, not precise workflow data or verification evidence. Maintain original output files and record their intended use and provenance. Do not include credentials, private company records or client data in an asset prompt.

Suggested direction: a calm contemporary technology workplace, warm wood and sage materials, realistic professional characters, clear desk silhouettes, soft natural light, restrained detail, no stock sci-fi motifs and no imitation of identifiable third-party characters. Keep logos and critical application text as application-rendered vectors/text rather than trusting generated text.

## Licensing and delivery

See [ASSET_LICENSES.md](ASSET_LICENSES.md) for the evaluated repositories. Star Office's artwork is explicitly noncommercial and must not be copied into this company application. Other repositories' code licenses do not automatically clear their external sprite packs, fonts, audio or branded characters.

For each imported asset, record the filename, original author, exact source, license/version, commercial-use permission, modification permission and required notice. Review code and art separately. Keep paid fonts, premium components and temporary-trial assets out of the required build.

Browser screenshots must come from a running, inspected application. Direct Chrome inspection and automated runner status are recorded separately in [PROJECT_STATUS.md](../../PROJECT_STATUS.md); illustrations and fixture outputs are not browser-verification evidence.
