# scalableAnnotations

Local AI Workforce & Operations Platform. This first release combines a Next.js management application, configurable employee identities, versioned role instructions, a persistent SQLite execution queue and an original PixiJS office.

Priyansh Jadon retains founder authority. The existing Kuchu Puchu ChatGPT Dot is permanently reserved as COO. Its portal supports structured manual handoffs; direct Dot integration is not connected.

```sh
npm ci --ignore-scripts
npm run dev
```

Open http://127.0.0.1:3000. The launcher displays the private founder access code in an interactive terminal. Keep that code private. Stop both application processes with `npm run stop` or Ctrl+C.

Open **Virtual office** to visit the four floors or use **Team desk** to locate a colleague. **Preview activity** plays a fictional assignment through production, review and audit without starting Claude or creating any company records.

Claude-powered execution remains disabled until official subscription login and included-usage safeguards are confirmed. The runtime initially accepts text/JSON assignments with Claude tools disabled. It does not grant autonomous shell, unrestricted file access or external communication. Simulated runs are explicitly labeled.

The workflow editor currently uses a local graph implementation: React Flow was unavailable in the restricted dependency environment. This is an initial operational release, not a claim that every requirement in the full product specification is complete. See [PROJECT_STATUS.md](PROJECT_STATUS.md) for tested behavior, evidence and remaining work.

Read [SETUP.md](docs/operations/SETUP.md), [USER_GUIDE.md](docs/operations/USER_GUIDE.md), [SECURITY.md](docs/operations/SECURITY.md) and [BACKUP_AND_RECOVERY.md](docs/operations/BACKUP_AND_RECOVERY.md) before operational use. No paid service, separately billed model API or public deployment is required.

[FILE_STRUCTURE.md](FILE_STRUCTURE.md) maps the source, organized guides, private company records, generated deliverables and test output.
