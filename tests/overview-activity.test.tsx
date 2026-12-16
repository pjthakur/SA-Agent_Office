import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Snapshot, Task } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/dynamic", () => ({
  default: () => () => <div data-canvas-placeholder="true" />,
}));
import CompanyOverview from "../src/components/dashboard/company-overview";

function record(
  id: string,
  employeeId: string,
  patch: Partial<Task> = {},
): Task {
  return {
    id,
    employeeId,
    title: "SIMULATED dashboard fixture",
    instructions: "Test evidence only.",
    acceptanceCriteria: "No real execution.",
    status: "working",
    stage: "production",
    simulated: false,
    priority: 1,
    createdAt: "2026-12-09T00:00:00.000Z",
    attempts: 1,
    maxAttempts: 1,
    timeoutSeconds: 30,
    requiredSkills: [],
    inputArtifactIds: [],
    model: "sonnet",
    leaseOwner: "fixture-worker",
    leaseExpiresAt: "2999-01-01T00:00:00.000Z",
    context: {
      employeeVersion: 1,
      prompt: "Fixture",
      references: [],
      permissions: ["text_output"],
      capturedAt: "2026-12-09T00:00:00.000Z",
    },
    ...patch,
  };
}
function data(): Snapshot {
  const value = { ...makeSeed(), workerOnline: true };
  value.settings.runtimeEnabled = true;
  value.settings.billingConfirmed = true;
  return value;
}
function progress(value: Snapshot) {
  const html = renderToStaticMarkup(
    <CompanyOverview data={value} onSelect={vi.fn()} onCreate={vi.fn()} />,
  );
  const card = html.match(
    /<a\b[^>]*href="\/tasks(?:\?status=\w+)?"[^>]*>[\s\S]*?<\/a>/,
  )?.[0];
  expect(card).toBeDefined();
  return { html, card: card! };
}
describe("confirmed dashboard activity", () => {
  it("shows zero confirmed progress for an offline worker while retaining clearly labeled recorded task counts", () => {
    const value = data();
    value.workerOnline = false;
    value.tasks = [
      record("real", "alex"),
      record("simulation", "neha", { simulated: true }),
    ];
    const { html, card } = progress(value);
    expect(card).toMatch(/data-slot="metric-value"[^>]*>0<\/strong>/);
    expect(card).toContain("2 last recorded / unverified");
    expect(card).not.toContain("simulated in progress");
    expect(html).toContain("0 working");
  });
  it("counts only confirmed leases and permissions even when the worker is online", () => {
    const value = data();
    value.employees.find((employee) => employee.id === "daniel")!.permissions =
      [];
    value.tasks = [
      record("real", "alex"),
      record("simulation", "neha", { simulated: true }),
      record("expired", "maya", { leaseExpiresAt: "2000-01-01T00:00:00.000Z" }),
      record("revoked", "daniel"),
    ];
    const { card } = progress(value);
    expect(card).toMatch(/data-slot="metric-value"[^>]*>2<\/strong>/);
    expect(card).toContain("1 simulated in progress");
    expect(card).toContain("2 last recorded / unverified");
  });
  it("permits an explicitly simulated run with disabled provider access and excludes cancelled records", () => {
    const value = data();
    value.settings.runtimeEnabled = false;
    value.settings.billingConfirmed = false;
    value.tasks = [
      record("real", "alex"),
      record("simulation", "neha", { simulated: true }),
      record("cancelled", "maya", { status: "cancelled" }),
    ];
    const { card } = progress(value);
    expect(card).toMatch(/data-slot="metric-value"[^>]*>1<\/strong>/);
    expect(card).toContain("1 simulated in progress");
    expect(card).toContain("1 last recorded / unverified");
  });
});

describe("dashboard attention and profile shortcuts", () => {
  it("directs a single stopped assignment to its detail and groups multiple records by status", () => {
    const value = data();
    value.tasks = [
      record("single failed", "alex", { status: "failed", simulated: true }),
      record("blocked-1", "maya", { status: "blocked", simulated: true }),
      record("blocked-2", "neha", { status: "blocked" }),
      record("awaiting", "sofia", { status: "awaiting_approval" }),
      record("finished", "aarav", { status: "completed" }),
    ];
    value.employees.find((employee) => employee.id === "maya")!.status =
      "awaiting_approval";
    value.approvals.push({
      id: "fixture-approval",
      title: "Fixture approval",
      status: "pending",
      artifactIds: [],
      artifactHashes: {},
      createdAt: value.tasks[0].createdAt,
    });
    const { html } = progress(value);
    const inbox = html
      .slice(html.indexOf('id="overview-attention"'))
      .split("</section>")[0];
    expect(html).toMatch(
      /href="#overview-attention"[^>]*>[\s\S]*?data-slot="metric-value"[^>]*>6</,
    );
    expect(inbox).toContain('href="/tasks/single%20failed"');
    expect(inbox).toContain('href="/tasks?status=blocked"');
    expect(inbox).toContain("2 assignments, 1 simulated");
    expect(inbox).toContain('href="/tasks/awaiting"');
    expect(inbox).toContain('href="/employees/maya"');
    expect(inbox).toContain('href="/approvals"');
    expect(inbox).not.toContain("finished");
  });
  it("links recorded activity to its assignment and labels simulated activity", () => {
    const value = data();
    const task = record("event-task", "alex", {
      status: "completed",
      simulated: true,
    });
    value.tasks.push(task);
    value.events.push({
      id: "event-completed",
      timestamp: task.createdAt,
      type: "task.completed",
      message: "Output saved",
      taskId: task.id,
      employeeId: task.employeeId,
    });
    const { html } = progress(value);
    const activity = html
      .slice(html.indexOf("Company activity"))
      .split("</section>")[0];
    expect(activity).toContain("Output saved");
    expect(activity).toContain("Simulation");
    expect(activity).toContain('href="/tasks/event-task"');
  });

  it("puts people with confirmed activity in the presence preview and omits an empty attention panel", () => {
    const value = data();
    value.tasks = [
      record("simulation", "oliver", { simulated: true }),
      record("live", "sofia"),
    ];
    const { html, card } = progress(value);
    const presence = html
      .slice(html.indexOf('aria-label="Team presence"'))
      .split("</section>")[0];
    const labels = [...presence.matchAll(/aria-description="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(labels.slice(0, 2)).toEqual([
      "Claude working",
      "Simulation running",
    ]);
    expect(html).not.toContain('id="overview-attention"');
    expect(card).toContain('href="/tasks?status=working"');
  });
});
