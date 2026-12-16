// Genuine-mode runs in a temporary database with the Claude process replaced.
// Nothing is executed or sent: the fake CLI records the exact stdin payload that
// engine → assembleContext → runClaude would have delivered.
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task, Workflow } from "../src/lib/contracts";

const mocks = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ spawn: mocks.spawn }));

const root = mkdtempSync(join(tmpdir(), "sa-corrections-"));
process.env.SA_DATA_DIR = join(root, "data");
process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
const store = await import("../src/lib/store");
const engine = await import("../src/lib/engine");
const { runClaude } = await import("../src/lib/runtime");
const { makeSeed } = await import("../src/lib/seed");

interface Payload {
  approvedEmployeeContext: string;
  assignment: {
    title: string;
    instructions: string;
    acceptanceCriteria: string;
    stage: Task["stage"];
  };
}
type Defect = { severity: "minor" | "major"; description: string };
/** Findings for one verdict. An empty list passes; a major defect fails. */
type Judge = (task: Task, version: number) => Defect[];

const state = () => store.readState();
const run = () => state().runs[0];
const file = () => state().artifacts.find((a) => a.employeeId === "alex")!;
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const draft = (version: number) =>
  `# Dataset card\n\nFull text, draft ${version}.`;
const BRIEF = {
  produce: "PRODUCE-BRIEF: write the dataset card.",
  review: "REVIEW-BRIEF: hunt for unsupported claims.",
  audit: "AUDIT-BRIEF: confirm the release evidence.",
};
const CRITERIA = {
  produce: "PRODUCE-CRITERIA: every field is documented.",
  review: "REVIEW-CRITERIA: cite evidence per defect.",
  audit: "AUDIT-CRITERIA: sign off each control.",
};
const major = (description: string): Defect[] => [
  { severity: "major", description },
];

/** One producer, two reviewers and one auditor, then the founder. */
function start(maxCorrections = 1) {
  const base = structuredClone(makeSeed().workflows[0]);
  const people = {
    produce: ["alex"],
    review: ["sarah", "daniel"],
    audit: ["oliver"],
  };
  for (const node of base.nodes) {
    const key = node.id as keyof typeof people;
    if (!people[key]) continue;
    Object.assign(node.config, {
      count: people[key].length,
      employeeIds: people[key],
      instructions: BRIEF[key],
      acceptanceCriteria: CRITERIA[key],
      model: key === "produce" ? "sonnet" : "opus",
      maxCorrections,
    });
  }
  const workflow = engine.saveWorkflow({ ...base, id: "cards" } as Workflow);
  engine.startWorkflow(workflow.id, {
    simulated: false,
    subscriptionVerified: true,
  });
}

/** Run until idle and return what each assignment was actually sent. */
async function drain(judge: Judge) {
  const sent: { task: Task; payload: Payload; args: string[] }[] = [];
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
      let reply: unknown = { loggedIn: true, authMethod: "claude.ai" };
      if (args.includes("--print")) {
        sent.push({ task: current, payload: JSON.parse(stdin), args });
        const { version, hash, id } = file() ?? { version: 0 };
        const defects = version ? judge(current, version) : [];
        const failed = defects.some((d) => d.severity === "major");
        reply = {
          subtype: "success",
          result: ["review", "audit"].includes(current.stage)
            ? JSON.stringify({
                reviews: [
                  {
                    artifactId: id,
                    artifactVersion: version,
                    artifactHash: hash,
                    verdict: failed ? "fail" : "pass",
                    score: failed ? 40 : 90,
                    summary: `Summary by ${current.employeeId} on v${version}`,
                    defects: defects.map((d) => ({
                      ...d,
                      evidence: `Evidence: ${d.description}`,
                      correction: `Remedy: ${d.description}`,
                    })),
                  },
                ],
              })
            : draft(version + 1),
        };
      }
      child.stdout.emit("data", Buffer.from(JSON.stringify(reply)));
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
    });
  });
});
afterAll(() => {
  store.closeStore();
  rmSync(root, { recursive: true, force: true });
});

describe.each(["review", "audit"] as const)("%s correction handoff", (gate) => {
  const rejectFirst: Judge = (task, version) =>
    version === 1 && task.stage === gate
      ? major(`Field unit missing, found by ${task.employeeId}`)
      : [];

  it("sends the producer their own brief, the current file and its defects", async () => {
    start();
    const sent = await drain(rejectFirst);
    const corrections = sent.filter((s) => s.task.stage === "correction");
    expect(corrections).toHaveLength(1);
    const [{ task, payload, args }] = corrections;
    const production = state().tasks.find((t) => t.stage === "production")!;
    expect(task.employeeId).toBe("alex");
    expect(task.artifactId).toBe(file().id);
    expect(task.requiredSkills).toEqual(production.requiredSkills);
    expect(args[args.indexOf("--model") + 1]).toBe("sonnet");

    // Both copies the CLI receives: the assembled prompt and the assignment.
    expect(payload.assignment.acceptanceCriteria).toBe(CRITERIA.produce);
    expect(payload.assignment.title).toContain(production.title);
    const raters = gate === "review" ? ["sarah", "daniel"] : ["oliver"];
    for (const text of [
      payload.approvedEmployeeContext,
      payload.assignment.instructions,
    ]) {
      expect(text).toContain(production.instructions);
      expect(text).toContain("return the complete revised artifact");
      for (const rater of raters) {
        expect(text).toContain(`Summary by ${rater} on v1`);
        expect(text).toContain(`Field unit missing, found by ${rater}`);
        expect(text).toContain(`Remedy: Field unit missing, found by ${rater}`);
      }
    }
    const everything = JSON.stringify(payload);
    expect(everything).toContain(sha(draft(1)));
    expect(payload.approvedEmployeeContext).toContain(draft(1));
    expect(payload.approvedEmployeeContext).toContain(
      `ACCEPTANCE CRITERIA:\n${CRITERIA.produce}`,
    );
    for (const reviewerWording of [
      BRIEF.review,
      BRIEF.audit,
      CRITERIA.review,
      CRITERIA.audit,
      "Independently assess",
      "Return ONLY JSON",
      "REQUIRED OUTPUT: JSON object",
    ])
      expect(everything).not.toContain(reviewerWording);
  });

  it("re-reviews and re-audits the exact new version before the founder decides", async () => {
    start();
    const sent = await drain(rejectFirst);
    expect(file()).toMatchObject({ version: 2, content: draft(2) });
    expect(file().hash).toBe(sha(draft(2)));
    const judged = (stage: string) =>
      state()
        .reviews.filter(
          (r) =>
            r.artifactVersion === 2 &&
            r.artifactHash === file().hash &&
            state().tasks.find((t) => t.id === r.taskId)?.stage === stage,
        )
        .map((r) => r.reviewerId)
        .sort();
    expect(judged("review")).toEqual(["daniel", "sarah"]);
    expect(judged("audit")).toEqual(["oliver"]);
    // Reviewers still get reviewer instructions and the producer's brief.
    const second = sent.filter((s) => s.task.stage === "review").at(-1)!;
    expect(second.payload.assignment.instructions).toContain(
      "Return ONLY JSON",
    );
    expect(second.payload.approvedEmployeeContext).toContain(
      `ORIGINAL REQUIREMENTS: ${BRIEF.produce}`,
    );
    expect(second.payload.approvedEmployeeContext).toContain(draft(2));

    expect(run().status).toBe("awaiting_approval");
    const [approval] = state().approvals;
    expect(approval.status).toBe("pending");
    expect(approval.artifactVersions?.[file().id]).toBe(2);
    expect(approval.artifactHashes[file().id]).toBe(file().hash);
  });

  it("stops at the correction limit and sends only the current version's defects", async () => {
    start(2);
    const sent = await drain((task, version) =>
      task.stage === gate ? major(`Problem in v${version}`) : [],
    );
    const prompts = sent
      .filter((s) => s.task.stage === "correction")
      .map((s) => s.payload.approvedEmployeeContext);
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain("Problem in v1");
    expect(prompts[1]).toContain("Problem in v2");
    expect(prompts[1]).not.toContain("Problem in v1");
    expect(prompts[1]).toContain(draft(2));
    expect(prompts[1]).not.toContain(draft(1));
    expect(run().nodes[gate]).toMatchObject({
      status: "failed",
      correctionCycle: 2,
    });
    expect(run().status).toBe("failed");
    expect(state().approvals).toEqual([]);
  });
});

it("includes minor defects from a reviewer who passed the rejected version", async () => {
  start();
  const sent = await drain((task, version) => {
    if (version > 1 || task.stage !== "review") return [];
    return task.employeeId === "sarah"
      ? major("Schema is wrong")
      : [{ severity: "minor", description: "Typo in the title" }];
  });
  const correction = sent.find((s) => s.task.stage === "correction")!;
  expect(correction.payload.assignment.instructions).toContain(
    "Schema is wrong",
  );
  expect(correction.payload.assignment.instructions).toContain(
    "Typo in the title",
  );
});

it("sends no correction once billing confirmation is revoked", async () => {
  start();
  const sent = await drain((task, version) => {
    if (version > 1 || task.stage !== "review") return [];
    if (state().reviews.length === 1)
      engine.updateSettings({ billingConfirmed: false });
    return major("Schema is wrong");
  });
  expect(sent.some((s) => s.task.stage === "correction")).toBe(false);
  const queued = state().tasks.find((t) => t.stage === "correction");
  expect(queued?.status).toBe("queued");
  expect(file().version).toBe(1);
});

it("blocks instead of falling back to reviewer wording when the original assignment is missing", async () => {
  start();
  const sent = await drain((task, version) => {
    if (version > 1 || task.stage !== "review") return [];
    store.mutateState((s) => {
      s.tasks = s.tasks.filter((t) => t.stage !== "production");
    });
    return major("Schema is wrong");
  });
  expect(sent.some((s) => s.task.stage === "correction")).toBe(false);
  expect(run().nodes.review).toMatchObject({
    status: "blocked",
    correctionCycle: 0,
  });
  expect(run().nodes.review.error).toMatch(/original production assignment/);
  expect(state().approvals).toEqual([]);
});
