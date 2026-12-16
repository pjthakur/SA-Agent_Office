# scalableAnnotations — architecture research

Checked: **2026-12-09**. Sources below are primary repository pages, selected source/package/license files and official documentation. Findings concern what those sources expose; they are not a complete source audit, penetration test, performance benchmark or guarantee of provider authorization.

## Decisions

Use Next.js App Router and TypeScript for the management application, a separate persistent worker for execution, a single local authoritative task store and an original PixiJS office renderer. React Flow (`@xyflow/react`) is the preferred evaluated graph dependency, but it could not be installed because registry DNS is blocked and it is absent from the cache. This release uses an original local graph editor with connected nodes, dragging, validation, configuration, import/export and undo/redo. React Flow migration remains an explicit dependency gap. The browser observes persisted execution state; rendering must never invent completed work. Employee records and versioned roles belong to this application rather than to an imported visualizer.

Keep model selection deterministic and explainable at the orchestration boundary. Select only supported Claude models available to the authenticated CLI; never interpret a router's compatibility claim as provider permission. Do not install an external model gateway or a second scheduler. The execution review below selects an unmodified local Claude Code CLI and the application's single SQLite-backed worker; Paperclip is evaluated but not imported.

No upstream office code, third-party hooks, sprite sheets, music, character packs or branded assets are imported by this research. The selected art direction uses original procedural PixiJS geometry and original application branding. This avoids dependency on uncertain artwork permissions. Exact installed package versions are recorded in the application's lockfile; no upstream repository commit is represented as vendored or audited.

### Existing Dot and ChatGPT integration boundary

Official OpenAI documentation checked 2026-12-09 describes custom MCP server tools, account/workspace permissions and Secure MCP Tunnel for supported private-server connections. It does not establish control of this user's existing personal Kuchu Puchu Dot. No connection, account capability or scoped identity was verified. The implemented portal therefore exports a manual briefing and explicitly reports that the Dot is unconnected. No public exposure or tunnel was configured. Sources: https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt and https://developers.openai.com/plugins/build/mcp-server.

## Official implementation references

| Component | Primary source | Decision and limits |
| --- | --- | --- |
| Next.js App Router | https://nextjs.org/docs/app | Requested application framework. Use its server/client component boundary and management route handlers; do not run long-lived worker jobs inside request handlers. The documentation's latest label can change; package compatibility is established by the installed lockfile and actual checks. |
| React | https://react.dev/learn | Component/state reference. Keep animation frame state out of broad management UI renders. |
| PixiJS 8 | https://pixijs.com/8.x/guides/getting-started/quick-start | Add renderer to the existing Next.js client application; no separate Vite app is necessary. Use original procedural art. |
| PixiJS license | https://github.com/pixijs/pixijs/blob/dev/LICENSE | MIT source license inspected. Preserve license notices supplied by packages; this license does not automatically license unrelated art packs. |
| React Flow | https://reactflow.dev/learn | Direct workflow canvas component. Application code must validate graph semantics, cycles, permissions and execution behavior; a node editor alone does not execute workflows. |
| React Flow license | https://github.com/xyflow/xyflow/blob/main/LICENSE | MIT license inspected. Keep the default on-canvas attribution. No Pro examples or paid assets are required. |

## Repository comparisons

The maintenance notes below are visible documentation signals only. Commit history, release dates, test counts and security claims are not independently reproduced unless explicitly stated.

| Candidate and primary source | Functionality / architecture exposed by source | License and security observations | Decision |
| --- | --- | --- | --- |
| **xyflow/xyflow** — https://github.com/xyflow/xyflow | React Flow, Svelte Flow and Vue Flow monorepo; React package is `@xyflow/react`. Custom nodes, edges, controls and graph interactions; documentation includes TypeScript and testing. | MIT license inspected. Repository documents release process and security policy. Pro support is optional for ordinary library use. | **Select React Flow.** Keep workflow execution in the central worker and preserve visible attribution. |
| **paulrobello/claude-office** — https://github.com/paulrobello/claude-office | Next.js, PixiJS, Zustand and FastAPI visualizer driven by Claude activity events. README's November 2026 notes describe event-row identity fixes. | Repository/license file identifies MIT. README describes localhost defaults, remote event restrictions and tool-event sensitivity. Audit/remediation documents exist; their claims were not reproduced. Art ownership and every hook were not comprehensively audited. | Architecture reference for event-driven rendering. Do not import its backend, hooks or assets wholesale. |
| **pixel-agents-hq/pixel-agents** — https://github.com/pixel-agents-hq/pixel-agents | Standalone Node CLI and VS Code extension, live Claude terminal activity, character customization and layout editing. Selected package file shows separate server/webview workspaces and test scripts. | MIT source license inspected. README separately credits JIK-A-4 Metro City artwork; no blanket art clearance is inferred from the code license. Existing sessions, transcripts and terminal launch capabilities expand its trust boundary. | Reference character states and layout design. Use original art and the app's own worker rather than adopting another terminal/session manager. |
| **whoamnesia/agent-office** — https://github.com/whoamnesia/agent-office | Claude plugin and local daemon, isometric towers, departments and tool-state animations. README documents Node 20+, development, replay and demo modes. | Repository reports MIT; an exhaustive asset-license review and hook audit were not performed. Daemon/plugin installation runs local code. | Visual and state-mapping inspiration only; no additional daemon or plugin. |
| **ZHAOYAN-lab/star-office-ui** — https://github.com/ZHAOYAN-lab/star-office-ui | Flask backend, browser office frontend, guest agents and state pushes. | README explicitly separates MIT code from **noncommercial-only artwork**, and says commercial use requires replacement art. Third-party guest animation assets have their own terms. | Reject artwork for company use. No code/assets imported. |
| **gonzalonicolasr/pixel-office** — https://github.com/gonzalonicolasr/pixel-office | Vite/Three.js visual office with editable employees, lead routing and computer tools. Anthropic and OpenAI-compatible real providers; default demo provider. | Repository reports MIT. README uses API keys for providers, notes commands run with user permissions, and lists home as default workspace. No subscription authentication certification or comprehensive source audit. | Reject as execution foundation because billing and workspace assumptions do not satisfy this project's constraints. Visual inspiration only. |
| **W17ant/Claude-Office** — https://github.com/W17ant/Claude-Office | Vite/Electron application, Claude hooks, WebSocket events, permission prompts and office chat. README reports extensive tests; they were not run. | Repository reports MIT and includes NOTICE.md. All artwork/character sources have not been independently cleared; no third-party hook execution occurred. | Reference inspector/event UI, not the desktop stack, hooks or artwork. |
| **mralexivy/AutoMode** — https://github.com/mralexivy/AutoMode | MIT Claude mod with model/effort routing and its own six-agent workflow. Current author docs say terminal Claude Code 2.1.287+ and explain compatibility modes. | Author security review states mods run with local permissions and a prompt can trigger 2–4 classifier calls. No separate API key/server is required by its own design, but that is not independent provider approval. | Defer. Its extra model calls and agent workflow overlap with application orchestration; use deterministic app routing first. |
| **ThomasLangbroek/frugal** — https://thomaslangbroek.github.io/frugal/ ; https://github.com/ThomasLangbroek/frugal | Official author site describes a Claude-only routing skill, five agent definitions, Python/bash hooks and local metrics. | Author site states MIT, no network/API keys/telemetry, and fail-open hooks. **Direct GitHub README/license fetch was unavailable**, so source/license contents and maintenance activity were not independently verified. | Defer. Useful routing principles, but no installation or source-audit claim. Hooks/agent definitions could conflict with the central scheduler. |
| **musistudio/claude-code-router** — https://github.com/musistudio/claude-code-router | Local multi-provider gateway/control plane with API keys, protocol translation, credential pools, rotation and fallback. Current README also describes desktop and CLI interfaces. | Repository reports MIT. Gateway credentials, provider billing paths and browser login import require a broader trust review. No evidence establishes permission to repurpose a subscription through arbitrary proxy endpoints. | Reject for initial implementation. Supported CLI execution does not require this gateway. |
| **decolua/9router** — https://github.com/decolua/9router | Local gateway advertises subscription→paid→free fallbacks, proxy OAuth, temporary credit providers and multi-account round-robin after quota exhaustion. | Repository reports MIT. Those advertised paths conflict with zero additional spend and no account-rotation/quota-bypass requirements. Its free/unlimited marketing is not a guarantee. | Reject; no credentials, cookies, login imports or proxy integrations used. |
| **rtk-ai/rtk** — https://github.com/rtk-ai/rtk | Local Rust command-output filtering. Current README distinguishes `rtk-oss` core/filters, full engine and separate proxy daemon. | Current licensing: `rtk-oss` Apache-2.0; full `rtk` includes Apache-2.0 + BUSL-1.1; `rtk-proxy` BUSL-1.1. README says telemetry is off unless enabled. Savings are upstream claims, not measurements of this app. | Optional OSS local compressor **pending executable review, version pinning and benchmark**. No full engine/proxy or external hooks installed. |

## Detailed primary references

- AutoMode compatibility and installation: https://mralexivy.github.io/AutoMode/docs/getting-started/install/
- AutoMode privilege/model-call disclosure: https://mralexivy.github.io/AutoMode/docs/security/review/
- Frugal's official architecture, measurement limits and installation: https://thomaslangbroek.github.io/frugal/
- Pixel Agents package structure: https://github.com/pixel-agents-hq/pixel-agents/blob/main/package.json
- Pixel Agents source license: https://github.com/pixel-agents-hq/pixel-agents/blob/main/LICENSE
- Claude Office source license: https://github.com/paulrobello/claude-office/blob/main/LICENSE
- Claude Office upstream audit document (not independently validated): https://github.com/paulrobello/claude-office/blob/main/AUDIT-REMEDIATION.md
- W17ant attribution notice: https://github.com/W17ant/Claude-Office/blob/main/NOTICE.md
- RTK editions, licensing and telemetry: https://github.com/rtk-ai/rtk#editions-and-licence

## Security and implementation boundaries

1. A license permits software reuse; it does not authorize provider account access or establish commercial rights to separately sourced art.
2. No third-party installer, plugin, hook or remote script was executed during this comparison. No repository was adopted as an authoritative scheduler.
3. Zero spend means no paid fallback, no extra-credit purchase and no temporary-trial dependency. On quota/authentication failure, persist work and pause with the actual reason.
4. Do not expose transcript/tool event payloads remotely by default. Bind local services to loopback, validate management mutations and keep worker execution out of browser lifecycle.
5. The app must distinguish configured competencies from demonstrated performance, real runs from simulations, and unavailable integrations from connected services.
6. This document is a selection record, not evidence that all requested product capabilities are implemented. Implementation checks and genuine-run evidence belong in the acceptance report.

## Claude execution and subscription feasibility

Official sources checked 2026-12-09:

- Anthropic's October 30, 2026 help article confirms that signed-in Claude Agent SDK and `claude -p` usage still draw from subscription limits; the earlier announced change was paused: https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan
- Anthropic distinguishes ordinary individual use of its unmodified CLI from intermediating credentials for other users. Sign-in must complete through Anthropic's own flow; this app never reads tokens, cookies or credential files: https://code.claude.com/docs/en/legal-and-compliance
- Authentication precedence includes provider settings, API keys, bearer tokens, helpers and other stored credentials. Noninteractive mode uses an environment API key when one is present. Worker preflight and model execution therefore use the same environment allowlist, restrictive flags and isolated working directory. Only a sanitized official `claude auth status` result with `loggedIn: true` and `authMethod: claude.ai` is accepted: https://code.claude.com/docs/en/authentication
- **Subscription login does not by itself guarantee zero additional spend.** Enabled usage credits can continue requests at pay-as-you-go prices after included capacity is used. The app cannot verify that account setting through the documented CLI probe. Genuine execution requires founder attestation that usage credits and auto-reload are disabled in Claude Settings → Usage. `DISABLE_EXTRA_USAGE_COMMAND=1` only hides the purchasing command and is not represented as a billing guarantee: https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans ; https://code.claude.com/docs/en/env-vars
- Installed CLI help was inspected: version 2.1.251 exposes `--restricted`, `--safe-mode`, `--setting-sources`, `--tools`, `--strict-mcp-config`, `--permission-mode dontAsk` and `--effort`. It does not expose the newer `--permission-prompts none` switch or `--system-prompt-file`, so this implementation does not pass those flags. It does not use `--bare`, which skips subscription/keychain authentication. Current reference: https://code.claude.com/docs/en/cli-reference

Selected runtime is a **bounded text-output profile**. The persistent worker invokes the published `claude` executable with no shell, an explicit supported model alias, safe/restricted mode, empty optional setting sources, empty built-in tools and empty strict MCP configuration. Recorded employee context and task inputs are provided over stdin under a fixed company/security system instruction. Output is size bounded, timeout bounded, redacted and accepted only after a valid successful CLI result envelope. Artifacts are written by application code, not by employee tool access. This profile can create and review supplied text; it does not provide autonomous code execution, live web research, computer control or external messaging. Such tools require a separately reviewed capability and isolation layer before activation.

The worker has an exclusive PID lock, at most two concurrent processes, persistent execution leases, stop/revocation monitoring and no implicit paid or cross-provider fallback. Quota, authentication, context, permission, network and timeout failures are represented separately. Ordinary Pause drains existing assignments; Emergency Stop terminates active processes. Version/authentication health checks do not make a model request. Genuine execution must be verified separately after the founder signs in and confirms the account setting; simulation does not establish Claude output quality.

### Paperclip execution evaluation

Primary sources: https://github.com/paperclipai/paperclip ; https://raw.githubusercontent.com/paperclipai/paperclip/master/README.md ; https://raw.githubusercontent.com/paperclipai/paperclip/master/LICENSE ; https://raw.githubusercontent.com/paperclipai/paperclip/master/docs/adapters/claude-local.md

Paperclip is MIT-licensed and provides an authoritative Node/React orchestration stack with embedded PostgreSQL. Its local Claude adapter supports the official CLI and subscription login, session persistence, structured output and quota recovery. Current source requirements include Node 24.11+, pnpm 9.15+, Python and the provider CLI, with Rust needed for its default source-built runner. The documented adapter defaults include permission bypass and a 300-turn run budget; its environment test sends a live hello request. These defaults would require explicit replacement and testing for this project's restricted execution policy. No comprehensive source audit is claimed.

**Decision:** do not import Paperclip in this version. A single local SQLite store and a small dedicated worker avoid a second management service, embedded PostgreSQL and overlapping company records. The scheduler remains the sole authority for task transitions, claims, reviews and approvals. A later Paperclip migration must replace this scheduling authority rather than run competing schedulers.

## Remaining verification

- Complete a genuine subscription-authenticated assignment only after official CLI sign-in and founder spending-setting confirmation. Record the result and limitations; no genuine run is claimed from a signed-out machine.
- Verify actual installed dependency compatibility using type checking, automated tests and a production build. Do not infer this from documentation version labels.
- If any repository code is later vendored, record the exact commit, review the copied source and include its notices before merge. None is vendored by this research.
- Benchmark any optional output compressor on representative commands, preserving errors and a path to full output. Report measured token/size changes without claiming they are monetary savings.
