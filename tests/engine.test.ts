import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Artifact, Task, Workflow } from "../src/lib/contracts";

const testRoot = mkdtempSync(join(tmpdir(), "sa-engine-"));
process.env.SA_DATA_DIR = join(testRoot, "data");
process.env.SA_WORKSPACE_DIR = join(testRoot, "workspaces");
const store = await import("../src/lib/store");
const engine = await import("../src/lib/engine");
const { makeSeed } = await import("../src/lib/seed");

beforeEach(() => {
  store.mutateState((s) => Object.assign(s, makeSeed()));
});
afterAll(() => {
  store.closeStore();
  rmSync(testRoot, { recursive: true, force: true });
});

function simpleWorkflow(
  reviewCount = 1,
  policy: "unanimous" | "majority" = "unanimous",
  maxCorrections = 1,
): Workflow {
  const base = structuredClone(makeSeed().workflows[0]);
  base.id = "test-workflow";
  base.name = "Independent quality test";
  base.nodes = base.nodes.filter((n) => n.type !== "audit");
  const production = base.nodes.find((n) => n.type === "assignment")!;
  production.config.count = 1;
  production.config.employeeIds = ["alex"];
  const review = base.nodes.find((n) => n.type === "review")!;
  review.config.count = reviewCount;
  review.config.employeeIds = ["sarah", "daniel", "maya"].slice(0, reviewCount);
  review.config.approvalPolicy = policy;
  review.config.maxCorrections = maxCorrections;
  base.edges = base.nodes.slice(1).map((n, i) => ({
    id: `edge-${i}`,
    source: base.nodes[i].id,
    target: n.id,
  }));
  return base;
}
function startSimple(
  reviewCount = 1,
  policy: "unanimous" | "majority" = "unanimous",
  maxCorrections = 1,
) {
  const workflow = engine.saveWorkflow(
    simpleWorkflow(reviewCount, policy, maxCorrections),
  );
  return engine.startWorkflow(workflow.id, { simulated: true });
}
function claim() {
  const task = engine.claimTask("test-worker");
  expect(task).toBeDefined();
  return task!;
}
function reviewOutput(
  task: Task,
  verdict: "pass" | "fail" | "blocked" = "pass",
  severity: "minor" | "major" | "critical" = "major",
) {
  const s = store.readState();
  return JSON.stringify({
    reviews: task.inputArtifactIds.map((aid) => {
      const artifact = s.artifacts.find((a) => a.id === aid)!;
      return {
        artifactId: artifact.id,
        artifactVersion: artifact.version,
        artifactHash: artifact.hash,
        verdict,
        score: verdict === "pass" ? 92 : 30,
        summary:
          verdict === "pass"
            ? "SIMULATED exact-version assessment."
            : "SIMULATED required field is missing.",
        defects:
          verdict === "fail"
            ? [
                {
                  severity,
                  description: "Required field missing",
                  evidence: "Sample has no id field",
                  correction: "Add the required id field",
                },
              ]
            : [],
      };
    }),
  });
}
function drain(maxIterations = 50) {
  for (let i = 0; i < maxIterations; i++) {
    engine.scheduleWork();
    let task;
    while ((task = engine.claimTask("test-worker")))
      engine.completeTask(task.id, engine.simulateTask(task));
  }
}
function artifactFor(task: Task): Artifact {
  return store.readState().artifacts.find((a) => a.taskId === task.id)!;
}

describe("durable workflow execution", () => {
  it("seeds nine staffable business templates without changing the original quality pipeline", () => {
    const seed = makeSeed();
    expect(seed.workflows).toHaveLength(10);
    expect(seed.workflows[0].id).toBe("quality-pipeline");
    for (const workflow of seed.workflows.slice(1)) {
      expect(engine.validateWorkflow(workflow)).toEqual([]);
      const production = workflow.nodes.find(
        (node) => node.type === "assignment",
      )!;
      expect(production.config.count).toBe(1);
      expect(production.config.instructions).toMatch(/supplied project brief/);
      const creators = new Set(production.config.employeeIds);
      const review = workflow.nodes.find((node) => node.type === "review")!;
      expect(
        review.config.employeeIds.every(
          (employeeId) => !creators.has(employeeId),
        ),
      ).toBe(true);
      expect(workflow.nodes.some((node) => node.type === "approval")).toBe(
        true,
      );
      const run = engine.startWorkflow(workflow.id, { simulated: true });
      drain();
      expect(
        store.readState().runs.find((candidate) => candidate.id === run.id)
          ?.status,
      ).toBe("awaiting_approval");
      const approval = store
        .readState()
        .approvals.find((candidate) => candidate.runId === run.id)!;
      engine.resolveApproval(
        approval.id,
        true,
        "Simulated template test only.",
      );
      engine.scheduleWork();
      expect(
        store.readState().runs.find((candidate) => candidate.id === run.id)
          ?.status,
      ).toBe("completed");
    }
  });

  it("validates disconnected graphs, duplicate ids and cycles before execution", () => {
    const workflow = simpleWorkflow();
    expect(engine.validateWorkflow(workflow)).toEqual([]);
    workflow.edges.push({ id: "cycle", source: "review", target: "produce" });
    expect(engine.validateWorkflow(workflow).join(" ")).toMatch(/cycle/);
    expect(() => engine.saveWorkflow(workflow)).toThrow(/cycle/);
  });

  it("executes the five-creator, three-reviewer, two-auditor pipeline with genuine files and a founder gate", () => {
    const run = engine.startWorkflow("quality-pipeline", { simulated: true });
    drain();
    let state = store.readState();
    expect(state.tasks.filter((t) => t.stage === "production")).toHaveLength(5);
    expect(state.tasks.filter((t) => t.stage === "review")).toHaveLength(3);
    expect(state.tasks.filter((t) => t.stage === "audit")).toHaveLength(2);
    expect(state.reviews).toHaveLength(25);
    expect(state.artifacts).toHaveLength(5);
    for (const artifact of state.artifacts)
      expect(readFileSync(artifact.path, "utf8")).toContain("SIMULATED");
    expect(state.runs.find((r) => r.id === run.id)?.status).toBe(
      "awaiting_approval",
    );
    expect(state.artifacts.every((a) => a.status !== "approved")).toBe(true);
    engine.resolveApproval(
      state.approvals[0].id,
      true,
      "Fixture approved for testing only.",
    );
    engine.scheduleWork();
    state = store.readState();
    expect(state.runs[0].status).toBe("completed");
    expect(state.artifacts.every((a) => a.status === "approved")).toBe(true);
    const creators = new Set(
      state.tasks
        .filter((t) => t.stage === "production")
        .map((t) => t.employeeId),
    );
    const reviewers = new Set(
      state.tasks.filter((t) => t.stage === "review").map((t) => t.employeeId),
    );
    expect(
      state.tasks
        .filter((t) => t.stage === "review" || t.stage === "audit")
        .every((t) => !creators.has(t.employeeId)),
    ).toBe(true);
    expect(
      state.tasks
        .filter((t) => t.stage === "audit")
        .every((t) => !reviewers.has(t.employeeId)),
    ).toBe(true);
  });

  it("claims tasks once, respects global concurrency and retains a stable run snapshot", () => {
    const run = engine.startWorkflow("quality-pipeline", { simulated: true });
    engine.scheduleWork();
    const first = claim(),
      second = claim();
    expect(first.id).not.toBe(second.id);
    expect([first.priority, second.priority]).toEqual([2, 2]);
    expect(engine.claimTask("another-worker")).toBeUndefined();
    const original = store.readState().runs.find((r) => r.id === run.id)!
      .snapshot.name;
    const changed = structuredClone(store.readState().workflows[0]);
    changed.name = "Updated template";
    engine.saveWorkflow(changed);
    expect(store.readState().runs[0].snapshot.name).toBe(original);
    engine.completeTask(first.id, engine.simulateTask(first));
    expect(() => engine.completeTask(first.id, "duplicate")).toThrow(/lease/);
  });

  it("claims by the priority saved in each run and offers spare slots to other runs", () => {
    const definition = store.readState().workflows[0];
    const low = engine.saveWorkflow({
      ...definition,
      settings: { priority: 8 },
    });
    const first = engine.startWorkflow(low.id, { simulated: true });
    const urgent = engine.saveWorkflow({
      ...low,
      settings: { priority: 0, maxConcurrent: 1 },
    });
    const second = engine.startWorkflow(urgent.id, {
      simulated: true,
      expectedVersion: urgent.version,
    });
    engine.saveWorkflow({
      ...urgent,
      settings: { priority: 10, maxConcurrent: 2 },
    });

    engine.scheduleWork();
    const urgentTask = claim();
    expect(urgentTask).toMatchObject({ runId: second.id, priority: 0 });
    const other = claim();
    expect(other).toMatchObject({ runId: first.id, priority: 8 });
    expect(engine.claimTask("another-worker")).toBeUndefined();
    engine.completeTask(urgentTask.id, engine.simulateTask(urgentTask));
    expect(claim()).toMatchObject({ runId: second.id, priority: 0 });
    engine.controlRun(first.id, "cancel");
    engine.controlRun(second.id, "cancel");
    expect(store.readState().workflows[0].settings).toEqual({
      priority: 10,
      maxConcurrent: 2,
    });
  });

  it("honors a saved run's concurrency limit across simultaneous worker claims and process restarts", async () => {
    const workflow = engine.saveWorkflow({
      ...store.readState().workflows[0],
      settings: { maxConcurrent: 1 },
    });
    const run = engine.startWorkflow(workflow.id, { simulated: true });
    engine.scheduleWork();
    const workers = ["first-worker", "second-worker"].map((worker) =>
      promisify(execFile)(process.execPath, [
        "--import",
        "tsx",
        "-e",
        "const { claimTask } = require('./src/lib/engine.ts'); console.log(claimTask(process.argv[1])?.id ?? 'idle');",
        worker,
      ]),
    );
    const replies = (await Promise.all(workers)).map(({ stdout }) =>
      stdout.trim(),
    );
    expect(replies.filter((id) => id === "idle")).toHaveLength(1);
    store.closeStore();
    const state = store.readState();
    const working = state.tasks.filter(
      (task) => task.runId === run.id && task.status === "working",
    );
    expect(working).toHaveLength(1);
    expect(replies).toContain(working[0].id);
    expect(working[0].priority).toBe(2);
    expect(engine.claimTask("third-worker")).toBeUndefined();
    engine.completeTask(working[0].id, engine.simulateTask(working[0]));
    expect(claim().runId).toBe(run.id);
  });

  it("blocks rather than silently assigning reviewers to their own work", () => {
    const workflow = simpleWorkflow();
    workflow.nodes.find((n) => n.type === "review")!.config.employeeIds = [
      "alex",
    ];
    const saved = engine.saveWorkflow(workflow);
    engine.startWorkflow(saved.id, { simulated: true });
    engine.scheduleWork();
    const creator = claim();
    engine.completeTask(creator.id, engine.simulateTask(creator));
    engine.scheduleWork();
    const s = store.readState();
    expect(s.runs[0].nodes.review.status).toBe("blocked");
    expect(s.tasks.filter((t) => t.stage === "review")).toHaveLength(0);
    expect(s.runs[0].nodes.review.error).toMatch(/qualified.*independent/);
  });

  it("requires review capability even when the visual node omits explicit required skills", () => {
    const workflow = simpleWorkflow();
    workflow.nodes.find((n) => n.type === "review")!.config.employeeIds = [
      "sofia",
    ];
    const saved = engine.saveWorkflow(workflow);
    engine.startWorkflow(saved.id, { simulated: true });
    engine.scheduleWork();
    const creator = claim();
    engine.completeTask(creator.id, "SIMULATED source");
    engine.scheduleWork();
    expect(store.readState().runs[0].nodes.review.status).toBe("blocked");
    expect(
      store.readState().tasks.filter((t) => t.stage === "review"),
    ).toHaveLength(0);
  });

  it("blocks oversized review input without rolling back unrelated scheduler work", () => {
    startSimple();
    engine.scheduleWork();
    const creator = claim();
    engine.completeTask(creator.id, "x".repeat(19000));
    engine.scheduleWork();
    const state = store.readState();
    expect(state.runs[0].nodes.review.status).toBe("blocked");
    expect(state.runs[0].nodes.review.error).toMatch(/18|split|partial|large/i);
    expect(state.tasks.filter((t) => t.stage === "review")).toHaveLength(0);
    expect(state.tasks.find((t) => t.id === creator.id)?.status).toBe(
      "completed",
    );
  });

  it("corrects only rejected artifacts and re-reviews the revised version", () => {
    const definition = engine.saveWorkflow({
      ...simpleWorkflow(),
      settings: { priority: 7 },
    });
    engine.startWorkflow(definition.id, { simulated: true });
    engine.scheduleWork();
    const creator = claim();
    engine.completeTask(creator.id, "Original fixture with missing field.");
    engine.scheduleWork();
    const reviewer = claim();
    engine.completeTask(reviewer.id, reviewOutput(reviewer, "fail"));
    engine.scheduleWork();
    const correction = claim();
    expect(correction.stage).toBe("correction");
    expect(correction.employeeId).toBe(creator.employeeId);
    const artifactId = correction.artifactId!;
    const priorPath = store
      .readState()
      .artifacts.find((a) => a.id === artifactId)!.path;
    engine.completeTask(
      correction.id,
      'Corrected SIMULATED fixture: {"id":"sample-1"}',
    );
    engine.scheduleWork();
    const reReview = claim();
    expect(reReview.stage).toBe("review");
    expect(
      reReview.context.references.some((r) =>
        r.startsWith(`artifact:${artifactId}:v2:`),
      ),
    ).toBe(true);
    engine.completeTask(reReview.id, reviewOutput(reReview));
    engine.scheduleWork();
    const state = store.readState();
    expect(state.tasks.filter((t) => t.stage === "production")).toHaveLength(1);
    expect(state.artifacts).toHaveLength(1);
    expect(state.artifacts[0].version).toBe(2);
    expect(readFileSync(priorPath, "utf8")).toContain("missing field");
    expect(state.reviews.map((r) => r.artifactVersion)).toEqual([1, 2]);
    expect(state.tasks.every((task) => task.priority === 7)).toBe(true);
    expect(state.runs[0].status).toBe("awaiting_approval");
  });

  it("stops after the configured correction bound", () => {
    startSimple(1, "unanimous", 0);
    engine.scheduleWork();
    let task = claim();
    engine.completeTask(task.id, "SIMULATED output");
    engine.scheduleWork();
    task = claim();
    engine.completeTask(task.id, reviewOutput(task, "fail"));
    engine.scheduleWork();
    expect(store.readState().runs[0].status).toBe("failed");
    expect(
      store.readState().tasks.filter((t) => t.stage === "correction"),
    ).toHaveLength(0);
  });

  it("supports majority approval without treating it as a guarantee of correctness", () => {
    startSimple(3, "majority", 0);
    engine.scheduleWork();
    let task = claim();
    engine.completeTask(task.id, "SIMULATED output");
    engine.scheduleWork();
    const verdicts = ["pass", "pass", "fail"] as const;
    for (const verdict of verdicts) {
      task = claim();
      engine.completeTask(task.id, reviewOutput(task, verdict));
    }
    engine.scheduleWork();
    expect(store.readState().runs[0].status).toBe("awaiting_approval");
  });

  it("blocks critical defects even when a majority passes", () => {
    startSimple(3, "majority", 0);
    engine.scheduleWork();
    let task = claim();
    engine.completeTask(task.id, "SIMULATED output");
    engine.scheduleWork();
    for (const verdict of ["pass", "pass", "fail"] as const) {
      task = claim();
      engine.completeTask(task.id, reviewOutput(task, verdict, "critical"));
    }
    engine.scheduleWork();
    expect(store.readState().runs[0].status).toBe("failed");
    expect(store.readState().approvals).toHaveLength(0);
  });

  it("rejects a stale or self-selected artifact hash instead of recording a verdict", () => {
    startSimple();
    engine.scheduleWork();
    let task = claim();
    engine.completeTask(task.id, "SIMULATED first version");
    engine.scheduleWork();
    task = claim();
    const stale = reviewOutput(task);
    engine.reviseArtifact(
      task.inputArtifactIds[0],
      "SIMULATED replacement version",
    );
    expect(() => engine.completeTask(task.id, stale)).toThrow(/changed/);
    expect(store.readState().reviews).toHaveLength(0);
  });

  it("invalidates pending and approved founder decisions when artifact content changes", () => {
    startSimple();
    drain();
    let state = store.readState();
    const approval = state.approvals[0];
    const file = state.artifacts[0];
    expect(approval.artifactVersions?.[file.id]).toBe(file.version);
    // Historical pending gates only saved the digest. A decision also records the version inspected.
    store.mutateState((s) => {
      delete s.approvals[0].artifactVersions;
    });
    const decision = engine.resolveApproval(
      approval.id,
      true,
      "Fixture release note.",
    );
    expect(decision.artifactVersions?.[file.id]).toBe(file.version);
    engine.scheduleWork();
    engine.reviseArtifact(
      state.artifacts[0].id,
      "SIMULATED material revision after release",
    );
    state = store.readState();
    expect(state.approvals[0].status).toBe("invalidated");
    expect(state.approvals[0].priorDecision).toEqual({
      status: "approved",
      reason: "Fixture release note.",
      resolvedAt: decision.resolvedAt,
    });
    expect(state.approvals[0].invalidatedAt).toBeTruthy();
    expect(state.artifacts[0].status).toBe("draft");
    expect(state.runs[0].status).toBe("paused");
  });

  it("requires new reviews and audits after an approved artifact changes, preserving unrelated verdicts", () => {
    const run = engine.startWorkflow("quality-pipeline", { simulated: true });
    drain();
    let state = store.readState();
    engine.resolveApproval(state.approvals[0].id, true);
    engine.scheduleWork();
    const changed = state.artifacts[0];
    engine.reviseArtifact(
      changed.id,
      "SIMULATED material revision, version two.",
    );
    engine.controlRun(run.id, "resume");
    engine.scheduleWork();
    state = store.readState();
    expect(state.approvals.filter((a) => a.status === "pending")).toHaveLength(
      0,
    );
    const queued = state.tasks.filter((t) => t.status === "queued");
    expect(queued).toHaveLength(3);
    expect(
      queued.every(
        (t) =>
          t.stage === "review" &&
          t.inputArtifactIds.length === 1 &&
          t.inputArtifactIds[0] === changed.id,
      ),
    ).toBe(true);
    drain();
    state = store.readState();
    expect(state.tasks).toHaveLength(15);
    expect(state.reviews).toHaveLength(30);
    expect(state.approvals.filter((a) => a.status === "pending")).toHaveLength(
      1,
    );
    expect(
      state.approvals.filter((a) => a.status === "invalidated"),
    ).toHaveLength(1);
    expect(state.runs[0].status).toBe("awaiting_approval");
    expect(state.artifacts.find((a) => a.id === changed.id)?.status).not.toBe(
      "approved",
    );
  });

  it("cannot resurrect a cancelled run through its pending approval", () => {
    const run = startSimple();
    drain();
    const approval = store.readState().approvals[0];
    engine.controlRun(run.id, "cancel");
    expect(store.readState().approvals[0].status).toBe("invalidated");
    expect(() => engine.resolveApproval(approval.id, true)).toThrow(/pending/);
    expect(store.readState().runs[0].status).toBe("cancelled");
    expect(store.readState().artifacts[0].status).not.toBe("approved");
  });

  it("does not resume a founder-rejected workflow by toggling pause", () => {
    const run = startSimple();
    drain();
    engine.resolveApproval(
      store.readState().approvals[0].id,
      false,
      "Requires a revised objective.",
    );
    expect(() => engine.controlRun(run.id, "pause")).toThrow(/ended/);
    expect(() => engine.controlRun(run.id, "resume")).toThrow(/ended/);
    expect(store.readState().runs[0].status).toBe("failed");
  });

  it("detects tampered files before founder approval", () => {
    startSimple();
    drain();
    const state = store.readState();
    writeFileSync(state.artifacts[0].path, "unaudited external edit");
    const result = engine.resolveApproval(state.approvals[0].id, true);
    expect(result.status).toBe("invalidated");
    expect(store.readState().artifacts[0].status).not.toBe("approved");
    expect(store.readState().runs[0].status).toBe("paused");
  });

  it("preserves tasks when paused and cancels active execution on emergency stop", () => {
    const run = startSimple();
    engine.scheduleWork();
    engine.controlRun(run.id, "pause");
    expect(engine.claimTask("worker")).toBeUndefined();
    engine.controlRun(run.id, "resume");
    const task = claim();
    engine.updateSettings({ emergencyStop: true });
    expect(store.readState().tasks.find((t) => t.id === task.id)?.status).toBe(
      "cancelled",
    );
    expect(engine.claimTask("worker")).toBeUndefined();
    expect(store.readState().events).toContainEqual(
      expect.objectContaining({
        type: "task.cancelled",
        taskId: task.id,
        employeeId: task.employeeId,
        message: expect.stringMatching(/emergency stop/i),
      }),
    );
    expect(() => engine.completeTask(task.id, "late output")).toThrow(/lease/);
    expect(store.readState().artifacts).toHaveLength(0);
  });

  it("pauses on quota without destroying pending work, then resumes only explicitly", () => {
    engine.startWorkflow("quality-pipeline", { simulated: true });
    engine.scheduleWork();
    const task = claim();
    engine.failTask(task.id, {
      kind: "quota",
      message: "SIMULATED included allowance exhausted",
    });
    expect(store.readState().settings.paused).toBe(true);
    expect(
      store.readState().tasks.filter((t) => t.status === "queued"),
    ).toHaveLength(4);
    expect(engine.claimTask("worker")).toBeUndefined();
    engine.updateSettings({ paused: false });
    const retry = claim();
    expect(retry.id).toBe(task.id);
    expect(retry.attempts).toBe(2);
    expect(store.readState().events).toContainEqual(
      expect.objectContaining({
        type: "task.requeued",
        taskId: task.id,
        employeeId: task.employeeId,
      }),
    );
  });

  it("never automatically relaunches an expired lease", () => {
    startSimple();
    engine.scheduleWork();
    const task = claim();
    store.mutateState((s) => {
      s.tasks.find((t) => t.id === task.id)!.leaseExpiresAt = new Date(
        Date.now() - 1000,
      ).toISOString();
    });
    engine.scheduleWork();
    expect(store.readState().tasks.find((t) => t.id === task.id)?.status).toBe(
      "blocked",
    );
    expect(engine.claimTask("worker")).toBeUndefined();
    engine.retryTask(task.id);
    expect(claim().id).toBe(task.id);
  });

  it("excludes still-active process identities while an explicit retry waits for termination", () => {
    startSimple();
    engine.scheduleWork();
    const task = claim();
    store.mutateState((s) => {
      s.tasks.find((t) => t.id === task.id)!.leaseExpiresAt = new Date(
        Date.now() - 1000,
      ).toISOString();
    });
    engine.scheduleWork();
    engine.retryTask(task.id);
    expect(engine.claimTask("test-worker", [task.id])).toBeUndefined();
    expect(engine.claimTask("test-worker")?.id).toBe(task.id);
  });

  it("revoking billing confirmation always disables runtime without requiring an extra flag", () => {
    engine.updateSettings({ billingConfirmed: true, runtimeEnabled: true });
    expect(store.readState().settings.runtimeEnabled).toBe(true);
    engine.updateSettings({ billingConfirmed: false });
    expect(store.readState().settings.runtimeEnabled).toBe(false);
    expect(store.readState().settings.billingConfirmed).toBe(false);
    expect(() => engine.updateSettings({ runtimeEnabled: true })).toThrow(
      /credits/,
    );
  });

  it("persists state across connection restarts and blocks real work once billing confirmation is revoked", () => {
    const workflow = engine.saveWorkflow(simpleWorkflow());
    engine.updateSettings({ billingConfirmed: true, runtimeEnabled: true });
    store.mutateState((s) => {
      s.settings.workerHeartbeat = new Date().toISOString();
    });
    engine.startWorkflow(workflow.id, {
      simulated: false,
      subscriptionVerified: true,
    });
    engine.scheduleWork();
    expect(store.readState().tasks).toHaveLength(1);
    engine.updateSettings({ billingConfirmed: false });
    expect(engine.claimTask("worker")).toBeUndefined();
    expect(() => engine.updateSettings({ runtimeEnabled: true })).toThrow(
      /credits/,
    );
    const before = store.readState();
    store.closeStore();
    expect(store.readState().tasks).toEqual(before.tasks);
  });

  it("explains deterministic routing and rejects genuine work in the simulator", () => {
    const state = store.readState();
    expect(
      engine.routeModel(
        {
          model: "auto",
          stage: "audit",
          title: "Final audit",
          instructions: "",
          attempts: 0,
        },
        state,
      ).model,
    ).toBe("opus");
    expect(
      engine.routeModel(
        {
          model: "haiku",
          stage: "audit",
          title: "Final audit",
          instructions: "",
          attempts: 0,
        },
        state,
      ).reason,
    ).toMatch(/Explicit task/);
    startSimple();
    engine.scheduleWork();
    const task = claim();
    expect(() => engine.simulateTask({ ...task, simulated: false })).toThrow(
      /genuine/,
    );
  });
});
