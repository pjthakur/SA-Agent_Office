# Architecture

The Next.js App Router hosts the management UI and loopback-only HTTP API. A separate Node/TypeScript process owns execution. Both access one SQLite database in WAL mode using short immediate transactions. Queued tasks are leased atomically; only one worker is allowed. Browser closure does not stop work.

`src/lib/contracts.ts` defines the shared data contract. `store.ts` owns durable state and invariants. `domain.ts` owns workforce provisioning and mutations. `engine.ts` owns workflow scheduling, artifact reviews and model routing. `runtime.ts` is the only Claude process boundary. The worker never receives administrator HTTP credentials. Agents have no management or shell tools by default. Accepted deliverables live under the private data root; execution diagnostics live in separate employee/task/attempt workspaces. [FILE_STRUCTURE.md](../../FILE_STRUCTURE.md) defines the exact locations and ownership boundaries.

Registered employees are persistent identities, not permanently running Claude sessions. Approved role templates generate detailed instructions without model requests. Each task snapshots the employee configuration and context. Live permission revocations and global stop override snapshots. Current organizational information is retrieved when context is assembled.

The permanent executive record reserves COO exclusively for the existing Kuchu Puchu Dot. A portal supports manual structured handoffs; its presence never implies that the Dot is connected.

## Dashboard and worker updates

The worker watches a small SQLite change token between scheduling passes. A committed change, an expiring lease or the periodic safety check wakes the scheduler. A routine heartbeat updates the owning worker's timestamp without advancing the company revision. Starting and stopping a worker still produce audit events.

Visible dashboards receive the revision and worker presence through the authenticated event stream. The client merges heartbeat changes locally, coalesces requests for a newer revision and disconnects its stream when the tab is hidden. Opening Deliverables uses the workspace snapshot for the list. Opening one item fetches file bytes for its selected version and checksum. The full authenticated state endpoint remains available for existing callers.

## Finished work and token use

`finishedAt` on a run or a one-off task is the founder's decision and is separate from its status. `work.finish` and `work.reopen` in `engine.ts` own it. `finished-work.ts` derives the current records once in the app frame, so the working screens share one rule. `work-folder.ts` builds the ZIP file in memory from stored, checksum-verified files. It writes nothing on the server.

`usage.ts` reads the token counts from the Claude CLI's JSON result. The worker stores them on the task for each attempt. Both additions are optional fields in the state document, so older records need no migration.

## Scope of this release

Paperclip is not embedded: its database, runner and defaults add a second operational platform. A single small app-owned scheduler keeps one authoritative task state. See [RESEARCH.md](RESEARCH.md) for licensing and security comparisons.

Initial supported execution produces text/JSON documents through a tools-disabled Claude process. General autonomous coding, unrestricted file tools and delegated shell execution require a future reviewed sandbox adapter.
