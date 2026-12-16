// Synthetic Production → Review → Audit runs in a temporary database. No model
// request, network call or live company record is involved.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Task, Workflow } from "../src/lib/contracts";

const root = mkdtempSync(join(tmpdir(), "sa-handoffs-"));
process.env.SA_DATA_DIR = join(root, "data");
process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
const store = await import("../src/lib/store");
const engine = await import("../src/lib/engine");
const domain = await import("../src/lib/domain");
const { makeSeed } = await import("../src/lib/seed");

beforeEach(() => {
  store.mutateState((s) => Object.assign(s, makeSeed()));
});
afterAll(() => {
  store.closeStore();
  rmSync(root, { recursive: true, force: true });
});

const state = () => store.readState();
const run = () => state().runs[0];
const artifactBy = (employeeId: string) =>
  state().artifacts.find((a) => a.employeeId === employeeId)!;

function verdicts(
  task: Task,
  rejects: (artifactId: string) => boolean,
  description = "Required field missing",
): string {
  const { reviews } = JSON.parse(engine.simulateTask(task)) as {
    reviews: { artifactId: string }[];
  };
  return JSON.stringify({
    reviews: reviews.map((review) =>
      rejects(review.artifactId)
        ? {
            ...review,
            verdict: "fail",
            score: 30,
            defects: [
              {
                severity: "major",
                description,
                evidence: "SIMULATED evidence",
                correction: "Add the field",
              },
            ],
          }
        : review,
    ),
  });
}
/** Run until idle. `answer` can replace one simulated output. */
function drain(answer?: (task: Task) => string | undefined) {
  for (let i = 0; i < 40; i++) {
    engine.scheduleWork();
    let task: Task | undefined;
    while ((task = engine.claimTask("test-worker")))
      engine.completeTask(task.id, answer?.(task) ?? engine.simulateTask(task));
  }
}
/** Distinct passing reviewers of the artifact's current version, per gate. */
function passes(artifactId: string, nodeId: string): string[] {
  const s = state();
  const file = s.artifacts.find((a) => a.id === artifactId)!;
  return [
    ...new Set(
      s.reviews
        .filter(
          (r) =>
            r.artifactId === file.id &&
            r.artifactVersion === file.version &&
            r.artifactHash === file.hash &&
            r.verdict === "pass" &&
            s.tasks.find((t) => t.id === r.taskId)?.nodeId === nodeId,
        )
        .map((r) => r.reviewerId),
    ),
  ];
}
function rejectOnceAt(nodeId: string, creator: string) {
  const rejected = new Set<string>();
  return (task: Task) => {
    if (task.nodeId !== nodeId || task.stage === "correction") return;
    if (artifactBy(creator).version > 1 || rejected.has(task.employeeId))
      return;
    rejected.add(task.employeeId);
    const target = artifactBy(creator).id;
    return verdicts(task, (id) => id === target);
  };
}

describe("production → review → audit handoffs", () => {
  it("returns an audit correction to independent review before the founder gate", () => {
    engine.startWorkflow("quality-pipeline", { simulated: true });
    drain(rejectOnceAt("audit", "alex"));
    const file = artifactBy("alex");
    expect(file.version).toBe(2);
    expect(passes(file.id, "review").sort()).toEqual([
      "daniel",
      "maya",
      "sarah",
    ]);
    expect(passes(file.id, "audit").sort()).toEqual(["aarav", "oliver"]);
    expect(run().status).toBe("awaiting_approval");
    // Only the corrected file went round again.
    const second = state()
      .tasks.filter((t) => t.stage === "review")
      .slice(3);
    expect(second).toHaveLength(3);
    expect(second.every((t) => t.inputArtifactIds.join() === file.id)).toBe(
      true,
    );
    expect(state().events.some((e) => e.type === "quality.reopened")).toBe(
      true,
    );
    const gate = state().approvals[0];
    expect(gate.artifactVersions?.[file.id]).toBe(2);
    expect(gate.artifactHashes[file.id]).toBe(file.hash);
    expect(Object.values(run().nodes).some((n) => n.error)).toBe(false);
  });

  it("re-reviews a file that changed while the next gate could not be staffed", () => {
    engine.startWorkflow("quality-pipeline", { simulated: true });
    domain.updateEmployee("oliver", { status: "paused" });
    drain();
    expect(run().nodes.audit.status).toBe("blocked");
    engine.reviseArtifact(artifactBy("neha").id, "SIMULATED later revision");
    domain.updateEmployee("oliver", { status: "ready" });
    engine.controlRun(run().id, "resume");
    drain();
    expect(passes(artifactBy("neha").id, "review")).toHaveLength(3);
    expect(passes(artifactBy("neha").id, "audit")).toHaveLength(2);
    expect(run().status).toBe("awaiting_approval");
  });

  it("makes a parallel gate judge a version corrected by its sibling", () => {
    const [start, produce, review, , approval, end] = structuredClone(
      makeSeed().workflows[0],
    ).nodes;
    produce.config = { ...produce.config, count: 1, employeeIds: ["alex"] };
    const gate = (id: string, employeeId: string) => ({
      ...review,
      id,
      config: { ...review.config, count: 1, employeeIds: [employeeId] },
    });
    const workflow: Workflow = {
      ...makeSeed().workflows[0],
      id: "parallel",
      name: "Parallel gates",
      nodes: [
        start,
        produce,
        gate("a", "sarah"),
        gate("b", "daniel"),
        approval,
        end,
      ],
      edges: [
        ["start", "produce"],
        ["produce", "a"],
        ["produce", "b"],
        ["a", "approval"],
        ["b", "approval"],
        ["approval", "end"],
      ].map(([source, target], i) => ({ id: `e${i}`, source, target })),
    };
    engine.startWorkflow(engine.saveWorkflow(workflow).id, { simulated: true });
    drain(rejectOnceAt("b", "alex"));
    const file = artifactBy("alex");
    expect(file.version).toBe(2);
    expect(passes(file.id, "a")).toEqual(["sarah"]);
    expect(passes(file.id, "b")).toEqual(["daniel"]);
    expect(run().status).toBe("awaiting_approval");
  });

  it("keeps sibling corrections when an earlier founder gate must be repeated", () => {
    const base = structuredClone(makeSeed().workflows[0]);
    const [start, produce, review, audit, approval, end] = base.nodes;
    const early = {
      ...structuredClone(approval),
      id: "early",
      label: "Early sign-off",
    };
    const nodes = [start, produce, review, early, audit, approval, end];
    const workflow = engine.saveWorkflow({
      ...base,
      id: "two-gates",
      nodes,
      edges: nodes.slice(1).map((n, i) => ({
        id: `e${i}`,
        source: nodes[i].id,
        target: n.id,
      })),
    });
    engine.startWorkflow(workflow.id, { simulated: true });
    drain();
    const decide = () =>
      engine.resolveApproval(
        state().approvals.find((a) => a.status === "pending")!.id,
        true,
      );
    decide();
    const targets = [artifactBy("alex").id, artifactBy("neha").id];
    drain((task) =>
      task.stage === "audit" && artifactBy("alex").version === 1
        ? verdicts(task, (id) => targets.includes(id))
        : undefined,
    );
    // The first correction withdrew the early sign-off and paused the run.
    expect(run().status).toBe("paused");
    engine.controlRun(run().id, "resume");
    drain();
    expect(run().nodes.early.status).toBe("awaiting_approval");
    decide();
    drain();
    expect(run().nodes.approval.status).toBe("awaiting_approval");
    for (const id of targets) {
      expect(state().artifacts.find((a) => a.id === id)!.version).toBe(2);
      expect(passes(id, "review")).toHaveLength(3);
      expect(passes(id, "audit")).toHaveLength(2);
    }
    const corrections = state().tasks.filter((t) => t.stage === "correction");
    expect(corrections.map((t) => t.status)).toEqual([
      "completed",
      "completed",
    ]);
    const ids = new Set(corrections.map((t) => t.id));
    expect(
      state().events.filter(
        (e) => e.type === "task.cancelled" && ids.has(e.taskId!),
      ),
    ).toEqual([]);
  });

  it("waits for an unavailable creator without spending the correction cycle", () => {
    engine.startWorkflow("quality-pipeline", { simulated: true });
    let paused = false;
    drain((task) => {
      if (task.stage !== "review" || artifactBy("sofia").version > 1) return;
      if (!paused) domain.updateEmployee("sofia", { status: "paused" });
      paused = true;
      return verdicts(task, () => true);
    });
    expect(run().nodes.review).toMatchObject({
      status: "blocked",
      correctionCycle: 0,
    });
    expect(state().tasks.some((t) => t.stage === "correction")).toBe(false);
    domain.updateEmployee("sofia", { status: "ready" });
    engine.controlRun(run().id, "pause");
    engine.controlRun(run().id, "resume");
    drain();
    expect(state().artifacts.map((a) => a.version)).toEqual([2, 2, 2, 2, 2]);
    expect(run().status).toBe("awaiting_approval");
  });

  it("reports a correction that cannot be prepared instead of stalling silently", () => {
    engine.startWorkflow("software-design-review", { simulated: true });
    drain((task) =>
      task.stage === "review"
        ? verdicts(task, () => true, "x".repeat(110_000))
        : undefined,
    );
    expect(run().nodes.review.status).toBe("blocked");
    expect(run().nodes.review.error).toMatch(/Cannot prepare/);
    expect(state().approvals).toHaveLength(0);
  });

  it("blocks the seeded 5/3/2 pipeline when any of its ten people are unavailable", () => {
    domain.updateEmployee("james", { status: "paused" });
    domain.updateEmployee("sofia", { status: "paused" });
    engine.startWorkflow("quality-pipeline", { simulated: true });
    drain();
    expect(run().nodes.produce.status).toBe("blocked");
    expect(run().nodes.produce.error).toMatch(/5 qualified, ready/);
    expect(state().tasks).toHaveLength(0);
  });
});

describe("reviewer independence outside a workflow", () => {
  const standalone = (
    stage: "review" | "audit",
    employeeId: string,
    artifactId: string,
  ) =>
    domain.createTask({
      title: `Standalone ${stage}`,
      instructions: "Assess the supplied file.",
      stage,
      employeeId,
      inputArtifactIds: [artifactId],
      simulated: true,
    });

  it("treats everyone behind a merged file as its author", () => {
    const [start, produce, , , , end] = structuredClone(
      makeSeed().workflows[0],
    ).nodes;
    produce.config = {
      ...produce.config,
      count: 2,
      employeeIds: ["sarah", "daniel"],
    };
    const nodes = [
      start,
      produce,
      {
        ...structuredClone(end),
        id: "merge",
        type: "merge" as const,
        label: "Merged",
      },
      end,
    ];
    const workflow = engine.saveWorkflow({
      ...makeSeed().workflows[0],
      id: "merged",
      nodes,
      edges: nodes.slice(1).map((n, i) => ({
        id: `e${i}`,
        source: nodes[i].id,
        target: n.id,
      })),
    });
    engine.startWorkflow(workflow.id, { simulated: true });
    drain();
    const merged = artifactBy("system");
    expect(() => standalone("review", "sarah", merged.id)).toThrow(
      /independent/,
    );
    expect(standalone("review", "maya", merged.id).employeeId).toBe("maya");
  });

  it("does not let a file's reviewer also audit it", () => {
    domain.createTask({
      title: "Draft",
      instructions: "Write a synthetic draft.",
      employeeId: "alex",
      simulated: true,
    });
    drain();
    const file = artifactBy("alex");
    standalone("review", "maya", file.id);
    drain();
    expect(() => standalone("audit", "maya", file.id)).toThrow(/independent/);
    expect(() => standalone("audit", "alex", file.id)).toThrow(/independent/);
    expect(standalone("audit", "oliver", file.id).employeeId).toBe("oliver");
  });
});

describe("founder approval gate", () => {
  it("releases nothing until the founder decides, through pause and resume", () => {
    engine.startWorkflow("quality-pipeline", { simulated: true });
    drain();
    const gate = state().approvals[0];
    engine.controlRun(run().id, "pause");
    engine.scheduleWork();
    expect(run().status).toBe("paused");
    engine.controlRun(run().id, "resume");
    drain();
    expect(run().status).toBe("awaiting_approval");
    expect(run().nodes.end.status).toBe("pending");
    expect(state().approvals).toHaveLength(1);
    expect(state().artifacts.some((a) => a.status === "approved")).toBe(false);
    expect(engine.resolveApproval(gate.id, true).status).toBe("approved");
    engine.scheduleWork();
    expect(run().status).toBe("completed");
  });

  it("refuses a pending decision recorded without review of the current version", () => {
    engine.startWorkflow("quality-pipeline", { simulated: true });
    drain();
    const gate = state().approvals[0];
    const file = artifactBy("alex");
    // A gate saved before this rule existed could hold an unreviewed version.
    store.mutateState((s) => {
      const reviewTasks = new Set(
        s.tasks.filter((t) => t.stage === "review").map((t) => t.id),
      );
      for (const r of s.reviews)
        if (r.artifactId === file.id && reviewTasks.has(r.taskId))
          r.artifactHash = "0".repeat(64);
    });
    expect(engine.resolveApproval(gate.id, true).status).toBe("invalidated");
    expect(run().status).toBe("paused");
    expect(artifactBy("alex").status).not.toBe("approved");
    engine.controlRun(run().id, "resume");
    drain();
    expect(passes(file.id, "review")).toHaveLength(3);
    const pending = state().approvals.filter((a) => a.status === "pending");
    expect(pending).toHaveLength(1);
    expect(pending[0].id).not.toBe(gate.id);
    expect(() => engine.resolveApproval(gate.id, true)).toThrow(/pending/);
  });
});
