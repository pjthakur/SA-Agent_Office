# scalableAnnotations — design system

Implementation checkpoint: **2026-12-16**. The whole application uses one component set and seven palettes. The exact company name is **scalableAnnotations**. Kuchu Puchu remains the permanent COO, separate from the product brand.

## One system

| Source | How it is used |
| --- | --- |
| Tailwind CSS 4 | All layout, spacing, type, color, states and breakpoints. `src/app/globals.css` holds only the setup, the theme tokens, a few variants and base styles. There are no CSS Modules or CSS-in-JS. |
| shadcn/ui on Radix | Shared controls in `src/components/ui/`: buttons, dialogs, sheets, tabs, popovers, tooltips, the sidebar, command search, tables, resizable panels and toasts. Edit these files rather than adding a second version of a control. |
| Untitled UI | Visual reference only, for navigation, tables, form rows, status badges and page headers. No code or kit was copied or bought. |
| Aceternity UI | Visual reference only, for the moving border around a working desk (`office/active-desk.tsx`). It stops under reduced motion. Nothing in a table, a dense list or an emergency control animates for decoration. |

`src/components/common/` builds the application's own patterns on those controls: page header, panel, form dialog, confirmation, record list, facts list, segmented filter and status badge. Use them before writing a new one.

## Visual direction

Use **Appearance** on sign-in, in the top bar or above Settings in the phone drawer. Palette and transparency settings persist per browser as `sa-palette` and `sa-glass`. Light or dark mode stays independent. With storage disabled, changes last for the session.

**Sapphire** is the default for fresh sessions and invalid preferences. Saved palette choices stay intact. Its three navy shades give the page (`#001233`), sidebar (`#001845`) and selection (`#002855`) different depths. Smart blue and sapphire carry the primary actions. Warm apricot (`#FFB86B`) echoes the pavilion lighting. Active navigation and the calendar use a deeper copper (`#92450C`) on light backgrounds for contrast. Keep status labels and keyboard focus independent of the decorative accent.

**Aurora** pairs deep space blue (`#212F45`) with stormy teal (`#006466`) for primary buttons in light mode. In dark mode the buttons turn bright aqua. Subtle indigo and violet tints carry through the glass and the accents on all four office floors. The pavilion stays in full color.

**Graphite** uses bright snow (`#F8F9FA`), platinum (`#E9ECEF`), pale slate (`#CED4DA` and `#ADB5BD`), gunmetal (`#343A40`) and carbon (`#212529`). Persimmon (`#FF6B35`) highlights primary actions, with near-black labels. Use the darker orange ink for small text on light surfaces and the control accent for progress indicators and checkbox borders. Status messages keep their existing colors.

**Monochrome** shares the Graphite surfaces. Primary buttons use carbon in light mode and bright snow in dark mode. The selected row, focus ring and office accents use cool grays. Only the pavilion photograph receives a grayscale filter. The official logo, status indicators and floor materials retain their colors.

`src/components/shell/palettes.ts` is the shared registry for the initial server palette, picker swatches, preference validation and test coverage. Register new palettes there and set their mode overrides in `globals.css`. Define all six office paints in the shared or individual base palette rules so the cached scene can recolor when the palette changes.

The three images below are earlier, simulated design studies. They show the original banner and remain useful as references for the alternative color schemes. The interactive office uses its own PixiJS scene and actual workforce records. The names below are local to this app. Swatches inspired the decorative colors. Primary buttons, links and focus rings use separate accessible shades.

| Design study | Starting palette on Coolors | Treatment |
| --- | --- | --- |
| [Sea Glass](previews/sea-glass.png) | [264653, 2A9D8F, E9C46A, F4A261, E76F51](https://coolors.co/palette/264653-2a9d8f-e9c46a-f4a261-e76f51) | Teal, mint and peach |
| [Arctic Tide](previews/arctic-tide.png) | [8ECAE6, 219EBC, 023047, FFB703, FB8500](https://coolors.co/palette/8ecae6-219ebc-023047-ffb703-fb8500) | Blue glass with amber light |
| [Sage Mist](previews/sage-mist.png) | [CCD5AE, E9EDC9, FEFAE0, FAEDCD, D4A373](https://coolors.co/palette/ccd5ae-e9edc9-fefae0-faedcd-d4a373) | Sage, cream and honey |

The shared atmosphere paints a fixed layer of soft light behind each screen. Use `glass-panel` for larger groups, `glass-chrome` for sticky surfaces and opaque `bg-popover` for menus and dialogs. Lists share one surface so each row avoids a separate filter. Keep task state in text. Use explicit labels and icons for critical actions. System reduced-transparency and forced-color preferences disable the effect.

The wordmark and mark are the official files from the logo package (`public/brand` and `src/app/icon.svg`). Do not redraw the Serpentine A.

### Patterns to avoid

These make an interface look generated. Do not bring them back: arrows on buttons, dots between words, small uppercase labels above headings, sparkle icons, a card around everything, colored left borders, glows around text, pills above a heading, rows of three icon cards, pulsing status dots, sections that fade in on scroll, and clipped two-word sentences. Separate facts with commas or a list. `plainTitle` turns stored titles such as “Production · 5 employees · 2/5” into “Production, 5 employees (2 of 5)” for display; the stored record does not change.

## Theme tokens

The table lists Sapphire. Dark is the default and `data-theme="light"` selects the light theme. Screens use the Tailwind names (`bg-card`, `text-muted-foreground`), never a raw color.

| Token | Dark | Light | Purpose |
| --- | --- | --- | --- |
| `--background` | `#001233` | `#eef3fb` | Page |
| `--sidebar` | `#001845` | `#f9fbff` | Navigation |
| `--card` | `#10244a` | `#ffffff` | Panels and tables |
| `--popover` | `#14294a` | `#ffffff` | Dialogs, menus, search |
| `--muted` / `--accent` | `#1a2e50` / `#203a61` | `#edf2fa` / `#e1eafb` | Section headers / hover |
| `--foreground` / `--muted-foreground` | `#f5f8ff` / `#bcc9e0` | `#001233` / `#4b5365` | Main and supporting text |
| `--primary` | `#87c2fd` | `#0353a4` | Primary button |
| `--selected` / `--link` / `--ring` | `#002855` / `#aad2ff` / `#79bbfc` | `#dcecff` / `#034384` / `#0466c8` | Selection, links, focus |
| `--border` / `--input` | `#33415c` / `#979dac` | `#d0d7e5` / `#7d8597` | Separators / form boundaries |
| `--success`, `--warning`, `--destructive`, `--info` | see file | see file | Status text, each with a `-muted` surface |

Show the daylight or dusk pavilion in the overview and on sign-in. Below a 40rem container width the overview stacks the image above the greeting. Disabling glass removes the picture and releases that space. Sign-in and overview headings and actions must stay legible when graphics or transparency are disabled. The office keeps its own daylight and evening lighting.

## Measured contrast

`tests/theme-contrast.test.ts` reads all 14 palette and mode combinations from `globals.css`. It checks token pairs. Test the composited result in a browser when changing surface opacity. It requires 4.5:1 for text on every common surface, navigation text, primary buttons, status labels and the wordmark gradient, and 3:1 for form boundaries and the focus ring. Disabled controls and decorative separators are excluded.

## Typography and spacing

| Element | Treatment |
| --- | --- |
| Main text | Locally served Inter Variable, 14px, tabular figures in counts |
| Page heading | 24px on phones, 28px from 640px, variable weight 660 |
| Panel heading | 15px, semibold |
| Supporting text | 12px, never smaller |
| Corners | 9px standard controls and fields, 16px panels |
| Control height | 32px with a mouse, at least 44px for touch or below 768px |

## Layout and scrolling

- Size from the viewport or the container, never from a monitor. The console measures its own width and picks one of four layouts.
- At rest the 56px glass bar has an 8px top margin. That margin scrolls away so the sticky surface meets the viewport edge. Keep the area above it transparent and free of painted overlays. The sidebar logo row aligns with it. Keep the task button and its menu arrow as separate keyboard targets. On narrow screens, shorten the label before reducing the 44px touch targets.
- Use the same 64rem breakpoint for the navigation drawer and the desktop sidebar. Dismissing the drawer restores focus to its trigger. Following a link moves focus to the main content. Resizing to desktop clears the drawer state.
- On screens from 2560px wide, ordinary pages may grow to 3600px. Add columns there; do not stretch one column of text.
- `fit:` applies from 1024px wide and 640px tall. On those screens the page is as tall as the window and each list scrolls in its own region with its header and filters in view. Below that, the page scrolls normally and long lists get a maximum height.
- `ScrollRegion` is the scrolling list. It has a name, takes keyboard focus and lets the page continue to scroll at its end.
- Long lists show a first page and a **Show more** button.
- Nothing may make the page scroll sideways at 320px or wider.

## Work covers and readings

`WorkCover` draws a fixed pattern from a run's ID with the chart colors. Use it wherever a run is named, with its number. It is decoration: the name and number carry the meaning. A check on the cover means the founder marked the work as done.

The gauges in `src/components/work/gauges.tsx` read recorded data only. Striped fills mean an estimate or nothing recorded. Keep the same color for the same measure: new input, cache writes, cache reads and output use chart colors 1, 4, 3 and 5. Status colors are for results such as passed and sent back.

## States and truthful feedback

Task and employee states are shown with text as well as color. A ready employee is a validated configuration, not proof of demonstrated expertise or an active Claude connection. A working status comes from the persisted execution state, not a timer or ambient animation.

Every simulated task, review and artifact must remain identifiable as simulated. A saved workflow is not a completed run. A connected CLI is not proof that usage credits are disabled. A founder approval must refer to the exact recorded artifact versions.

Use disabled actions with a concrete next step when a required connection or permission is missing. Show the actual error returned by the backend. Empty states describe what will appear after an observed action and must never fabricate sample productivity metrics.

Deliverables load from compact artifact metadata into an on-demand plain-text preview. Display the selected version, its hash and recognized relative storage location together. Loading, failed fetch and retry states must remain visible. A changed record offers **Open latest version** rather than silently replacing the selected preview. Preview and download URLs bind the displayed ID/version/hash, and the server verifies the stored bytes. Do not present retained historical files as an implemented version-history browser.

Command search groups actions, tasks, projects, people, files and pages. The bell, search and saved shortcuts share the Founder approvals destination. Quick create uses a Radix menu to open the same forms. Workspace shortcuts leave open form dialogs alone. Cancelling a form returns focus to its opener when available. The Quick access editor uses the shared cmdk list and resolves saved keys against current records. Results include their recorded status and simulation label where relevant, with a clear active keyboard selection and visible empty states. Arrow keys and Enter use the same result selection as pointer interaction. Exact task/project routes preserve which record was opened.

## Office rendering

`src/components/office/office-scene.ts` draws the scene using PixiJS geometry, with floor-specific signage and architectural accents. `office-floors.ts` derives occupied Company, Engineering, Research/data and Executive views from existing employee/department records. Switching views preserves identities and stored desk coordinates. A floor selector replaces the floor tabs below 1024px.

Current controls include floor switching, pan, zoom, fit, fullscreen, daylight/evening, colleague focus and workstation relocation. `office-activity.ts` shares the liveness boundary used by the canvas, Team desk and executive counts. Active genuine work requires the relevant permissions, enabled/attested runtime, online worker and current lease. Production/revision, review and audit stages have bounded hand/body/document/screen motion. Stale or restricted records do not keep animating as active work. Full sprite locomotion, pathfinding and furniture editing remain future work.

Anchor hidden accessibility descriptions to their roster rows so they stay inside the scrolling list. Team desk searches the whole current workforce beside the floor on wide layouts and below it on narrow layouts. Cross-floor selection changes the floor before focusing the colleague; **Show on floor** also reveals the floor, while **Open profile** navigates separately. Selected details show the reporting relationship and recorded assignment state, with separate genuine/simulated labels, blockers and an expandable brief. A floor change is view navigation and must not imply a department transfer, new work or a Dot connection.

The optional **Preview activity** dialog uses isolated fictional fixtures and always displays **Simulated preview**, including the shared canvas. The finite sequence has pause/replay controls and manual steps for reduced motion. It changes no company records and makes no AI requests. Regular simulated assignments remain labeled as tests; they do not gain genuine-work animation merely by having a working status.

The dashboard groups team members by department or office floor. The interactive legend links to the same department and floor filters as the main navigation. The Recharts ring loads separately. Text links and counts work without the chart. Department totals exclude archived employees and executives. Occupied desks include the founder and COO.

The overview also combines Team presence, source-backed metrics, recent assignments and recorded activity. Its compact office can follow activity or show a chosen derived floor. Empty or disconnected states remain explicit rather than using fictional productivity to fill the screen.

## Accessibility and responsive behavior

The management interface uses native controls, labeled forms, visible keyboard focus, text statuses and a keyboard-accessible Team desk alternative to selecting canvas characters. The office exposes a descriptive canvas label and separate profile/floor actions. Search uses a labeled combobox with grouped results and active-selection feedback. The graph has labeled ports, focus navigation and explicit connection removal; its palette and inspector reflow around one pan/zoom canvas without nested scrolling surfaces. Fit preserves readable detail and Overview explicitly offers the whole graph at a smaller scale.

Current browser inspection, responsive checks and automated-runner results belong in [PROJECT_STATUS.md](../../PROJECT_STATUS.md). Earlier responsive observations do not establish acceptance of later preview, search or Team desk changes. The palette measurements above are a token contrast check, not a whole-application accessibility audit or a rendered acceptance result.

## Next design checks

1. Test the shortcut editor with long titles and six pins, cancel every Quick create form by keyboard and confirm that focus returns to the menu button. Inspect floor switching, cross-floor Team desk selection, command search, artifact loading/error/latest-version states and long previews at desktop, narrow laptop and phone widths.
2. Verify focus order, search keyboard selection, modal focus behavior, floor/profile actions and text contrast in both themes.
3. Recheck primary-button hover, selected navigation, form errors, approval banners and version-bound downloads after changes.
4. Verify disconnected/expired/revoked work stops presenting as live activity, and keep the fictional activity preview visibly separate from company work.
