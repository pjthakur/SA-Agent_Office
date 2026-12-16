# Local setup

Use macOS or Linux with Node.js 22.13 or newer. Node 25.7.0 was available during implementation. The launcher uses the Unix `ps` utility and process groups; Windows needs a reviewed process-management adapter.

1. Run `npm ci --ignore-scripts` in this project directory. Dependencies are pinned in package-lock.json. Network access is needed on a clean computer. The current implementation environment installed from an existing package cache; it did not download or run third-party installation scripts.
2. Run `npm run dev`. The launcher starts the separate execution worker and binds Next.js to `127.0.0.1` only.
3. Open http://127.0.0.1:3000 and sign in with the founder access code printed in an interactive terminal. Noninteractive startup suppresses the code; read `data/local-access-code` privately if needed.
4. Use `npm run stop` or Ctrl+C for coordinated shutdown. Keep the Mac awake and online for Claude execution.

For a production build, run `npm run build`, then `npm start`. This remains a local application and is not a public deployment. `SA_PORT` changes the port; `SA_DATA_DIR` and `SA_WORKSPACE_DIR` change local storage paths. Use the same environment for startup, shutdown and backup. Never put provider API keys in this application's environment.

Use exported shell variables for storage overrides; the launcher and worker do not load dotenv files independently. Relative locations resolve from the project root, and overlapping source/data/workspace/backup locations are rejected before use. See [FILE_STRUCTURE.md](../../FILE_STRUCTURE.md) for the authoritative folder map, artifact versions, private files and custom-path ignore rules. No existing files are automatically moved when configuration changes.

## Claude subscription setup

Claude Code 2.1.251 was installed but signed out when inspected. Run `claude auth login` yourself and select your existing Claude subscription. Run `claude auth status` to verify the official login. Do not paste tokens, cookies or account credentials into the application.

In Claude Settings → Usage, disable usage credits and automatic reload before enabling execution. The application cannot independently verify that account setting. Confirm it in the application's runtime settings only after checking. Subscription authentication alone does not prove that requests cannot use paid credits.

The runtime checks subscription authentication again before assignments and rejects API-key/provider overrides. It never falls back to separately billed APIs. Quota limits, missing login and unsupported configuration stop affected execution.

## Verification

```sh
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Playwright uses the `playwright/test` entry point. Install the matching browser with `npx playwright install chromium` only if it is absent. Browser installation needs network access. See [PROJECT_STATUS.md](../../PROJECT_STATUS.md) for the checks actually completed; these commands are instructions, not evidence of a successful run.
