import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const root = mkdtempSync(join(tmpdir(), "sa-task-queue-"));
process.env.SA_DATA_DIR = join(root, "data");
process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
const { makeSeed } = await import("../src/lib/seed");
const store = await import("../src/lib/store");
const { createTask, updateEmployee } = await import("../src/lib/domain");
const { claimTask, retryTask } = await import("../src/lib/engine");
const { changeTaskQueue } = await import("../src/lib/task-queue");

beforeEach(() =>
  store.mutateState((state) => {
    Object.assign(state, makeSeed());
  }),
);
afterAll(() => {
  store.closeStore();
  rmSync(root, { recursive: true, force: true });
});

const settings = {
  title: "Queue fixture",
  instructions: "Produce a simulated brief.",
  employeeId: "alex",
  simulated: true,
};

describe("founder queue controls", () => {
  it("holds work across reopening and leases released assignments by priority", () => {
    const held = createTask({ ...settings, hold: true });
    expect(held.status).toBe("held");
    store.closeStore();
    expect(claimTask("fixture-worker")).toBeUndefined();
    createTask({ ...settings, priority: 1 });
    const release = {
      id: held.id,
      mode: "queue",
      priority: 0,
      expectedPriority: 5,
    };
    expect(changeTaskQueue(release).status).toBe("queued");
    const revision = store.readState().revision;
    changeTaskQueue(release);
    expect(store.readState().revision).toBe(revision);
    expect(claimTask("fixture-worker")?.id).toBe(held.id);
    expect(() => changeTaskQueue({ id: held.id, mode: "hold" })).toThrow(
      /queued or held/,
    );
    expect(
      store.readState().tasks.find((item) => item.id === held.id)?.status,
    ).toBe("working");
    expect(
      store
        .readState()
        .events.filter((event) => event.taskId === held.id)
        .map((event) => event.type),
    ).toEqual([
      "task.created",
      "task.held",
      "task.priority_changed",
      "task.queued",
      "task.started",
    ]);
  });
  it("preserves held work on stale edits and enforces revocations before release", () => {
    const task = createTask(settings);
    expect(changeTaskQueue({ id: task.id, mode: "hold" }).status).toBe("held");
    expect(() => retryTask(task.id)).toThrow();
    changeTaskQueue({ id: task.id, priority: 7, expectedPriority: 5 });
    const revision = store.readState().revision;
    expect(() =>
      changeTaskQueue({
        id: task.id,
        mode: "queue",
        priority: 0,
        expectedPriority: 5,
      }),
    ).toThrow(/another session/);
    expect(() => changeTaskQueue({ id: task.id, priority: 11 })).toThrow();
    expect(store.readState().revision).toBe(revision);
    expect(store.readState().tasks[0]).toMatchObject({
      status: "held",
      priority: 7,
    });
    updateEmployee("alex", { permissions: [] });
    expect(store.readState().tasks[0].status).toBe("cancelled");
    expect(() => changeTaskQueue({ id: task.id, mode: "queue" })).toThrow(
      /queued or held/,
    );
  });
});
