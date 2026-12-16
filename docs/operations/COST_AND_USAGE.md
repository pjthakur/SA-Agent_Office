# Cost and usage

Additional expenditure is restricted to zero. The application uses local SQLite, filesystem storage and free software. It does not install a separately billed AI API client, purchase credits or use a paid fallback.

Real employee requests use the official Claude Code CLI signed in through `claude.ai`. Current official guidance says this execution can consume Claude plan limits: https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan . The exact subscription entitlement and model availability remain account dependent.

Claude usage credits can continue requests beyond included limits at additional cost. Before enabling the runtime, the founder must disable usage credits and auto-reload in Claude Settings → Usage and explicitly confirm that check. No documented CLI flag independently verifies this setting. The application's confirmation is a manual safeguard, not provider billing telemetry. See https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans .

The runtime fails closed for missing subscription login or credential/provider overrides. Do not inject `ANTHROPIC_API_KEY`, cloud-provider switches, OAuth tokens or alternate gateways. Never bypass a provider limit, rotate accounts or silently switch billing sources.

Registered employees are records, not permanently running sessions. Scheduling, provisioning from existing templates, status updates and office rendering do not consume model requests. Concurrency is bounded and should start conservatively. Reserve capacity for personal Claude use.

Unavailable subscription balance, reset-time and token telemetry must remain labeled unavailable. Any CLI API-equivalent cost estimate is not evidence of actual additional expenditure. Simulated runs are not genuine Claude activity. Command compression measurements describe saved output bytes; they do not prove equal subscription savings.

Authentication was signed out during initial inspection. Genuine execution and account billing verification therefore remain incomplete until performed with the founder's own account.
