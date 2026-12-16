import type { AttemptUsage, Employee, Task } from "./contracts";

/**
 * Token use exactly as Claude reported it for an assignment. Nothing is
 * worked out from prices, and an attempt without a report stays unmeasured.
 */

type Reported = Omit<AttemptUsage, "attempt" | "at">;

const count = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.round(value)
    : 0;
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Read the usage part of `claude --output-format json`, success or failure. */
export function parseClaudeUsage(raw: string): Reported | undefined {
  let envelope: Record<string, unknown>;
  try {
    envelope = record(JSON.parse(raw));
  } catch {
    return;
  }
  const main = record(envelope.usage);
  const models = Object.entries(record(envelope.modelUsage))
    .map(([model, value]) => {
      const part = record(value);
      return {
        model,
        input: count(part.inputTokens),
        output: count(part.outputTokens),
        cacheRead: count(part.cacheReadInputTokens),
        cacheWrite: count(part.cacheCreationInputTokens),
        contextWindow: count(part.contextWindow),
      };
    })
    .filter((part) => /^[\w.:[\]-]{1,80}$/.test(part.model));
  const single = {
    input: count(main.input_tokens),
    output: count(main.output_tokens),
    cacheRead: count(main.cache_read_input_tokens),
    cacheWrite: count(main.cache_creation_input_tokens),
  };
  const size = (part: typeof single) =>
    part.input + part.output + part.cacheRead + part.cacheWrite;
  const parts = models.some((part) => size(part)) ? models : [single];
  const sum = (key: keyof typeof single) =>
    parts.reduce((total, part) => total + part[key], 0);
  const total = {
    input: sum("input"),
    output: sum("output"),
    cacheRead: sum("cacheRead"),
    cacheWrite: sum("cacheWrite"),
  };
  if (!size(total)) return;
  const lead = models.toSorted((a, b) => size(b) - size(a))[0];
  // With several turns the counts add up, so they no longer describe one context.
  const oneTurn = count(envelope.num_turns) <= 1;
  const context = single.input + single.cacheRead + single.cacheWrite;
  return {
    ...total,
    ...(lead && { model: lead.model }),
    ...(oneTurn && context > 0 && { context }),
    ...(lead?.contextWindow && { contextWindow: lead.contextWindow }),
    ...(count(envelope.duration_ms) && {
      durationMs: count(envelope.duration_ms),
    }),
  };
}

export const usageTotal = (
  usage: Pick<AttemptUsage, "input" | "output" | "cacheRead" | "cacheWrite">,
) => usage.input + usage.output + usage.cacheRead + usage.cacheWrite;

export interface UsageSummary {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;
  /** Assignments with at least one reported attempt. */
  measured: number;
  /** Claude assignments that ran before usage was recorded. */
  unmeasured: number;
  simulated: number;
  /** Rough size of the instructions sent to the unmeasured assignments. */
  estimate: number;
  /** The fullest single context, only when Claude reported its window. */
  peak?: { task: Task; tokens: number; window: number; share: number };
  people: { employeeId: string; total: number; estimated: boolean }[];
}

/** Four characters per token is the usual rule of thumb for English text. */
function estimatedPrompt(task: Task): number {
  return Math.ceil(
    (task.context.prompt.length +
      task.title.length +
      task.instructions.length +
      task.acceptanceCriteria.length +
      (task.rework?.length ?? 0)) /
      4,
  );
}

export function summarizeUsage(tasks: readonly Task[]): UsageSummary {
  const summary: UsageSummary = {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    total: 0,
    measured: 0,
    unmeasured: 0,
    simulated: 0,
    estimate: 0,
    people: [],
  };
  const people = new Map<Employee["id"], { exact: number; rough: number }>();
  for (const task of tasks) {
    if (task.simulated) {
      summary.simulated++;
      continue;
    }
    const person = people.get(task.employeeId) ?? { exact: 0, rough: 0 };
    const reports = task.usage ?? [];
    if (!reports.length) {
      // Work that never started sent nothing.
      if (!task.attempts) continue;
      summary.unmeasured++;
      const rough = estimatedPrompt(task);
      summary.estimate += rough;
      person.rough += rough;
      people.set(task.employeeId, person);
      continue;
    }
    summary.measured++;
    for (const usage of reports) {
      summary.input += usage.input;
      summary.output += usage.output;
      summary.cacheRead += usage.cacheRead;
      summary.cacheWrite += usage.cacheWrite;
      person.exact += usageTotal(usage);
      if (usage.context && usage.contextWindow) {
        const share = usage.context / usage.contextWindow;
        if (share > (summary.peak?.share ?? 0))
          summary.peak = {
            task,
            tokens: usage.context,
            window: usage.contextWindow,
            share,
          };
      }
    }
    people.set(task.employeeId, person);
  }
  summary.total = usageTotal(summary);
  // One list never mixes exact counts with estimates.
  const exact = summary.measured > 0;
  summary.people = [...people]
    .map(([employeeId, person]) => ({
      employeeId,
      total: exact ? person.exact : person.rough,
      estimated: !exact,
    }))
    .filter((person) => person.total > 0)
    .sort((a, b) => b.total - a.total);
  return summary;
}

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
/** 940, 12.6K, 1.2M */
export const tokens = (value: number) => compact.format(value);
