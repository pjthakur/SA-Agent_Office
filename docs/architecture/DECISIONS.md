# scalableAnnotations — implementation decisions

Checkpoint: **2026-12-09**. These decisions describe the implemented first release and known constraints. They do not mark the full original specification as complete.

| Decision | Reason | Consequence / next review |
| --- | --- | --- |
| Next.js App Router and TypeScript | Meets the required user-facing stack and keeps management UI/API contracts together. | Genuine long-running execution remains in the separate worker, not request handlers. |
| One app-owned scheduler and SQLite store | Keeps task ownership, leases, workflow state, approvals and events authoritative in one local system. | Paperclip is not embedded. Integrating another orchestrator would require an explicit migration, not parallel schedulers. |
| Official Claude Code boundary, disabled at handoff | Subscription-only execution must fail closed on missing login or ambiguous provider configuration. The founder chose login/billing checks after the build. | No genuine Claude result is claimed. First live text assignment is a later acceptance milestone. |
| Founder billing attestation plus runtime checks | A subscription login does not independently prove usage credits/auto-reload are disabled. No documented local flag verifies that account setting. | The founder must inspect account billing settings. Do not label the attestation as automatic provider verification. |
| Tools-disabled initial employee runtime | Safely establishes identity/context, text deliverables, orchestration and review contracts before introducing broad local tool access. | General autonomous engineering, file inspection, shell, browser research, MCP tools and external actions are not supported yet. |
| Deterministic provisioning and model routing | Approved templates, names, role compilation and simple routing should not consume model requests. | Unknown designations need founder-supplied role details. AI custom-role proposals and natural-language team planning remain future work. |
| Local graph editor instead of installed React Flow | React Flow was absent from the package cache and npm registry DNS was blocked. | A working HTML/SVG editor provides node placement, links, configuration, validation and real save/run actions. It is explicitly labeled. Reassess `@xyflow/react` when package access returns; do not claim it is installed. |
| Original procedural PixiJS art | Avoids paid assets and uncertain commercial rights to upstream office artwork. | Current art is customizable and source-controlled. Full sprite/pathfinding animation and furniture editing remain future work. |
| Protected existing Dot, manual COO handoff | The personal Kuchu Puchu Dot must remain COO; no verified direct Dot integration was established. | Portal makes briefing exchange concrete without impersonating the Dot. Future direct access needs scoped identity and audited authority. |
| Explicit simulations separated from genuine execution | Routine tests should not consume plan capacity or fabricate real employee work. | Simulated records must retain their labels through tasks, reviews and artifacts. Simulation success is not model-quality acceptance. |
| Local-only founder access | The product is a founder workstation application, not a public hosted service. | Loopback binding and local signed sessions apply. Multi-user roles, remote exposure and public deployment need separate design. |
| No external gateways or imported hooks | Additional credential-bearing proxies, paid fallbacks and competing agent workflows do not help this first slice. | AutoMode/Frugal remain evaluated options, not active dependencies. Claude Code Router and 9router are not used. |
| No claimed token-savings benchmark | The runtime is text-only and no compressor was integrated/measured. | RTK OSS may be evaluated later; never conflate output-byte savings or API-equivalent estimates with actual money saved. |

## Verification boundary

Keep current test totals and observed browser/runtime evidence in [PROJECT_STATUS.md](../../PROJECT_STATUS.md). Compilation, backend tests, browser inspection and genuine Claude assignments are separate forms of evidence.

The restricted automated runner denied loopback binding and Chromium startup. Direct inspection of the running Mac application is recorded separately from the pending isolated Playwright run. Neither establishes genuine Claude execution, which remains subject to official account setup and observed assignments.

## Deferred product scope

The original specification remains the roadmap. In particular, this release does not include a full furniture/layout asset editor, office layout import/export, sprite locomotion/pathfinding, complete activity animation, scheduled/conditional workflow nodes, automatic natural-language team plans, AI-generated custom-role proposals or a tool-enabled software-engineering worker. Role templates are available through hiring; a complete dedicated role/provisioning management suite and full drag-and-drop organizational restructuring remain expansion work.

Existing backend contracts or stored fields should not be mistaken for a completed user-facing feature. Each future milestone needs concrete controls, safe execution, persistence, meaningful tests and observed acceptance evidence.
