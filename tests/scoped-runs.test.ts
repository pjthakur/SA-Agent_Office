// Genuine-mode runs in a temporary database with the Claude process replaced.
// Nothing is executed or sent: the fake CLI answers with fixtures and records
// the exact payload each assignment would have delivered. The fixtures copy the
// shape of the pilot that failed: five producers, a 120-word limit, answers of
// 154 to 212 words and parts that overlapped.
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "../src/lib/contracts";
import { countWords, type BriefContent } from "../src/lib/project-brief";
import { ROLE_PLAYBOOKS } from "../src/lib/role-playbooks";

const mocks = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ spawn: mocks.spawn }));

const root = mkdtempSync(join(tmpdir(), "sa-scoped-"));
process.env.SA_DATA_DIR = join(root, "data");
process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
const store = await import("../src/lib/store");
const engine = await import("../src/lib/engine");
const domain = await import("../src/lib/domain");
const { runClaude } = await import("../src/lib/runtime");
const { makeSeed } = await import("../src/lib/seed");

const SECTIONS = [
  ["alex", "decision-tree", "Targeted retry decision tree"],
  ["priya", "timeline", "Timeline and evidence"],
  ["neha", "retry-gate", "Future-run retry gate"],
  ["james", "measurable-checks", "Next-run measurable checks"],
  ["sofia", "stop-gates", "Stop and approval gates"],
] as const;
const titleOf = Object.fromEntries(SECTIONS.map(([o, , t]) => [o, t]));
const BRIEF: BriefContent = {
  goal: "GOAL-V1 explain the failed pilot.",
  evidence: "EVIDENCE-V1 the supplied run record.",
  deliverable: "Five short sections.",
  passCriteria: "PASS-V1 every claim cites the record.",
  sections: SECTIONS.map(([ownerId, id, title]) => ({
    id,
    title,
    scope: `SCOPE-V1 only ${id}.`,
    ownerId,
    maxWords: 120,
    format: "markdown",
    requiredHeadings: [title],
  })),
};
/** A file of exactly `words` words under its required heading. */
const text = (owner: string, words: number, mark = "fact") => {
  const heading = `# ${titleOf[owner]}`;
  return `${heading}\n\n${Array(words - countWords(heading))
    .fill(mark)
    .join(" ")}`;
};

type Reply = (task: Task, attempt: number) => string | undefined;
interface Sent {
  task: Task;
  prompt: string;
  instructions: string;
  rework?: string;
}
const state = () => store.readState();
const run = () => state().runs.at(-1)!;
const tasks = (stage: Task["stage"]) =>
  state().tasks.filter((t) => t.runId === run().id && t.stage === stage);
const fileOf = (owner: string) =>
  state().artifacts.find(
    (a) => a.runId === run().id && a.employeeId === owner,
  )!;
const projectId = () => state().projects.at(-1)!.id;

function saveBrief(change: (b: BriefContent) => void = () => {}) {
  const brief = structuredClone(BRIEF);
  change(brief);
  const current = state().projects.at(-1)!.brief?.version ?? 0;
  return domain.saveProjectBrief({
    projectId: projectId(),
    expectedVersion: current,
    brief,
  });
}
const start = (options: Record<string, unknown> = {}) =>
  engine.startWorkflow("quality-pipeline", {
    simulated: false,
    subscriptionVerified: true,
    projectId: projectId(),
    expectedBriefVersion: state().projects.at(-1)!.brief?.version,
    ...options,
  });
const verdicts = (
  task: Task,
  defect: (owner: string, version: number) => string | undefined = () =>
    undefined,
) =>
  JSON.stringify({
    reviews: task.inputArtifactIds.map((id) => {
      const a = state().artifacts.find((x) => x.id === id)!;
      const problem = defect(a.employeeId, a.version);
      return {
        artifactId: id,
        artifactVersion: a.version,
        artifactHash: a.hash,
        verdict: problem ? "fail" : "pass",
        score: problem ? 40 : 92,
        summary: "Fixture verdict",
        defects: problem
          ? [
              {
                severity: "major",
                description: problem,
                evidence: "Fixture evidence",
                correction: "Fixture remedy",
              },
            ]
          : [],
      };
    }),
  });

/** Run until idle. `reply` may override an answer; the default always conforms. */
async function drain(reply: Reply = () => undefined): Promise<Sent[]> {
  const sent: Sent[] = [];
  let current: Task;
  mocks.spawn.mockImplementation((_command: string, args: string[]) => {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn(),
    });
    let stdin = "";
    child.stdin.on("data", (chunk: Buffer) => (stdin += chunk.toString()));
    child.stdin.on("end", () => {
      let answer: unknown = { loggedIn: true, authMethod: "claude.ai" };
      if (args.includes("--print")) {
        const payload = JSON.parse(stdin);
        sent.push({
          task: current,
          prompt: payload.approvedEmployeeContext,
          instructions: payload.assignment.instructions,
          rework: payload.assignment.rework,
        });
        answer = {
          subtype: "success",
          result:
            reply(current, current.attempts) ??
            (["review", "audit"].includes(current.stage)
              ? verdicts(current)
              : text(current.employeeId, 110)),
        };
      }
      child.stdout.emit("data", Buffer.from(JSON.stringify(answer)));
      child.emit("close", 0);
    });
    return child;
  });
  for (let i = 0; i < 30; i++) {
    engine.scheduleWork();
    let task: Task | undefined;
    while ((task = engine.claimTask("test-worker"))) {
      current = task;
      engine.completeTask(
        task.id,
        await runClaude(task, new AbortController().signal),
      );
    }
  }
  return sent;
}

beforeEach(() => {
  mocks.spawn.mockReset();
  store.mutateState((s) => {
    Object.assign(s, makeSeed());
    Object.assign(s.settings, {
      billingConfirmed: true,
      runtimeEnabled: true,
      workerHeartbeat: new Date().toISOString(),
      workerId: "worker-new",
      briefWorkerId: "worker-new",
    });
  });
  domain.createProject({ name: "Pilot", objective: "OBJECTIVE-V1" });
});
afterAll(() => {
  store.closeStore();
  rmSync(root, { recursive: true, force: true });
});

describe("without a brief", () => {
  it("behaves as before: producers pick their own part and long files reach review", async () => {
    start();
    const sent = await drain((task) =>
      task.stage === "production" ? text(task.employeeId, 212) : undefined,
    );
    const production = sent.filter((s) => s.task.stage === "production");
    expect(production).toHaveLength(5);
    expect(
      new Set(
        production.map((s) => s.instructions.replace(/contributor \d/, "")),
      ).size,
    ).toBe(1);
    for (const { task, prompt, instructions, rework } of sent) {
      expect(instructions).toMatch(/You are contributor \d of \d/);
      expect(prompt).toContain("PROJECT OBJECTIVE");
      expect(prompt).toContain("OBJECTIVE-V1");
      expect(prompt + instructions).not.toMatch(
        /ROLE PLAYBOOK|PROJECT BRIEF|AUTOMATIC CHECK|REFERENCE FILES/,
      );
      expect(rework).toBeUndefined();
      expect(task.scope).toBeUndefined();
    }
    expect(run().brief).toBeUndefined();
    expect(tasks("review")).toHaveLength(3);
    expect(run().status).toBe("awaiting_approval");
  });
});

describe("with a brief", () => {
  it("sends five producers five different sections, then reviews, audits and waits for the founder", async () => {
    saveBrief();
    start();
    const sent = await drain();
    const production = sent.filter((s) => s.task.stage === "production");
    expect(production.map((s) => s.task.employeeId).sort()).toEqual(
      SECTIONS.map(([owner]) => owner).sort(),
    );
    expect(new Set(production.map((s) => s.task.scope?.section?.id)).size).toBe(
      5,
    );
    for (const { task, instructions, prompt } of production) {
      const [, id, title] = SECTIONS.find(([o]) => o === task.employeeId)!;
      expect(task.title).toBe(title);
      expect(instructions.match(/^Section ID: .*$/gm)).toEqual([
        `Section ID: ${id}`,
      ]);
      expect(instructions).toContain(ROLE_PLAYBOOKS.producer.instructions);
      expect(instructions).toContain("Word limit: 120 words");
      expect(instructions).not.toMatch(
        /You are contributor|distinct, clearly labeled/,
      );
      expect(prompt).toContain("GOAL-V1");
      expect(prompt).not.toContain("OBJECTIVE-V1");
    }
    const review = sent.find((s) => s.task.stage === "review")!;
    expect(review.instructions).toContain(ROLE_PLAYBOOKS.reviewer.instructions);
    expect(
      review.prompt.match(/AUTOMATIC CHECK OF THIS VERSION: 110 words/g),
    ).toHaveLength(5);
    // Reviewers see each section's rules, not five copies of the producer playbook.
    expect(review.prompt).not.toContain(ROLE_PLAYBOOKS.producer.instructions);
    const audit = sent.find((s) => s.task.stage === "audit")!;
    expect(audit.instructions).toContain(ROLE_PLAYBOOKS.auditor.instructions);
    expect(audit.task.inputArtifactIds).toHaveLength(5);

    expect(run().status).toBe("awaiting_approval");
    expect(run().nodes.end.status).toBe("pending");
    const [approval] = state().approvals;
    expect(approval.status).toBe("pending");
    for (const a of state().artifacts) {
      expect(approval.artifactHashes[a.id]).toBe(a.hash);
      expect(
        state().reviews.filter(
          (r) => r.artifactId === a.id && r.artifactHash === a.hash,
        ),
      ).toHaveLength(5);
    }
  });

  it.each<[string, (b: BriefContent) => void, RegExp]>([
    [
      "a missing section",
      (b) => b.sections.pop(),
      /5 production slots and the brief has 4 sections/,
    ],
    [
      "a duplicate section ID",
      (b) => (b.sections[1].id = "decision-tree"),
      /share the ID/,
    ],
    [
      "a duplicate owner",
      (b) => (b.sections[1].ownerId = "alex"),
      /Give each section its own owner/,
    ],
    [
      "a section without an owner",
      (b) => delete b.sections[0].ownerId,
      /has no owner/,
    ],
    [
      "an owner who reviews",
      (b) => (b.sections[0].ownerId = "sarah"),
      /Reviewers must be independent/,
    ],
    ["no pass criteria", (b) => (b.passCriteria = ""), /Add the pass criteria/],
  ])(
    "refuses %s before anything is recorded or queued",
    (_, change, reason) => {
      saveBrief(change);
      const before = JSON.stringify(state());
      expect(() => start()).toThrow(reason);
      expect(() => start({ simulated: true })).toThrow(reason);
      expect(JSON.stringify(state())).toBe(before);
      engine.scheduleWork();
      expect(state().runs).toHaveLength(0);
      expect(state().tasks).toHaveLength(0);
      expect(mocks.spawn).not.toHaveBeenCalled();
    },
  );

  it("refuses a map the founder has not seen and a worker that cannot follow it", () => {
    saveBrief();
    expect(() => start({ expectedBriefVersion: undefined })).toThrow(
      /Check its assignment map/,
    );
    saveBrief((b) => (b.goal = "GOAL-V2"));
    expect(() => start({ expectedBriefVersion: 1 })).toThrow(/version 2/);
    store.mutateState((s) => {
      s.settings.workerId = "worker-old";
    });
    expect(() => start()).toThrow(/Restart GPT HQ/);
    expect(() => start({ simulated: true })).toThrow(/Restart GPT HQ/);
    expect(state().runs).toHaveLength(0);
    // The same old worker can still run projects without a brief.
    expect(
      start({ projectId: undefined, expectedBriefVersion: undefined }).brief,
    ).toBeUndefined();
  });

  it("never gives a section to someone else when its owner is unavailable", async () => {
    saveBrief();
    start();
    domain.updateEmployee("sofia", { status: "paused" });
    expect(await drain()).toHaveLength(0);
    expect(run().nodes.produce).toMatchObject({
      status: "blocked",
      taskIds: [],
    });
    expect(run().nodes.produce.error).toMatch(/Sofia Reyes can no longer take/);
    domain.updateEmployee("sofia", { status: "ready" });
    engine.controlRun(run().id, "pause");
    engine.controlRun(run().id, "resume");
    await drain();
    expect(run().status).toBe("awaiting_approval");
  });

  it("keeps work in flight on the brief, role and playbook it started with", async () => {
    saveBrief();
    start();
    engine.scheduleWork();
    const queued = tasks("production").map((t) => t.context.prompt);
    // Everything the founder can edit changes while producers are still queued.
    saveBrief((b) => {
      b.goal = "GOAL-V2";
      b.passCriteria = "PASS-V2";
      b.sections.forEach((s) => {
        s.scope = `SCOPE-V2 ${s.id}`;
        s.maxWords = 5;
      });
    });
    for (const id of ["sofia", "sarah", "oliver"])
      domain.updateEmployee(id, {
        instructions: "ROLE-V2 a different role that must not reach this run.",
      });
    store.mutateState((s) => {
      s.projects.at(-1)!.objective = "OBJECTIVE-V2";
      s.workflows.find(
        (w) => w.id === "quality-pipeline",
      )!.nodes[2].config.instructions = "STAGE-V2";
    });
    const original = ROLE_PLAYBOOKS.auditor.instructions;
    ROLE_PLAYBOOKS.auditor.instructions = "PLAYBOOK-V2";
    let sent: Sent[];
    try {
      sent = await drain((task) =>
        task.stage === "review"
          ? verdicts(task, (owner, v) =>
              owner === "sofia" && v === 1 ? "Unsupported claim" : undefined,
            )
          : undefined,
      );
    } finally {
      ROLE_PLAYBOOKS.auditor.instructions = original;
    }
    expect(
      sent.filter((s) => s.task.stage === "production").map((s) => s.prompt),
    ).toEqual(queued);
    expect(sent.map((s) => s.task.stage)).toContain("correction");
    expect(sent.map((s) => s.task.stage)).toContain("audit");
    for (const { prompt, instructions } of sent) {
      expect(prompt + instructions).not.toMatch(
        /(GOAL|PASS|SCOPE|ROLE|STAGE|OBJECTIVE|PLAYBOOK)-V2/,
      );
      expect(prompt).toContain("GOAL-V1");
    }
    expect(run().brief?.version).toBe(1);
    expect(run().status).toBe("awaiting_approval");

    // A new run uses the new version, and removing the brief opts out again.
    const next = start();
    expect(next.brief?.content.goal).toBe("GOAL-V2");
    domain.saveProjectBrief({
      projectId: projectId(),
      expectedVersion: 2,
      brief: null,
    });
    expect(state().runs[0].brief?.content.goal).toBe(BRIEF.goal);
    expect(start({ expectedBriefVersion: undefined }).brief).toBeUndefined();
    expect(saveBrief().brief?.version).toBe(3);
  });

  it("keeps the launch role but only permissions that are still granted", () => {
    saveBrief();
    const { brief } = start();
    const employee = structuredClone(
      state().employees.find((e) => e.id === "sarah")!,
    );
    employee.history[0].config.permissions = ["text_output", "since_revoked"];
    employee.permissions = ["text_output", "added_after_launch"];
    employee.version = 2;
    employee.designation = "ROLE-V2";
    const context = domain.assembleContext(state(), employee, {}, brief);
    expect(context.permissions).toEqual(["text_output"]);
    expect(context.employeeVersion).toBe(1);
    expect(context.prompt).not.toMatch(
      /ROLE-V2|since_revoked|added_after_launch/,
    );
  });

  it("does not let playbook or section wording change the model", () => {
    saveBrief(
      (b) =>
        (b.sections[0].scope = "Security architecture strategy, simple format"),
    );
    start();
    engine.scheduleWork();
    const briefed = tasks("production");
    engine.controlRun(run().id, "cancel");
    start({ projectId: undefined, expectedBriefVersion: undefined });
    engine.scheduleWork();
    const legacy = tasks("production");
    for (const intelligence of ["balanced", "efficiency"] as const)
      for (const task of briefed)
        expect(
          engine.routeModel(task, {
            settings: { ...state().settings, intelligence },
          }),
        ).toEqual(
          engine.routeModel(legacy[0], {
            settings: { ...state().settings, intelligence },
          }),
        );
  });
});

describe("checks before review", () => {
  const OVER = {
    alex: 154,
    priya: 160,
    neha: 161,
    james: 171,
    sofia: 212,
  } as Record<string, number>;

  it("stops every over-long file from the pilot before a reviewer is asked", async () => {
    saveBrief();
    start();
    const sent = await drain((task) =>
      task.stage === "production"
        ? text(task.employeeId, OVER[task.employeeId])
        : undefined,
    );
    expect(sent).toHaveLength(5);
    expect(tasks("review")).toHaveLength(0);
    for (const task of tasks("production")) {
      expect(task.status).toBe("blocked");
      expect(task.failedCheck?.failures).toEqual([
        `Word limit: ${OVER[task.employeeId]} words, limit 120.`,
      ]);
    }
    expect(run().nodes.produce.error).toContain(
      "Word limit: 212 words, limit 120.",
    );
  });

  it("returns only the failing file, only when the founder retries, and reviews the new version", async () => {
    saveBrief();
    start();
    const reply: Reply = (task, attempt) =>
      task.employeeId === "sofia" && attempt === 1
        ? text("sofia", 212).replace(
            "# Stop and approval gates",
            "# Stop rules",
          )
        : undefined;
    expect(await drain(reply)).toHaveLength(5);
    const blocked = tasks("production").find((t) => t.employeeId === "sofia")!;
    expect(blocked).toMatchObject({ status: "blocked", attempts: 1 });
    expect(blocked.error).toMatch(/Word limit: 210 words, limit 120\./);
    expect(blocked.error).toContain(
      'Required heading missing: "Stop and approval gates".',
    );
    expect(tasks("review")).toHaveLength(0);
    const passed = SECTIONS.slice(0, 4).map(([owner]) => fileOf(owner));
    // Waiting never spends another request.
    expect(await drain(reply)).toHaveLength(0);

    // The retry is still judged and instructed by the version this run started with.
    saveBrief((b) => {
      b.goal = "GOAL-V2";
      b.sections.forEach((s) => (s.maxWords = 5));
    });
    engine.retryTask(blocked.id);
    const sent = await drain(reply);
    expect(sent[0].prompt).toContain("GOAL-V1");
    expect(sent[0].prompt).not.toContain("GOAL-V2");
    expect(sent[0].task.employeeId).toBe("sofia");
    expect(sent[0].rework).toContain("- Word limit: 210 words, limit 120.");
    expect(sent[0].prompt).toContain("AUTOMATIC CHECK FAILED");
    expect(sent[0].prompt).toContain("# Stop rules");
    expect(sent.filter((s) => s.task.stage === "production")).toHaveLength(1);
    expect(fileOf("sofia").version).toBe(2);
    expect(SECTIONS.slice(0, 4).map(([owner]) => fileOf(owner))).toEqual(
      passed.map((a) => ({ ...a, status: "in_review" })),
    );
    const reviewed = state().reviews.filter(
      (r) => r.artifactId === fileOf("sofia").id,
    );
    expect(reviewed).toHaveLength(5);
    expect(new Set(reviewed.map((r) => r.artifactVersion))).toEqual(
      new Set([2]),
    );
    expect(run().status).toBe("awaiting_approval");
  });

  it("keeps the existing attempt limit", async () => {
    saveBrief();
    start();
    const tooLong: Reply = (task) =>
      task.employeeId === "sofia" ? text("sofia", 212) : undefined;
    await drain(tooLong);
    const id = tasks("production").find((t) => t.employeeId === "sofia")!.id;
    engine.retryTask(id);
    expect(await drain(tooLong)).toHaveLength(1);
    const task = state().tasks.find((t) => t.id === id)!;
    expect(task).toMatchObject({
      status: "blocked",
      attempts: 2,
      maxAttempts: 2,
    });
    expect(task.error).toContain("No attempts are left");
    expect(() => engine.retryTask(id)).toThrow(/Retry limit reached/);
    expect(tasks("review")).toHaveLength(0);
  });

  it("checks a correction too, without reviewing it or using another cycle", async () => {
    saveBrief();
    start();
    const reply: Reply = (task, attempt) => {
      if (task.stage === "review")
        return verdicts(task, (owner, v) =>
          owner === "james" && v === 1 ? "Missing threshold" : undefined,
        );
      if (task.stage === "correction" && attempt === 1)
        return text("james", 171);
    };
    await drain(reply);
    const [correction] = tasks("correction");
    expect(correction).toMatchObject({
      status: "blocked",
      employeeId: "james",
    });
    expect(correction.error).toContain("Word limit: 171 words, limit 120.");
    expect(run().nodes.review).toMatchObject({
      status: "blocked",
      correctionCycle: 1,
    });
    expect(tasks("review")).toHaveLength(3);
    expect(state().reviews.some((r) => r.artifactVersion === 2)).toBe(false);

    engine.retryTask(correction.id);
    const sent = await drain(reply);
    expect(sent[0].prompt).toContain("Missing threshold");
    expect(sent[0].rework).toContain("Word limit: 171 words, limit 120.");
    expect(run().nodes.review.correctionCycle).toBe(1);
    expect(fileOf("james").version).toBe(3);
    const again = sent.filter((s) => s.task.stage === "review");
    expect(again).toHaveLength(3);
    for (const { task } of again)
      expect(task.inputArtifactIds).toEqual([fileOf("james").id]);
    expect(run().status).toBe("awaiting_approval");
  });

  it("gives a repeated audit the rest of the set to compare, without asking for verdicts on it", async () => {
    saveBrief();
    start();
    const sent = await drain((task) => {
      if (task.stage === "audit")
        return verdicts(task, (owner, v) =>
          owner === "priya" && v === 1 ? "Repeats the retry gate" : undefined,
        );
      if (task.stage === "correction") return text("priya", 100, "timeline");
    });
    const second = sent.filter(
      (s) => s.task.stage === "audit" && s.task.inputArtifactIds.length === 1,
    );
    expect(second).toHaveLength(2);
    for (const { task, prompt } of second) {
      expect(task.comparisonArtifactIds).toHaveLength(4);
      expect(prompt.match(/BEGIN REFERENCE/g)).toHaveLength(4);
      expect(prompt.match(/BEGIN ARTIFACT/g)).toHaveLength(1);
    }
    expect(run().status).toBe("awaiting_approval");
  });

  it("holds a version changed after its check, and withdraws approval when a file changes", async () => {
    saveBrief();
    start();
    engine.scheduleWork();
    for (const task of tasks("production")) {
      // Two at a time, as the worker does.
      const claimed = engine.claimTask("test-worker")!;
      engine.completeTask(claimed.id, text(claimed.employeeId, 110));
      expect(task.stage).toBe("production");
    }
    engine.reviseArtifact(fileOf("neha").id, text("neha", 161));
    expect(await drain()).toHaveLength(0);
    expect(run().nodes.review).toMatchObject({
      status: "blocked",
      taskIds: [],
    });
    expect(run().nodes.review.error).toContain(
      "Future-run retry gate (Neha Rao), version 2: Word limit: 161 words, limit 120.",
    );
    engine.reviseArtifact(fileOf("neha").id, text("neha", 119));
    engine.controlRun(run().id, "pause");
    engine.controlRun(run().id, "resume");
    await drain();
    expect(run().status).toBe("awaiting_approval");
    const approval = state().approvals.at(-1)!;
    expect(approval.artifactVersions?.[fileOf("neha").id]).toBe(3);

    engine.reviseArtifact(fileOf("alex").id, text("alex", 50));
    expect(state().approvals.find((a) => a.id === approval.id)?.status).toBe(
      "invalidated",
    );
    expect(() => engine.resolveApproval(approval.id, true, "ok")).toThrow();
    expect(run().status).not.toBe("completed");
  });

  it("completes a labeled simulation without a model request", () => {
    saveBrief((b) => {
      b.sections[0] = {
        ...b.sections[0],
        format: "json",
        requiredHeadings: undefined,
        maxWords: 4,
      };
      b.sections[1].maxWords = 4;
    });
    start({ simulated: true });
    for (let i = 0; i < 20; i++) {
      engine.scheduleWork();
      let task: Task | undefined;
      while ((task = engine.claimTask("test-worker")))
        engine.completeTask(task.id, engine.simulateTask(task));
    }
    expect(run().status).toBe("awaiting_approval");
    for (const a of state().artifacts) {
      expect(a.simulated).toBe(true);
      expect(a.content).toContain("SIMULATED");
    }
    engine.resolveApproval(state().approvals[0].id, true, "ok");
    engine.scheduleWork();
    expect(run().status).toBe("completed");
    expect(mocks.spawn).not.toHaveBeenCalled();
  });
});
