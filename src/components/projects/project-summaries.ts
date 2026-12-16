import type { Milestone, Project, Snapshot } from "@/lib/contracts";
import { attentionStatuses } from "../tasks/assignment-lanes";

export interface ProjectSummary {
  project: Project;
  assignments: number;
  complete: number;
  cancelled: number;
  attention: number;
  simulated: number;
  runs: number;
  simulatedRuns: number;
  outputs: number;
  simulatedOutputs: number;
  next?: Milestone;
}

/** Scan each record collection once, even with hundreds of projects. */
export function projectSummaries(data: Snapshot) {
  const summaries = new Map<string, ProjectSummary>();
  for (const project of data.projects.toReversed())
    summaries.set(project.id, {
      project,
      assignments: 0,
      complete: 0,
      cancelled: 0,
      attention: 0,
      simulated: 0,
      runs: 0,
      simulatedRuns: 0,
      outputs: 0,
      simulatedOutputs: 0,
    });
  for (const task of data.tasks) {
    const summary = summaries.get(task.projectId ?? "");
    if (!summary) continue;
    summary.assignments++;
    if (task.status === "cancelled") summary.cancelled++;
    if (task.status === "completed") summary.complete++;
    if (attentionStatuses.includes(task.status)) summary.attention++;
    if (task.simulated) summary.simulated++;
  }
  for (const run of data.runs) {
    const summary = summaries.get(run.projectId ?? "");
    if (!summary) continue;
    summary.runs++;
    if (run.simulated) summary.simulatedRuns++;
  }
  for (const output of data.artifacts) {
    const summary = summaries.get(output.projectId ?? "");
    if (!summary) continue;
    summary.outputs++;
    if (output.simulated) summary.simulatedOutputs++;
  }
  for (const milestone of data.milestones ?? []) {
    if (milestone.status !== "open" || !milestone.dueDate) continue;
    const summary = summaries.get(milestone.projectId);
    if (!summary) continue;
    if (!summary.next?.dueDate || milestone.dueDate < summary.next.dueDate)
      summary.next = milestone;
  }
  return [...summaries.values()];
}
