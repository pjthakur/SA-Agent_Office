# scalableAnnotations — visual asset provenance

Checked: **2026-12-16**.

## Original application assets

The interactive floor plan uses original procedural PixiJS geometry. Rooms, floor tiles, desks, furniture, plants, employee characters, lighting and status indicators are drawn by application code. scalableAnnotations branding, logo geometry, favicon and interface styling are created for this project. No office sprite sheet, character pack, music, photograph, paid font or premium icon pack is imported by this research.

This statement describes the chosen implementation approach. When external assets are added, update this inventory with their exact files, author, source, license and attribution requirements before distributing them. Original procedural geometry does not establish rights to unrelated names, trademarks or third-party likenesses.

The sign-in screen and overview use `public/brand/pavilion-day.webp` and `public/brand/pavilion-dusk.webp`. These are original AI-generated architectural views of a fictional lakeside headquarters. Both are 2060 × 763 pixels, encoded with Sharp at WebP quality 86. Keep the original PNGs in the ignored `generated_images/` directory. The images contain no workforce information.

The three PNGs in `docs/design/previews/` are AI-generated, simulated design studies for scalableAnnotations. They stay out of the application bundle. The page background and decorative lighting are implemented locally in `src/app/glass.css`. Only the interactive PixiJS view reports actual occupancy.

The official mark and wordmark for each theme are the supplied SVGs in `public/brand/`. The favicon lives in `src/app/icon.svg`.

## Software used for visuals

| Component | Source | Verified license / handling |
| --- | --- | --- |
| Recharts 3.10.1 | https://github.com/recharts/recharts | MIT. The overview loads this dependency on demand for the department and floor distribution chart. Preserve the distributed notices. |
| PixiJS renderer | https://github.com/pixijs/pixijs/blob/dev/LICENSE | MIT license inspected. Keep package copyright/license notices. The renderer license does not cover third-party art loaded into it. |
| shadcn/ui components in `src/components/ui/` | https://github.com/shadcn-ui/ui | MIT. Source copied into the project and adapted to the shared theme. |
| Radix primitives (`radix-ui` 1.8.4) | https://github.com/radix-ui/primitives | MIT package. Replaces the single `@radix-ui/react-dialog` package. |
| Resizable panels (`react-resizable-panels` 4.27.4) | https://github.com/bvaughn/react-resizable-panels | MIT package. |
| Command list (`cmdk` 1.1.1), toasts (`sonner` 2.0.8) | https://github.com/pacocoursey/cmdk , https://github.com/emilkowalski/sonner | MIT packages. |
| Enter and exit transitions (`tw-animate-css` 1.5.0) | https://github.com/Wombosvideo/tw-animate-css | MIT package, build time only. |
| Untitled UI, Aceternity UI | https://www.untitledui.com/react , https://ui.aceternity.com | Visual references only. No code, kit or asset was copied or purchased. |
| React Flow (evaluated, not installed) | https://github.com/xyflow/xyflow/blob/main/LICENSE | MIT license inspected. A future installation must retain package notices and default on-canvas attribution. The current graph editor is original application code. |

Installed package versions and their bundled licenses are authoritative for the dependency tree. This document is not a replacement for dependency license files or a complete transitive-dependency audit.

## Evaluated visual references — no assets imported

| Source | Code-license evidence | Artwork state and decision |
| --- | --- | --- |
| https://github.com/paulrobello/claude-office | MIT identified in inspected repository/license file. | All artwork provenance not comprehensively reviewed. Reference architecture only; no code, sprites, audio or hooks copied. |
| https://github.com/pixel-agents-hq/pixel-agents | MIT source license inspected at https://github.com/pixel-agents-hq/pixel-agents/blob/main/LICENSE | README credits JIK-A-4 Metro City art separately. Exact art-license scope not independently established. No assets copied. |
| https://github.com/whoamnesia/agent-office | Repository identifies MIT; full asset terms not independently audited. | No assets copied. Visual inspiration only. |
| https://github.com/ZHAOYAN-lab/star-office-ui | README identifies MIT code. | **Artwork explicitly noncommercial.** Not suitable for company reuse without replacement/permission. No assets copied, including third-party guest animations. |
| https://github.com/gonzalonicolasr/pixel-office | Repository identifies MIT; separate artwork terms not independently audited. | No painted scene, generated looks, sprites or other assets copied. |
| https://github.com/W17ant/Claude-Office | Repository identifies MIT and includes https://github.com/W17ant/Claude-Office/blob/main/NOTICE.md | Notice file exists; full artwork/character clearance remains unverified. No assets copied. |

## Fonts, icons and sound

Inter Variable by The Inter Project Authors (https://github.com/rsms/inter) ships via `@fontsource-variable/inter` 5.2.8. The layout loads the unmodified Latin normal WOFF2 locally with `next/font/local`. Retain the copyright and SIL Open Font License 1.1 in `public/brand/Inter-OFL.txt` alongside the distribution. Lucide icons come from the installed package. Retain its bundled license. No audio track or ambient music is imported. Do not infer that an asset is commercially reusable merely because it is visible in an open-source screenshot.

## Optional optimization tools

No AutoMode, Frugal, Claude Code Router, 9router or RTK hooks/assets are imported. RTK's OSS command-filter edition is an optional local optimization pending review and benchmark; its current Apache-2.0 core must be distinguished from the BUSL engine/proxy editions. Sources: https://github.com/rtk-ai/rtk and https://github.com/rtk-ai/rtk#editions-and-licence .
