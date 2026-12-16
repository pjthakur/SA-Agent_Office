import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import type { Artifact } from "../src/lib/contracts";

let store: typeof import("../src/lib/store");
let domain: typeof import("../src/lib/domain");
let seed: typeof import("../src/lib/seed");
let directory: string;

beforeAll(async () => {
  directory = mkdtempSync(join(tmpdir(), "sa-domain-test-"));
  process.env.SA_DATA_DIR = join(directory, "data");
  process.env.SA_WORKSPACE_DIR = join(directory, "workspaces");
  store = await import("../src/lib/store");
  domain = await import("../src/lib/domain");
  seed = await import("../src/lib/seed");
});
beforeEach(() => {
  store.mutateState((s) => Object.assign(s, seed.makeSeed()));
});
afterAll(() => {
  store.closeStore();
  rmSync(directory, { recursive: true, force: true });
});

describe("persistent workforce provisioning", () => {
  it("starts with ten configured Claude identities and protected executives without fabricated productivity", () => {
    const state = store.readState();
    expect(state.employees.filter((e) => e.kind === "claude")).toHaveLength(10);
    expect(state.employees.find((e) => e.id === "coo")).toMatchObject({
      name: "Kuchu Puchu",
      designation: "Chief Operating Officer",
      kind: "dot",
    });
    expect(state.tasks).toEqual([]);
    expect(state.artifacts).toEqual([]);
    expect(state.roles).toHaveLength(22);
    expect(existsSync(join(store.workspaceDir, "alex"))).toBe(true);
  });

  it("hires from an approved template with a real workspace and complete instructions without a model request", () => {
    const [employee] = domain.hireEmployees({
      name: "Nadia Patel",
      templateId: "ai-evaluation-specialist",
    });
    expect(employee.status).toBe("ready");
    expect(employee.instructions).toContain("ESCALATION");
    expect(employee.skills).toContain("llm evaluation");
    expect(existsSync(join(store.workspaceDir, employee.id))).toBe(true);
    expect(employee.history[0].config).toMatchObject({
      designation: "AI Evaluation Specialist",
    });
    expect(store.readState().tasks).toHaveLength(0);
  });

  it("keeps an unfamiliar custom role unready until a founder approves the proposed instructions", () => {
    const [employee] = domain.hireEmployees({
      name: "Peter Evans",
      designation: "Robotics Safety Analyst",
      responsibilities: ["Evaluate supplied robotic safety evidence"],
      skills: ["robotics"],
      departmentId: "research",
    });
    expect(employee.status).toBe("awaiting_approval");
    expect(() =>
      domain.createTask({
        title: "Evaluate",
        instructions: "Evaluate safety evidence.",
        employeeId: employee.id,
      }),
    ).toThrow(/No suitable/);
    expect(() =>
      domain.updateEmployee(employee.id, { status: "ready" }),
    ).toThrow(/not ready/);
    const approved = domain.updateEmployee(employee.id, { approved: true });
    expect(approved.status).toBe("ready");
  });

  it("bulk hires unique identities using one shared role configuration", () => {
    const employees = domain.hireEmployees({
      templateId: "data-annotator",
      count: 20,
    });
    expect(new Set(employees.map((e) => e.id)).size).toBe(20);
    expect(new Set(employees.map((e) => e.name)).size).toBe(20);
    expect(new Set(employees.map((e) => e.instructions)).size).toBe(1);
    expect(
      store.readState().employees.filter((e) => e.kind === "claude"),
    ).toHaveLength(30);
    expect(employees.at(-1)!.workstation.y).toBeGreaterThan(500);
  });

  it("promotes and reconfigures subsequent work without rewriting a queued task snapshot or losing memory", () => {
    store.mutateState((s) => {
      s.employees
        .find((e) => e.id === "alex")!
        .memory.push("Project architecture decision");
    });
    const task = domain.createTask({
      title: "Original task",
      instructions: "Describe a solution.",
      employeeId: "alex",
    });
    const promoted = domain.updateEmployee("alex", {
      designation: "Chief Technology Officer",
      responsibilities: [
        "Lead technical architecture",
        "Coordinate engineering delivery",
      ],
      skills: ["leadership", "architecture"],
      approved: true,
    });
    expect(promoted.instructions).toContain("Lead technical architecture");
    expect(promoted.version).toBe(2);
    expect(promoted.memory).toEqual(["Project architecture decision"]);
    expect(
      store.readState().tasks.find((t) => t.id === task.id)!.context
        .employeeVersion,
    ).toBe(1);
    expect(
      store.readState().tasks.find((t) => t.id === task.id)!.context.prompt,
    ).toContain("Senior Software Engineer");
    expect(domain.getEmployeePrompt("alex").prompt).toContain(
      "Chief Technology Officer",
    );
    expect(promoted.permissions).toEqual(["text_output"]);
  });

  it("rebuilds role semantics when a profile form submits an unchanged previous instruction document", () => {
    const previous = store.readState().employees.find((e) => e.id === "alex")!;
    const promoted = domain.updateEmployee("alex", {
      designation: "Senior Quality Reviewer",
      instructions: previous.instructions,
      responsibilities: previous.responsibilities,
      skills: previous.skills,
      approved: true,
    });
    expect(promoted.instructions).toContain("ROLE: Senior Quality Reviewer");
    expect(promoted.instructions).not.toContain(
      "ROLE: Senior Software Engineer",
    );
    expect(promoted.responsibilities).toContain(
      "Resolve rubric interpretation and difficult review cases",
    );
    expect(promoted.skills).toContain("quality review");
    const edited = domain.updateEmployee("alex", {
      designation: "Final Auditor",
      instructions:
        promoted.instructions + "\nAlso check the packaging manifest.",
      approved: true,
    });
    expect(edited.instructions).toContain("ROLE: Final Auditor");
    expect(edited.instructions).toContain("Also check the packaging manifest.");
    expect(edited.instructions).not.toContain("ROLE: Senior Quality Reviewer");
  });

  it("preserves task and configuration history when an employee is archived", () => {
    const task = domain.createTask({
      title: "Old task",
      instructions: "Prepare a note.",
      employeeId: "alex",
    });
    domain.updateEmployee("alex", { status: "archived" });
    const state = store.readState();
    expect(state.tasks.find((t) => t.id === task.id)?.status).toBe("paused");
    expect(state.employees.find((e) => e.id === "alex")?.history).toHaveLength(
      1,
    );
    expect(() =>
      domain.createTask({
        title: "New work",
        instructions: "Describe it.",
        employeeId: "alex",
      }),
    ).toThrow(/No suitable/);
  });

  it("prevents circular reporting and requires reassignment before archiving a manager", () => {
    expect(() => domain.updateEmployee("aarav", { managerId: "alex" })).toThrow(
      /Circular/,
    );
    expect(() =>
      domain.updateEmployee("aarav", { status: "archived" }),
    ).toThrow(/direct reports/);
    expect(
      store.readState().employees.find((e) => e.id === "aarav")!.managerId,
    ).toBe("coo");
  });

  it("reflects current reporting relationships in newly assembled organizational context", () => {
    domain.updateEmployee("alex", { managerId: "sarah" });
    const prompt = domain.getEmployeePrompt("alex").prompt;
    expect(prompt).toContain("Manager: Sarah Mitchell");
    expect(
      store.readState().employees.find((e) => e.id === "alex")!.version,
    ).toBe(2);
  });

  it("restricts permission escalation and immediately cancels active work when a permission is revoked", () => {
    expect(() =>
      domain.updateEmployee("alex", { permissions: ["text_output", "shell"] }),
    ).toThrow(/founder approval/);
    const task = domain.createTask({
      title: "Running task",
      instructions: "Generate output.",
      employeeId: "alex",
    });
    store.mutateState((s) => {
      const task = s.tasks[0];
      task.status = "working";
      task.leaseOwner = "test-worker";
    });
    domain.updateEmployee("alex", { permissions: [] });
    const stored = store.readState().tasks.find((t) => t.id === task.id)!;
    expect(stored.status).toBe("cancelled");
    expect(stored.error).toContain("Permission revoked");
    expect(stored.leaseOwner).toBeUndefined();
  });

  it("does not restore a permission revoked after an earlier configuration", () => {
    domain.updateEmployee("alex", { permissions: [] });
    const restored = domain.restoreEmployee("alex", 1);
    expect(restored.permissions).toEqual([]);
    expect(restored.status).toBe("awaiting_approval");
    expect(restored.version).toBe(3);
  });

  it("keeps unavailable tools unready even when explicitly approved by the founder", () => {
    const e = domain.updateEmployee("alex", {
      permissions: ["text_output", "shell"],
      approvePermissions: true,
    });
    expect(e.status).toBe("awaiting_approval");
    expect(e.readiness.join(" ")).toContain("reviewed adapter");
  });

  it("clones an identity while keeping memory and task history separate", () => {
    store.mutateState((s) => {
      s.employees.find((e) => e.id === "alex")!.memory = [
        "Confidential project-specific lesson",
      ];
    });
    const clone = domain.updateEmployee("alex", {
      action: "clone",
      name: "Irene Davis",
    });
    expect(clone.name).toBe("Irene Davis");
    expect(clone.id).not.toBe("alex");
    expect(clone.memory).toEqual([]);
    expect(clone.history).toHaveLength(1);
  });

  it("supports department creation and validated employee transfer", () => {
    const d = domain.createDepartment({
      name: "Evaluation Lab",
      description: "Evaluation methods",
    });
    const e = domain.updateEmployee("daniel", { departmentId: d.id });
    expect(e.departmentId).toBe(d.id);
    expect(domain.getEmployeePrompt("daniel").prompt).toContain(
      "Evaluation Lab",
    );
    expect(() => domain.updateDepartment(d.id, { archived: true })).toThrow(
      /Transfer/,
    );
    domain.updateDepartment(d.id, { archived: true, transferToId: "quality" });
    expect(
      store.readState().employees.find((x) => x.id === "daniel")!.departmentId,
    ).toBe("quality");
  });
});

describe("context and assignment controls", () => {
  it("applies active temporary roles only to the associated project and removes expired context", () => {
    const project = domain.createProject({
      name: "Evaluation",
      objective: "Assess response quality.",
    });
    domain.updateEmployee("alex", {
      temporaryRoles: [
        {
          id: "role-active",
          projectId: project.id,
          title: "Technical Auditor",
          instructions: "Inspect technical accuracy.",
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
        },
        {
          id: "role-expired",
          projectId: project.id,
          title: "Old Reviewer",
          instructions: "Expired instructions.",
          expiresAt: new Date(Date.now() - 3600000).toISOString(),
        },
      ],
    });
    const s = store.readState();
    const e = s.employees.find((x) => x.id === "alex")!;
    const context = domain.assembleContext(s, e, { projectId: project.id });
    expect(context.prompt).toContain("Inspect technical accuracy");
    expect(context.prompt).not.toContain("Expired instructions");
    expect(domain.getEmployeePrompt("alex").prompt).not.toContain(
      "Inspect technical accuracy",
    );
  });

  it("auto-assigns matching skills and rejects an unsuitable manual choice", () => {
    const task = domain.createTask({
      title: "Synthetic examples",
      instructions: "Generate a JSON sample.",
      requiredSkills: ["synthetic data"],
    });
    expect(task.employeeId).toBe("neha");
    expect(() =>
      domain.createTask({
        title: "Synthetic examples",
        instructions: "Generate it.",
        requiredSkills: ["synthetic data"],
        employeeId: "alex",
      }),
    ).toThrow(/No suitable/);
  });

  it("reevaluates the assignee preview against current skill matches and workload at creation", async () => {
    const { assignmentCandidates } =
      await import("../src/lib/assignment-matching");
    store.mutateState((state) => {
      for (const employee of state.employees.filter((item) =>
        ["alex", "neha"].includes(item.id),
      )) {
        employee.skills = ["Fixture routing", "Evidence review"];
        employee.createdAt =
          employee.id === "alex" ? "2025-01-01" : "2025-02-01";
      }
    });
    const request = {
      title: "Routing fixture",
      instructions: "Record this simulated choice.",
      requiredSkills: ["fixture routing", "evidence review"],
      simulated: true,
    };
    const state = store.readState();
    expect(
      assignmentCandidates(
        state.employees,
        state.tasks,
        request.requiredSkills,
      )[0].employee.id,
    ).toBe("alex");
    domain.createTask({ ...request, employeeId: "alex" });
    const refreshed = store.readState();
    const [preview] = assignmentCandidates(
      refreshed.employees,
      refreshed.tasks,
      request.requiredSkills,
    );
    expect(preview.employee.id).toBe("neha");
    expect(preview.workload).toBe(0);
    expect(domain.createTask(request).employeeId).toBe(preview.employee.id);
  });

  it("enforces independent review of artifact versions", () => {
    const artifact: Artifact = {
      id: "artifact-1",
      taskId: "original-task",
      employeeId: "sarah",
      title: "Evidence",
      path: "artifacts/test.md",
      content: "Document",
      hash: "abc",
      version: 1,
      status: "draft",
      createdAt: new Date().toISOString(),
      simulated: true,
    };
    store.mutateState((s) => {
      s.artifacts.push(artifact);
    });
    expect(() =>
      domain.createTask({
        title: "Self review",
        instructions: "Review this.",
        employeeId: "sarah",
        stage: "review",
        inputArtifactIds: [artifact.id],
      }),
    ).toThrow(/No suitable/);
    const task = domain.createTask({
      title: "Independent review",
      instructions: "Review this.",
      employeeId: "daniel",
      stage: "review",
      inputArtifactIds: [artifact.id],
    });
    expect(task.context.references).toContain("artifact:artifact-1:v1:abc");
  });

  it("retrieves approved scoped knowledge, limits unrelated data and redacts credential patterns", () => {
    domain.saveKnowledge({
      title: "Alex lesson",
      content:
        "Use explicit validation. api_key=sk-ant-superprivatecredentialvalue",
      scope: "employee",
      scopeId: "alex",
      approved: true,
    });
    domain.saveKnowledge({
      title: "Unapproved policy",
      content: "UNAPPROVED_MATERIAL",
      approved: false,
    });
    domain.saveKnowledge({
      title: "Other memory",
      content: "OTHER_EMPLOYEE_PRIVATE",
      scope: "employee",
      scopeId: "neha",
      approved: true,
    });
    const prompt = domain.getEmployeePrompt("alex").prompt;
    expect(prompt).toContain("Use explicit validation");
    expect(prompt).toContain("[REDACTED");
    expect(prompt).not.toContain("superprivatecredentialvalue");
    expect(prompt).not.toContain("UNAPPROVED_MATERIAL");
    expect(prompt).not.toContain("OTHER_EMPLOYEE_PRIVATE");
  });
});

describe("persistent invariants and recovery", () => {
  it("appends missing default workflows once while preserving customized workflows and company records", () => {
    const defaults = seed.makeSeed().workflows;
    expect(defaults.length).toBeGreaterThan(1);
    const customized = structuredClone(defaults[0]);
    customized.name = "Founder-customized production policy";
    customized.version = 8;
    customized.nodes[1].config.instructions =
      "Preserve this custom production instruction.";
    const custom = {
      ...structuredClone(customized),
      id: "founder-custom-workflow",
      name: "Private custom workflow",
      version: 3,
    };
    const project = domain.createProject({
      name: "Preserved during upgrade",
      objective: "Keep all project history intact.",
    });
    store.mutateState((s) => {
      s.workflows = [customized, custom];
    });
    const before = store.readState();
    store.closeStore();
    const database = new DatabaseSync(join(store.dataDir, "company.sqlite"));
    database.exec("DELETE FROM app_migrations");
    database.close();
    const upgraded = store.readState();
    expect(upgraded.workflows).toHaveLength(defaults.length + 1);
    expect(
      upgraded.workflows.find((workflow) => workflow.id === customized.id),
    ).toEqual(customized);
    expect(
      upgraded.workflows.find((workflow) => workflow.id === custom.id),
    ).toEqual(custom);
    expect(
      upgraded.projects.find((record) => record.id === project.id),
    ).toEqual(project);
    expect(
      upgraded.events.filter(
        (event) => event.type === "workflows.defaults_added",
      ),
    ).toHaveLength(1);
    expect(upgraded.revision).toBe(before.revision + 1);
    store.closeStore();
    const reopened = store.readState();
    expect(reopened.revision).toBe(upgraded.revision);
    expect(
      reopened.events.filter(
        (event) => event.type === "workflows.defaults_added",
      ),
    ).toHaveLength(1);
    // Deleting a default after this migration is an intentional user change.
    const removed = defaults[1].id;
    store.mutateState((s) => {
      s.workflows = s.workflows.filter((workflow) => workflow.id !== removed);
    });
    store.closeStore();
    expect(
      store.readState().workflows.some((workflow) => workflow.id === removed),
    ).toBe(false);
  });

  it("opens an existing company without milestones and preserves its assignments on repeated startup", () => {
    const project = domain.createProject({
      name: "Prior project",
      objective: "Keep existing work.",
    });
    const task = domain.createTask({
      title: "Earlier task",
      instructions: "Keep this record.",
      projectId: project.id,
    });
    const before = store.readState();
    store.closeStore();
    const database = new DatabaseSync(join(store.dataDir, "company.sqlite"));
    database.exec(
      "UPDATE company_state SET document = json_remove(document, '$.milestones') WHERE id=1",
    );
    database.close();
    const reopened = store.readState();
    expect(reopened.milestones).toEqual([]);
    expect(reopened.tasks).toEqual([task]);
    expect(reopened.projects).toEqual([project]);
    expect(reopened.revision).toBe(before.revision + 1);
    store.closeStore();
    expect(store.readState()).toEqual(reopened);
  });

  it("initializes concurrent web and worker connections without losing either process's records", async () => {
    const raceData = join(directory, "concurrent-data");
    const raceWorkspaces = join(directory, "concurrent-workspaces");
    const moduleUrl = pathToFileURL(
      join(process.cwd(), "src/lib/store.ts"),
    ).href;
    const source = `import(${JSON.stringify(moduleUrl)}).then(m=>{m.mutateState(s=>{s.projects.push({id:'process-'+process.pid,name:'Concurrent startup',objective:'Preserve both writers',status:'active',createdAt:new Date().toISOString()})});m.closeStore()})`;
    const initialize = () =>
      new Promise<void>((resolve, reject) => {
        execFile(
          process.execPath,
          ["--import", "tsx", "-e", source],
          {
            cwd: process.cwd(),
            env: {
              ...process.env,
              SA_DATA_DIR: raceData,
              SA_WORKSPACE_DIR: raceWorkspaces,
            },
          },
          (error) => (error ? reject(error) : resolve()),
        );
      });
    await Promise.all([initialize(), initialize()]);
    const database = new DatabaseSync(join(raceData, "company.sqlite"));
    const row = database
      .prepare("SELECT document FROM company_state WHERE id=1")
      .get() as { document: string };
    const final = JSON.parse(row.document);
    expect(final.projects).toHaveLength(2);
    expect(
      new Set(final.projects.map((project: { id: string }) => project.id)).size,
    ).toBe(2);
    expect(final.workflows).toHaveLength(seed.makeSeed().workflows.length);
    expect(
      database.prepare("SELECT count(*) AS count FROM app_migrations").get(),
    ).toMatchObject({ count: 1 });
    database.close();
  });

  it("does not rewrite state or churn revisions for idle scheduler and claim polls", async () => {
    const engine = await import("../src/lib/engine");
    const revision = store.readState().revision;
    store.mutateState(() => undefined);
    engine.scheduleWork();
    expect(engine.claimTask("idle-test-worker")).toBeUndefined();
    engine.scheduleWork();
    expect(store.readState().revision).toBe(revision);
  });
  it("protects COO identity, executive title and founder designation through domain and store boundaries", () => {
    expect(() =>
      domain.hireEmployees({
        templateId: "project-manager",
        designation: "COO",
      }),
    ).toThrow(/reserved/);
    expect(() =>
      domain.updateEmployee("alex", {
        designation: "Interim Chief Operating Officer",
      }),
    ).toThrow(/reserved/);
    expect(() => domain.updateEmployee("coo", { name: "Replacement" })).toThrow(
      /permanent/,
    );
    expect(() => domain.updateEmployee("coo", { status: "archived" })).toThrow(
      /cannot be archived/,
    );
    expect(() =>
      store.mutateState((s) => {
        s.employees = s.employees.filter((e) => e.id !== "coo");
      }),
    ).toThrow(/permanent COO/);
    expect(
      domain.updateEmployee("coo", { status: "suspended" }).designation,
    ).toBe("Chief Operating Officer");
  });

  it("enforces COO identity at the SQLite trigger boundary", () => {
    const db = new DatabaseSync(join(store.dataDir, "company.sqlite"));
    const altered = store.readState();
    altered.employees.find((e) => e.id === "coo")!.name = "Someone Else";
    expect(() =>
      db
        .prepare("UPDATE company_state SET document=? WHERE id=1")
        .run(JSON.stringify(altered)),
    ).toThrow(/COO invariant/);
    db.close();
    expect(store.readState().employees.find((e) => e.id === "coo")!.name).toBe(
      "Kuchu Puchu",
    );
  });

  it("rolls back a failed mutation and survives store restart with real persisted records", () => {
    const project = domain.createProject({
      name: "Durable project",
      objective: "Persist this objective.",
    });
    const before = store.readState().revision;
    expect(() =>
      store.mutateState((s) => {
        s.projects = [];
        throw new Error("abort");
      }),
    ).toThrow("abort");
    expect(store.readState().revision).toBe(before);
    store.closeStore();
    expect(
      store.readState().projects.find((p) => p.id === project.id)?.objective,
    ).toBe("Persist this objective.");
  });
});
