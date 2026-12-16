import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  dependenciesSatisfied,
  MAX_TASK_DEPENDENCIES,
  taskDependencies,
} from "../src/lib/task-dependencies";

const root = mkdtempSync(join(tmpdir(), "sa-dependencies-"));
process.env.SA_DATA_DIR = join(root, "data");
process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
const { makeSeed } = await import("../src/lib/seed");
const store = await import("../src/lib/store");
const { createProject, createTask } = await import("../src/lib/domain");
const { claimTask, completeTask, failTask, resolveApproval, retryTask } =
  await import("../src/lib/engine");
const { changeTaskQueue } = await import("../src/lib/task-queue");

beforeEach(() => {
  store.mutateState((state) => Object.assign(state, makeSeed()));
});
afterAll(() => {
  store.closeStore();
  rmSync(root, { recursive: true, force: true });
});

const fixture = {
  title: "Simulated assignment",
  employeeId: "alex",
  instructions: "Write a simulated test note.",
  simulated: true,
};

describe("assignment dependencies", () => {
  it("leases unrelated work while waiting on every prerequisite, then honors the dependent's queue priority", () => {
    const project = createProject({
      name: "Simulated project",
      objective: "Verify a cross-project handoff.",
    });
    const source = createTask({
      ...fixture,
      projectId: project.id,
      priority: 9,
    });
    const held = createTask({ ...fixture, hold: true });
    const target = createTask({
      ...fixture,
      employeeId: "neha",
      priority: 0,
      dependsOn: [source.id, held.id, source.id],
    });
    expect(target.dependsOn).toEqual([source.id, held.id]);
    const independent = createTask({ ...fixture, priority: 7 });
    expect(claimTask("worker")?.id).toBe(independent.id);
    completeTask(independent.id, "Simulated independent note.");
    expect(claimTask("worker")?.id).toBe(source.id);
    expect(claimTask("worker")).toBeUndefined();
    completeTask(source.id, "Simulated first prerequisite.");
    store.closeStore();

    const waiting = store.readState();
    const tasksById = new Map(waiting.tasks.map((task) => [task.id, task]));
    expect(
      taskDependencies(target, tasksById).map(({ task }) => task?.status),
    ).toEqual(["completed", "held"]);
    expect(dependenciesSatisfied(target, tasksById)).toBe(false);
    expect(claimTask("worker")).toBeUndefined();
    expect(store.readState().revision).toBe(waiting.revision);

    changeTaskQueue({ id: held.id, mode: "queue" });
    expect(claimTask("worker")?.id).toBe(held.id);
    expect(claimTask("worker")).toBeUndefined();
    completeTask(held.id, "Simulated second prerequisite.");
    createTask({ ...fixture, priority: 6 });
    expect(claimTask("worker")).toMatchObject({ id: target.id, attempts: 1 });
  });

  it("keeps a failed prerequisite pending across retry and preserves the dependent's manual hold", () => {
    const upstream = createTask(fixture);
    const target = createTask({
      ...fixture,
      employeeId: "neha",
      hold: true,
      dependsOn: [upstream.id],
    });
    expect(claimTask("worker")?.id).toBe(upstream.id);
    failTask(upstream.id, { kind: "runtime", message: "Simulated failure." });
    changeTaskQueue({ id: target.id, mode: "queue" });
    expect(claimTask("worker")).toBeUndefined();
    expect(
      store.readState().tasks.find((t) => t.id === target.id),
    ).toMatchObject({ status: "queued", attempts: 0 });
    changeTaskQueue({ id: target.id, mode: "hold" });
    retryTask(upstream.id);
    expect(claimTask("worker")?.id).toBe(upstream.id);
    completeTask(upstream.id, "Simulated successful retry.");
    expect(claimTask("worker")).toBeUndefined();
    changeTaskQueue({ id: target.id, mode: "queue" });
    expect(claimTask("worker")?.id).toBe(target.id);
  });

  it("releases a dependent only after the founder accepts the upstream deliverable", () => {
    const upstream = createTask({ ...fixture, requiresApproval: true });
    const target = createTask({
      ...fixture,
      priority: 0,
      employeeId: "neha",
      dependsOn: [upstream.id],
    });
    expect(claimTask("worker")?.id).toBe(upstream.id);
    completeTask(upstream.id, "Simulated first draft.");
    expect(claimTask("worker")).toBeUndefined();
    const pending = () =>
      store
        .readState()
        .approvals.find(
          (item) => item.taskId === upstream.id && item.status === "pending",
        )!;
    resolveApproval(pending().id, false, "Correct the example.");
    expect(claimTask("worker")).toBeUndefined();
    retryTask(upstream.id);
    expect(claimTask("worker")?.id).toBe(upstream.id);
    completeTask(upstream.id, "Simulated corrected draft.");
    expect(claimTask("worker")).toBeUndefined();
    resolveApproval(pending().id, true);
    expect(claimTask("worker")).toMatchObject({ id: target.id, attempts: 1 });
  });

  it("keeps a dependent waiting on a cancelled or missing task", () => {
    const upstream = createTask(fixture);
    const target = createTask({
      ...fixture,
      employeeId: "neha",
      dependsOn: [upstream.id],
    });
    expect(claimTask("worker")?.id).toBe(upstream.id);
    failTask(upstream.id, {
      kind: "cancelled",
      message: "Simulated cancellation.",
    });
    expect(claimTask("worker")).toBeUndefined();
    store.mutateState((state) => {
      state.tasks = state.tasks.filter((task) => task.id !== upstream.id);
    });
    expect(taskDependencies(target, new Map())).toEqual([
      { id: upstream.id, task: undefined },
    ]);
    expect(claimTask("worker")).toBeUndefined();
  });

  it("rejects invalid dependency selections atomically and continues executing older tasks", () => {
    const legacy = createTask(fixture);
    const revision = store.readState().revision;
    for (const invalid of [
      ["unknown"],
      [""],
      [42],
      Array(MAX_TASK_DEPENDENCIES + 1).fill(legacy.id),
    ]) {
      expect(() => createTask({ ...fixture, dependsOn: invalid })).toThrow();
    }
    expect(store.readState().revision).toBe(revision);
    expect(legacy.dependsOn).toBeUndefined();
    expect(dependenciesSatisfied(legacy, new Map())).toBe(true);
    expect(claimTask("worker")?.id).toBe(legacy.id);
  });
});
