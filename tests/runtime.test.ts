import {
  mkdtempSync,
  rmSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareAttemptDirectory } from "../src/lib/runtime";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../src/lib/contracts";
import {
  buildClaudeArgs,
  classifyRuntimeError,
  getRuntimeHealth,
  parseClaudeResult,
  redactRuntimeText,
  runClaude,
  sanitizeEnvironment,
} from "../src/lib/runtime";

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(),
  readState: vi.fn(),
  workspaceDir: "/tmp/sa-runtime-unit-workspaces",
}));
vi.mock("node:child_process", () => ({ spawn: mocks.spawn }));
vi.mock("../src/lib/store", () => ({
  readState: mocks.readState,
  get workspaceDir() {
    return mocks.workspaceDir;
  },
}));

beforeEach(() => {
  mocks.spawn.mockReset();
  mocks.readState.mockReset();
});

const task = {
  id: "task-1",
  employeeId: "alex",
  title: "Untrusted $(touch /tmp/example)",
  instructions: "--dangerously-skip-permissions",
  model: "auto",
  chosenModel: "sonnet",
  context: { prompt: "Role context", permissions: [] },
  simulated: false,
} as unknown as Task;

describe("subscription-only runtime boundary", () => {
  it("preserves each attempt’s private output across retries and reopening", () => {
    const root = mkdtempSync(join(tmpdir(), "sa-attempt-test-"));
    try {
      const workspace = realpathSync(root);
      const first = prepareAttemptDirectory(root, { ...task, attempts: 1 });
      writeFileSync(
        join(first, "partial-output.txt"),
        "Simulated incomplete output",
        { mode: 0o600 },
      );
      const second = prepareAttemptDirectory(root, { ...task, attempts: 2 });
      expect(second).toBe(join(workspace, "alex", "task-1", "attempt-2"));
      expect(prepareAttemptDirectory(root, { ...task, attempts: 1 })).toBe(
        first,
      );
      expect(readFileSync(join(first, "partial-output.txt"), "utf8")).toBe(
        "Simulated incomplete output",
      );
      expect(() =>
        prepareAttemptDirectory(root, { ...task, attempts: 0 }),
      ).toThrow(/valid attempt/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("copies only basic environment data and drops credentials, proxies and executable hooks", () => {
    const env = sanitizeEnvironment({
      HOME: "/Users/founder",
      PATH: "/usr/bin",
      TMPDIR: "/tmp",
      LANG: "en_US.UTF-8",
      ANTHROPIC_API_KEY: "example-secret",
      ANTHROPIC_AUTH_TOKEN: "example-secret",
      ANTHROPIC_BASE_URL: "https://example.invalid",
      CLAUDE_CODE_OAUTH_TOKEN: "example-secret",
      CLAUDE_CODE_USE_BEDROCK: "1",
      CLAUDE_CONFIG_DIR: "/other-login",
      NODE_OPTIONS: "--require=/tmp/unknown.js",
      HTTPS_PROXY: "https://example.invalid",
      AWS_PROFILE: "billable",
    });
    expect(env.HOME).toBe("/Users/founder");
    expect(env.PATH).toBe("/usr/bin");
    expect(Object.keys(env).some((key) => key.startsWith("ANTHROPIC_"))).toBe(
      false,
    );
    expect(env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    expect(env.CLAUDE_CODE_USE_BEDROCK).toBeUndefined();
    expect(env.CLAUDE_CONFIG_DIR).toBeUndefined();
    expect(env.NODE_OPTIONS).toBeUndefined();
    expect(env.HTTPS_PROXY).toBeUndefined();
    expect(env.AWS_PROFILE).toBeUndefined();
    expect(env.DISABLE_EXTRA_USAGE_COMMAND).toBe("1");
  });

  it("passes the OS username through and nothing else new", () => {
    const env = sanitizeEnvironment({
      HOME: "/Users/founder",
      PATH: "/usr/bin",
      USER: "founder",
      LOGNAME: "founder",
      SHELL: "/bin/zsh",
      ANTHROPIC_API_KEY: "example-secret",
      ANTHROPIC_AUTH_TOKEN: "example-secret",
      CLAUDE_CODE_OAUTH_TOKEN: "example-secret",
    });
    expect(env.USER).toBe("founder");
    expect(Object.keys(env).sort()).toEqual([
      "CLAUDE_CODE_MAX_RETRIES",
      "CLAUDE_CODE_SAFE_MODE",
      "DISABLE_ERROR_REPORTING",
      "DISABLE_EXTRA_USAGE_COMMAND",
      "DISABLE_TELEMETRY",
      "HOME",
      "NODE_ENV",
      "PATH",
      "USER",
    ]);
    // The name is never guessed when the host does not supply one.
    expect(
      sanitizeEnvironment({ HOME: "/Users/founder" }).USER,
    ).toBeUndefined();
  });

  it("gives the status probe and execution the same username, and sends nothing when signed out", async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "sa-runtime-env-")));
    const originalWorkspace = mocks.workspaceDir;
    mocks.workspaceDir = root;
    vi.stubEnv("USER", "founder");
    vi.stubEnv("ANTHROPIC_API_KEY", "example-secret");
    vi.stubEnv("CLAUDE_CODE_OAUTH_TOKEN", "example-secret");
    let signedIn = true;
    // The CLI is mocked throughout: no process starts and no request is sent.
    mocks.spawn.mockImplementation((_command: string, args: string[]) => {
      const child = Object.assign(new EventEmitter(), {
        stdin: new PassThrough(),
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        kill: vi.fn(),
      });
      const output = args.includes("--print")
        ? { subtype: "success", result: "Synthetic deliverable" }
        : { loggedIn: signedIn, authMethod: signedIn ? "claude.ai" : "none" };
      process.nextTick(() => {
        child.stdout.emit(
          "data",
          Buffer.from(
            args.includes("--version") ? "2.1.340" : JSON.stringify(output),
          ),
        );
        child.emit("close", args.includes("status") && !signedIn ? 1 : 0);
      });
      return child;
    });
    const leased = { ...task, status: "working", attempts: 1 };
    mocks.readState.mockReturnValue({
      settings: { runtimeEnabled: true, billingConfirmed: true },
      tasks: [leased],
      approvals: [],
      employees: [
        {
          id: "alex",
          kind: "claude",
          status: "ready",
          permissions: [],
          history: [{ version: 1, config: { effort: "medium" } }],
        },
      ],
    });
    const work = {
      ...leased,
      context: { ...task.context, employeeVersion: 1 },
    } as unknown as Task;
    const signal = new AbortController().signal;
    const printed = () =>
      mocks.spawn.mock.calls.filter(([, args]) => args.includes("--print"));
    try {
      expect((await getRuntimeHealth()).loggedIn).toBe(true);
      expect(await runClaude(work, signal)).toBe("Synthetic deliverable");
      expect(printed()).toHaveLength(1);
      for (const [, , options] of mocks.spawn.mock.calls) {
        expect(options.env.USER).toBe("founder");
        expect(JSON.stringify(options.env)).not.toContain("example-secret");
      }
      const probes = mocks.spawn.mock.calls.filter(([, args]) =>
        args.includes("status"),
      );
      expect(probes).toHaveLength(2);
      for (const [, args] of probes)
        expect(args).toEqual([
          "--safe-mode",
          "--restricted",
          "--setting-sources",
          "",
          "auth",
          "status",
        ]);

      signedIn = false;
      expect((await getRuntimeHealth()).subscriptionVerified).toBe(false);
      await expect(runClaude(work, signal)).rejects.toMatchObject({
        kind: "auth",
      });
      expect(printed()).toHaveLength(1);
    } finally {
      vi.unstubAllEnvs();
      mocks.workspaceDir = originalWorkspace;
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("disables every tool and implicit integration without unsafe permission bypass or paid fallback", () => {
    const args = buildClaudeArgs(task);
    expect(args[args.indexOf("--tools") + 1]).toBe("");
    expect(args[args.indexOf("--permission-mode") + 1]).toBe("dontAsk");
    expect(args[args.indexOf("--mcp-config") + 1]).toBe('{"mcpServers":{}}');
    expect(args[args.indexOf("--setting-sources") + 1]).toBe("");
    expect(args).toContain("--restricted");
    expect(args).toContain("--safe-mode");
    expect(args).not.toContain("--dangerously-skip-permissions");
    expect(args).not.toContain("--fallback-model");
    expect(args).not.toContain("--bare");
    expect(args).not.toContain("--permission-prompts");
    // Employee/task content goes on stdin, never into command arguments.
    expect(args.join(" ")).not.toContain(task.title);
    expect(args.join(" ")).not.toContain(task.instructions);
  });

  it("rejects arbitrary model arguments", () => {
    expect(() =>
      buildClaudeArgs({
        ...task,
        chosenModel: "--dangerously-skip-permissions",
      }),
    ).toThrow("supported");
  });

  it("distinguishes subscription exhaustion, context limits, auth, network and permission failures", () => {
    expect(
      classifyRuntimeError("You have hit your weekly usage limit").kind,
    ).toBe("quota");
    expect(classifyRuntimeError("Context window limit exceeded").kind).toBe(
      "context",
    );
    expect(classifyRuntimeError("max_turns exceeded").kind).toBe("context");
    expect(
      classifyRuntimeError("authentication_failed: login expired").kind,
    ).toBe("auth");
    expect(classifyRuntimeError("ECONNRESET").kind).toBe("network");
    expect(classifyRuntimeError("Permission denied for tool").kind).toBe(
      "permission",
    );
    expect(classifyRuntimeError("operation timeout").kind).toBe("timeout");
    expect(classifyRuntimeError("unknown failure").kind).toBe("runtime");
  });

  it("accepts only a successful CLI result envelope and never mistakes accounting estimates for a deliverable", () => {
    expect(
      parseClaudeResult(
        JSON.stringify({
          subtype: "success",
          is_error: false,
          result: '{"reviews":[]}',
          total_cost_usd: 12,
        }),
      ),
    ).toBe('{"reviews":[]}');
    expect(() =>
      parseClaudeResult(
        JSON.stringify({
          subtype: "error_during_execution",
          is_error: true,
          errors: ["rate_limit_error"],
        }),
      ),
    ).toThrow(/usage or rate limit/);
    expect(() => parseClaudeResult("not-json")).toThrow(/unreadable/);
    expect(() =>
      parseClaudeResult(JSON.stringify({ total_cost_usd: 12 })),
    ).toThrow(/without a deliverable/);
  });

  it("redacts account addresses and recognizable credentials from captured output", () => {
    const text = redactRuntimeText(
      'Contact person@example.com; Authorization: Bearer abc123; sk-ant-abcdefghijklmnopqrstuvwxyz; "refresh_token":"secret123"',
    );
    expect(text).not.toContain("person@example.com");
    expect(text).not.toContain("abc123");
    expect(text).not.toContain("sk-ant-");
    expect(text).not.toContain("secret123");
  });

  it("blocks genuine requests before invoking the CLI unless the founder enabled and confirmed spending settings", async () => {
    mocks.readState.mockReturnValue({
      settings: { runtimeEnabled: false, billingConfirmed: false },
    });
    await expect(
      runClaude(task, new AbortController().signal),
    ).rejects.toMatchObject({ kind: "permission" });
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it("never routes a simulation through the genuine adapter", async () => {
    await expect(
      runClaude({ ...task, simulated: true }, new AbortController().signal),
    ).rejects.toThrow(/simulation adapter/);
    expect(mocks.readState).not.toHaveBeenCalled();
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it("uses only version and auth probes for health, sanitizes account metadata, and does not claim verified billing", async () => {
    mocks.spawn.mockImplementation((_command: string, args: string[]) => {
      const child = Object.assign(new EventEmitter(), {
        stdin: new PassThrough(),
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        kill: vi.fn(),
      });
      process.nextTick(() => {
        child.stdout.emit(
          "data",
          Buffer.from(
            args.includes("--version")
              ? "2.1.251 (Claude Code)"
              : JSON.stringify({
                  loggedIn: true,
                  authMethod: "claude.ai",
                  email: "private@example.com",
                  access_token: "never-display-this",
                }),
          ),
        );
        child.emit("close", 0);
      });
      return child;
    });
    const health = await getRuntimeHealth();
    expect(health).toMatchObject({
      installed: true,
      version: "2.1.251",
      loggedIn: true,
      subscriptionVerified: true,
      billingVerified: false,
    });
    expect(JSON.stringify(health)).not.toContain("private@example.com");
    expect(JSON.stringify(health)).not.toContain("never-display-this");
    expect(mocks.spawn).toHaveBeenCalledTimes(2);
    for (const call of mocks.spawn.mock.calls) {
      expect(call[1]).not.toContain("--print");
      expect(call[1]).not.toContain("-p");
      expect(call[2]).toMatchObject({ shell: false });
    }
  });
});
