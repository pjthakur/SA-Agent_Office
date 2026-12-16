import { beforeEach, describe, expect, it } from "vitest";
import type { Snapshot, Task } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
import {
  moveSearchSelection,
  recordHref,
  recordIdFromPath,
  searchWorkspace,
  searchPalette,
} from "../src/lib/workspace-search";

const pages = [
  { label: "Overview", href: "/" },
  { label: "Workforce", href: "/employees" },
  { label: "Task board", href: "/tasks" },
  { label: "Projects", href: "/projects" },
];
let data: Snapshot;
const task = (
  id: string,
  title: string,
  employeeId: string,
  status: Task["status"],
  projectId = "dataset-pilot",
): Task => ({
  id,
  title,
  employeeId,
  status,
  projectId,
  instructions: "Apply the supplied annotation requirements.",
  acceptanceCriteria: "Structured records satisfy the supplied specification.",
  requiredSkills: ["annotation"],
  stage: "production",
  priority: 5,
  createdAt: "2026-12-09T06:00:00Z",
  attempts: 0,
  maxAttempts: 2,
  timeoutSeconds: 300,
  inputArtifactIds: [],
  model: "auto",
  simulated: id === "label-samples",
  context: {
    employeeVersion: 1,
    prompt: "Recorded test context",
    references: [],
    permissions: ["text_output"],
    capturedAt: "2026-12-09T06:00:00Z",
  },
});
beforeEach(() => {
  data = { ...makeSeed(), workerOnline: false };
  data.projects = [
    {
      id: "dataset-pilot",
      name: "Dataset pilot",
      objective: "Build a benchmark specification from supplied evidence.",
      status: "active",
      createdAt: "2026-12-09T06:00:00Z",
    },
    {
      id: "customer-discovery",
      name: "Customer discovery",
      objective: "Document supplied speech research needs.",
      status: "paused",
      createdAt: "2026-12-09T06:00:00Z",
    },
  ];
  data.tasks = [
    task("label-samples", "Label pilot samples", "neha", "blocked"),
    task("review-data", "Review pilot data", "sarah", "working"),
    task(
      "client-proposal",
      "Prepare client proposal",
      "james",
      "completed",
      "customer-discovery",
    ),
  ];
});

describe("live workspace search", () => {
  it("finds tasks by title, assigned person, project and normalized status", () => {
    const results = searchWorkspace(data, pages, "neha blocked", "task");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      kind: "task",
      href: "/tasks/label-samples",
      status: "blocked",
      simulated: true,
    });
    expect(searchWorkspace(data, pages, "dataset pilot", "task")).toHaveLength(
      2,
    );
    data.tasks[0].status = "quota_limited";
    expect(searchWorkspace(data, pages, "quota limited", "task")[0].label).toBe(
      "Label pilot samples",
    );
  });

  it("finds project objectives and returns exact project destinations", () => {
    expect(searchWorkspace(data, pages, "benchmark", "project")).toMatchObject([
      {
        label: "Dataset pilot",
        href: "/projects/dataset-pilot",
        status: "active",
      },
    ]);
    expect(
      searchWorkspace(data, pages, "speech paused", "project")[0].href,
    ).toBe("/projects/customer-discovery");
  });

  it("preserves employee and page search while clearly filtering categories", () => {
    expect(
      searchWorkspace(data, pages, "synthetic", "person")[0],
    ).toMatchObject({
      label: "Neha Rao",
      href: "/employees/neha",
      kind: "person",
    });
    expect(searchWorkspace(data, pages, "workforce", "page")).toMatchObject([
      { label: "Workforce", href: "/employees", kind: "page" },
    ]);
    expect(
      searchWorkspace(data, pages, "", "task").every(
        (item) => item.kind === "task",
      ),
    ).toBe(true);
  });

  it("matches all query words without treating punctuation as executable patterns", () => {
    expect(searchWorkspace(data, pages, "PILOT  LABEL", "task")[0].key).toBe(
      "task:label-samples",
    );
    expect(searchWorkspace(data, pages, "pilot impossible", "task")).toEqual(
      [],
    );
    expect(searchWorkspace(data, pages, ".*", "all")).toEqual([]);
  });

  it("uses current records, retaining simulation and failure labels without inventing work", () => {
    const result = searchWorkspace(data, pages, "label samples", "task")[0];
    expect(result.simulated).toBe(true);
    expect(result.status).toBe("blocked");
    data.tasks = data.tasks.filter((item) => item.id !== "label-samples");
    expect(searchWorkspace(data, pages, "label samples", "task")).toEqual([]);
    expect(
      searchWorkspace(
        { ...makeSeed(), workerOnline: false },
        pages,
        "",
        "task",
      ),
    ).toEqual([]);
  });

  it("prioritizes actionable tasks on an empty query and caps each category honestly", () => {
    expect(searchWorkspace(data, pages, "", "task")[0].status).toBe("working");
    data.tasks = Array.from({ length: 30 }, (_, index) =>
      task(`sample-${index}`, `Sample ${index}`, "neha", "queued"),
    );
    expect(
      searchWorkspace(data, pages, "", "all").filter(
        (item) => item.kind === "task",
      ),
    ).toHaveLength(6);
    expect(searchWorkspace(data, pages, "", "task")).toHaveLength(24);
  });

  it("rejects external page destinations and encodes record identifiers as one route segment", () => {
    expect(
      searchWorkspace(
        data,
        [
          { label: "Bad", href: "javascript:alert(1)" },
          { label: "External", href: "//example.com" },
        ],
        "",
        "page",
      ),
    ).toEqual([]);
    expect(recordHref("task", "one/two?x=#")).toBe(
      "/tasks/one%2Ftwo%3Fx%3D%23",
    );
    expect(recordHref("project", "pilot 1")).toBe("/projects/pilot%201");
  });
});

describe("workspace actions and deliverables", () => {
  it("opens existing create forms by their labels or alternatives, separately from record search", () => {
    expect(searchPalette(data, pages, "new task", "all")[0]).toMatchObject({
      kind: "action",
      form: "task",
      label: "Create assignment",
    });
    expect(searchPalette(data, pages, "bulk hire", "action")[0]).toMatchObject({
      form: "hire",
    });
    expect(
      searchPalette(data, pages, "", "action").map((entry) => entry.key),
    ).toEqual([
      "action:task",
      "action:project",
      "action:hire",
      "action:department",
      "action:knowledge",
    ]);
    expect(searchPalette(data, pages, "pilot", "action")).toEqual([]);
    expect(
      searchPalette(data, pages, "", "page").every(
        (entry) => entry.kind === "page",
      ),
    ).toBe(true);
    expect(searchPalette(data, pages, "Projects", "all")[0]).toMatchObject({
      kind: "page",
      href: "/projects",
    });
  });

  it("finds deliverables by owner, status and version and routes to the matching record", () => {
    data.artifacts.push({
      id: "file/report",
      title: "Annotation summary",
      projectId: "dataset-pilot",
      taskId: "label-samples",
      version: 2,
      hash: "a".repeat(64),
      status: "in_review",
      employeeId: "neha",
      createdAt: "2026-12-09T06:00:00Z",
      simulated: true,
    });
    expect(
      searchPalette(data, pages, "neha v2 in review", "deliverable"),
    ).toMatchObject([
      {
        label: "Annotation summary",
        href: "/deliverables/file%2Freport",
        kind: "deliverable",
        description: "Neha Rao, Dataset pilot, v2",
        status: "in_review",
        simulated: true,
      },
    ]);
    expect(searchPalette(data, pages, "Annotation summary", "all")[0].key).toBe(
      "deliverable:file/report",
    );
    expect(searchPalette(data, pages, "Neha Rao", "all")[0].key).toBe(
      "person:neha",
    );
    expect(
      recordIdFromPath("/deliverables/file%2Freport", "deliverables"),
    ).toBe("file/report");
  });
});

describe("record selection and keyboard navigation", () => {
  it("derives direct and history destinations from the current exact route", () => {
    expect(recordIdFromPath("/tasks/label-samples", "tasks")).toBe(
      "label-samples",
    );
    expect(recordIdFromPath("/tasks/review-data", "tasks")).toBe("review-data");
    expect(recordIdFromPath("/tasks", "tasks")).toBeNull();
    expect(recordIdFromPath("/projects/pilot%201", "projects")).toBe("pilot 1");
    expect(recordIdFromPath("/projects/pilot%201", "tasks")).toBeNull();
    expect(recordIdFromPath("/projects/%invalid", "projects")).toBeNull();
    expect(recordIdFromPath("/tasks/a/b", "tasks")).toBeNull();
  });
  it("wraps arrow selection and safely handles no results", () => {
    expect(moveSearchSelection(0, -1, 4)).toBe(3);
    expect(moveSearchSelection(3, 1, 4)).toBe(0);
    expect(moveSearchSelection(1, 1, 4)).toBe(2);
    expect(moveSearchSelection(0, -1, 0)).toBe(0);
  });
});
