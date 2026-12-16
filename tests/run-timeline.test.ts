import { describe, expect, it } from "vitest";
import type { Event, Snapshot, Task, WorkflowRun } from "../src/lib/contracts";
import { duration } from "../src/lib/format";
import { indexRecords, workNumber, workTitle } from "../src/lib/run-archive";
import { runTimeline } from "../src/lib/run-timeline";
import { makeSeed } from "../src/lib/seed";

const base = Date.parse("2026-12-16T10:00:00.000Z");
const at = (seconds: number) => new Date(base + seconds * 1000).toISOString();

function company(
  attempts: [task: string, who: string, from: number, to?: number][],
) {
  const data = { ...makeSeed(), workerOnline: false } as Snapshot;
  const workflow = data.workflows[0];
  const run = {
    id: "run",
    workflowId: workflow.id,
    workflowVersion: 1,
    snapshot: workflow,
    name: workflow.name,
    status: "running",
    nodes: {},
    simulated: false,
    createdAt: at(0),
  } as unknown as WorkflowRun;
  data.runs = [run];
  data.tasks = [...new Set(attempts.map(([id]) => id))].map((id) => {
    const own = attempts.filter(([task]) => task === id);
    return {
      id,
      title: id,
      employeeId: own[0][1],
      runId: "run",
      stage: "production",
      status: "completed",
      attempts: own.length,
      createdAt: at(0),
    } as unknown as Task;
  });
  data.events = attempts
    .flatMap(([taskId, , from, to]) => [
      { type: "task.started", timestamp: at(from), taskId },
      ...(to === undefined
        ? []
        : [{ type: "task.completed", timestamp: at(to), taskId }]),
    ])
    .map((event, n) => ({ ...event, id: `${n}`, message: "" })) as Event[];
  return { data, run };
}

describe("who worked when", () => {
  it("places work in order and keeps a long pause short but labelled", () => {
    const { data, run } = company([
      ["one", "alex", 0, 10],
      ["two", "neha", 10.5, 20],
      ["three", "alex", 620, 640],
    ]);
    const line = runTimeline(indexRecords(data), run);
    expect(line.rows.map((row) => row.employeeId)).toEqual(["alex", "neha"]);
    const [alex, neha] = line.rows;
    expect(alex.bars).toHaveLength(2);
    expect(neha.bars[0].start).toBeGreaterThan(alex.bars[0].end);
    expect(alex.bars[1].end).toBeCloseTo(1);
    expect(line.breaks).toEqual([{ at: expect.any(Number), ms: 600_000 }]);
    // Ten minutes of nothing takes no more room than a thin gap.
    expect(alex.bars[1].start - neha.bars[0].end).toBeLessThan(0.07);
    expect(line.elapsed).toBe(40_000);
    expect(line.effort).toBe(39_500);
  });

  it("never stretches an attempt that nobody is confirming", () => {
    const { data, run } = company([["one", "alex", 0]]);
    data.tasks[0].status = "working";
    const [row] = runTimeline(indexRecords(data, base + 900_000), run).rows;
    expect(row.bars[0]).toMatchObject({ live: false, ms: 0 });
  });

  it("is empty before anything starts", () => {
    const { data, run } = company([]);
    expect(runTimeline(indexRecords(data), run).rows).toEqual([]);
  });

  it("writes durations in words people use", () => {
    expect([200, 8000, 98_000, 7_500_000].map(duration)).toEqual([
      "under 1 s",
      "8 s",
      "1 min 38 s",
      "2 h 5 min",
    ]);
  });
});

describe("telling runs apart", () => {
  it("numbers them by start and names a shared workflow by its project", () => {
    const { data, run } = company([]);
    const later = { ...run, id: "later", createdAt: at(60) };
    data.runs = [later, run];
    data.projects = [{ ...data.projects[0], id: "p", name: "Refund QA" }];
    run.projectId = "p";
    const index = indexRecords(data);
    expect([run, later].map((item) => workNumber(index, item))).toEqual([
      "01",
      "02",
    ]);
    expect(workTitle(index, run)).toBe("Refund QA");
    expect(workTitle(index, { ...run, name: "Refund QA, second try" })).toBe(
      "Refund QA, second try",
    );
    expect(workTitle(index, later)).not.toBe("Refund QA");
  });
});
