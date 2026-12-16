import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
let api: typeof import("../src/app/api/[...path]/route");
let auth: typeof import("../src/lib/auth");
let store: typeof import("../src/lib/store");
let seed: typeof import("../src/lib/seed");
let domain: typeof import("../src/lib/domain");
let directory: string;
const base = "http://127.0.0.1:3000";
beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), "sa-api-test-"));
  process.env.SA_DATA_DIR = join(directory, "data");
  process.env.SA_WORKSPACE_DIR = join(directory, "workspaces");
  store = await import("../src/lib/store");
  seed = await import("../src/lib/seed");
  domain = await import("../src/lib/domain");
  auth = await import("../src/lib/auth");
  api = await import("../src/app/api/[...path]/route");
});
beforeEach(() => {
  store.mutateState((s) => Object.assign(s, seed.makeSeed()));
});
afterAll(() => {
  store.closeStore();
  rmSync(directory, { recursive: true, force: true });
});
function request(
  body: unknown,
  authenticated = true,
  headers: Record<string, string> = {},
) {
  return new Request(base + "/api/action", {
    method: "POST",
    headers: {
      host: "127.0.0.1:3000",
      origin: base,
      "content-type": "application/json",
      ...(authenticated
        ? { cookie: auth.createSessionCookie().split(";")[0] }
        : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
async function post(type: string, payload: unknown, authenticated = true) {
  return api.POST(request({ type, payload }, authenticated));
}
async function get(
  path: string,
  authenticated = true,
  headers: Record<string, string> = {},
) {
  return api.GET(
    new Request(base + "/api/" + path, {
      headers: {
        host: "127.0.0.1:3000",
        ...(authenticated
          ? { cookie: auth.createSessionCookie().split(";")[0] }
          : {}),
        ...headers,
      },
    }),
    { params: Promise.resolve({ path: path.split("/") }) },
  );
}

describe("loopback authentication boundary", () => {
  it("requires founder authentication before returning company state or mutating records", async () => {
    expect((await get("state", false)).status).toBe(401);
    expect(
      (
        await post(
          "project.create",
          { name: "Unauthorized", objective: "No" },
          false,
        )
      ).status,
    ).toBe(401);
    expect(store.readState().projects).toEqual([]);
  });
  it("accepts signed, unexpired cookies and rejects tampered or malformed signatures", () => {
    const signed = auth.createSessionCookie().split(";")[0];
    expect(
      auth.isAuthenticated(new Request(base, { headers: { cookie: signed } })),
    ).toBe(true);
    expect(
      auth.isAuthenticated(
        new Request(base, { headers: { cookie: signed + ".suffix" } }),
      ),
    ).toBe(false);
    expect(
      auth.isAuthenticated(
        new Request(base, { headers: { cookie: signed.slice(0, -1) + "z" } }),
      ),
    ).toBe(false);
    expect(
      auth.isAuthenticated(
        new Request(base, {
          headers: { cookie: "sa_founder=1234567890123." + "é".repeat(64) },
        }),
      ),
    ).toBe(false);
  });
  it("blocks cross-origin writes, DNS rebinding hosts and cross-site resource requests", async () => {
    expect(
      (
        await api.POST(
          request(
            {
              type: "project.create",
              payload: { name: "Blocked", objective: "No" },
            },
            true,
            { origin: "https://attacker.example" },
          ),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await api.POST(
          request(
            {
              type: "project.create",
              payload: { name: "Blocked", objective: "No" },
            },
            true,
            { host: "attacker.example" },
          ),
        )
      ).status,
    ).toBe(400);
    expect(
      (await get("state", true, { "sec-fetch-site": "cross-site" })).status,
    ).toBe(400);
    expect(
      (await get("state", true, { "x-forwarded-host": "attacker.example" }))
        .status,
    ).toBe(400);
    expect(store.readState().projects).toEqual([]);
  });
  it("accepts the documented 127.0.0.1 address after Next rewrites it to localhost", async () => {
    const headers = {
      host: "127.0.0.1:3000",
      origin: "http://127.0.0.1:3000",
      "x-forwarded-host": "127.0.0.1:3000",
      "content-type": "application/json",
    };
    const state = await api.GET(
      new Request("http://localhost:3000/api/state", { headers }),
      { params: Promise.resolve({ path: ["state"] }) },
    );
    expect(state.status).toBe(401);
    const write = await api.POST(
      new Request("http://localhost:3000/api/action", {
        method: "POST",
        headers,
        body: JSON.stringify({
          type: "project.create",
          payload: { name: "Local", objective: "Open" },
        }),
      }),
    );
    expect(write.status).toBe(401);
    expect(
      (
        await api.GET(
          new Request("http://localhost:3000/api/state", {
            headers: { host: "127.0.0.1:4000" },
          }),
          { params: Promise.resolve({ path: ["state"] }) },
        )
      ).status,
    ).toBe(400);
  });
  it("fails closed if the local access code file is corrupt instead of accepting an empty secret", () => {
    auth.createSessionCookie();
    const path = join(directory, "data", "local-access-code");
    const original = readFileSync(path, "utf8");
    try {
      writeFileSync(path, "");
      expect(() => auth.authenticateCode("")).toThrow(/invalid/);
    } finally {
      writeFileSync(path, original, { mode: 0o600 });
    }
  });
  it("sets private same-site cookies after an official local code sign-in", async () => {
    auth.createSessionCookie();
    const code = readFileSync(
      join(directory, "data", "local-access-code"),
      "utf8",
    ).trim();
    const response = await post("login", code, false);
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain(
      "HttpOnly; SameSite=Strict",
    );
    expect(response.headers.get("set-cookie")).not.toContain(code);
    expect(await response.json()).toEqual({ ok: true });
  });
});

describe("strict management operation contracts", () => {
  it("strips routing ids before employee and department domain validation", async () => {
    const employee = await post("employee.update", {
      id: "alex",
      name: "Alexandra Morgan",
    });
    expect(employee.status).toBe(200);
    expect((await employee.json()).result.name).toBe("Alexandra Morgan");
    const department = await post("department.update", {
      id: "engineering",
      name: "Product Engineering",
    });
    expect(department.status).toBe(200);
    expect((await department.json()).result.name).toBe("Product Engineering");
  });
  it("groups assignments under project milestones and releases them without changing work history on removal", async () => {
    const project = domain.createProject({
      name: "Release",
      objective: "Group assignments",
    });
    const input = {
      projectId: project.id,
      title: " Draft ready ",
      description: "Initial review",
      dueDate: "2028-02-29",
    };
    expect((await post("milestone.create", input, false)).status).toBe(401);
    const created = await post("milestone.create", input);
    expect(created.status).toBe(200);
    const { result: milestone } = await created.json();
    expect(milestone).toMatchObject({
      title: "Draft ready",
      description: "Initial review",
      dueDate: "2028-02-29",
      status: "open",
    });
    const identity = { projectId: project.id, id: milestone.id };
    const task = domain.createTask({
      title: "Draft",
      instructions: "Prepare the draft.",
      projectId: project.id,
      milestoneId: milestone.id,
      simulated: true,
    });
    const note = domain.createTask({
      title: "Check",
      instructions: "Review findings.",
      projectId: project.id,
      simulated: true,
    });
    const link = { id: note.id, milestoneId: milestone.id };
    expect((await post("task.milestone", link)).status).toBe(200);
    const linked = store.readState();
    expect(linked.tasks.find((t) => t.id === note.id)).toEqual({
      ...note,
      milestoneId: milestone.id,
    });
    expect((await post("task.milestone", link)).status).toBe(200);
    expect(store.readState().revision).toBe(linked.revision);
    const updated = await post("milestone.update", {
      ...identity,
      status: "reached",
      dueDate: null,
    });
    expect((await updated.json()).result).toMatchObject({
      title: "Draft ready",
      status: "reached",
      dueDate: null,
    });
    store.closeStore();
    expect(store.readState().milestones[0].status).toBe("reached");
    expect(
      (await post("task.milestone", { id: note.id, milestoneId: null })).status,
    ).toBe(200);
    const removed = await post("milestone.delete", identity);
    expect((await removed.json()).result).toEqual({
      deleted: true,
      tasksReleased: 1,
    });
    const final = store.readState();
    expect(final.milestones).toEqual([]);
    const { milestoneId: removedId, ...originalTask } = task;
    expect(removedId).toBe(milestone.id);
    expect(final.tasks).toEqual([originalTask, note]);
    expect(final.events.map((e) => e.type)).toEqual(
      expect.arrayContaining([
        "milestone.created",
        "milestone.updated",
        "milestone.deleted",
        "task.milestone_changed",
      ]),
    );
  });

  it("rejects missing, cross-project and invalid milestone inputs atomically", async () => {
    const project = domain.createProject({ name: "One", objective: "Review" });
    const other = domain.createProject({ name: "Two", objective: "Research" });
    const create = await post("milestone.create", {
      projectId: project.id,
      title: "One milestone",
    });
    const { result: milestone } = await create.json();
    const taskInput = {
      title: "Check",
      instructions: "Review.",
      simulated: true,
    };
    const task = domain.createTask({ ...taskInput, projectId: other.id });
    const before = store.readState();
    for (const [type, data] of [
      ["task.create", { ...taskInput, milestoneId: milestone.id }],
      [
        "task.create",
        { ...taskInput, projectId: other.id, milestoneId: milestone.id },
      ],
      ["task.milestone", { id: task.id, milestoneId: milestone.id }],
      ["task.milestone", { id: task.id, milestoneId: "missing" }],
      ["milestone.delete", { id: milestone.id, projectId: other.id }],
      [
        "milestone.update",
        { id: milestone.id, projectId: other.id, status: "missed" },
      ],
      [
        "milestone.update",
        { id: milestone.id, projectId: project.id, status: "invalid" },
      ],
      ["milestone.create", { title: "Absent", projectId: "missing" }],
      [
        "milestone.create",
        { title: "Invalid date", projectId: project.id, dueDate: "2027-02-29" },
      ],
    ] as const) {
      expect((await post(type, data)).status).toBe(400);
    }
    expect(store.readState()).toEqual(before);
  });

  it("duplicates through cloneFromId while keeping executive identities protected", async () => {
    const result = await post("employee.hire", {
      cloneFromId: "alex",
      count: 1,
    });
    expect(result.status).toBe(200);
    const body = await result.json();
    expect(body.result).toHaveLength(1);
    expect(body.result[0].id).not.toBe("alex");
    expect((await post("employee.hire", { cloneFromId: "coo" })).status).toBe(
      400,
    );
    expect(
      (await post("employee.hire", { cloneFromId: "alex", count: 2 })).status,
    ).toBe(400);
  });
  it("validates workflow settings and pins save and launch to the inspected version", async () => {
    const original = store.readState().workflows[0];
    for (const settings of [
      { priority: -1 },
      { priority: 11 },
      { maxConcurrent: 0 },
      { maxConcurrent: 3 },
      { maxConcurrent: 1.5 },
      { priority: "2" },
      { unsupported: true },
    ]) {
      expect(
        (await post("workflow.save", { ...original, settings })).status,
      ).toBe(400);
    }
    expect(store.readState().workflows[0]).toEqual(original);
    const settings = { priority: 10, maxConcurrent: 1 };
    const update = await post("workflow.save", { ...original, settings });
    expect(update.status).toBe(200);
    const { result: saved } = await update.json();
    expect(saved.settings).toEqual(settings);
    expect(
      (await post("workflow.save", { ...original, name: "Stale edit" })).status,
    ).toBe(400);
    const launch = { id: saved.id, simulated: true };
    expect(
      (
        await post("workflow.start", {
          ...launch,
          expectedVersion: original.version,
        })
      ).status,
    ).toBe(400);
    expect(store.readState().runs).toHaveLength(0);
    expect(
      (
        await post("workflow.start", {
          ...launch,
          expectedVersion: saved.version,
        })
      ).status,
    ).toBe(200);
    expect(store.readState().runs[0]).toMatchObject({
      workflowVersion: saved.version,
      snapshot: { settings },
    });
  });

  it("preserves run defaults on legacy graph edits and resets them when explicitly cleared", async () => {
    const { name, description, nodes, edges } = store.readState().workflows[0];
    const graph = { name, description, nodes, edges };
    const created = await post("workflow.save", graph);
    expect(created.status).toBe(200);
    const template = (await created.json()).result;
    expect(template).not.toHaveProperty("settings");
    const legacy = { ...graph, id: template.id };
    const settings = { priority: 8, maxConcurrent: 1 };
    expect(
      (
        await post("workflow.save", {
          ...legacy,
          version: template.version,
          settings,
        })
      ).status,
    ).toBe(200);
    const edited = await post("workflow.save", {
      ...legacy,
      name: "Edited in a legacy client",
    });
    expect(edited.status).toBe(200);
    const updated = (await edited.json()).result;
    expect(updated.settings).toEqual(settings);
    const cleared = await post("workflow.save", { ...updated, settings: {} });
    expect(cleared.status).toBe(200);
    expect((await cleared.json()).result.settings).toEqual({});
    expect(
      store.readState().workflows.find((item) => item.id === template.id)
        ?.settings,
    ).toEqual({});
  });

  it("rejects unknown run actions and nonboolean execution/approval options", async () => {
    expect(
      (await post("run.control", { id: "missing", action: "launch_shell" }))
        .status,
    ).toBe(400);
    expect(
      (
        await post("workflow.start", {
          id: "quality-pipeline",
          simulated: "true",
        })
      ).status,
    ).toBe(400);
    expect(
      (await post("workflow.start", { id: "quality-pipeline" })).status,
    ).toBe(400);
    expect(
      (await post("approval.resolve", { id: "missing", approved: "yes" }))
        .status,
    ).toBe(400);
    expect(store.readState().runs).toEqual([]);
  });
  it("retries only eligible tasks via the central engine and audits task cancellation", async () => {
    const task = domain.createTask({
      title: "Retry task",
      instructions: "Provide a simple note.",
      employeeId: "alex",
      simulated: true,
    });
    store.mutateState((s) => {
      s.tasks.find((t) => t.id === task.id)!.status = "blocked";
    });
    const response = await post("task.retry", { id: task.id });
    expect(response.status).toBe(200);
    expect((await response.json()).result.status).toBe("queued");
    const cancelled = await post("task.cancel", { id: task.id });
    expect(cancelled.status).toBe(200);
    expect(
      store
        .readState()
        .events.some(
          (e) => e.taskId === task.id && e.type === "task.cancelled",
        ),
    ).toBe(true);
  });
  it("regenerates promotion instructions for the exact form payload with unchanged old prompt text", async () => {
    const previous = store.readState().employees.find((e) => e.id === "alex")!;
    const response = await post("employee.update", {
      id: "alex",
      designation: "Senior Quality Reviewer",
      instructions: previous.instructions,
      responsibilities: previous.responsibilities,
      skills: previous.skills,
      approved: true,
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.result.instructions).toContain("ROLE: Senior Quality Reviewer");
    expect(body.result.instructions).not.toContain(
      "ROLE: Senior Software Engineer",
    );
    expect(body.result.skills).toContain("quality review");
  });
  it("rejects oversized streamed bodies, invalid JSON payload objects and unknown fields", async () => {
    expect(
      (
        await api.POST(
          request({
            type: "project.create",
            payload: { name: "Large", objective: "x".repeat(2_000_001) },
          }),
        )
      ).status,
    ).toBe(413);
    expect(
      (await api.POST(request({ type: "task.create", payload: [] }))).status,
    ).toBe(400);
    expect(
      (await post("employee.update", { id: "alex", kind: "dot" })).status,
    ).toBe(400);
    expect(
      (
        await api.POST(
          request({ type: "login", payload: "wrong" }, false, {
            "content-type": "text/plain",
          }),
        )
      ).status,
    ).toBe(415);
  });
  it("rate limits incorrect local sign-in attempts before comparing further codes", async () => {
    const baseline = Date.now() - 120_000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(baseline);
    try {
      for (let i = 0; i < 10; i++)
        expect((await post("login", "wrong", false)).status).toBe(401);
      expect((await post("login", "wrong", false)).status).toBe(429);
      clock.mockReturnValue(baseline + 61_000);
      expect((await post("login", "wrong", false)).status).toBe(401);
    } finally {
      clock.mockRestore();
    }
  });
});
