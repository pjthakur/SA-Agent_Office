// The archive reads records the engine really writes. The Claude process is
// replaced, the database is temporary, and nothing is sent anywhere.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Snapshot } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
import { workflowFixture } from "./support/workflow-fixture";

const fixture = await workflowFixture();
const { store, engine, snapshot, drain } = fixture;
const archive = await import("../src/lib/run-archive");

const index = (patch?: Partial<Snapshot>) =>
  archive.indexRecords(snapshot(patch));
const run = () => store.readState().runs[0];
const start = () =>
  fixture.start({
    people: {
      produce: ["alex", "james"],
      review: ["sarah", "daniel"],
      audit: ["oliver"],
    },
  });

beforeEach(() => fixture.reset());
afterAll(() => fixture.close());

describe("a run that stops at audit", () => {
  beforeEach(() => {
    start();
    // Alex is corrected once and passes review. The auditor never accepts it.
    drain((task, employee) => task.stage === "audit" && employee === "alex");
  });

  it("names the gate, the owner, the rule and the refused version", () => {
    const records = index();
    expect(archive.runOutcome(records, run())).toMatchObject({
      key: "failed",
      label: "Stopped at audit",
    });
    const failure = archive.runFailure(records, run())!;
    expect(failure.node?.type).toBe("audit");
    expect(failure.files).toHaveLength(1);
    expect(failure.files[0]).toMatchObject({ ownerId: "alex", version: 2 });
    expect(failure.files[0].reviews[0].defects[0].description).toBe(
      "Field unit missing",
    );
  });

  it("keeps release unavailable and never reads as approved", () => {
    const release = archive.runRelease(index(), run());
    expect(release.available).toBe(false);
    expect(release.reason).toContain("founder approval was never requested");
  });

  it("nests the correction under the original with both exact versions", () => {
    const records = index();
    const stages = archive.runStages(records, run());
    const produced = stages.find((stage) => stage.node.id === "produce")!;
    expect(produced.threads).toHaveLength(2);
    const thread = produced.threads.find(
      (item) => item.task.employeeId === "alex",
    )!;
    expect(thread.versions.map((item) => [item.version, item.source])).toEqual([
      [1, "original"],
      [2, "correction"],
    ]);
    expect(thread.versions[0].hash).not.toBe(thread.versions[1].hash);
    expect(thread.corrections).toHaveLength(1);
    expect(thread.corrections[0]).toMatchObject({ from: 1, to: 2 });
    expect(thread.corrections[0].requestedBy?.type).toBe("audit");
    // No assignment is lost and none is listed as an unrelated execution.
    const listed = stages.flatMap((stage) => [
      ...stage.threads.flatMap((item) => [
        item.task.id,
        ...item.corrections.map((entry) => entry.task.id),
      ]),
      ...stage.rounds.flatMap((round) =>
        round.reviews.map((entry) => entry.task.id),
      ),
    ]);
    expect(listed.sort()).toEqual(
      store
        .readState()
        .tasks.map((task) => task.id)
        .sort(),
    );
  });

  it("groups repeated reviews into rounds", () => {
    const stages = archive.runStages(index(), run());
    const review = stages.find((stage) => stage.node.id === "review")!;
    const audit = stages.find((stage) => stage.node.id === "audit")!;
    expect(review.rounds.map((round) => round.reviews.length)).toEqual([2, 2]);
    expect(audit.rounds.map((round) => round.reviews.length)).toEqual([1, 1]);
  });
});

describe("approval and release", () => {
  beforeEach(() => {
    start();
    drain(() => false);
  });

  it("separates finished assignments from an approved run", () => {
    expect(
      store.readState().tasks.every((task) => task.status === "completed"),
    ).toBe(true);
    expect(archive.runOutcome(index(), run()).key).toBe("awaiting");
    expect(archive.runRelease(index(), run())).toMatchObject({
      available: false,
      reason: "These files are waiting for your decision.",
    });
  });

  it("offers release only for the exact approved versions", () => {
    engine.resolveApproval(store.readState().approvals[0].id, true);
    engine.scheduleWork();
    expect(archive.runOutcome(index(), run()).key).toBe("approved");
    expect(archive.runRelease(index(), run())).toMatchObject({
      available: true,
      reason: "You approved 2 exact file versions.",
    });
    const changed = snapshot();
    changed.artifacts[0].hash = "0".repeat(64);
    expect(
      archive.runRelease(archive.indexRecords(changed), run()).available,
    ).toBe(false);
  });
});

describe("liveness", () => {
  it("does not describe a run as running without a confirmed lease", () => {
    start();
    engine.scheduleWork();
    const task = engine.claimTask("fixture-worker")!;
    expect(archive.runOutcome(index(), run()).key).toBe("running");
    const offline = index({ workerOnline: false });
    expect(archive.runOutcome(offline, run())).toMatchObject({
      key: "held",
      label: "Not running",
    });
    expect(
      archive.taskOutcome(offline, offline.tasks.get(task.id)!).label,
    ).toBe("Not confirmed");
    const later = archive.indexRecords(snapshot(), Date.now() + 86_400_000);
    expect(archive.runOutcome(later, run()).key).toBe("held");
  });
});

describe("attempt history", () => {
  it("keeps a retry on the original assignment", () => {
    start();
    engine.scheduleWork();
    const task = engine.claimTask("fixture-worker")!;
    engine.failTask(task.id, { kind: "timeout", message: "Fixture timeout" });
    engine.retryTask(task.id);
    drain(() => false);
    const records = index();
    const attempts = archive.taskAttempts(records, records.tasks.get(task.id)!);
    expect(attempts.map((attempt) => [attempt.number, attempt.label])).toEqual([
      [1, "Timed out"],
      [2, "Completed"],
    ]);
  });

  it("says when an early attempt's event was trimmed", () => {
    start();
    drain(() => false);
    const data = snapshot();
    const task = data.tasks[0];
    task.attempts = 3;
    const attempts = archive.taskAttempts(archive.indexRecords(data), task);
    expect(attempts).toHaveLength(3);
    expect(attempts[0].label).toBe("Details no longer kept");
    expect(attempts[2].label).toBe("Completed");
  });
});

describe("folders and filters", () => {
  const none = { query: "", status: "", from: "", to: "" };
  beforeEach(() => {
    start();
    drain(() => false);
    store.mutateState((state) => {
      state.projects.push({
        ...structuredClone(makeSeed().projects[0] ?? {}),
        id: "atlas",
        name: "Atlas labels",
      } as never);
      state.runs[0].projectId = "atlas";
      state.tasks.push({
        ...structuredClone(state.tasks[0]),
        id: "one-off-0000-4000-8000-00000000abcd",
        title: "One-off check",
        runId: undefined,
        nodeId: undefined,
        artifactId: undefined,
      });
    });
  });

  it("gives standalone work a labelled home after the projects", () => {
    const groups = archive.archiveGroups(index());
    expect(groups.map((group) => group.name)).toEqual([
      "Atlas labels",
      "Standalone work",
    ]);
    expect(groups[1].entries[0]).toMatchObject({ kind: "task" });
  });

  it("finds a run by project, name, status or a task id inside it", () => {
    const records = index();
    const groups = archive.archiveGroups(records);
    const find = (patch: object) =>
      archive
        .filterArchive(records, groups, { ...none, ...patch })
        .flatMap((group) => group.entries.map((entry) => entry.kind));
    expect(find({ query: "atlas" })).toEqual(["run"]);
    expect(find({ query: "one-off" })).toEqual(["task"]);
    expect(find({ status: "awaiting" })).toEqual(["run"]);
    expect(find({ status: "approved" })).toEqual([]);
    expect(find({ from: "2999-01-01" })).toEqual([]);
    const inside = store.readState().tasks[1];
    expect(find({ query: archive.shortId(inside.id) })).toEqual(["run"]);
    expect(
      archive.matchingTask(records, run().id, archive.shortId(inside.id))?.id,
    ).toBe(inside.id);
  });
});
