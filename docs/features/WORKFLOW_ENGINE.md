# Workflow engine

This release uses one persistent local TypeScript worker and one SQLite state document. The browser edits and inspects work; it does not own the execution lifecycle. React Flow is not available in the restricted dependency cache, so the current visual editor is an original SVG/HTML editor. See [RESEARCH.md](../architecture/RESEARCH.md) and [PROJECT_STATUS.md](../../PROJECT_STATUS.md) for the dependency blocker.

## Supported graph

Workflows are directed acyclic graphs with exactly one start and one end. Every node must be reachable from start and lead to end. Unknown node types, missing endpoints, duplicate connections, duplicate identifiers and cycles are rejected on save and again on execution. Correction loops use a bounded policy inside review nodes; they are not arbitrary graph cycles.

| Node | Current semantics |
| --- | --- |
| Start | Complete immediately; make downstream dependencies eligible. |
| Assignment | Queue the configured number of distinct eligible Claude employee identities. Each produces a separate text contribution. |
| Review | Independently inspect each supplied artifact, returning structured JSON bound to its ID, version and SHA-256. |
| Audit | Apply the same structured verdict mechanism using a pool independent of all upstream creators and reviewers. |
| Validation | Check nonempty content, file presence, and agreement between file bytes, stored content and SHA-256. This does not establish semantic correctness. |
| Merge | Deterministically concatenate upstream documents with headings and separators into a new artifact. The merged artifact needs its own downstream quality gates. |
| Approval | Wait for the founder to approve or reject the exact recorded artifact hashes. |
| End | Complete after every dependency finishes. A run finishes only after all its nodes complete. |

All incoming dependencies must complete before a node starts. Independent branches may queue work concurrently. The actual process count remains bounded by the worker and company controls. Initial seed: five production employees, three independent reviewers, two independent auditors, then founder approval. Counts and selected employee pools are editable; the numbers are not fixed workforce limits.

The library also includes nine staffable business templates. Each uses one appropriate creator, deterministic saved-document validation, an independent quality reviewer, optional final audit and founder approval. They prepare text/JSON designs and briefs from supplied evidence; they do not imply tool-enabled production or live research.

| Template | Creator | Document scope |
| --- | --- | --- |
| AI training dataset specification | Neha Rao | Schema, annotation rules, provenance policy and illustrative records. |
| Multi-level AI evaluation design | Daniel Park | Rubric, evaluation records, disagreement handling and audit protocol. |
| Market opportunity brief | Maya Shah | Dated supplied evidence, opportunity comparison and validation plan. |
| Software product design review | Alex Morgan | Architecture, data/API contracts and an unexecuted implementation/test plan. |
| Synthetic data development plan | Neha Rao | Coverage matrix, small original examples and validation specification. |
| Business development proposal | James Walker | Evidence-based scope and unsent proposal/outreach draft. |
| Automation workflow design | Priya Nair | Bounded integration, retry, idempotency and recovery design. |
| Daily company operations briefing | Aarav Mehta | Supplied status records, blockers and recommended founder actions. |
| Weekly strategic review | Oliver Bennett | Supplied achievements, risks, transparent metrics and next-week priorities. |

When required source material is absent, these templates must identify missing inputs and label their plans provisional. All nine have been exercised through the simulated scheduler, review and founder-approval path in automated tests.

An assignment node generates distinct contributions; it does not automatically shard an arbitrary dataset or coordinate simultaneous edits to one file. Specify the desired division in task instructions. Review nodes currently cover the complete supplied artifact set per reviewer. Per-record sampling and configurable coverage are not implemented.

## Assignment and context

Only ready Claude identities with text-output permission may execute. Required skills match configured skill strings without regard to case. Review and audit nodes default to `quality review` and `auditing` skills when no explicit skills are supplied. Reviewer selection excludes every upstream employee and the original artifact creators. Insufficient suitable independent people blocks the node with an actionable error; it does not relax independence. Everyone who contributed to a merged file counts as its author, and a standalone audit also excludes that file's earlier reviewers. The seeded 5/3/2 pipeline uses all ten employees, so it blocks while any of them is not ready.

Each task snapshots its employee configuration version, assembled instructions, permission set and relevant context references. Model preference and effort come from that recorded employee version. Live permission revocations, runtime disablement, suspension, archiving and emergency stop override the snapshot. Supported runtime output is text/JSON only; shell, file, browser, MCP and autonomous delegation tools are disabled.

Input artifacts are untrusted data. Reviews receive original instructions and acceptance criteria as well as the exact current artifact version. Review input exceeding 18,000 characters per artifact or the context budget is blocked rather than silently partially approved; split the work into smaller artifacts.

## Project briefs and role playbooks

A project can carry an optional brief: goal, allowed input and evidence, deliverable, pass criteria and named sections. Each section has an ID, scope and owner, plus an optional word limit, format and required headings. A project without a brief runs exactly as described above.

A run for a briefed project starts only when every section has a distinct ID, title and owner, and the owners fill the production slots one to one. Each production stage must lead straight to independent review (file validation may sit between them), two or more sections need one audit that receives the files of every production stage, and one founder approval must receive the files of every review and audit. The request must also name the brief version shown in the assignment map. Any problem is reported by name before a run or assignment exists. No model is asked.

Built-in Producer, Independent Reviewer and Auditor playbooks live in `src/lib/role-playbooks.ts`, each with a version number. A briefed assignment combines the playbook, the brief, the assigned section and the stage instructions. Playbooks add no permissions or tools, and model routing ignores their wording.

`run.brief` stores the brief, playbooks, section owners and each employee's configuration version and temporary roles at launch. Later stages, corrections and retries read that copy. Permissions are the exception: anything revoked since launch is gone, and anything added is ignored. Approved knowledge, employee memory and the staff directory are still read when an assignment is queued.

When a producer or correction finishes, the saved file is measured against its own section: word count, format and headings. A file that breaks a rule is kept, its assignment is blocked with the failed rules, and it is not sent to review. Nothing runs again by itself. The founder's **Retry assignment** sends the file and the failed rules back to the same producer within the existing two-attempt limit. Other files are untouched. The same check runs again on the exact current version before any review or audit is queued.

These checks say nothing about accuracy or overlap. Reviewers judge evidence and scope, and auditors judge coverage and duplication. When only some files need a new audit, the auditor also receives the other files as reference, without giving verdicts on them.

A worker started before this feature ignores briefs, so briefed runs are refused until GPT HQ is restarted.

Planned template, not available yet: **Lead Research → Verify → Draft**. It will prepare drafts only, with no mail connection or sending.

## Quality gates and corrections

Every review task must return one result per input artifact:

```json
{"reviews":[{"artifactId":"exact-id","artifactVersion":1,"artifactHash":"exact-sha256","verdict":"pass","score":92,"summary":"Evidence-based assessment","defects":[]}]}
```

Defects contain `severity` (`minor`, `major`, `critical`), `description`, `evidence` and `correction`. The backend rejects missing coverage, duplicate artifact results, out-of-scope artifacts, stale versions/hashes, self-review, scores outside 0–100, and a passing verdict with unresolved major/critical defects or score below 80. The current threshold of 80 is fixed; per-rubric thresholds and weighted dimensions are future work.

Unanimous policy requires every configured reviewer to pass. Majority requires more than half. Any critical defect blocks release regardless of the vote. A blocked verdict requires intervention. Agreement between Claude sessions does not prove correctness; correlated errors remain possible.

A rejected artifact can return to its original creator, bounded by the review node's correction limit (0–5). The creator receives their original production instructions, acceptance criteria, skills and model choice, the current artifact, and the defects recorded against that exact version, and must return the complete revised artifact. The rejecting gate's own instructions are never passed on. Corrections revise only the affected artifacts, retain prior files, and require fresh independent verdicts for the new versions from every gate that covers the file. If an auditor or a parallel gate triggers the correction, earlier gates reopen for that file before the run moves on. Successful unrelated artifact verdicts remain usable when their versions and hashes are unchanged. If a rejected file's creator is not ready, the stage blocks without using a correction cycle; make them ready, then pause and resume the run. When the correction bound is exhausted, the run fails; revise the assignment or workflow before a new run.

Founder rejection ends the run. It does not automatically launch another correction cycle. Start a revised workflow when the founder's requested change needs new production work.

## Artifact and approval integrity

Artifacts are stored under application-generated UUID filenames. Every accepted output is nonempty UTF-8 text, limited to 2 MB, with a recorded SHA-256. A correction writes a new version file; the previous file is retained. Review evidence remains immutable and identifies the exact version examined.

Approval reads the actual file bytes and compares their SHA-256 with the recorded value. A material revision invalidates pending and completed approvals, pauses the run, resets relevant quality gates, and requires review/audit of changed versions before a new founder approval. A pending founder gate is also invalidated if any current version lacks a verdict from an upstream review or audit gate. Unchanged artifact verdicts are reused. External file tampering also invalidates approval; repair through a controlled revision before retrying. Cancelling a run invalidates its pending decisions. An old approval cannot resurrect a cancelled workflow.

The current UI previews/downloads current versions; a complete historical artifact browser and controlled revision editor remain future work. Prior version paths are retained in audit events.

## Scheduling, pause and recovery

Tasks are claimed atomically inside SQLite transactions. Each claim records the worker identity, start time, attempt count, routing explanation and lease expiry. A worker lock prevents a second local worker. A worker also excludes task IDs whose previous process is still shutting down before a retry can be claimed again.

Ordinary company/run pause stops new claims and lets in-flight work drain. Emergency stop cancels active records and asks the worker to terminate their processes; queued work is preserved. Cancelling a run cancels its unfinished assignments and prevents further approvals. Disabling the runtime or revoking billing confirmation blocks new real requests and terminates active real processes. Simulation remains separately labeled.

A genuine run is created only when billing is founder-attested, Claude execution is enabled, the queue is running, the worker is online and a fresh read-only check finds a `claude.ai` subscription login. The server enforces this; Workflow Studio shows the same reason. The attestation is never presented as independently verified. The worker repeats its own checks before each request. Simulations need none of this.

Expired leases become blocked, never automatically relaunched. Confirm the earlier worker/process has stopped, then explicitly retry an eligible task. Retries preserve the original context and are bounded by the task attempt limit. A failed run caused by an eligible failed assignment may recover through that explicit task retry. Completed/cancelled runs cannot be resurrected by an old task. Runs rejected by quality policy require a revised run rather than a pause toggle.

Quota errors pause the company queue and preserve pending assignments. Resume only after included subscription capacity is available. Auth errors disable real execution. Network, permission, context and timeout errors block assignments with their recorded reason. No error uses a paid fallback. When an answer breaks a validation rule, the assignment fails with the rule and field position, never the answer itself. A redacted copy, limited to 64,000 characters, is kept as `rejected-output.txt` in that attempt's private workspace folder. Nothing is retried automatically.

## Routing and simulation

The deterministic router uses current Claude aliases. Explicit task preference precedes the recorded employee preference. Manual company policy supplies a default. Otherwise substantive work defaults to Sonnet; final audits, significant risk/complexity, quality policy and bounded retries select Opus. Routine extraction, formatting, classification or summaries under efficiency/preservation policy may select Haiku. Availability and subscription entitlement are resolved by the official CLI; no version identifier or quota percentage is fabricated.

Simulation must be explicitly selected. It creates real local fixture files and structured test verdicts but makes no Claude request. Every task, review, artifact and run records `simulated`. Fixture verdicts verify scheduling and persistence, not business correctness.

## Verification and remaining scope

Automated engine tests cover the 5/3/2 pipeline, concurrency, stable snapshots, skills/independence, corrections, majority/critical defects, stale hashes, revision-triggered re-review, cancelled approvals, billing revocation, tampered files, lease exclusion, quota pause and restart persistence. [PROJECT_STATUS.md](../../PROJECT_STATUS.md) records the latest observed totals and runtime evidence.

Not implemented: schedules, cron triggers, conditional branches, competitive voting over arbitrary answers, natural-language workflow construction, autonomous hierarchical delegation, per-item review coverage, schema-specific dataset validation, configurable rubric scores, blind-review reveal UI, workflow-level correction migration, and general tool-enabled coding execution. The engine rejects unsupported node kinds instead of pretending to execute them.
