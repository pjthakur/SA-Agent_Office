# Project files and generated work

This is the authoritative location map for scalableAnnotations. Paths in the tables are relative to this project root. Application source, private operational data and disposable test/build output have separate locations. Changing a folder name in the interface does not relocate these files.

## Application source

| Location | Responsibility |
| --- | --- |
| `src/app/` | Next.js App Router pages, local management API, shared styles and favicon. `globals.css` defines theme colors. `glass.css` applies ambient light and translucent surfaces. |
| `src/components/` | Management screens, grouped by feature. `headquarters.tsx` maps an address to its screen. |
| `src/components/ui/` | shadcn/ui controls on Radix, adapted to the shared theme. The only copies of buttons, dialogs, tabs, tables and panels. |
| `src/components/common/` | The application's own patterns: page header, panel, scrolling list, form dialog, confirmation and status badges. |
| `src/components/shell/` | Sidebar, top bar, navigation and Quick create. `appearance.tsx` owns display preferences. `palettes.ts` lists swatches and the initial palette shared with the root layout. Add form shortcuts in `quick-create-actions.ts`. The menu opens the same validated forms used elsewhere. |
| `src/components/console/` | Four console layouts, focus mode, the readings strip and eight panels. `work-library.tsx` is the run picker. `console-start.tsx` previews saved workflows before a run. `stage-inspector.tsx` narrows the visible stage history without updating a workflow. |
| `src/components/archive/`, `src/lib/run-archive.ts` | Work library, at `/archive`. Groups existing project, run, task, review and file records; it stores nothing and moves nothing. |
| `src/components/work/`, `src/lib/finished-work.ts`, `src/lib/work-folder.ts` | Run covers, gauges, the token view and the Mark as done dialog. The library files decide what counts as current work and build the ZIP folder on request from `/api/work/<id>/folder.zip`. |
| `src/lib/usage.ts`, `src/lib/run-timeline.ts` | Token counts read from Claude results, and the working time of each person in a run. |
| `src/components/operations/emergency-stop.tsx`, `src/lib/stop-state.ts` | Emergency stop button and notice, and what the records confirm about a stop. |
| `src/components/dashboard/` | `company-overview.tsx` composes the compact office, people, priorities, activity and metrics. `overview-header.tsx` owns the local date and shortcuts to the console and project form. `quick-access.tsx` manages browser pins. `team-distribution.tsx` groups employee records and links to each department or floor. `distribution-ring.tsx` loads Recharts separately. |
| `public/brand/` | Public mark and wordmark SVGs, local `pavilion-day.webp` and `pavilion-dusk.webp` banner images and `Inter-OFL.txt`. The layout bundles the Inter font from the pinned Fontsource dependency. Keep private uploads and operational files out of `public/`. |
| `docs/design/previews/` | Earlier simulated PNG palette comparisons linked from [DESIGN_SYSTEM.md](docs/design/DESIGN_SYSTEM.md). Excluded from production assets. |
| `generated_images/` | Ignored local artwork originals. Keep the full-resolution PNG here. Keep alternate exports out of the public directory. Record new artwork in [ASSET_LICENSES.md](docs/design/ASSET_LICENSES.md). |
| `src/components/people/` | Workforce portraits, compact list, department filters, manager grouping and employee profiles. `department-identity.tsx` shares the marks and portrait frames. |
| `src/components/tasks/assignment-lanes.ts` | Column definitions and URL filters for the task board. |
| `src/components/projects/project-summaries.ts` | Computes project counts and milestone summaries from saved records. |
| `src/components/office/` | Office workspace, canvas, procedural scene, renderer lifecycle, roster and their styles. The scene shares projection geometry, floor materials and furniture across the interactive map and overview. |
| `src/components/office/office-floors.ts` | Derived building views and floor-aware links. Groups existing employees without creating floor records or changing saved workstations. |
| `src/components/office/office-activity.ts`, `src/components/office/office-motion-preview.tsx` | Shared assignment/liveness interpretation and a separate, explicitly fictional local activity preview. Preview fixtures never become company tasks or artifacts. |
| `src/components/deliverables/` | `project-folders.tsx` groups files by project without relocating them. `deliverables.tsx` owns the output list and selected-version dialog; `artifact-preview.tsx` loads verified file content only when opened. |
| `src/components/workspace-search.tsx`, `src/lib/workspace-search.ts` | Keyboard command search, local record matching and exact person/project/task routes. |
| `src/lib/contracts.ts` | Shared employee, task, workflow, review and event contracts. |
| `src/components/tasks/task-requirements.tsx`, `src/lib/task-dependencies.ts` | Assignment prerequisites, founder approval settings and dependency links on the board. The worker uses the same prerequisite records at claim time. |
| `src/lib/seed.ts` | Initial executive/employee records, approved role templates and reusable workflow definitions. These templates are data in source; there is no separate top-level `agents/` or `workflows/` content directory. |
| `src/lib/domain.ts` | Workforce changes, role instruction generation, scoped context assembly and assignment selection. |
| `src/lib/store.ts` | Authoritative SQLite state, transactions, executive invariants and non-destructive seed migration. |
| `src/lib/engine.ts` | Workflow scheduling, leases, quality gates, artifact lifecycle and retry behavior. |
| `src/lib/role-playbooks.ts` | Versioned Producer, Independent Reviewer and Auditor instructions, and planned templates. |
| `src/lib/project-brief.ts` | Project brief rules, the assignment map and the checks a file must pass before review. Shared by browser and server. |
| `src/components/projects/` | Project milestones, the brief editor and the assignment map. |
| `src/lib/review-independence.ts` | Who may review or audit a file, including the people behind merged files. |
| `src/lib/roster.ts` | Active employee count and the founder's goal of ten. |
| `src/lib/assignment-rejection.ts` | Reviewer JSON parsing and storable failure reasons that never quote an answer. |
| `src/lib/runtime.ts` | Official Claude CLI boundary and bounded employee execution. |
| `src/lib/storage-paths.mjs` | Shared location resolution and overlap checks for startup, storage and backup. File-level private-access and artifact helpers remain alongside it. |
| `src/lib/private-files.ts`, `src/lib/artifact-files.ts`, `src/lib/access-code.mjs` | Private regular-file checks, version/hash-bound artifact reads/writes and secure local access-code handling. |
| `src/lib/artifact-url.ts` | Client-safe helper binding preview/download requests to the displayed artifact ID, version and hash. |
| `src/lib/client.ts`, `src/lib/client-observer.ts`, `src/lib/state-events.ts` | Compact browser snapshots, revision/liveness notifications and visibility-aware updates. These do not create a second company data store. |
| `worker/main.ts` | Persistent execution process, worker lock, heartbeat and cancellation. |
| `scripts/` | Local launcher, coordinated stop and consistent private backup. |
| `tests/` | Domain, API, runtime, storage, rendering and geometry regression tests. Browser scenarios are in `tests/e2e/`. Shared fixtures and helpers belong in `tests/support/`, including `palette-tokens.ts` for reading the colors used in the contrast and office tests. |
| Root configuration | `package.json`, `package-lock.json`, `tsconfig.json`, Next.js/PostCSS/Vitest/Playwright configuration and the non-secret `.env.example`. |

Keep new feature source with its owning feature. Share contracts and server rules through `src/lib/`; do not create a second scheduler or a second database as an incidental feature implementation. Keep private examples out of source fixtures.

## Documentation

| Location | Documents |
| --- | --- |
| Root | [README.md](README.md), [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md), [PROJECT_STATUS.md](PROJECT_STATUS.md), [HANDOFF.md](HANDOFF.md) and this map. |
| `docs/architecture/` | [Architecture](docs/architecture/ARCHITECTURE.md), [decisions](docs/architecture/DECISIONS.md) and [repository research](docs/architecture/RESEARCH.md). |
| `docs/operations/` | [Setup](docs/operations/SETUP.md), [founder guide](docs/operations/USER_GUIDE.md), [backup/recovery](docs/operations/BACKUP_AND_RECOVERY.md), [security](docs/operations/SECURITY.md), [cost/usage](docs/operations/COST_AND_USAGE.md) and [Kuchu Puchu integration](docs/operations/KUCHU_PUCHU_INTEGRATION.md). |
| `docs/features/` | [Workforce management](docs/features/WORKFORCE_MANAGEMENT.md) and [workflow engine](docs/features/WORKFLOW_ENGINE.md). |
| `docs/design/` | [Design system](docs/design/DESIGN_SYSTEM.md), [asset generation](docs/design/ASSET_GENERATION_GUIDE.md) and [asset licenses](docs/design/ASSET_LICENSES.md). |
| `docs/development/` | [Implementation plan](docs/development/IMPLEMENTATION_PLAN.md). |

Update this map and relative links when source or guides move. Keep current verification evidence in [PROJECT_STATUS.md](PROJECT_STATUS.md) instead of repeating test totals in several guides.

## Private operational files

| Default location | Contents and ownership |
| --- | --- |
| `data/company.sqlite` | Authoritative employees/configuration versions, departments, projects, task context snapshots, workflow/run snapshots, reviews, approvals, knowledge, settings and audit events. |
| `data/company.sqlite-wal`, `data/company.sqlite-shm` | SQLite's live transaction companions. They belong to SQLite; do not move or delete them while the app is running. |
| `data/artifacts/<artifactId>/v<version>-<sha256>.md` | New accepted text deliverable versions, written by application code. Ownership/project/task relationships live in SQLite; IDs and hashes form the storage names. |
| `data/artifacts/<artifactId>.v<version>.md` | Earlier flat artifact layout. Existing files remain in place and are supported through safe legacy reads. |
| `data/local-access-code` | Private founder sign-in secret. Never copy it into source, guides, screenshots or shared output. |
| `data/access-code-pending-<uuid>`, `data/artifacts/<artifactId>/pending-<uuid>.tmp` | Private staging names used to publish a complete access code or deliverable. The writer normally removes these names immediately. Treat any residue after an interrupted write as confidential. |
| `data/launcher.json`, `data/worker.lock` | Process ownership and single-worker coordination records. They are operational locks, not durable business outputs. |
| `workspaces/<employeeId>/` | Employee workspace container, provisioned from its persistent identity. Seed executives may have empty containers; that does not indicate Claude execution. |
| `workspaces/<employeeId>/<taskId>/attempt-<N>/` | Current genuine execution working directory, with a separate location for each attempt. |
| `workspaces/<employeeId>/<taskId>/attempt-<N>/partial-output.txt` | Incomplete redacted provider output retained when available. It is diagnostic evidence, not an accepted deliverable. Earlier task-level `partial-output.txt` files remain in place. |
| `backups/scalableAnnotations-<timestamp>-<uuid>.tar.gz` | Private local backup containing `data/`, `workspaces/` and `manifest.json`. It includes the founder access code and confidential records. |

The runtime currently produces text/JSON. The internal `.md` suffix does not convert JSON or create PDFs, spreadsheets or presentations. The Deliverables UI downloads current text content as `<artifactId>.txt`. Workflow JSON exports go to the browser's configured download location, outside the managed operational tree. The COO briefing is a clipboard/preview handoff, not an automatically saved company file.

## Browser previews and record navigation

The dashboard requests `/api/state?view=workspace`. Its artifact entries contain display metadata and a recognized relative storage location; full output bodies and absolute host paths are omitted. This compact response changes browser transfer and rendering, not the authoritative database or artifact files. The authenticated state endpoint without that view retains its fuller response for existing clients.

Opening a deliverable requests its bytes on demand through `/api/artifacts/<id>?version=<N>&hash=<sha256>`. The server checks the selected version/hash against the current record and verifies the stored file before returning it. Deliverables, project outputs and founder-approval downloads use the same version-bound URL helper. A stale request is refused rather than silently downloading newer content. The preview keeps its selected metadata, shows an explicit **Open latest version** action when the record changes, and provides loading/error/retry feedback. Prior files remain on disk; there is no historical-version picker in the current interface.

Command search navigates current pages, people, projects and tasks using stable record routes. Team desk selection focuses a colleague and displays their recorded assignment within the office; **Open profile** is a separate navigation action. These UI selections do not create new employee files or copy deliverables into the source tree.

The browser stores Quick access preferences under `sa-overview-shortcuts`. Each entry is a page key or a typed record ID. Names and destinations are resolved against the current workspace. The editor saves up to six entries, ignores missing records and never accepts arbitrary URLs. Clearing local site storage resets the shortcuts. These browser preferences are separate from the database and private backups.

Office floors are derived views of active employee and department records: Company studio, Engineering studio, Research & data lab, and Executive & boardroom. Empty groups are omitted. There is no floor CRUD table or employee floor field. The `?floor=<id>` query identifies the selected view; the browser remembers a valid choice in `sa-office-floor`. Cross-floor locate changes the view before focusing the person. Employee IDs, configuration histories, stored coordinates and employee/task/attempt paths remain unchanged. The dashboard has a separate compact floor preview that can follow activity or show a chosen floor.

**Preview activity** opens fictional local fixtures in a separate dialog. Its finite animation and reduced-motion step controls do not write SQLite records, workspaces or deliverables and do not make AI requests. Recorded company activity remains in the normal office and Team desk.

To find a saved file by title, open **Deliverables**, select that title and read **Location in your data folder**. Resolve the displayed `artifacts/...` path inside your configured `data/` root. For an incomplete execution, use the assignment's employee/task IDs to inspect `workspaces/<employeeId>/<taskId>/attempt-<N>/partial-output.txt`; check earlier attempt numbers when comparing failures. A partial file exists only when output was captured. Older task-level partial files remain in place.

## Versions, attempts and recovery

An artifact correction retains its identity, increments its version, writes a new version/hash file and invalidates stale approvals. Prior files remain available for audit; old review records remain bound to the exact version/hash they inspected. Editing a workflow or employee configuration does not rewrite an existing run/task snapshot.

An explicit task retry keeps the task ID and recorded context, increments its execution attempt when claimed and uses the attempt workspace. It does not restart unrelated successful work. Quota limits, failures and partial output are not completed deliverables. Unreferenced files left after interrupted transactions are retained for diagnosis; automatic deletion is not a retention policy.

Back up the database and managed artifact/workspace trees together using the stopped-application procedure in [backup and recovery](docs/operations/BACKUP_AND_RECOVERY.md). A SQLite file copied without its live WAL may omit work. Artifact reads resolve authoritative IDs, versions and hashes within the currently configured data root, including supported legacy flat files; merely trusting an old absolute path would be unsafe. Keep the original backup intact before restoring to a new location.

## Custom locations and privacy

The default data and workspace roots are `./data` and `./workspaces`; backups default to `./backups`. `SA_DATA_DIR` and `SA_WORKSPACE_DIR` accept absolute paths or paths relative to the project root. The shared validator rejects overlapping operational roots, the source/build/documentation trees, project ancestors and locations that would include backup staging. Storage leaves and ancestors must be real directories; verified macOS `/tmp` and `/var` aliases are permitted. Valid custom sibling roots and `.test-runtime/data` plus `.test-runtime/workspaces` remain supported. The validator does not move existing files or migrate company data.

Set overrides in the same shell environment for startup, shutdown and backup. The launcher and worker do not independently load dotenv files; using a separate Next.js process with different environment values can open a different company database. Prefer the launcher, which passes consistent absolute roots to both processes.

Default generated directories are ignored by Git. A custom directory elsewhere in this repository is **not automatically ignored**: add its precise ignore rule before writing confidential material, or choose a private location outside the repository. Check with `git check-ignore <path>`. Files are owned by the current operating-system user; this is not multi-user filesystem isolation. Preserve source and lockfiles separately from confidential company backups.

## Disposable and test output

| Location | Behavior |
| --- | --- |
| `node_modules/` | Installed dependencies, reproducible from the package/lockfile when package access is available. |
| `.next/` | Next.js build/development output. Never store company artifacts here. |
| `*.tsbuildinfo` | TypeScript incremental compilation cache. |
| `.test-runtime/data/`, `.test-runtime/workspaces/` | Isolated Playwright company and workspace roots on port 3107. They must not point at founder data. |
| OS temporary directories | Unit/integration fixtures, private backup staging and bounded smoke-test files. Test-owned fixtures are cleaned up by their test harnesses. |
| `test-results/`, `playwright-report/` | Browser-run traces, failure screenshots and reports when produced. They can contain private UI content; share only after review. |
| `*.log` | Local diagnostics, ignored by Git. Ignoring a log does not redact it or make sharing it safe. |

Do not infer a successful browser or genuine Claude test from the presence of a report directory or fixture artifact. [PROJECT_STATUS.md](PROJECT_STATUS.md) records the observed evidence and current limitations.
