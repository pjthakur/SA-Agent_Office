# Workforce management

Employees are durable individual identities and approved configurations, not permanently running model sessions. Ten initial Claude identities are seeded alongside Priyansh Jadon as human Founder/CEO and the existing Kuchu Puchu ChatGPT Dot as permanent COO. Registered workforce size is independent of simultaneous execution capacity.

The founder's goal is ten active employees, excluding the CEO and COO. Active means a Claude employee whose status is Ready; the ten seeded identities meet the goal. The app shows any gap but never deactivates anyone or blocks hiring. The goal is defined in `src/lib/roster.ts`.

## Current controls

The workforce UI supports directory search, department filters, hiring, bulk hiring from templates, profiles, editable configurations, pause/reactivation, duplication, archiving, configuration history and restoration. Current UI controls are the supported subset of the broader domain API; some advanced configuration fields are available through the local founder API but do not yet have dedicated editors.

Profiles expose role instructions, responsibilities, configured skills, personality, reporting relationship, permissions, model preference, execution limits, readiness messages, memory and recorded activity. Competencies are configured expectations, not proof of demonstrated expertise. No quality score or practical validation result is invented from a job title.

The deterministic template library includes 22 common roles covering management, engineering, research, data, evaluation, auditing, automation, business, marketing, finance and design. Applying an approved template generates detailed role instructions without a model request. Bulk hiring personalizes names, IDs, workspaces, appearances and records while reusing the shared template.

Custom designations are supported with founder-supplied responsibilities and skills. They enter an approval/readiness state when no approved template covers the configuration. This release does not ask Claude to generate unfamiliar role proposals automatically; the optional AI custom-role generation wizard remains future work. Do not infer that an unfamiliar job title creates expertise or tool access.

## Provisioning and changes

Hiring validates input, creates a unique identity, generates complete operating instructions, applies approved permissions, validates the department and reporting relationship, allocates an isolated workspace, records the first configuration version, and adds the employee to the organizational directory. Employees with unsupported permissions or unapproved custom role instructions cannot silently become ready for execution.

Changing a designation, responsibilities or skills regenerates deterministic role instructions unless the founder supplies explicit instructions. Designation changes can draw on approved templates. Reporting relationships are checked for self-reporting, missing managers and cycles. A title change does not grant extra permissions: explicit founder approval is required for additions, and current live tool availability still determines readiness.

Configuration changes create a new version with timestamp, reason and prior configuration history. Completed work, employee identity, memory and audit records remain separate from the mutable configuration. Existing task snapshots retain their original version. Restoring a version creates a new current version and intersects its permissions with the current permission set; revoked permissions are never silently restored.

Pausing, suspending or archiving an employee with active assignments requires an explicit active-task policy. Pausing preserves task records for explicit retry; cancelling preserves histories and completed files. Security revocations take immediate precedence and cause affected assignments to stop. Ordinary role edits do not silently terminate active work. Before archiving a manager, reassign direct reports.

## Hierarchy and permanent COO

The exact company branding is `scalableAnnotations`. The COO identity is permanently reserved for Kuchu Puchu, with `kind: dot`. Both application checks and SQLite triggers protect the executive record and reject another COO title. Organizational restructuring cannot replace the existing Dot. The founder retains ultimate administrative authority.

The founder may suspend the COO's access while preserving the designation. A manual executive portal exports current company information for discussion with the existing Dot. A portal or avatar does not establish a connection: no Dot API, authenticated bridge or autonomous Dot control has been verified.

Departments may be created and updated through the management interface. Archiving/merging requires transfer of active employees to a valid destination. The organization screen displays department members, with managers editable in employee profiles. Drag-and-drop restructuring, permission inheritance and department access scopes remain future work.

## Permanent, project and task responsibilities

Permanent role configuration defines normal responsibilities. Temporary project roles add bounded instructions to assignments for the matching project and expire at their configured time. Task-specific instructions and acceptance criteria are assembled separately. None of these lower-priority layers may expand tool access, override company rules or replace the permanent COO.

The local context assembler selects current relevant organizational colleagues, approved company/employee/project knowledge, applicable temporary roles, recent employee memory, project objective, original task requirements and exact input artifacts. Source data is labeled untrusted, and credential-like values are redacted. Oversized context is blocked rather than silently treated as complete.

Employees currently receive relevant colleagues in their recorded context. A controlled live directory retrieval tool, autonomous assistance requests and natural-language dynamic team formation are not yet exposed to the tools-disabled Claude runtime.

## Task matching and availability

Manual assignments and automatic configured-skill matching are supported. Automatic selection considers ready state, required skills, permission availability, current queued/working workload and independent-review exclusions. The recorded event explains selection. Skills use exact case-insensitive strings; semantic matching and demonstrated historical skill scoring remain future work.

The ready state means the configuration is validated for this release's text-output adapter. Genuine execution additionally requires official Claude subscription authentication, runtime enablement, founder confirmation that usage credits/auto-reload are disabled, available subscription capacity and a running local worker. It does not mean unlimited usage, offline AI execution or verified domain expertise.

## Appearance and office

Each employee has a modular procedural appearance, color palette, workstation and persistent identity. The office expands from employee records and maps productive states to actual task data. Idle motion is decorative. Office arrangement updates workstation coordinates. Full furniture/room editing, advanced avatar imports, sprite-sheet asset pipelines and multiple floors remain future work.

## Verification and limits

Domain tests cover protected executives, template/custom hiring, bulk identities, versioned promotions, permission approval/revocation, reporting cycles, history/memory retention, restoration, temporary roles, matching and persistence. Engine tests cover real work records, handoffs, independent review and runtime limits using explicitly simulated model responses. The signed-out provider prevents a genuine Claude acceptance test until founder login is available; see [PROJECT_STATUS.md](../../PROJECT_STATUS.md).

Not implemented in this release: a complete step-by-step provisioning progress UI, automatic Claude role generation, optional role-specific practical test wizard, department permission inheritance, semantic skill inference, dynamic team proposals, per-employee schedules, comprehensive memory editing/export, and every advanced field requested in the original roadmap. Current readiness and documented limitations remain visible rather than presenting the entire roadmap as finished.
