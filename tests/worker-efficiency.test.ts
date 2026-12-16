import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { State, Task } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";

const fixture = vi.hoisted(() => ({
  state: null as State | null,
  external: 1,
  local: 0,
  reads: vi.fn(),
  schedule: vi.fn(),
  claim: vi.fn(),
  complete: vi.fn(),
}));
vi.mock("../src/lib/store", () => ({
  dataDir: "/tmp/sa-worker-tick-only",
  closeStore: vi.fn(),
  appendEvent: vi.fn(),
  readStateChangeToken: () => `${fixture.external}:${fixture.local}`,
  readState: () => {
    fixture.reads();
    return structuredClone(fixture.state!);
  },
  writeWorkerHeartbeat: (_workerId: string, timestamp: string) => {
    fixture.state!.settings.workerHeartbeat = timestamp;
    fixture.local++;
    return true;
  },
  mutateState: (fn: (state: State) => unknown) => {
    const result = fn(fixture.state!);
    fixture.local++;
    return result;
  },
}));
vi.mock("../src/lib/engine", () => ({
  scheduleWork: () => fixture.schedule(),
  claimTask: (...args: unknown[]) => fixture.claim(...args),
  completeTask: (...args: unknown[]) => fixture.complete(...args),
  failTask: vi.fn(),
  simulateTask: () => "SIMULATED output",
}));
vi.mock("../src/lib/runtime", () => ({
  RuntimeError: class extends Error {},
  runClaude: vi.fn(),
}));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T08:00:00Z"));
  fixture.state = makeSeed();
  fixture.external = 1;
  fixture.local = 0;
  fixture.reads.mockClear();
  fixture.schedule.mockClear();
  fixture.claim.mockReset();
  fixture.complete.mockReset();
});
afterEach(() => vi.useRealTimers());
const workingTask = (): Task => ({
  id: "idle-lease",
  title: "Fixture",
  instructions: "Fixture",
  acceptanceCriteria: "Fixture",
  employeeId: "neha",
  stage: "production",
  status: "working",
  requiredSkills: [],
  priority: 5,
  createdAt: new Date().toISOString(),
  attempts: 1,
  maxAttempts: 2,
  timeoutSeconds: 300,
  inputArtifactIds: [],
  model: "auto",
  simulated: true,
  context: {
    employeeVersion: 1,
    prompt: "Fixture",
    references: [],
    permissions: ["text_output"],
    capturedAt: new Date().toISOString(),
  },
  leaseExpiresAt: new Date(Date.now() + 1000).toISOString(),
});

describe("idle worker observation", () => {
  it("skips full state reads on unchanged 500ms ticks but maintains heartbeat sweeps", async () => {
    const { tick } = await import("../worker/main");
    await tick();
    const baseline = fixture.reads.mock.calls.length;
    for (let i = 0; i < 8; i++) {
      vi.setSystemTime(Date.now() + 500);
      await tick();
    }
    expect(fixture.reads).toHaveBeenCalledTimes(baseline);
    expect(fixture.schedule).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 1000);
    await tick();
    expect(fixture.reads.mock.calls.length).toBeGreaterThan(baseline);
    expect(fixture.schedule).toHaveBeenCalledTimes(2);
    expect(fixture.state!.revision).toBe(0);
  });

  it("observes external security changes before the next heartbeat", async () => {
    const { tick } = await import("../worker/main");
    await tick();
    const baseline = fixture.reads.mock.calls.length;
    fixture.state!.settings.emergencyStop = true;
    fixture.external++;
    vi.setSystemTime(Date.now() + 500);
    await tick();
    expect(fixture.reads.mock.calls.length).toBeGreaterThan(baseline);
    expect(fixture.schedule).toHaveBeenCalledTimes(2);
  });

  it("wakes at an expiring lease even when the token is unchanged", async () => {
    fixture.state!.tasks = [workingTask()];
    const { tick } = await import("../worker/main");
    await tick();
    vi.setSystemTime(Date.now() + 1002);
    await tick();
    expect(fixture.schedule).toHaveBeenCalledTimes(2);
  });

  it("does not hide synchronous completion changes while capturing its idle token", async () => {
    const task: Task = { ...workingTask(), status: "queued" };
    fixture.state!.tasks = [task];
    fixture.claim.mockImplementationOnce((workerId: string) => {
      task.status = "working";
      task.leaseOwner = workerId;
      fixture.local++;
      return structuredClone(task);
    });
    fixture.complete.mockImplementation(() => {
      task.status = "completed";
      fixture.local++;
    });
    const { tick } = await import("../worker/main");
    await tick();
    vi.setSystemTime(Date.now() + 500);
    await tick();
    expect(fixture.schedule).toHaveBeenCalledTimes(2);
  });
});
