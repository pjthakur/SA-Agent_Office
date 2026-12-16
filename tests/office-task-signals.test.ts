import { describe, expect, it } from "vitest";
import { officeTaskSignals } from "../src/components/office/office-task-signals";
import type { Approval, SnapshotArtifact, Task } from "../src/lib/contracts";

const createdAt = "2026-12-10T09:00:00.000Z";
function task(id: string, patch: Partial<Task> = {}): Task {
  return {
    id,
    title: `Simulated assignment ${id}`,
    employeeId: "writer",
    instructions: "Write a simulated test note.",
    acceptanceCriteria: "Save the test note.",
    status: "queued",
    stage: "production",
    requiredSkills: [],
    inputArtifactIds: [],
    priority: 5,
    createdAt,
    model: "auto",
    simulated: true,
    attempts: 0,
    maxAttempts: 2,
    timeoutSeconds: 30,
    context: {
      employeeVersion: 1,
      prompt: "Test fixture",
      references: [],
      permissions: ["text_output"],
      capturedAt: createdAt,
    },
    ...patch,
  };
}

const draft = task("draft", {
  requiresApproval: true,
  status: "awaiting_approval",
  artifactId: "file",
});
const output: SnapshotArtifact = {
  id: "file",
  taskId: draft.id,
  employeeId: draft.employeeId,
  title: "Simulated note",
  hash: "a".repeat(64),
  version: 2,
  status: "in_review",
  simulated: true,
  createdAt,
};
const gate: Approval = {
  id: "decision",
  taskId: draft.id,
  title: draft.title,
  status: "pending",
  artifactIds: [output.id],
  artifactVersions: { [output.id]: output.version },
  artifactHashes: { [output.id]: output.hash },
  createdAt,
};

describe("office desk task signals", () => {
  it("shows each unmet prerequisite across colleagues and projects, including unavailable records", () => {
    const upstream = task("research", {
      employeeId: "researcher",
      projectId: "sources",
      status: "held",
    });
    const cancelled = task("cancelled", { status: "cancelled" });
    const completed = task("done", { status: "completed" });
    const next = task("write", {
      projectId: "reports",
      dependsOn: [completed.id, upstream.id, cancelled.id, "missing"],
    });
    const second = task("urgent", { priority: 0, dependsOn: [upstream.id] });
    const signals = officeTaskSignals([
      next,
      upstream,
      cancelled,
      completed,
      second,
    ]);
    expect([...signals.keys()]).toEqual(["writer"]);
    expect(signals.get("writer")?.waiting).toEqual([
      { task: second, prerequisites: [{ id: upstream.id, task: upstream }] },
      {
        task: next,
        prerequisites: [
          { id: upstream.id, task: upstream },
          { id: cancelled.id, task: cancelled },
          { id: "missing", task: undefined },
        ],
      },
    ]);
    expect(
      officeTaskSignals([second, { ...upstream, status: "completed" }]).size,
    ).toBe(0);
  });

  it("preserves both reasons for attention on a colleague with other work in progress", () => {
    const running = task("in-progress", {
      status: "working",
      leaseOwner: "worker",
      leaseExpiresAt: "2099-01-01T00:00:00Z",
    });
    const waiting = task("follow-up", { dependsOn: [draft.id] });
    const signals = officeTaskSignals(
      [running, waiting, draft],
      [gate],
      [output],
    );
    expect(signals.get("writer")).toEqual({
      waiting: [
        { task: waiting, prerequisites: [{ id: draft.id, task: draft }] },
      ],
      approvals: [{ task: draft, approval: gate, output }],
    });
    const approved = { ...draft, status: "completed" as const };
    expect(
      officeTaskSignals(
        [running, waiting, approved],
        [{ ...gate, status: "approved" }],
        [output],
      ).size,
    ).toBe(0);
    const rejected = {
      ...draft,
      status: "blocked" as const,
      error: "Founder requested changes.",
    };
    const afterRejection = officeTaskSignals(
      [running, waiting, rejected],
      [{ ...gate, status: "rejected" }],
      [output],
    );
    expect(afterRejection.get("writer")).toEqual({
      waiting: [
        { task: waiting, prerequisites: [{ id: draft.id, task: rejected }] },
      ],
      approvals: [],
    });
  });

  it("keeps a manual hold, stopped assignment and completed assignment out of prerequisite waiting", () => {
    const tasks = (
      [
        "held",
        "paused",
        "working",
        "blocked",
        "failed",
        "quota_limited",
        "awaiting_approval",
        "completed",
        "cancelled",
      ] as const
    ).map((status) => task(status, { status, dependsOn: ["missing"] }));
    expect(officeTaskSignals([...tasks, task("ordinary")]).size).toBe(0);
  });

  it("requires a pending standalone decision for this task and its own output", () => {
    const unrelated: Approval[] = [
      { ...gate, taskId: undefined, runId: "workflow" },
      { ...gate, taskId: "other" },
      { ...gate, status: "invalidated" },
      { ...gate, artifactIds: ["different"] },
      { ...gate, artifactIds: ["file", "different"] },
    ];
    for (const record of unrelated)
      expect(officeTaskSignals([draft], [record], [output]).size).toBe(0);
    expect(
      officeTaskSignals(
        [draft],
        [gate, { ...gate, id: "new-decision", status: "rejected" }],
        [output],
      ).size,
    ).toBe(0);
    expect(
      officeTaskSignals([{ ...draft, status: "cancelled" }], [gate], [output])
        .size,
    ).toBe(0);
    expect(
      officeTaskSignals(
        [{ ...draft, requiresApproval: undefined }],
        [gate],
        [output],
      ).size,
    ).toBe(0);
    expect(officeTaskSignals([draft]).size).toBe(0);
  });

  it("withholds the reviewable output when its owner, version or hash no longer matches", () => {
    for (const file of [
      { ...output, taskId: "other-task" },
      { ...output, employeeId: "other-colleague" },
      { ...output, version: 3 },
      { ...output, hash: "b".repeat(64) },
    ]) {
      const desk = officeTaskSignals([draft], [gate], [file]).get("writer");
      expect(desk?.approvals).toEqual([
        { task: draft, approval: gate, output: undefined },
      ]);
    }
    expect(
      officeTaskSignals([draft], [gate]).get("writer")?.approvals[0].output,
    ).toBeUndefined();
    const unversioned = { ...gate, artifactVersions: undefined };
    expect(
      officeTaskSignals([draft], [unversioned], [output]).get("writer")
        ?.approvals[0].output,
    ).toBeUndefined();
  });
});
