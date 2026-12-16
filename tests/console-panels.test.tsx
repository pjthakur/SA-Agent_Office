import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Review, Snapshot, Task, WorkflowRun } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
import { indexRecords } from "../src/lib/run-archive";

const navigation = vi.hoisted(() => ({ query: "run=console-run" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(navigation.query),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/dynamic", () => ({
  default: () => () => <div data-client-only="office" />,
}));
import OperationsConsole from "../src/components/console/operations-console";
import Workflows from "../src/components/workflows/workflows";
import {
  AssignmentsPanel,
  DeliverablesPanel,
  ProgressPanel,
  QualityPanel,
} from "../src/components/console/console-panels";

let data: Snapshot;
let run: WorkflowRun;
const stamp = "2026-12-16T10:00:00.000Z";
function task(id: string, employeeId = "alex"): Task {
  return {
    id,
    title: `Fixture ${id}`,
    instructions: "Illustrative supplied-input test only.",
    acceptanceCriteria: "Fixture criteria",
    requiredSkills: [],
    employeeId,
    runId: "console-run",
    stage: "production",
    status: "working",
    priority: 5,
    createdAt: stamp,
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
      capturedAt: stamp,
    },
  };
}
const text = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
beforeEach(() => {
  data = { ...makeSeed(), workerOnline: false };
  const workflow = data.workflows[0];
  run = {
    id: "console-run",
    workflowId: workflow.id,
    workflowVersion: workflow.version,
    snapshot: workflow,
    name: "Fixture run",
    status: "running",
    nodes: Object.fromEntries(
      workflow.nodes.map((node) => [
        node.id,
        { status: "pending", taskIds: [], artifactIds: [], correctionCycle: 0 },
      ]),
    ),
    simulated: true,
    createdAt: stamp,
  };
  data.runs = [run];
  data.tasks = [task("first"), task("second", "neha")];
  navigation.query = "run=console-run";
});

describe("console selection and record evidence", () => {
  it("previews an actual template, encodes its link and only opens a known workflow", () => {
    data.runs = [];
    data.tasks = [];
    data.workflows[0].id = "company&workflow=example";
    const perform = vi.fn();
    const html = renderToStaticMarkup(
      <OperationsConsole data={data} perform={perform} focused={false} />,
    );
    expect(text(html)).toContain("No workflow runs yet");
    expect(html).toContain('aria-label="Planned assignments by role"');
    expect(html).toContain('aria-label="Virtual office"');
    expect(html).toContain(
      'href="/workflows?workflow=company%26workflow%3Dexample"',
    );
    navigation.query = "workflow=company%26workflow%3Dexample";
    const editor = () =>
      renderToStaticMarkup(<Workflows data={data} perform={perform} />);
    expect(text(editor())).toContain("All workflows");
    navigation.query = "workflow=missing";
    expect(text(editor())).toContain("Workflow library");
    expect(perform).not.toHaveBeenCalled();
  });

  it("distinguishes stale stages from current leases on another branch", () => {
    const [first, second] = run.snapshot.nodes.filter((node) =>
      ["assignment", "review"].includes(node.type),
    );
    data.workerOnline = true;
    for (const [position, node] of [first, second].entries()) {
      run.nodes[node.id].status = "running";
      Object.assign(data.tasks[position], {
        nodeId: node.id,
        leaseOwner: "simulated-worker",
        leaseExpiresAt: position ? stamp : "2026-12-16T10:30:00.000Z",
      });
    }
    const html = renderToStaticMarkup(
      <ProgressPanel
        index={indexRecords(data, Date.parse(stamp))}
        run={run}
        onTask={vi.fn()}
        onRun={vi.fn()}
      />,
    );
    expect(html).toContain('aria-label="Stage shortcuts"');
    expect(html).toContain('aria-label="Filter stage details"');
    expect(html.match(/aria-label="[^"]+, Running"/g)).toHaveLength(1);
    expect(html.match(/aria-label="[^"]+, Not running"/g)).toHaveLength(1);
  });

  it("keeps selection, exact task links and simulations visible without claiming stale work is live", () => {
    const html = renderToStaticMarkup(
      <AssignmentsPanel
        index={indexRecords(data)}
        run={run}
        taskId="second"
        onTask={vi.fn()}
        onRun={vi.fn()}
      />,
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('href="/tasks/second"');
    expect(text(html)).toContain("Selected");
    expect(text(html)).toContain("Open assignment");
    expect(text(html)).toContain("Simulation");
    expect(text(html)).toContain("Not confirmed");
    expect(html).not.toContain(">Working<");
  });

  it("retains selected-file context, simulation labels and the exact version links", () => {
    const previous = "a".repeat(64),
      current = "b".repeat(64);
    data.artifacts = [
      {
        id: "fixture-file",
        taskId: "first",
        runId: run.id,
        employeeId: "alex",
        title: "Fixture file",
        hash: current,
        version: 2,
        priorVersions: [{ version: 1, hash: previous }],
        status: "draft",
        createdAt: stamp,
        simulated: true,
      },
    ];
    const html = renderToStaticMarkup(
      <DeliverablesPanel
        index={indexRecords(data)}
        run={run}
        taskId="first"
        onTask={vi.fn()}
        onRun={vi.fn()}
      />,
    );
    expect(text(html)).toContain("From selected assignment");
    expect(text(html)).toContain("Simulation");
    expect(text(html)).toContain("Unavailable");
    expect(html).toContain(`version=1&amp;hash=${previous}`);
    expect(html).toContain(`version=2&amp;hash=${current}`);
    expect(text(html)).not.toContain("Approved by you");
  });

  it.each(["completed", "cancelled"] as const)(
    "reveals a selected %s assignment while other assignments are open",
    (status) => {
      data.tasks[0].status = status;
      const index = indexRecords(data);
      const render = (taskId?: string) =>
        renderToStaticMarkup(
          <AssignmentsPanel
            index={index}
            run={run}
            taskId={taskId}
            onTask={vi.fn()}
            onRun={vi.fn()}
          />,
        );
      expect(render()).not.toMatch(/<details[^>]*\bopen\b/);
      expect(render("second")).not.toMatch(/<details[^>]*\bopen\b/);
      expect(render("first")).toMatch(
        /<details[^>]*\bopen\b[^>]*>.*aria-pressed="true".*Fixture first/,
      );
    },
  );

  it("orders file checks chronologically across assignments rather than by task grouping", () => {
    const review = (id: string, taskId: string, createdAt: string): Review => ({
      id,
      taskId,
      artifactId: "fixture-file",
      artifactVersion: 1,
      artifactHash: "c".repeat(64),
      reviewerId: "sarah",
      verdict: "pass",
      score: 90,
      summary: id,
      defects: [],
      createdAt,
      simulated: true,
    });
    data.reviews = [
      review("Newest finding", "first", "2026-12-16T12:00:00Z"),
      review("Earlier finding", "second", "2026-12-16T11:00:00Z"),
    ];
    const html = renderToStaticMarkup(
      <QualityPanel
        index={indexRecords(data)}
        run={run}
        onTask={vi.fn()}
        onRun={vi.fn()}
      />,
    );
    expect(html.indexOf("Newest finding")).toBeLessThan(
      html.indexOf("Earlier finding"),
    );
    expect(text(html)).toContain("Founder decisions");
    expect(text(html)).toContain("Review evidence");
  });

  it("exposes release status beside the selected run at every layout", () => {
    const html = renderToStaticMarkup(
      <OperationsConsole data={data} perform={vi.fn()} focused={false} />,
    );
    expect(html).toContain('aria-label="Selected run"');
    expect(text(html)).toContain("Release: Unavailable");
    expect(text(html)).toContain("Full record");
    expect(html).toContain(">Mark as done<");
    expect(text(html)).toContain("Emergency stop");
  });

  it("describes another queued run as waiting rather than claiming it is executing", () => {
    data.workerOnline = true;
    data.runs.push({
      ...structuredClone(run),
      id: "waiting-run",
      name: "Fixture waiting run",
    });
    const html = renderToStaticMarkup(
      <OperationsConsole data={data} perform={vi.fn()} focused={false} />,
    );
    expect(text(html)).toContain("Fixture waiting run: waiting to start.");
    expect(text(html)).not.toContain("is running now");
  });
});
