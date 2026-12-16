import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { makeSeed } from "../src/lib/seed";
import type { Snapshot, Task, WorkflowRun } from "../src/lib/contracts";
import { indexRecords } from "../src/lib/run-archive";
import { projectSummaries } from "../src/components/projects/project-summaries";
import Projects from "../src/components/projects/projects";
import TaskBoard from "../src/components/tasks/task-board";
import TaskDialog from "../src/components/tasks/task-dialog";

const nav = vi.hoisted(() => ({ params: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(nav.params),
  usePathname: () => "/tasks",
  useRouter: () => ({ replace: vi.fn() }),
}));
// Render the assignment body without the browser-only dialog portal.
vi.mock("../src/components/common/form-dialog", async (original) => ({
  ...(await original<typeof import("../src/components/common/form-dialog")>()),
  FormDialog: ({
    open,
    children,
  }: {
    open: boolean;
    children: React.ReactNode;
  }) => (open ? children : null),
}));

const createdAt = "2026-12-16T09:00:00.000Z";
const projectId = "sample/1";

function fixture(): Snapshot {
  const data: Snapshot = { ...makeSeed(), workerOnline: false };
  data.projects.push({
    id: projectId,
    name: "Simulated test project",
    objective: "Verify project grouping with simulated records.",
    status: "active",
    createdAt,
  });
  const makeTask = (status: Task["status"]): Task => ({
    id: status,
    title: `Simulated ${status}`,
    instructions: "Test input",
    acceptanceCriteria: "Fixture only",
    requiredSkills: [],
    employeeId: "alex",
    projectId,
    stage: "production",
    status,
    priority: 5,
    createdAt,
    attempts: 1,
    maxAttempts: 2,
    timeoutSeconds: 60,
    inputArtifactIds: [],
    model: "auto",
    context: {
      capturedAt: createdAt,
      employeeVersion: 1,
      prompt: "Test",
      references: [],
      permissions: [],
    },
    simulated: true,
  });
  data.tasks.push(
    makeTask("completed"),
    makeTask("cancelled"),
    makeTask("blocked"),
    makeTask("awaiting_approval"),
    { ...makeTask("failed"), projectId: "other" },
  );
  return data;
}

function board(params: string) {
  nav.params = params;
  return renderToStaticMarkup(
    <TaskBoard data={fixture()} perform={vi.fn()} onCreate={vi.fn()} />,
  );
}

it("links to the same attention group the board displays and keeps simulations explicit", () => {
  const html = renderToStaticMarkup(
    <Projects data={fixture()} onCreate={vi.fn()} onTask={vi.fn()} />,
  );
  expect(html).toContain("1 of 3 complete, 1 cancelled");
  expect(html).toContain("4 simulated");
  expect(html).toContain("2 need attention");
  const path = "projectId=sample%2F1&amp;lane=attention";
  expect(html).toContain(`href="/tasks?${path}"`);
  const result = board(path.replace("&amp;", "&"));
  expect(result).toContain("2 assignments");
  expect(result).toContain(`href="/tasks/blocked?${path}"`);
  expect(result).toContain(`href="/tasks/awaiting_approval?${path}"`);
  expect(result.match(/data-slot="task-card"/g)).toHaveLength(2);
  expect(result.match(/data-slot="task-column"/g)).toHaveLength(1);
  expect(result).not.toContain("Simulated failed");
});

it("prefers an exact status over a conflicting column and ignores invalid columns", () => {
  const result = board("status=blocked&lane=closed");
  expect(result).toContain('href="/tasks/blocked?status=blocked"');
  expect(result.match(/data-slot="task-card"/g)).toHaveLength(1);
  expect(board("lane=unknown").match(/data-slot="task-column"/g)).toHaveLength(
    4,
  );
});

function failedAssignment(attempts: number, runStatus?: WorkflowRun["status"]) {
  const data = fixture();
  const task = data.tasks.find((item) => item.status === "failed")!;
  task.attempts = attempts;
  if (runStatus) {
    const snapshot = data.workflows[0];
    task.runId = "simulated-run";
    data.runs.push({
      id: task.runId,
      name: "Simulated retry",
      workflowId: snapshot.id,
      workflowVersion: snapshot.version,
      snapshot,
      status: runStatus,
      nodes: {},
      simulated: true,
      createdAt,
    });
  }
  return renderToStaticMarkup(
    <TaskDialog
      task={task}
      data={data}
      index={indexRecords(data)}
      suffix=""
      perform={vi.fn()}
      onClose={vi.fn()}
    />,
  );
}

it("shows the retry limit instead of offering a third attempt", () => {
  expect(failedAssignment(1)).toContain("Retry assignment");
  const exhausted = failedAssignment(2);
  expect(exhausted).not.toContain("Retry assignment");
  expect(exhausted).toContain("Retry limit reached");
  expect(exhausted).toContain("Cancel assignment");
});

it("allows recovery of a failed workflow but not a cancelled or completed one", () => {
  expect(failedAssignment(1, "failed")).toContain("Retry assignment");
  for (const state of ["completed", "cancelled"] as const) {
    const ended = failedAssignment(1, state);
    expect(ended).not.toContain("Retry assignment");
    expect(ended).toContain("This workflow has ended");
  }
});

it("finds the earliest dated open milestone in its own project", () => {
  const data = fixture();
  const next = {
    id: "next",
    projectId,
    title: "Simulated review",
    status: "open" as const,
    dueDate: "2027-01-10",
    description: "",
    createdAt,
  };
  data.milestones = [
    { ...next, id: "later", dueDate: "2027-02-01" },
    { ...next, id: "done", status: "reached", dueDate: "2027-01-01" },
    { ...next, id: "undated", dueDate: null },
    next,
    { ...next, id: "another", projectId: "other", dueDate: "2027-01-01" },
  ];
  expect(projectSummaries(data)[0].next).toEqual(next);
});
