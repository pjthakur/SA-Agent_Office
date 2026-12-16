import type { Approval, Snapshot, Task, WorkflowRun } from "./contracts";

/**
 * "Done" is the founder's word, not a run status. A run can end by itself;
 * only the founder files it away, and the working screens then stop showing it.
 */

export const taskEnded = (task: Pick<Task, "status">) =>
  ["completed", "failed", "cancelled"].includes(task.status);

export interface OpenWork {
  assignments: number;
  approvals: number;
}

/** What is still open in a run. Nothing, once the run itself has ended clean. */
export function openWork(
  records: { tasks: readonly Task[]; approvals: readonly Approval[] },
  run: WorkflowRun,
): OpenWork | undefined {
  const assignments = records.tasks.filter(
    (task) => task.runId === run.id && !taskEnded(task),
  ).length;
  const approvals = records.approvals.filter(
    (approval) => approval.runId === run.id && approval.status === "pending",
  ).length;
  const ended = ["completed", "failed", "cancelled"].includes(run.status);
  if (ended && !assignments && !approvals) return;
  return { assignments, approvals };
}

/**
 * The company record without finished work, for screens about what is happening
 * now. The same object comes back while nothing is finished.
 */
export function currentWork(data: Snapshot): Snapshot {
  const runs = new Set(
    data.runs.filter((run) => run.finishedAt).map((run) => run.id),
  );
  const tasks = new Set(
    data.tasks
      .filter((task) => (task.runId ? runs.has(task.runId) : task.finishedAt))
      .map((task) => task.id),
  );
  if (!runs.size && !tasks.size) return data;
  const current = (item: { runId?: string; taskId?: string }) =>
    !runs.has(item.runId ?? "") && !tasks.has(item.taskId ?? "");
  return {
    ...data,
    runs: data.runs.filter((run) => !runs.has(run.id)),
    tasks: data.tasks.filter((task) => !tasks.has(task.id)),
    artifacts: data.artifacts.filter(current),
    reviews: data.reviews.filter(current),
    approvals: data.approvals.filter(current),
    events: data.events.filter(
      (event) => event.type.startsWith("work.") || current(event),
    ),
  };
}
