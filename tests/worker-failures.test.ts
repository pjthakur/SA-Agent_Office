// The real worker loop, runtime adapter and engine against a temporary database.
// Only the Claude process is replaced, so no request is ever sent.
import { EventEmitter } from "node:events";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Workflow } from "../src/lib/contracts";

const mocks = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ spawn: mocks.spawn }));

const root = mkdtempSync(join(tmpdir(), "sa-worker-failures-"));
process.env.SA_DATA_DIR = join(root, "data");
process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
const store = await import("../src/lib/store");
const engine = await import("../src/lib/engine");
const { makeSeed } = await import("../src/lib/seed");
const { tick } = await import("../worker/main");
const { failureSummary } = await import("../src/lib/assignment-rejection");

/** What one request told Claude, read back from the payload it was sent. */
interface Call {
  employeeId: string;
  stage: string;
  files: {
    artifactId: string;
    artifactVersion: number;
    artifactHash: string;
  }[];
}
type Verdict = Record<string, unknown>;
const state = () => store.readState();
const run = () => state().runs[0];
const verdict = (file: Call["files"][number], changes: Verdict = {}) => ({
  ...file,
  verdict: "pass",
  score: 90,
  summary: "Synthetic assessment",
  defects: [],
  ...changes,
});
const defect = (changes: Verdict = {}) => ({
  severity: "minor",
  description: "Synthetic defect",
  evidence: "Row 3",
  correction: "Adjust row 3",
  ...changes,
});
const answer = (call: Call, changes?: Verdict) =>
  JSON.stringify({ reviews: call.files.map((f) => verdict(f, changes)) });

/** Run the worker until idle. Returns the requests Claude would have received. */
async function work(reply: (call: Call) => string | undefined) {
  const calls: Call[] = [];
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
      let out: unknown = { loggedIn: true, authMethod: "claude.ai" };
      if (args.includes("--print")) {
        const payload = JSON.parse(stdin);
        const prompt: string = payload.approvedEmployeeContext;
        const call: Call = {
          employeeId: prompt.match(/IDENTITY: [^(]*\(([^)]+)\)/)![1],
          stage: payload.assignment.stage,
          files: [
            ...prompt.matchAll(
              /BEGIN ARTIFACT (\S+), version (\d+), SHA256 ([a-f0-9]{64})/g,
            ),
          ].map(([, artifactId, version, artifactHash]) => ({
            artifactId,
            artifactVersion: Number(version),
            artifactHash,
          })),
        };
        calls.push(call);
        const reviewing = ["review", "audit"].includes(call.stage);
        out = {
          subtype: "success",
          result:
            reply(call) ??
            (reviewing ? answer(call) : `Deliverable ${calls.length}`),
        };
      }
      child.stdout.emit("data", Buffer.from(JSON.stringify(out)));
      child.emit("close", 0);
    });
    return child;
  });
  for (let quiet = 0; quiet < 12;) {
    const before = state().revision;
    await tick();
    await new Promise((resolve) => setTimeout(resolve, 2));
    const busy = state().tasks.some((t) => t.status === "working");
    quiet = busy || state().revision !== before ? 0 : quiet + 1;
  }
  return calls;
}
const start = (id: string) =>
  engine.startWorkflow(id, { simulated: false, subscriptionVerified: true });
/** One producer and one reviewer, then the founder. */
function startSmall() {
  const base = structuredClone(makeSeed().workflows[0]);
  const [first, produce, review, , approval, end] = base.nodes;
  Object.assign(produce.config, { count: 1, employeeIds: ["alex"] });
  Object.assign(review.config, { count: 1, employeeIds: ["sarah"] });
  const nodes = [first, produce, review, approval, end];
  const workflow = engine.saveWorkflow({
    ...base,
    id: "small",
    nodes,
    edges: nodes.slice(1).map((n, i) => ({
      id: `e${i}`,
      source: nodes[i].id,
      target: n.id,
    })),
  } as Workflow);
  start(workflow.id);
}
const failed = () => state().tasks.find((t) => t.status === "failed")!;
const attemptFolder = () =>
  join(
    process.env.SA_WORKSPACE_DIR!,
    failed().employeeId,
    failed().id,
    "attempt-1",
  );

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

describe("a reviewer answer that fails validation", () => {
  const secret = "sk-ant-abcdefghijklmnopqrstuv";
  const private_ = `PRIVATE-TEXT ${secret} person@example.com "password": "hunter2"`;
  it.each<[string, (call: Call) => string, RegExp]>([
    [
      "text before the JSON",
      (c) => `${private_}\n${answer(c)}`,
      /text appears before the JSON/,
    ],
    ["no JSON at all", () => private_, /no JSON object/],
    [
      "commentary after a code block",
      (c) => "```json\n" + answer(c) + "\n```\n" + private_,
      /text after the code block|not closed/,
    ],
    [
      "a reply that stops early",
      (c) => answer(c, { summary: private_ }).slice(0, -20),
      /cut off or has text after it/,
    ],
    [
      "a verdict outside the allowed words",
      (c) => answer(c, { verdict: "revise", summary: private_ }),
      /reviews\.0\.verdict/,
    ],
    [
      "a score written as text",
      (c) => answer(c, { score: "90", summary: private_ }),
      /reviews\.0\.score/,
    ],
    [
      "a defect without evidence",
      (c) =>
        answer(c, {
          defects: [defect({ evidence: "", description: private_ })],
        }),
      /reviews\.0\.defects\.0\.evidence/,
    ],
    [
      "a miscopied hash",
      (c) => answer(c, { artifactHash: "0".repeat(64), summary: private_ }),
      /exact version and hash/,
    ],
    [
      "a pass that records a major defect",
      (c) =>
        answer(c, {
          defects: [defect({ severity: "major", description: private_ })],
        }),
      /pass requires score/i,
    ],
    [
      "a missing file verdict",
      (c) =>
        JSON.stringify({ reviews: [verdict(c.files[0]), verdict(c.files[0])] }),
      /each input artifact exactly once/,
    ],
  ])(
    "names the rule for %s and keeps the text private",
    async (_case, reply, rule) => {
      const logged = [vi.spyOn(console, "error"), vi.spyOn(console, "log")];
      startSmall();
      const calls = await work((c) =>
        c.stage === "review" ? reply(c) : undefined,
      );
      expect(failed()).toMatchObject({ stage: "review", attempts: 1 });
      expect(failed().error).toMatch(rule);
      expect(failed().error!.length).toBeLessThan(500);
      // Fail closed: no verdict, no release, and no automatic second request.
      expect(state().reviews).toEqual([]);
      expect(state().approvals).toEqual([]);
      expect(run().status).toBe("failed");
      expect(calls.filter((c) => c.stage === "review")).toHaveLength(1);
      // Records and logs name the rule only. The text stays in the private folder.
      const records = JSON.stringify([
        state().events,
        failed(),
        logged.map((l) => l.mock.calls),
      ]);
      for (const text of [
        "PRIVATE-TEXT",
        secret,
        "person@example.com",
        "hunter2",
      ])
        expect(records).not.toContain(text);
      const [file] = readdirSync(attemptFolder());
      expect(file).toBe("rejected-output.txt");
      const saved = readFileSync(join(attemptFolder(), file), "utf8");
      expect(statSync(join(attemptFolder(), file)).mode & 0o777).toBe(0o600);
      expect(saved).not.toContain(secret);
      expect(saved).not.toContain("person@example.com");
      expect(saved).not.toContain("hunter2");
      logged.forEach((l) => l.mockRestore());
    },
  );
});

it("bounds the private copy of a very long rejected answer", async () => {
  startSmall();
  await work((c) =>
    c.stage === "review" ? "word ".repeat(40_000) : undefined,
  );
  const saved = readFileSync(
    join(attemptFolder(), "rejected-output.txt"),
    "utf8",
  );
  expect(saved.length).toBeLessThan(65_000);
  expect(saved).toContain("[Cut off here]");
});

it("records only the type and code of an unexpected error", () => {
  const message = failureSummary(
    Object.assign(new Error("/private/path secret=hunter2"), {
      code: "ERR_SQLITE_ERROR",
    }),
  );
  expect(message).toContain("(Error, ERR_SQLITE_ERROR)");
  expect(message).not.toMatch(/private|hunter2/);
  for (const odd of [
    undefined,
    null,
    "hunter2",
    { name: "has spaces hunter2" },
  ])
    expect(failureSummary(odd)).not.toContain("hunter2");
});

describe("a valid verdict that mentions sensitive-looking text", () => {
  it.each([
    [
      "an authorization note at the end of a field",
      "Case 4 has authorization: missing",
    ],
    [
      "an email address at the start of a line",
      "Contact column:\nqa@example.com",
    ],
    ["a quoted secret name", 'Field "password": "hunter2" is sample data'],
  ])("is still accepted after redaction: %s", async (_case, description) => {
    startSmall();
    await work((c) =>
      c.stage === "review"
        ? answer(c, { defects: [defect({ description })] })
        : undefined,
    );
    expect(state().tasks.map((t) => t.status)).toEqual([
      "completed",
      "completed",
    ]);
    const [review] = state().reviews;
    expect(review).toMatchObject({ verdict: "pass", score: 90 });
    expect(review.defects[0].description).toMatch(/\[(redacted|account)\]/);
    expect(review.defects[0].evidence).toBe("Row 3");
    expect(JSON.stringify(review)).not.toMatch(/missing|qa@example|hunter2/);
    expect(run().status).toBe("awaiting_approval");
  });
});

describe("retrying only the failed third review", () => {
  /** Five drafts, audit rejects one, v2 comes back, then the third review fails. */
  async function failThirdReview() {
    start("quality-pipeline");
    let target = "";
    const calls = await work((c) => {
      if (c.stage === "audit" && c.employeeId === "aarav" && !target) {
        target = c.files[0].artifactId;
        return JSON.stringify({
          reviews: c.files.map((f) =>
            f.artifactId === target
              ? verdict(f, {
                  verdict: "fail",
                  score: 72,
                  defects: [defect({ severity: "major" })],
                })
              : verdict(f),
          ),
        });
      }
      if (c.stage === "review" && c.employeeId === "sarah" && target)
        return "Here is my assessment.\n" + answer(c);
    });
    expect(calls).toHaveLength(14);
    expect(run().nodes.review.status).toBe("failed");
    expect(run().status).toBe("failed");
    return target;
  }
  const passesOf = (id: string, version: number) =>
    state().reviews.filter(
      (r) =>
        r.artifactId === id &&
        r.artifactVersion === version &&
        r.verdict === "pass",
    ).length;

  it("reruns one review and then only the audits the new version still needs", async () => {
    const target = await failThirdReview();
    expect(passesOf(target, 2)).toBe(2);
    const finished = state().tasks.filter((t) => t.status === "completed");
    const retried = failed().id;
    engine.retryTask(retried);
    const calls = await work(() => undefined);
    expect(calls.map((c) => [c.stage, c.employeeId]).sort()).toEqual([
      ["audit", "aarav"],
      ["audit", "oliver"],
      ["review", "sarah"],
    ]);
    const file = state().artifacts.find((a) => a.id === target)!;
    for (const call of calls)
      expect(call.files).toEqual([
        { artifactId: target, artifactVersion: 2, artifactHash: file.hash },
      ]);
    // Finished work is untouched, and the founder still decides.
    for (const task of finished)
      expect(state().tasks.find((t) => t.id === task.id)).toEqual(task);
    expect(state().tasks.find((t) => t.id === retried)).toMatchObject({
      status: "completed",
      attempts: 2,
    });
    expect(run().status).toBe("awaiting_approval");
    expect(state().approvals).toHaveLength(1);
    expect(state().approvals[0].artifactHashes[target]).toBe(file.hash);
    expect(state().artifacts.some((a) => a.status === "approved")).toBe(false);
  });

  it("stops for good when the second and last attempt also fails", async () => {
    await failThirdReview();
    const { id } = failed();
    engine.retryTask(id);
    await work((c) => (c.stage === "review" ? "Still not JSON" : undefined));
    expect(failed()).toMatchObject({ id, attempts: 2, maxAttempts: 2 });
    expect(() => engine.retryTask(id)).toThrow(/Retry limit/);
    expect(state().approvals).toEqual([]);
  });

  it("sends nothing on retry after billing confirmation is revoked", async () => {
    await failThirdReview();
    engine.updateSettings({ billingConfirmed: false });
    engine.retryTask(failed().id);
    expect(await work(() => undefined)).toEqual([]);
  });
});
