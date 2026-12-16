// The meter shows only what Claude reported. Old work stays marked unmeasured.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Task } from "../src/lib/contracts";
import { parseClaudeUsage, summarizeUsage, tokens } from "../src/lib/usage";
import { workflowFixture } from "./support/workflow-fixture";

const fixture = await workflowFixture();
const { store, engine } = fixture;
beforeEach(() => fixture.reset());
afterAll(() => fixture.close());

const envelope = {
  type: "result",
  subtype: "success",
  result: "Done.",
  num_turns: 1,
  duration_ms: 8200,
  total_cost_usd: 0.12,
  session_id: "private-session",
  usage: {
    input_tokens: 1200,
    output_tokens: 800,
    cache_read_input_tokens: 3000,
    cache_creation_input_tokens: 500,
  },
  modelUsage: {
    "claude-sonnet-5-5": {
      inputTokens: 1200,
      outputTokens: 800,
      cacheReadInputTokens: 3000,
      cacheCreationInputTokens: 500,
      contextWindow: 200000,
      costUSD: 0.12,
    },
  },
};

describe("reading a Claude result", () => {
  it("keeps tokens, context and model, and drops price and session", () => {
    const usage = parseClaudeUsage(JSON.stringify(envelope))!;
    expect(usage).toEqual({
      model: "claude-sonnet-5-5",
      input: 1200,
      output: 800,
      cacheRead: 3000,
      cacheWrite: 500,
      context: 4700,
      contextWindow: 200000,
      durationMs: 8200,
    });
    expect(JSON.stringify(usage)).not.toMatch(/0\.12|private-session/);
  });

  it("counts every model, but never reports several turns as one context", () => {
    const usage = parseClaudeUsage(
      JSON.stringify({
        ...envelope,
        num_turns: 3,
        modelUsage: {
          ...envelope.modelUsage,
          "claude-haiku-5-5": { inputTokens: 100, outputTokens: 10 },
        },
      }),
    )!;
    expect(usage.input).toBe(1300);
    expect(usage.context).toBeUndefined();
    expect(usage.model).toBe("claude-sonnet-5-5");
  });

  it("returns nothing for a result without counts", () => {
    for (const raw of [
      "not json",
      "[]",
      "null",
      "{}",
      JSON.stringify({ usage: { input_tokens: "many", output_tokens: -4 } }),
    ])
      expect(parseClaudeUsage(raw)).toBeUndefined();
  });
});

describe("the run meter", () => {
  const task = (patch: Partial<Task>): Task =>
    ({
      id: "t",
      title: "",
      instructions: "",
      acceptanceCriteria: "",
      employeeId: "alex",
      attempts: 1,
      simulated: false,
      context: { prompt: "x".repeat(400) },
      ...patch,
    }) as Task;
  const usage = {
    attempt: 1,
    at: "2026-12-16T10:00:00.000Z",
    input: 100,
    output: 50,
    cacheRead: 20,
    cacheWrite: 30,
    context: 150,
    contextWindow: 200,
  };

  it("adds up attempts and finds the fullest context", () => {
    const summary = summarizeUsage([
      task({ usage: [usage, { ...usage, attempt: 2, context: 180 }] }),
      task({ id: "u", employeeId: "neha", usage: [usage] }),
      task({ id: "old" }),
    ]);
    expect(summary).toMatchObject({
      total: 600,
      measured: 2,
      unmeasured: 1,
      estimate: 100,
      peak: { tokens: 180, window: 200, share: 0.9 },
    });
    // The unmeasured task's estimate is never added to anyone's exact count.
    expect(summary.people).toEqual([
      { employeeId: "alex", total: 400, estimated: false },
      { employeeId: "neha", total: 200, estimated: false },
    ]);
  });

  it("labels a fully unmeasured run as an estimate and skips simulations", () => {
    const summary = summarizeUsage([
      task({}),
      task({ id: "s", simulated: true }),
      task({ id: "waiting", attempts: 0 }),
    ]);
    expect(summary).toMatchObject({ total: 0, unmeasured: 1, simulated: 1 });
    expect(summary.people).toEqual([
      { employeeId: "alex", total: 100, estimated: true },
    ]);
  });

  it("saves one report per attempt and ignores simulated work", () => {
    fixture.start();
    engine.scheduleWork();
    const claimed = engine.claimTask("fixture-worker")!;
    const report = parseClaudeUsage(JSON.stringify(envelope))!;
    engine.recordUsage(claimed.id, 1, report);
    engine.recordUsage(claimed.id, 1, report);
    const saved = store.readState().tasks.find((t) => t.id === claimed.id)!;
    expect(saved.usage).toHaveLength(1);
    expect(saved.usage![0]).toMatchObject({ attempt: 1, output: 800 });
    expect(() => engine.recordUsage("missing", 1, report)).not.toThrow();
  });

  it("writes large numbers the short way", () => {
    expect([940, 12600, 1200000].map(tokens)).toEqual(["940", "12.6K", "1.2M"]);
  });
});
