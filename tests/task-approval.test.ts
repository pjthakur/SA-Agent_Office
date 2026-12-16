import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const runtime = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => runtime);

const root = mkdtempSync(join(tmpdir(), "sa-task-approval-"));
process.env.SA_DATA_DIR = join(root, "data");
process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
const { makeSeed } = await import("../src/lib/seed");
const store = await import("../src/lib/store");
const { createTask } = await import("../src/lib/domain");
const { runClaude } = await import("../src/lib/runtime");
const {
  claimTask,
  completeTask,
  resolveApproval,
  reviseArtifact,
  retryTask,
  cancelTask,
  scheduleWork,
} = await import("../src/lib/engine");

beforeEach(() =>
  store.mutateState((state) => {
    Object.assign(state, makeSeed());
  }),
);
afterAll(() => {
  store.closeStore();
  rmSync(root, { recursive: true, force: true });
});

const spec = {
  title: "Campaign brief",
  instructions: "Prepare a sample brief.",
  employeeId: "alex",
  simulated: true,
};
const output = "SIMULATED campaign brief.";

function finishAttempt(id: string) {
  expect(claimTask("fixture-worker")?.id).toBe(id);
  completeTask(id, output);
}

function submit() {
  const task = createTask({ ...spec, requiresApproval: true });
  finishAttempt(task.id);
  const state = store.readState();
  const file = state.artifacts.find((record) => record.taskId === task.id)!;
  const approval = state.approvals.find((record) => record.taskId === task.id)!;
  return { task, file, approval };
}

describe("standalone founder approval", () => {
  it("holds a saved assignment until the founder accepts its exact output", () => {
    const { task, file, approval } = submit();
    expect(approval).toMatchObject({
      taskId: task.id,
      status: "pending",
      artifactIds: [file.id],
      artifactVersions: { [file.id]: 1 },
      artifactHashes: { [file.id]: file.hash },
    });
    expect(file).toMatchObject({ status: "in_review", simulated: true });
    store.closeStore();
    scheduleWork();
    const restored = store.readState();
    expect(
      restored.approvals.filter((record) => record.taskId === task.id),
    ).toHaveLength(1);
    const waiting = restored.tasks.find((record) => record.id === task.id)!;
    expect(waiting.status).toBe("awaiting_approval");
    expect(waiting.leaseOwner).toBeUndefined();
    expect(waiting.leaseExpiresAt).toBeUndefined();
    expect(waiting.completedAt).toBeUndefined();
    expect(
      restored.events.some(
        (e) => e.type === "task.completed" && e.taskId === task.id,
      ),
    ).toBe(false);
    expect(claimTask("another-worker")).toBeUndefined();
    expect(() => retryTask(task.id)).toThrow();
    const decision = resolveApproval(approval.id, true, "Ready to release.");
    expect(store.readState().tasks[0]).toMatchObject({
      status: "completed",
      completedAt: decision.resolvedAt,
    });
    expect(store.readState().artifacts[0].status).toBe("approved");
    expect(() => resolveApproval(approval.id, false)).toThrow(
      /no longer pending/,
    );
  });

  it("requests a fresh decision after rejection and after revising approved identical bytes", () => {
    const { task, file, approval } = submit();
    resolveApproval(approval.id, false, "Please clarify the target audience.");
    expect(store.readState().tasks[0]).toMatchObject({
      status: "blocked",
      error: expect.stringContaining("clarify the target audience"),
    });
    expect(store.readState().artifacts[0].status).toBe("rejected");
    retryTask(task.id);
    finishAttempt(task.id);
    const retried = store.readState();
    expect(retried.artifacts).toHaveLength(1);
    expect(retried.tasks[0].status).toBe("awaiting_approval");
    expect(retried.approvals[0]).toMatchObject({
      status: "rejected",
      artifactVersions: { [file.id]: 1 },
    });
    const second = retried.approvals[1];
    expect(second).toMatchObject({
      status: "pending",
      artifactVersions: { [file.id]: 2 },
      artifactHashes: { [file.id]: file.hash },
    });
    resolveApproval(second.id, true, "Audience confirmed.");
    reviseArtifact(file.id, output);
    const revised = store.readState();
    expect(revised.tasks[0].status).toBe("awaiting_approval");
    expect(revised.tasks[0].completedAt).toBeUndefined();
    expect(revised.approvals[1]).toMatchObject({
      status: "invalidated",
      priorDecision: { status: "approved", reason: "Audience confirmed." },
    });
    expect(revised.approvals[2]).toMatchObject({
      status: "pending",
      artifactVersions: { [file.id]: 3 },
      artifactHashes: { [file.id]: file.hash },
    });
    expect(resolveApproval(revised.approvals[2].id, true).status).toBe(
      "approved",
    );
  });

  it("passes the rejection note and verified previous output on the next worker request", async () => {
    store.mutateState((state) => {
      state.settings.runtimeEnabled = true;
      state.settings.billingConfirmed = true;
    });
    const task = createTask({
      ...spec,
      simulated: false,
      requiresApproval: true,
    });
    finishAttempt(task.id);
    const first = store.readState().approvals[0];
    const file = store.readState().artifacts[0];
    resolveApproval(first.id, false, "Add the rollout date.");
    retryTask(task.id);
    const attempt = claimTask("fixture-worker")!;
    expect(attempt.context).toEqual(task.context);
    expect(attempt.error).toBeUndefined();

    const requests: string[] = [];
    runtime.spawn.mockImplementation((_command: string, args: string[]) => {
      const auth = args.includes("auth");
      const child = Object.assign(new EventEmitter(), {
        stdin: new PassThrough(),
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        kill: vi.fn(),
      });
      if (!auth)
        child.stdin.on("data", (chunk: Buffer) =>
          requests.push(chunk.toString()),
        );
      process.nextTick(() => {
        child.stdout.emit(
          "data",
          Buffer.from(
            JSON.stringify(
              auth
                ? { loggedIn: true, authMethod: "claude.ai" }
                : { subtype: "success", result: "Revised campaign brief." },
            ),
          ),
        );
        child.emit("close", 0);
      });
      return child;
    });
    expect(await runClaude(attempt, new AbortController().signal)).toBe(
      "Revised campaign brief.",
    );
    expect(JSON.parse(requests.join(""))).toMatchObject({
      approvedEmployeeContext: task.context.prompt,
      contextVersion: task.context.employeeVersion,
      assignment: {
        instructions: task.instructions,
        founderRevision: {
          note: "Add the rollout date.",
          rejectedOutput: {
            id: file.id,
            version: 1,
            hash: file.hash,
            content: output,
            truncated: false,
          },
        },
      },
    });
    expect(store.readState().tasks[0].context).toEqual(task.context);
  });

  it("invalidates pending decisions on revision and on cancellation", () => {
    const { task, file, approval } = submit();
    reviseArtifact(file.id, "New campaign brief.");
    const next = store.readState().approvals.at(-1)!;
    expect(next.id).not.toBe(approval.id);
    expect(next.status).toBe("pending");
    expect(() => resolveApproval(approval.id, true)).toThrow(
      /no longer pending/,
    );
    expect(cancelTask(task.id).status).toBe("cancelled");
    expect(store.readState().approvals.at(-1)?.status).toBe("invalidated");
    expect(store.readState().artifacts[0].status).toBe("draft");
    expect(() => resolveApproval(next.id, true)).toThrow(/no longer pending/);
    reviseArtifact(file.id, "Updated archived text.");
    expect(store.readState().tasks[0].status).toBe("cancelled");
    expect(store.readState().approvals).toHaveLength(2);
  });

  it("blocks approval of altered file bytes and allows approval of a newly saved revision", () => {
    const { file, approval } = submit();
    writeFileSync(file.path, "Altered on disk.");
    expect(resolveApproval(approval.id, true).status).toBe("invalidated");
    expect(store.readState().tasks[0].status).toBe("blocked");
    reviseArtifact(file.id, "Replacement for the changed file.");
    const pending = store.readState().approvals.at(-1)!;
    expect(pending.artifactVersions?.[file.id]).toBe(2);
    expect(resolveApproval(pending.id, true).status).toBe("approved");
    expect(store.readState().tasks[0].status).toBe("completed");
  });

  it("completes ordinary assignments immediately and rejects output approval for verdict-only stages", () => {
    const ordinary = createTask(spec);
    finishAttempt(ordinary.id);
    expect(store.readState().tasks[0].status).toBe("completed");
    expect(store.readState().approvals).toHaveLength(0);
    for (const stage of ["review", "audit"]) {
      expect(() =>
        createTask({ ...spec, stage, requiresApproval: true }),
      ).toThrow(/requires a deliverable/);
    }
    expect(store.readState().tasks).toHaveLength(1);
  });
});
