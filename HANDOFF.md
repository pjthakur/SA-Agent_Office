# scalableAnnotations — handoff

Checkpoint: **2026-12-16**.

The project contains an initial local operational application: Next.js management UI, original PixiJS office, seeded executive/employee records, deterministic role provisioning, SQLite persistence, a separate worker, workflow orchestration, text artifacts, reviews and founder gates. It is a working implementation foundation, not completion of the full original product specification.

The founder chose to review the build before logging in to Claude and checking included usage. **Genuine Claude execution remains disabled; no genuine assignment or direct Kuchu Puchu integration is claimed.**

## Start and verify

Run these commands from the project directory in a normal local terminal:

```sh
# Only if dependencies are absent or a clean installation is needed:
npm ci --ignore-scripts

# Alternative when intentionally resolving package metadata after network returns:
# npm install --ignore-scripts

npm run typecheck
npm test
npm run build
npm run dev
```

Open http://127.0.0.1:3000 and use the private founder access code displayed in the interactive startup terminal. Keep the code out of shared logs and messages. Use Ctrl+C or `npm run stop` for coordinated shutdown. `npm start` runs the already-built production application through the same local launcher.

Node.js 22.13+ and macOS/Linux are the current supported setup. Dependencies are pinned; a fresh installation needs registry access. Read [SETUP.md](docs/operations/SETUP.md) for environment variables and official Claude account setup. Do not insert separately billed model API keys.

New work keeps deliverable versions in the private data directory and task attempts in employee workspaces. The [folder map](FILE_STRUCTURE.md) documents new and legacy layouts, custom roots, exports, backups and test output.

## Interface update

The overview brings together the office, decisions, activity and direct links to the operations console and new projects. Quick access stores up to six browser-local pins. Quick create and keyboard search open the existing forms. The floor selector, task board, console, navigation, sign-in and light and dark themes were updated together. Aurora pairs teal and deep blue with violet accents. Its swatch shows ten shades in the same space as the other palettes. Graphite and Monochrome share neutral surfaces. Graphite uses persimmon actions. Monochrome uses carbon or snow buttons and a grayscale pavilion. Sapphire is the default for new browsers. It pairs blue and slate with a small apricot accent. Local day and dusk images of the same pavilion follow the selected mode. Appearance is available before sign-in and from the top bar or phone drawer. It stores palette, theme and glass preferences in the browser. The three PNG previews in the design documentation are simulated concepts and are excluded from production assets.

The full office, overview and console open directly on the interactive isometric map. Use Room directory for room search and Arrange desks to edit workstation positions. The [research notes](docs/architecture/RESEARCH.md) document the reference projects.

The top bar aligns with the floating sidebar at rest. The 8px margin scrolls away so the bar meets the top edge. The arrow next to Create task opens Quick create. Search and Quick access both include Founder approvals. The mobile drawer restores focus on dismissal and clears on desktop resize. The console reveals selected closed assignments. Task details explain exhausted retries and completed or cancelled workflow restrictions.

Use the team distribution legend to open a department or floor. Projects link to filtered task views. Deliverables group existing work by project. Workforce supports a compact view. The console can show a workflow and staffing before a run and filter stage history during a run.

Each run now has its own cover, number and optional name. **Mark as done** files a run in the work library and takes it off the working screens. **Download folder** exports its files, earlier versions and reviews as a ZIP file. The console adds a readings strip, a timeline by person and a token usage panel. The app frame stays mounted between pages, so moving around makes no repeat state request.

The worker must be restarted once before it records token use. Work finished before that shows a labeled estimate.

## What was verified at this checkpoint

| Check | Evidence status |
| --- | --- |
| TypeScript checking | Passed. |
| Unit/integration suite | 563 tests passed across 47 files. [PROJECT_STATUS.md](PROJECT_STATUS.md) lists the areas covered. |
| Production build | Passed. |
| Component interactions | In an isolated DOM with simulated records, six shortcut selections, persistence and focus restoration passed. All five creation forms and a search action opened and cancelled without writing records. Appearance passed keyboard, selection, remount, focus return and cross-tab storage checks in the isolated DOM. |
| Office browser checks | Checked all four restored floors, zoom, evening lighting, COO desk focus, the 320px mobile map and both compact cameras using simulated data. |
| Browser verification | All 87 scenarios in 17 files passed (2026-12-16). [PROJECT_STATUS.md](PROJECT_STATUS.md) lists the layout, accessibility and speed checks. |

## Earlier operational checks

| Check | Prior evidence |
| --- | --- |
| API verification | Direct-handler checks passed for authentication, request origin, management actions and cross-project milestone validation. |
| Runtime and storage smoke | A separate worker completed 10 explicitly simulated assignments and reached founder approval after 25 reviews. The production API verified five saved file versions. A heartbeat advanced while the company revision stayed constant. |
| Local web listener | The running workspace served the office on port 3000. Playwright used an isolated workspace and worker on port 3107. |
| Chrome UI inspection | The latest earlier baseline passed 75 scenarios before the current interface changes. |
| Genuine Claude assignment | Not run; official login and included-usage safeguards remain founder setup. |
| Existing Kuchu Puchu Dot connection | Not connected. Manual structured briefing handoff only. |

## First review after startup

1. Inspect Appearance before sign-in and in the workspace. Verify all seven palettes in both modes, the glass switch, system reduced transparency and forced colors. Edit Quick access, save and reload. Check Quick create and keyboard search on a phone-sized viewport and desktop. Review employee records, departments and settings.
2. Hire an employee from a template, inspect generated instructions, change responsibilities and confirm version history.
3. Open the seeded five-creator / three-reviewer / two-auditor workflow. Confirm independence and founder gate configuration, then run an explicitly labeled simulation.
4. Create a simulated assignment with **Require my approval**, then select it as a prerequisite for a second assignment. Review the saved version in Quality center and check when the second assignment starts. Open a project and inspect its milestones. Follow a completion count to the filtered task board, then open an assignment to see its milestone, review evidence and outputs. Check the simulation labels.
5. Open Virtual office and use the floor selector to move between Company studio, Engineering studio, Research & data lab and Executive & boardroom. Search Team desk for someone on another floor and focus their desk. Select a colleague who needs attention to see the blocker and dated assignment history. The overview can follow live work or open a floor directly. Use Preview activity to see a fictional assignment progress through production and independent review. Check lighting and workstation relocation in Arrange desks.
6. Only after build review, complete the official Claude login and account billing checks described in [SETUP.md](docs/operations/SETUP.md). Start one small genuine text assignment and verify its actual artifact and independent review before expanding use.

## Concrete next milestones

| Priority | Milestone | Acceptance evidence needed |
| --- | --- | --- |
| 1 | Founder design review | Inspect the refreshed overview, workforce pages and interactive office in everyday use. |
| 2 | Subscription-only genuine text pilot | Official Claude subscription login, founder confirmation that credits/auto-reload are disabled, one observed request, real saved artifact, review record and quota/failure behavior. |
| 3 | Dependency completion | Reassess React Flow when network access returns; migrate the graph surface if useful without changing authoritative workflow records. Pin reviewed versions and repeat affected checks. |
| 4 | Reviewed tool-enabled employee sandbox | Explicit isolated filesystem/tools, permission enforcement, restricted commands/network, revocation/stop behavior and meaningful security tests before autonomous engineering. |
| 5 | Full provisioning and team intelligence | Approved AI custom-role proposals, progressive readiness UI and natural-language team proposal/approval flows; preserve the implemented temporary-role manager, snapshots and independence. |
| 6 | Workflow expansion | Persisted schedules/conditional nodes with bounded retries, durable triggers, clear branch semantics and tests for duplication/recovery. |
| 7 | Rich office editing and animation | Furniture records/editor, collision/pathfinding, sprite actions, layout import/export and measured performance tied to real runtime events. |
| 8 | Scoped COO integration | A verified supported integration path for the actual existing Dot, scoped credentials/authority and audited founder approval boundaries. |

## Documentation map

[FILE_STRUCTURE.md](FILE_STRUCTURE.md) is the authoritative source, guide and private-output location map.

- [README.md](README.md), [SETUP.md](docs/operations/SETUP.md), [USER_GUIDE.md](docs/operations/USER_GUIDE.md): opening and operating the current application.
- [PROJECT_STATUS.md](PROJECT_STATUS.md): final implementation and verification evidence; consult it before making acceptance claims.
- [ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md), [DECISIONS.md](docs/architecture/DECISIONS.md), [RESEARCH.md](docs/architecture/RESEARCH.md): architecture, choices and evaluated alternatives.
- [SECURITY.md](docs/operations/SECURITY.md), [COST_AND_USAGE.md](docs/operations/COST_AND_USAGE.md), [KUCHU_PUCHU_INTEGRATION.md](docs/operations/KUCHU_PUCHU_INTEGRATION.md): execution/account/authority boundaries.
- [DESIGN_SYSTEM.md](docs/design/DESIGN_SYSTEM.md), [ASSET_LICENSES.md](docs/design/ASSET_LICENSES.md), [ASSET_GENERATION_GUIDE.md](docs/design/ASSET_GENERATION_GUIDE.md): visual system and asset provenance.
- [BACKUP_AND_RECOVERY.md](docs/operations/BACKUP_AND_RECOVERY.md): private local backup and restoration.

Operational data, workspaces, backups and access codes are private and should remain outside source sharing. Preserve the source and lockfile separately from the operational backup.
