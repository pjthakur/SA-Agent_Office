import { describe, expect, it } from "vitest";
import { resolveShortcuts } from "../src/components/dashboard/quick-access";
import { searchPages } from "../src/components/shell/navigation";
import { makeSeed } from "../src/lib/seed";
import { indexRecords } from "../src/lib/run-archive";
import { searchWorkspace } from "../src/lib/workspace-search";

describe("browser-local dashboard shortcuts", () => {
  it("keeps the founder queue anchor when pinning an approvals search result", () => {
    const data = { ...makeSeed(), workerOnline: false };
    const results = searchWorkspace(data, searchPages, "approvals", "page");
    const queue = {
      label: "Founder approvals",
      href: "/approvals#founder-approvals",
    };
    expect(results).toMatchObject([queue]);
    expect(
      resolveShortcuts(indexRecords(data), [results[0].key]),
    ).toMatchObject([queue]);
  });

  it("only resolves known pages and current records, ignoring malformed storage and external links", () => {
    const index = indexRecords({ ...makeSeed(), workerOnline: false });
    const entries = resolveShortcuts(index, [
      null,
      {},
      "page://example.com",
      "page:javascript:alert(1)",
      "page:/office",
      "person:missing",
      "task:missing",
      "unknown:/console",
      "page:/office",
      "person:maya",
    ]);
    expect(entries.map((item) => item.href)).toEqual([
      "/office",
      "/employees/maya",
    ]);
    expect(resolveShortcuts(index, {})).toHaveLength(4);
    expect(resolveShortcuts(index, [])).toEqual([]);
  });

  it("limits saved destinations, preserves order and resolves a renamed project by its encoded id", () => {
    const data = makeSeed();
    data.projects.push({
      id: "work/2026",
      name: "Research pilot",
      objective: "Simulated fixture",
      status: "active",
      createdAt: "2026-12-01T00:00:00Z",
    });
    const keys = [
      "project:work/2026",
      "person:alex",
      "page:/tasks",
      "page:/projects",
      "page:/reviews",
      "page:/office",
      "page:/archive",
    ];
    const snapshot = { ...data, workerOnline: false };
    const links = resolveShortcuts(indexRecords(snapshot), keys);
    expect(links.map((link) => link.key)).toEqual(keys.slice(0, 6));
    expect(links[0].href).toBe("/projects/work%2F2026");
    data.projects.at(-1)!.name = "Revised project";
    expect(resolveShortcuts(indexRecords(snapshot), keys)[0].label).toBe(
      "Revised project",
    );
  });

  it("preserves the simulation label when reopening pinned outputs", () => {
    const index = indexRecords({ ...makeSeed(), workerOnline: false });
    index.artifacts.set("example-file", {
      id: "example-file",
      taskId: "task",
      employeeId: "maya",
      simulated: true,
      title: "Simulation file",
      path: "fixture.md",
      hash: "a".repeat(64),
      version: 1,
      createdAt: "2026-12-01T00:00:00Z",
      status: "draft",
    });
    expect(resolveShortcuts(index, ["deliverable:example-file"])).toMatchObject(
      [
        {
          label: "Simulation file",
          simulated: true,
          href: "/deliverables/example-file",
        },
      ],
    );
  });
});
