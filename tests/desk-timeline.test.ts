import { describe, expect, it } from "vitest";
import type { Event, Task } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
import {
  attemptDuration,
  deskTimeline,
} from "../src/components/office/desk-timeline";

const instant = (s: number) =>
  new Date(Date.UTC(2026, 11, 9, 11, 0, s)).toISOString();
const task: Task = {
  id: "a",
  employeeId: "alex",
  title: "Simulated desk task",
  stage: "production",
  status: "blocked",
  instructions: "",
  acceptanceCriteria: "",
  requiredSkills: [],
  priority: 1,
  createdAt: instant(0),
  runId: "shared",
  attempts: 2,
  maxAttempts: 3,
  timeoutSeconds: 60,
  inputArtifactIds: [],
  model: "auto",
  simulated: true,
  context: {
    employeeVersion: 1,
    prompt: "",
    permissions: [],
    references: [],
    capturedAt: instant(0),
  },
};
const event = (
  type: string,
  seconds: number,
  fields?: Partial<Event>,
): Event => ({
  id: type + seconds,
  timestamp: instant(seconds),
  type,
  message: type,
  taskId: task.id,
  employeeId: task.employeeId,
  ...fields,
});

describe("Team desk timeline", () => {
  it("correlates attempts by task, keeps per-person events and excludes shared-run events from other desks", () => {
    const data = makeSeed();
    data.tasks = [task, { ...task, id: "other", employeeId: "sarah" }];
    data.events = [
      event("task.created", 0, { employeeId: undefined }),
      event("task.started", 4),
      event("task.timeout", 14),
      event("task.retried", 14),
      event("task.started", 19),
      event("task.network", 25),
      event("task.context", 28, {
        id: "other",
        employeeId: "sarah",
        taskId: "other",
        runId: "shared",
      }),
      event("run.pause", 29, {
        employeeId: undefined,
        taskId: undefined,
        runId: "shared",
      }),
      event("employee.updated", 30, { taskId: undefined }),
      event("task.started", 3, { timestamp: "bad" }),
    ];
    const result = deskTimeline("alex", data);
    expect(result.map((row) => row.title)).toEqual([
      "Employee updated",
      "Connection interrupted",
      "Attempt started",
      "Retry requested",
      "Attempt timed out",
      "Attempt started",
      "Assignment created",
    ]);
    expect(result[1].duration).toBe(6000);
    expect(result[4].duration).toBe(10000);
    expect(result[1].simulated).toBe(true);
    expect(result[0].simulated).toBe(false);
    expect(attemptDuration(6000)).toBe("6s");
    expect(attemptDuration(65000)).toBe("1m 5s");
  });

  it("retains the task creation record when a journal rolls over, without guessing when an old blocker started", () => {
    const result = deskTimeline("alex", {
      ...makeSeed(),
      tasks: [{ ...task, error: "Old permission issue" }],
      events: [],
    });
    expect(result.map((row) => [row.title, row.time])).toEqual([
      ["Assignment created", Date.parse(task.createdAt)],
    ]);
    expect(result[0].duration).toBeUndefined();
  });

  it("relates independent verdicts to both the creator and reviewer and opens the verified file revision", () => {
    const data = makeSeed();
    const firstHash = "a".repeat(64),
      secondHash = "b".repeat(64);
    data.tasks = [
      task,
      { ...task, id: "check", employeeId: "sarah", stage: "review" },
    ];
    data.artifacts = [
      {
        id: "file",
        taskId: "a",
        employeeId: "alex",
        title: "Draft",
        path: "",
        content: "",
        hash: secondHash,
        version: 2,
        priorVersions: [{ version: 1, hash: firstHash }],
        status: "in_review",
        createdAt: instant(1),
        simulated: true,
      },
    ];
    data.reviews = [
      {
        id: "verdict",
        taskId: "check",
        reviewerId: "sarah",
        artifactId: "file",
        artifactHash: firstHash,
        artifactVersion: 1,
        verdict: "blocked",
        score: 48,
        summary: "Evidence missing",
        createdAt: instant(6),
        simulated: true,
        defects: [],
      },
    ];
    data.events = [
      event("review.submitted", 7, { taskId: "check", employeeId: "sarah" }),
    ];
    for (const [person, subjectTask] of [
      ["alex", "a"],
      ["sarah", "check"],
    ]) {
      const result = deskTimeline(person, data);
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        title: "Review blocked",
        task: { id: subjectTask },
        tone: "attention",
        file: { href: `/deliverables/file?version=1&hash=${firstHash}` },
      });
    }
    expect(deskTimeline("aarav", data)).toEqual([]);
    data.reviews[0].artifactHash = "c".repeat(64);
    expect(deskTimeline("alex", data)[0].file).toBeUndefined();
  });
});
