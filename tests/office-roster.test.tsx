import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Employee, Task } from "../src/lib/contracts";
import { makeSeed } from "../src/lib/seed";
import { officeTaskSignals } from "../src/components/office/office-task-signals";
import OfficeRoster, {
  deriveOfficeRoster as deriveRoster,
  filterOfficeRoster,
  type OfficeAvailability,
} from "../src/components/office/office-roster";

const liveAvailability: OfficeAvailability = {
  workerOnline: true,
  runtimeEnabled: true,
  billingConfirmed: true,
  now: Date.parse("2026-12-09T10:00:00.000Z"),
};
function deriveOfficeRoster(
  employees: Employee[],
  tasks: Task[],
  departments: ReturnType<typeof makeSeed>["departments"],
  availability: OfficeAvailability = liveAvailability,
) {
  return deriveRoster(employees, tasks, departments, availability);
}

function task(
  id: string,
  employeeId: string,
  overrides: Partial<Task> = {},
): Task {
  return {
    id,
    employeeId,
    title: "TEST FIXTURE — office assignment",
    instructions: "Supplied test data only.",
    acceptanceCriteria: "Do not represent this fixture as business work.",
    requiredSkills: [],
    stage: "production",
    status: "working",
    priority: 5,
    attempts: 1,
    maxAttempts: 2,
    timeoutSeconds: 30,
    inputArtifactIds: [],
    model: "auto",
    simulated: true,
    leaseOwner: "roster-test-worker",
    leaseExpiresAt: "2999-01-01T00:00:00.000Z",
    createdAt: "2026-12-09T08:00:00.000Z",
    context: {
      employeeVersion: 1,
      prompt: "Test fixture",
      references: [],
      permissions: ["text_output"],
      capturedAt: "2026-12-09T08:00:00.000Z",
    },
    ...overrides,
  };
}

function render(
  selectedId?: string,
  tasks: Task[] = [],
  employees?: Employee[],
) {
  const seed = makeSeed();
  return renderToStaticMarkup(
    <OfficeRoster
      employees={employees || seed.employees}
      tasks={tasks}
      departments={seed.departments}
      selectedId={selectedId}
      onFocus={vi.fn()}
      onOpenProfile={vi.fn()}
      onLocate={vi.fn()}
      {...liveAvailability}
    />,
  );
}

describe("office roster derived work state", () => {
  it("preserves recorded assignments while suppressing live counts for offline, disabled, unconfirmed and expired executions", () => {
    const seed = makeSeed();
    const work = task("actual-record", "alex", { simulated: false });
    for (const availability of [
      { ...liveAvailability, workerOnline: false },
      { ...liveAvailability, runtimeEnabled: false },
      { ...liveAvailability, billingConfirmed: false },
      { ...liveAvailability, now: Date.parse("3000-01-01T00:00:00.000Z") },
      {},
    ]) {
      const entry = deriveOfficeRoster(
        seed.employees,
        [work],
        seed.departments,
        availability,
      ).find((entry) => entry.employee.id === "alex")!;
      expect(entry).toMatchObject({
        genuineWorking: 0,
        simulatedWorking: 0,
        lastRecordedWorking: 1,
        currentTaskRunning: false,
        label: "Last recorded working",
        currentTask: { id: work.id },
        available: false,
      });
      expect(filterOfficeRoster([entry], "", "genuine")).toEqual([]);
    }
  });
  it("rejects missing or invalid leases and revoked snapshot permissions without dropping the recorded task", () => {
    const seed = makeSeed();
    for (const patch of [
      { leaseExpiresAt: undefined },
      { leaseExpiresAt: "invalid" },
      { leaseOwner: undefined },
      {
        context: {
          employeeVersion: 1,
          prompt: "Fixture",
          references: [],
          permissions: [],
          capturedAt: "2026-12-09T08:00:00.000Z",
        },
      },
    ]) {
      const work = task("recorded", "alex", { simulated: false, ...patch });
      expect(
        deriveOfficeRoster(seed.employees, [work], seed.departments).find(
          (entry) => entry.employee.id === "alex",
        ),
      ).toMatchObject({
        genuineWorking: 0,
        lastRecordedWorking: 1,
        currentTaskRunning: false,
        currentTask: { id: work.id },
      });
    }
    seed.employees.find((employee) => employee.id === "alex")!.permissions = [];
    expect(
      deriveOfficeRoster(
        seed.employees,
        [task("revoked", "alex", { simulated: false })],
        seed.departments,
      ).find((entry) => entry.employee.id === "alex"),
    ).toMatchObject({
      genuineWorking: 0,
      label: "Permission revoked",
      lastRecordedWorking: 1,
    });
  });
  it("requires live worker confirmation for simulation but does not require enabled provider billing for a simulation", () => {
    const seed = makeSeed(),
      work = task("simulated", "alex");
    const offline = deriveOfficeRoster(
      seed.employees,
      [work],
      seed.departments,
      { ...liveAvailability, workerOnline: false },
    ).find((entry) => entry.employee.id === "alex")!;
    expect(offline).toMatchObject({
      simulatedWorking: 0,
      lastRecordedWorking: 1,
      label: "Last recorded working",
    });
    const online = deriveOfficeRoster(
      seed.employees,
      [work],
      seed.departments,
      { ...liveAvailability, runtimeEnabled: false, billingConfirmed: false },
    ).find((entry) => entry.employee.id === "alex")!;
    expect(online).toMatchObject({
      simulatedWorking: 1,
      genuineWorking: 0,
      lastRecordedWorking: 0,
      label: "Simulation running",
    });
  });
  it("allows authorized existing assignments to drain while profile changes pause future work", () => {
    const seed = makeSeed();
    for (const status of ["paused", "awaiting_approval"] as const) {
      seed.employees.find((employee) => employee.id === "alex")!.status =
        status;
      expect(
        deriveOfficeRoster(
          seed.employees,
          [task("draining", "alex", { simulated: false })],
          seed.departments,
        ).find((entry) => entry.employee.id === "alex"),
      ).toMatchObject({
        genuineWorking: 1,
        currentTaskRunning: true,
        lastRecordedWorking: 0,
        available: false,
      });
    }
  });
  it("keeps the ten configured employees separate from the human founder and permanent Dot COO", () => {
    const seed = makeSeed();
    const entries = deriveOfficeRoster(seed.employees, [], seed.departments);
    expect(entries).toHaveLength(12);
    expect(entries.filter((entry) => entry.available)).toHaveLength(10);
    expect(filterOfficeRoster(entries, "", "genuine")).toHaveLength(0);
    expect(
      filterOfficeRoster(entries, "", "executive").map(
        (entry) => entry.employee.id,
      ),
    ).toEqual(["founder", "coo"]);
    expect(entries.find((entry) => entry.employee.id === "coo")?.label).toBe(
      "COO, manual handoff",
    );
  });

  it("does not classify simulated work as genuine execution or queued work as currently running", () => {
    const seed = makeSeed();
    const tasks = [
      task("simulation", "alex"),
      task("queued", "neha", { status: "queued", simulated: false }),
    ];
    const entries = deriveOfficeRoster(seed.employees, tasks, seed.departments);
    expect(filterOfficeRoster(entries, "", "genuine")).toEqual([]);
    expect(
      filterOfficeRoster(entries, "", "simulation").map(
        (entry) => entry.employee.id,
      ),
    ).toEqual(["alex"]);
    expect(entries.find((entry) => entry.employee.id === "neha")).toMatchObject(
      { label: "1 queued", genuineWorking: 0, available: false },
    );
  });

  it("distinguishes simultaneous genuine and simulated assignments for the same employee", () => {
    const seed = makeSeed();
    const entries = deriveOfficeRoster(
      seed.employees,
      [
        task("simulation", "alex"),
        task("genuine", "alex", { simulated: false }),
      ],
      seed.departments,
    );
    const alex = entries.find((entry) => entry.employee.id === "alex")!;
    expect(alex).toMatchObject({
      label: "Claude + simulation",
      genuineWorking: 1,
      simulatedWorking: 1,
      available: false,
    });
    expect(filterOfficeRoster(entries, "", "genuine")).toContain(alex);
    expect(filterOfficeRoster(entries, "", "simulation")).toContain(alex);
  });

  it("does not infer genuine execution from a legacy record with no simulation flag", () => {
    const seed = makeSeed();
    const unknown = task("unknown", "alex");
    delete (unknown as Partial<Task>).simulated;
    const entries = deriveOfficeRoster(
      seed.employees,
      [unknown],
      seed.departments,
    );
    expect(entries.find((entry) => entry.employee.id === "alex")).toMatchObject(
      {
        label: "Execution type unavailable",
        genuineWorking: 0,
        simulatedWorking: 0,
        available: false,
      },
    );
  });

  it("never turns executive identities into Claude workers because of an invalid assignment reference", () => {
    const seed = makeSeed();
    const entries = deriveOfficeRoster(
      seed.employees,
      [
        task("invalid-coo", "coo", { simulated: false }),
        task("invalid-founder", "founder", { simulated: false }),
      ],
      seed.departments,
    );
    expect(filterOfficeRoster(entries, "", "genuine")).toEqual([]);
    expect(
      entries.find((entry) => entry.employee.id === "coo")?.currentTask,
    ).toBeUndefined();
  });

  it("selects a real outstanding assignment and leaves completed or cancelled history out of current work", () => {
    const seed = makeSeed();
    const completed = task("completed", "alex", {
      status: "completed",
      simulated: false,
    });
    const cancelled = task("cancelled", "alex", { status: "cancelled" });
    const queued = task("queued", "alex", { status: "queued" });
    const blocked = task("blocked", "alex", {
      status: "blocked",
      error: "Missing source evidence.",
    });
    const entries = deriveOfficeRoster(
      seed.employees,
      [completed, cancelled, queued, blocked],
      seed.departments,
    );
    expect(
      entries.find((entry) => entry.employee.id === "alex")?.currentTask?.id,
    ).toBe("blocked");
    expect(
      filterOfficeRoster(entries, "", "attention").map(
        (entry) => entry.employee.id,
      ),
    ).toEqual(["alex"]);
    const finishedOnly = deriveOfficeRoster(
      seed.employees,
      [completed, cancelled],
      seed.departments,
    );
    expect(
      finishedOnly.find((entry) => entry.employee.id === "alex"),
    ).toMatchObject({ available: true, currentTask: undefined });
  });

  it("excludes archived people and treats paused, suspended and permission-disabled records honestly", () => {
    const seed = makeSeed();
    seed.employees.find((employee) => employee.id === "alex")!.status =
      "archived";
    seed.employees.find((employee) => employee.id === "neha")!.status =
      "paused";
    seed.employees.find((employee) => employee.id === "maya")!.status =
      "suspended";
    seed.employees.find((employee) => employee.id === "daniel")!.permissions =
      [];
    const entries = deriveOfficeRoster(seed.employees, [], seed.departments);
    expect(entries.some((entry) => entry.employee.id === "alex")).toBe(false);
    expect(
      filterOfficeRoster(entries, "", "paused")
        .map((entry) => entry.employee.id)
        .sort(),
    ).toEqual(["maya", "neha"]);
    expect(
      entries.find((entry) => entry.employee.id === "daniel"),
    ).toMatchObject({ available: false, label: "Text output disabled" });
  });

  it("searches names, designations and departments without changing source records or task order", () => {
    const seed = makeSeed();
    const tasks = [
      task("older", "alex"),
      task("newer", "alex", { createdAt: "2026-12-09T09:00:00.000Z" }),
    ];
    const original = JSON.stringify({ employees: seed.employees, tasks });
    const entries = deriveOfficeRoster(seed.employees, tasks, seed.departments);
    expect(
      filterOfficeRoster(entries, " ALEX MORGAN ", "all").map(
        (entry) => entry.employee.id,
      ),
    ).toEqual(["alex"]);
    expect(
      filterOfficeRoster(entries, "synthetic data", "all").map(
        (entry) => entry.employee.id,
      ),
    ).toEqual(["neha"]);
    expect(
      filterOfficeRoster(entries, "engineering", "all").map(
        (entry) => entry.employee.id,
      ),
    ).toEqual(["alex", "priya"]);
    expect(filterOfficeRoster(entries, "nonexistent", "all")).toEqual([]);
    expect(JSON.stringify({ employees: seed.employees, tasks })).toBe(original);
  });

  it("indexes a large task queue once instead of rescanning it for every employee", () => {
    const seed = makeSeed();
    const template = seed.employees.find((employee) => employee.id === "alex")!;
    const employees = Array.from({ length: 50 }, (_, index) => ({
      ...template,
      id: `worker-${index}`,
      name: `Test colleague ${index}`,
    }));
    let employeeLookups = 0;
    const tasks = Array.from({ length: 1000 }, (_, index) => {
      const employeeId = employees[index % employees.length].id;
      const record = task(`queued-${index}`, employeeId, { status: "queued" });
      Object.defineProperty(record, "employeeId", {
        enumerable: true,
        get() {
          employeeLookups++;
          return employeeId;
        },
      });
      return record;
    });
    const entries = deriveOfficeRoster(employees, tasks, seed.departments);
    expect(entries).toHaveLength(50);
    expect(
      entries.every((entry) => entry.queued === 20 && !entry.available),
    ).toBe(true);
    expect(employeeLookups).toBeLessThanOrEqual(tasks.length * 2);
    expect(entries.reduce((count, entry) => count + entry.queued, 0)).toBe(
      1000,
    );
  });

  it("preserves priority and recency when selecting the relevant assignment from the shared index", () => {
    const seed = makeSeed();
    const tasks = [
      task("routine", "alex", {
        status: "queued",
        priority: 5,
        createdAt: "2026-12-09T10:00:00.000Z",
      }),
      task("priority-old", "alex", { status: "queued", priority: 1 }),
      task("priority-new", "alex", {
        status: "queued",
        priority: 1,
        createdAt: "2026-12-09T09:00:00.000Z",
      }),
      task("other-worker", "maya", { status: "working", simulated: false }),
    ];
    const entries = deriveOfficeRoster(seed.employees, tasks, seed.departments);
    expect(entries.find((entry) => entry.employee.id === "alex")).toMatchObject(
      { queued: 3, genuineWorking: 0, currentTask: { id: "priority-new" } },
    );
    expect(entries.find((entry) => entry.employee.id === "maya")).toMatchObject(
      { queued: 0, genuineWorking: 1, currentTask: { id: "other-worker" } },
    );
  });
});

describe("office roster accessible and honest content", () => {
  it("keeps a working colleague's waiting assignment in attention and links its recorded blockers", () => {
    const data = makeSeed();
    const source = task("source", "maya", {
      status: "blocked",
      error: "Source figures are missing.",
    });
    const waiting = task("summary", "alex", {
      status: "queued",
      dependsOn: [source.id, "missing-task"],
      title: "Simulated team summary",
    });
    const tasks = [task("unrelated", "alex"), source, waiting];
    const signals = officeTaskSignals(tasks);
    const entries = deriveRoster(
      data.employees,
      tasks,
      data.departments,
      liveAvailability,
      signals,
    );
    const alex = entries.find((entry) => entry.employee.id === "alex")!;
    expect(alex.label).toBe("Simulation running");
    expect(filterOfficeRoster([alex], "", "attention")).toEqual([alex]);
    expect(filterOfficeRoster([alex], "", "waiting")).toEqual([alex]);
    expect(filterOfficeRoster([alex], "", "approval")).toEqual([]);
    const html = renderToStaticMarkup(
      <OfficeRoster
        employees={data.employees}
        tasks={tasks}
        departments={data.departments}
        selectedId="alex"
        deskSignals={signals}
        onFocus={vi.fn()}
        onOpenProfile={vi.fn()}
        {...liveAvailability}
      />,
    );
    expect(html).toContain(
      'aria-label="Prerequisites for Simulated team summary"',
    );
    expect(html).toContain('href="/tasks/source"');
    expect(html).toContain("Source figures are missing.");
    expect(html).toContain("Unavailable assignment missing-task");
  });
  it("labels an expired execution as recorded evidence rather than current live work", () => {
    const html = render("alex", [
      task("expired", "alex", {
        simulated: false,
        leaseExpiresAt: "2000-01-01T00:00:00.000Z",
      }),
    ]);
    expect(html).toContain("Recorded assignment");
    expect(html).toContain("Last recorded working");
    expect(html).toContain("0 Claude working");
    expect(html).not.toContain(">Current assignment<");
  });
  it("exposes explicit directory controls, selected focus state and separate profile/floor actions", () => {
    const html = render("alex");
    expect(html).toContain("Team desk");
    expect(html).toContain('aria-label="Search office team"');
    expect(html).toContain('aria-label="Filter office team"');
    expect(html).toContain('aria-label="Selected colleague"');
    expect(html).toMatch(
      /aria-label="Focus on Alex Morgan"[^>]*aria-pressed="true"/,
    );
    expect(html).toContain('aria-label="Open profile for Alex Morgan"');
    expect(html).toContain('aria-label="Show Alex Morgan on floor"');
    expect(html.indexOf('aria-label="Selected colleague"')).toBeLessThan(
      html.indexOf('aria-label="Office colleagues"'),
    );
    expect(
      html.indexOf('aria-label="Open profile for Alex Morgan"'),
    ).toBeLessThan(html.indexOf('aria-label="Office colleagues"'));
    expect(html).not.toContain("YOUR PEOPLE, IN VIEW");
    expect(html).toContain("No active assignment");
    expect(html).toContain("Idle motion is decorative");
  });

  it("labels simulation and actual blockers instead of reporting completed historical output as active work", () => {
    const html = render("alex", [
      task("simulation", "alex", {
        status: "blocked",
        error: "Required evidence is unavailable.",
      }),
    ]);
    expect(html).toContain("Test execution. This is not genuine Claude work.");
    expect(html).toContain("Recorded blocker");
    expect(html).toContain("Required evidence is unavailable.");
    expect(html).toContain("Assignment brief");
    expect(html).toContain("Task context v1");
  });

  it("keeps Kuchu Puchu's existing identity and manual integration limitation visible", () => {
    const html = render("coo");
    expect(html).toContain("Kuchu Puchu remains the permanent COO.");
    expect(html).toContain("Direct connection is unverified");
    expect(html).not.toContain(">Current assignment<");
    expect(html).not.toContain("Promote");
    expect(html).not.toContain("Edit permissions");
  });

  it("offers an honest empty office and initial selection state without creating fake people", () => {
    const html = render(undefined, [], []);
    expect(html).toContain("No colleagues in the office yet.");
    expect(html).toContain("Choose a colleague");
    expect(html).not.toContain("Focus on");
    expect(html).not.toContain("Open profile for");
  });
});
