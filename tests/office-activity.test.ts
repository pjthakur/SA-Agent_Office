import { describe, expect, it } from "vitest";
import { makeSeed } from "../src/lib/seed";
import type { Task } from "../src/lib/contracts";
import {
  officeActivity,
  officeMotion,
} from "../src/components/office/office-activity";

const employee = makeSeed().employees.find((e) => e.id === "alex")!;
const task = (patch: Partial<Task> = {}): Task =>
  ({
    id: "recorded-task",
    employeeId: employee.id,
    title: "Recorded assignment",
    stage: "production",
    status: "working",
    simulated: false,
    createdAt: "2026-12-09T00:00:00.000Z",
    leaseOwner: "test-worker",
    leaseExpiresAt: "2099-01-01T00:00:00.000Z",
    context: { permissions: ["text_output"] },
    ...patch,
  }) as Task;
const live = {
  workerOnline: true,
  runtimeEnabled: true,
  billingConfirmed: true,
};

describe("office activity evidence and motion", () => {
  it.each([
    ["production", "writing"],
    ["correction", "revising"],
    ["review", "reviewing"],
    ["audit", "auditing"],
  ] as const)(
    "maps observed %s execution to its physical %s pose",
    (stage, kind) => {
      const activity = officeActivity(employee, [task({ stage })], live);
      expect(activity.kind).toBe(kind);
      expect(activity.animate).toBe(true);
      expect(activity.genuineWorking).toBe(true);
    },
  );
  it("suppresses stale working motion when the worker is offline or the lease has expired", () => {
    for (const options of [
      { workerOnline: false },
      { workerOnline: true, now: 1000 },
    ]) {
      const activity = officeActivity(
        employee,
        [task({ leaseExpiresAt: new Date(500).toISOString() })],
        options,
      );
      expect(activity.kind).toBe("last_recorded");
      expect(activity.animate).toBe(false);
      expect(activity.genuineWorking).toBe(false);
    }
  });
  it("never animates simulation on a live floor, but supports an explicitly enabled preview without genuine presence", () => {
    const simulated = task({ simulated: true });
    const live = officeActivity(employee, [simulated], { workerOnline: true });
    const preview = officeActivity(employee, [simulated], {
      workerOnline: true,
      simulationPreview: true,
    });
    expect(live.simulated).toBe(true);
    expect(live.animate).toBe(false);
    expect(preview.simulated).toBe(true);
    expect(preview.animate).toBe(true);
    expect(preview.genuineWorking).toBe(false);
  });
  it.each([
    "queued",
    "paused",
    "awaiting_approval",
    "blocked",
    "quota_limited",
    "failed",
  ] as const)("keeps recorded %s work stationary", (status) => {
    const activity = officeActivity(employee, [task({ status })], {
      workerOnline: true,
    });
    expect(activity.kind).toBe(status);
    expect(activity.animate).toBe(false);
  });
  it("does not portray completed work, suspended staff or executives as executing", () => {
    expect(officeActivity(employee, [task({ status: "completed" })]).kind).toBe(
      "idle",
    );
    expect(
      officeActivity({ ...employee, status: "suspended" }, [task()]).animate,
    ).toBe(false);
    expect(officeActivity({ ...employee, kind: "dot" }, [task()]).animate).toBe(
      false,
    );
  });
  it("varies actual work poses while keeping reduced-motion and idle transforms stable", () => {
    const working = officeActivity(employee, [task()], live);
    expect(officeMotion(working, 0.2)).not.toEqual(officeMotion(working, 1.1));
    expect(officeMotion(working, 0.2, 0, true)).toEqual(
      officeMotion(working, 1.1, 0, true),
    );
    const idle = officeActivity(employee, []);
    expect(officeMotion(idle, 0.2)).toEqual(officeMotion(idle, 1.1));
  });
  it("prefers confirmed work over a newer stale working record without hiding the live assignment", () => {
    const oldLive = task({
      id: "confirmed",
      createdAt: "2026-12-08T00:00:00.000Z",
    });
    const newStale = task({
      id: "expired",
      createdAt: "2026-12-09T00:00:00.000Z",
      leaseExpiresAt: "2026-12-08T00:00:00.000Z",
    });
    const activity = officeActivity(employee, [newStale, oldLive], {
      ...live,
      now: Date.parse("2026-12-09T00:00:00.000Z"),
    });
    expect(activity.taskId).toBe("confirmed");
    expect(activity.genuineWorking).toBe(true);
  });
});
