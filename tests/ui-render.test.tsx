// Server-render smoke coverage for the actual management components. This does
// not mount a browser, execute effects, validate canvas graphics or prove E2E.
import React from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot, Task } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
import { useCompany } from "../src/lib/client";

const navigation = vi.hoisted(() => ({ path: "/", push: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.path,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: navigation.push }),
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
  default: (loader: () => unknown) => {
    const name = loader.toString().includes("workflow-studio")
      ? "workflow-studio"
      : "office";
    return function ClientOnlyPlaceholder(props: {
      employees?: unknown[];
      editing?: boolean;
      floor?: { id: string };
    }) {
      return (
        <div
          data-client-only={name}
          data-office-floor={props.floor?.id}
          data-employee-count={props.employees?.length}
          data-editing={props.editing ? "true" : "false"}
        />
      );
    };
  },
}));
// Read the real Zustand store's current test fixture during SSR. Its ordinary
// browser hook deliberately serves the original empty initial state on a server.
vi.mock("@/lib/client", async () => {
  const actual = await import("../src/lib/client");
  return {
    ...actual,
    useCompany: Object.assign(
      () => actual.useCompany.getState(),
      actual.useCompany,
    ),
  };
});

import Headquarters from "../src/components/headquarters";

let snapshot: Snapshot;
beforeEach(() => {
  navigation.path = "/";
  navigation.push.mockReset();
  snapshot = { ...makeSeed(), workerOnline: false };
  useCompany.setState({
    data: snapshot,
    health: null,
    authenticated: true,
    error: "",
  });
});

function render(path = navigation.path) {
  navigation.path = path;
  return renderToString(<Headquarters />);
}

const text = (html: string) =>
  html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
const metrics = (html: string) =>
  [...html.matchAll(/data-slot="metric-value"[^>]*>([^<]+)</g)].map(
    (m) => m[1],
  );

describe("management route server rendering", () => {
  it.each([
    ["/", "Welcome back, Priyansh"],
    ["/console", "Operations console"],
    ["/archive", "Work library"],
    ["/office", "Virtual office"],
    ["/office/editor", "Arrange workstations"],
    ["/employees", "Workforce"],
    ["/employees/new", "Workforce"],
    ["/organization", "Organization"],
    ["/departments", "Organization"],
    ["/projects", "Projects"],
    ["/tasks", "Task board"],
    ["/workflows", "Workflow studio"],
    ["/workflows/quality-pipeline", "Workflow studio"],
    ["/runs", "Workflow studio"],
    ["/reviews", "Quality center"],
    ["/approvals", "Quality center"],
    ["/deliverables", "Deliverables"],
    ["/knowledge", "Company knowledge"],
    ["/coo", "Kuchu Puchu, your COO."],
    ["/intelligence", "Model intelligence"],
    ["/analytics", "Model intelligence"],
    ["/settings", "Company settings"],
  ])("renders %s with its actual management content", (path, heading) => {
    const html = render(path);
    expect(text(html)).toContain(heading);
    expect(html).toContain('aria-label="Main navigation"');
    expect(html).toContain("scalableAnnotations");
    expect(text(html)).toContain("Worker offline");
    expect(html).not.toContain("Loading your workspace");
  });

  it("shows all ten seeded Claude identities without counting the founder or Dot as employees", () => {
    const html = render("/employees");
    for (const e of snapshot.employees.filter((e) => e.kind === "claude"))
      expect(text(html)).toContain(e.name);
    expect(html.match(/data-slot="employee-row"/g) ?? []).toHaveLength(10);
    expect(text(html)).toContain("All employees 10");
    expect(text(html)).toContain(
      "Practical expertise is demonstrated through completed assignments and reviews.",
    );
  });

  it.each([
    "founder",
    "coo",
    "aarav",
    "maya",
    "daniel",
    "alex",
    "priya",
    "neha",
    "sarah",
    "james",
    "sofia",
    "oliver",
  ])("renders employee profile %s with stored responsibilities", (id) => {
    const employee = snapshot.employees.find((e) => e.id === id)!;
    const html = render(`/employees/${id}`);
    expect(html).toMatch(new RegExp(`<h1[^>]*>${employee.name}</h1>`));
    expect(text(html)).toContain(employee.designation);
    expect(text(html)).toContain(employee.responsibilities[0]);
    expect(text(html)).toContain("Version 1");
    expect(text(html)).toContain("No memory has been recorded yet.");
    if (employee.kind !== "claude") {
      expect(text(html)).not.toContain("Edit configuration");
      expect(text(html)).not.toContain("Assign work");
    }
  });

  it("renders the selected floor while keeping the complete workforce in Team desk during arrangement", () => {
    const html = render("/office/editor");
    expect(html).toContain('data-client-only="office"');
    expect(html).toContain('data-employee-count="4"');
    expect(html).toContain('data-office-floor="studio"');
    expect(html).toContain('data-editing="true"');
    expect(text(html)).toContain("Team desk");
    expect(html.match(/aria-label="Focus on /g)).toHaveLength(12);
  });
});

describe("honest empty states and version-specific quality evidence", () => {
  it("derives overview counts from stored work and begins with no productive activity", () => {
    const html = render("/");
    expect(metrics(html)).toEqual(["10", "0", "0", "0"]);
    expect(text(html)).toContain("0 assignments in queue");
    expect(text(html)).toContain("No assignments yet");
    expect(text(html)).toContain("Claude execution Disabled");
    expect(html).toContain('data-client-only="office"');
    expect(html).toContain('data-office-floor="studio"');
    expect(html).toContain('data-employee-count="4"');
    expect(html).toContain('href="/office?floor=studio"');
  });

  it("uses fixture task states in the board without presenting simulated output as genuine work", () => {
    const base: Task = {
      id: "fixture-simulated",
      title: "Simulated evaluation fixture",
      instructions: "Explicit test input only.",
      acceptanceCriteria: "Test fixture",
      requiredSkills: [],
      employeeId: "sarah",
      stage: "review",
      status: "queued",
      priority: 5,
      createdAt: "2026-12-09T00:00:00.000Z",
      attempts: 0,
      maxAttempts: 1,
      timeoutSeconds: 30,
      inputArtifactIds: [],
      model: "auto",
      context: {
        employeeVersion: 1,
        prompt: "Fixture context",
        references: [],
        permissions: ["text_output"],
        capturedAt: "2026-12-09T00:00:00.000Z",
      },
      simulated: true,
    };
    snapshot.tasks.push(base, {
      ...base,
      id: "fixture-blocked",
      title: "Blocked fixture assignment",
      status: "blocked",
    });
    const html = render("/tasks");
    expect(text(html)).toContain("Simulated evaluation fixture");
    expect(text(html)).toContain("Blocked fixture assignment");
    expect(html.match(/data-slot="task-card"/g) ?? []).toHaveLength(2);
    expect(text(html).match(/Simulation/g) ?? []).toHaveLength(2);
    expect(metrics(render("/"))).toEqual(["10", "0", "0", "1"]);
    expect(text(render("/"))).toContain("1 assignment in queue");
    // A simulated run alone must not pull the compact office to a live-work floor.
    Object.assign(snapshot.tasks[0], {
      status: "working",
      leaseOwner: "fixture-worker",
      leaseExpiresAt: new Date(Date.now() + 60000).toISOString(),
    });
    snapshot.workerOnline = true;
    expect(render("/")).toContain('href="/office?floor=studio"');
    // Exercise recorded online activity with test data only.
    snapshot.tasks[0].simulated = false;
    snapshot.settings.runtimeEnabled = true;
    snapshot.settings.billingConfirmed = true;
    snapshot.settings.workerId = "fixture-worker";
    expect(render("/")).toContain('href="/office?floor=lab"');
    snapshot.workerOnline = false;
    expect(render("/")).toContain('href="/office?floor=studio"');
  });

  it("keeps model usage and token savings unavailable when no actual execution evidence exists", () => {
    const html = text(render("/intelligence"));
    expect(html).toContain("Remaining subscription capacity is unavailable.");
    expect(html).toContain("AI token savings Not measured");
    expect(html).toContain("Not in use (text-only runtime)");
    expect(html).toContain(
      "Simulation is excluded from genuine execution evidence.",
    );
    expect(html).not.toMatch(/\d+%/);
  });

  it("shows version/hash-bound reviews, defects, simulated artifacts and the founder approval queue", () => {
    const timestamp = "2026-12-09T00:00:00.000Z",
      hash = "a".repeat(64);
    snapshot.artifacts.push({
      id: "fixture-artifact",
      taskId: "fixture-production",
      employeeId: "alex",
      title: "Fixture dataset report",
      path: "fixtures/report.md",
      content: "Explicit simulation fixture",
      hash,
      version: 2,
      status: "in_review",
      createdAt: timestamp,
      simulated: true,
    });
    snapshot.reviews.push({
      id: "fixture-review",
      artifactId: "fixture-artifact",
      artifactVersion: 2,
      artifactHash: hash,
      reviewerId: "sarah",
      taskId: "fixture-review-task",
      verdict: "fail",
      score: 40,
      summary: "Fixture defect evidence",
      defects: [
        {
          severity: "critical",
          description: "Missing required field",
          evidence: "Record 2 lacks a label",
          correction: "Supply and validate a label",
        },
      ],
      createdAt: timestamp,
      simulated: true,
    });
    snapshot.approvals.push({
      id: "fixture-approval",
      title: "Review fixture output",
      artifactIds: ["fixture-artifact"],
      artifactHashes: { "fixture-artifact": hash },
      status: "pending",
      createdAt: timestamp,
    });
    const html = render("/reviews"),
      visible = text(html);
    expect(metrics(html)).toEqual(["1", "1", "1"]);
    expect(visible).toContain("Sarah Mitchell");
    expect(visible).toContain(
      "Fixture dataset report, version 2 (aaaaaaaaaaaa)",
    );
    expect(visible).toContain("critical: Missing required field");
    expect(visible).toContain("Evidence: Record 2 lacks a label");
    expect(visible).toContain("Correction: Supply and validate a label");
    expect(visible).toContain(
      "Simulated workflow, not genuine business output",
    );
    expect(html).toContain(
      `href="/api/artifacts/fixture-artifact?version=2&amp;hash=${hash}"`,
    );
    snapshot.artifacts[0].hash = "b".repeat(64);
    const changed = render("/approvals");
    expect(text(changed)).toContain("Recorded version unavailable");
    expect(changed).not.toContain('href="/api/artifacts/fixture-artifact?');
    expect(text(render("/deliverables"))).toContain("Simulation");
  });

  it("does not imply that the permanent COO Dot is directly connected", () => {
    const html = text(render("/coo"));
    expect(html).toContain("Permanent executive designation");
    expect(html).toContain(
      "The existing Dot is not directly connected to this application.",
    );
    expect(html).toContain("Manual handoff available");
  });

  it("renders both appearance choices in settings without pretending SSR applies a browser theme", () => {
    const html = render("/settings");
    expect(html).toContain('data-swatch="dark"');
    expect(html).toContain('data-swatch="light"');
    expect(text(html)).toContain("Daylight");
    expect(text(html)).toContain("Evening");
    expect(text(html)).toContain("Subscription execution is not ready");
    expect(text(html)).toContain(
      "No CLI billing flag can independently verify this account setting.",
    );
  });
});

describe("local access gate server rendering", () => {
  it("renders the local access form before exposing the management workspace", () => {
    useCompany.setState({ authenticated: false, data: null });
    const html = render();
    expect(text(html)).toContain("Welcome back, Priyansh.");
    expect(html).toContain('type="password"');
    expect(html).not.toContain('aria-label="Main navigation"');
  });

  it("renders a truthful loading/error state until company records are available", () => {
    useCompany.setState({
      authenticated: null,
      data: null,
      error: "Connection interrupted",
    });
    const html = render();
    expect(text(html)).toContain("Connection interrupted");
    expect(html).not.toContain('data-slot="metric-value"');
  });
});
