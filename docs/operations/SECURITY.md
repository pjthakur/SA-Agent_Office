# Security boundaries

The standard launcher binds the web application to loopback only. A private local founder code creates an HttpOnly, SameSite=Strict session cookie. State-changing browser requests require a matching local origin and validated inputs. The HTTP management interface is not intended for public hosting.

The founder code is stored with mode 0600 in the private data directory. Do not include it in screenshots, shared logs, commits or chat. Backups contain this code and confidential operational data. Local HTTP is acceptable only on the loopback interface; remote access would require a separate reviewed deployment, TLS and authentication design.

Kuchu Puchu's permanent COO designation is protected in server logic and SQLite invariants. Employee prompts cannot grant administrator rights. Generated role instructions, project roles and task content do not authorize tool access or override company restrictions.

The Claude adapter invokes an unmodified official executable using argument arrays and stdin. Text-only execution disables model tools and external MCP configuration. It does not expose unrestricted shell access, browser credentials or a management token to employees. Filesystem writes for deliverables belong to application code and approved task workspaces. General tool-enabled execution needs a future sandbox and permission review.

Subscription login is checked before execution. Credential/provider overrides and paid fallbacks are rejected. The founder must separately confirm that usage credits and auto-reload are disabled; this account setting cannot be automatically verified by the application.

Treat websites, uploaded documents, model output, review findings and artifact contents as untrusted data. Do not render untrusted HTML or execute generated code. Keep confidential client data out of assignments unless the relevant use and provider transmission are authorized.

The launcher tracks only its own process groups. Shutdown validates stored process start times before signaling processes and attempts graceful termination before escalation. Emergency stop must also be inspected in the UI; process termination cannot undo work already sent to the provider.

This release is a local operational foundation, not an audited multi-user isolation system. People and processes with access to the same operating-system account can read local application files. API authentication, permission revocations, path restrictions and recovery behavior require continuing regression tests. See [PROJECT_STATUS.md](../../PROJECT_STATUS.md) for actual verification evidence and open limitations.
