import type { Task, WorkflowRun } from "./contracts";
import {
  taskAttempts,
  taskIsLive,
  type Attempt,
  type RecordIndex,
} from "./run-archive";

/** One attempt on the timeline, placed as fractions of its width. */
export interface TimelineBar {
  task: Task;
  attempt: Attempt;
  start: number;
  end: number;
  ms: number;
  live: boolean;
}
export interface RunTimeline {
  rows: { employeeId: string; bars: TimelineBar[]; ms: number }[];
  /** Pauses drawn short, with their true length. */
  breaks: { at: number; ms: number }[];
  ticks: { at: number; ms: number }[];
  /** Time with at least one person at work. */
  elapsed: number;
  /** Every person's time added together. */
  effort: number;
  startedAt?: number;
}

const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].map(
  (seconds) => seconds * 1000,
);

/**
 * Who worked when, from recorded starts and ends only. Long pauses between
 * steps are cut short so the work itself stays readable.
 */
export function runTimeline(index: RecordIndex, run: WorkflowRun): RunTimeline {
  const spans = (index.tasksByRun.get(run.id) ?? []).flatMap((task) =>
    taskAttempts(index, task).flatMap((attempt) => {
      if (!attempt.startedAt) return [];
      const from = Date.parse(attempt.startedAt);
      const live = !attempt.endedAt && taskIsLive(index, task);
      const to = attempt.endedAt
        ? Date.parse(attempt.endedAt)
        : live
          ? Math.max(index.now, from)
          : from;
      return [{ task, attempt, from, to: Math.max(from, to), live }];
    }),
  );
  if (!spans.length)
    return { rows: [], breaks: [], ticks: [], elapsed: 0, effort: 0 };
  spans.sort((a, b) => a.from - b.from);

  const busy: { from: number; to: number }[] = [];
  for (const { from, to } of spans) {
    const last = busy.at(-1);
    // Handing over takes a moment. That is not a pause.
    if (last && from - last.to <= 2000) last.to = Math.max(last.to, to);
    else busy.push({ from, to });
  }
  const elapsed = Math.max(
    1,
    busy.reduce((sum, block) => sum + block.to - block.from, 0),
  );
  const gap = busy.length > 1 ? Math.min(0.06, 0.3 / (busy.length - 1)) : 0;
  const scale = 1 - gap * (busy.length - 1);
  let worked = 0;
  const blocks = busy.map((block, position) => {
    const at = (worked / elapsed) * scale + gap * position;
    const placed = { ...block, at, before: worked };
    worked += block.to - block.from;
    return placed;
  });
  const place = (time: number) => {
    const block = blocks.findLast((item) => time >= item.from) ?? blocks[0];
    return (
      block.at + ((Math.min(time, block.to) - block.from) / elapsed) * scale
    );
  };

  const rows = new Map<string, RunTimeline["rows"][number]>();
  let effort = 0;
  for (const { task, attempt, from, to, live } of spans) {
    const row = rows.get(task.employeeId) ?? {
      employeeId: task.employeeId,
      bars: [],
      ms: 0,
    };
    row.bars.push({
      task,
      attempt,
      start: place(from),
      end: place(to),
      ms: to - from,
      live,
    });
    row.ms += to - from;
    effort += to - from;
    rows.set(task.employeeId, row);
  }
  const step = steps.find((size) => elapsed / size <= 5) ?? elapsed / 4;
  const ticks = [];
  for (let ms = 0; ms <= elapsed; ms += step) {
    const block = blocks.findLast((item) => ms >= item.before) ?? blocks[0];
    ticks.push({ ms, at: block.at + ((ms - block.before) / elapsed) * scale });
  }
  return {
    rows: [...rows.values()],
    breaks: blocks.slice(1).map((block, position) => ({
      at: block.at - gap / 2,
      ms: block.from - blocks[position].to,
    })),
    ticks,
    elapsed: busy.reduce((sum, block) => sum + block.to - block.from, 0),
    effort,
    startedAt: spans[0].from,
  };
}
