import type { Approval, SnapshotArtifact, Task } from "../../lib/contracts";
import { taskDependencies } from "../../lib/task-dependencies";
import { compareQueueOrder } from "../../lib/task-priority";

export type OfficeTaskSignals = {
  waiting: {
    task: Task;
    prerequisites: { id: string; task: Task | undefined }[];
  }[];
  approvals: {
    task: Task;
    approval: Approval;
    output: SnapshotArtifact | undefined;
  }[];
};

/** Look up prerequisites across the whole company, including work on other floors. */
export function officeTaskSignals(
  tasks: readonly Task[],
  approvals: readonly Approval[] = [],
  artifacts: readonly SnapshotArtifact[] = [],
): Map<string, OfficeTaskSignals> {
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const filesById = new Map(artifacts.map((file) => [file.id, file]));
  const latestGateByTask = new Map<string, Approval>();
  for (const approval of approvals) {
    if (approval.taskId && !approval.runId && !approval.nodeId)
      latestGateByTask.set(approval.taskId, approval);
  }

  const byEmployee = new Map<string, OfficeTaskSignals>();
  function forEmployee(id: string) {
    let desk = byEmployee.get(id);
    if (!desk) {
      desk = { waiting: [], approvals: [] };
      byEmployee.set(id, desk);
    }
    return desk;
  }

  for (const task of tasks) {
    if (task.status === "queued" && task.dependsOn?.length) {
      const prerequisites = taskDependencies(task, tasksById).filter(
        (item) => item.task?.status !== "completed",
      );
      if (prerequisites.length)
        forEmployee(task.employeeId).waiting.push({ task, prerequisites });
    }
    if (
      task.status !== "awaiting_approval" ||
      !task.requiresApproval ||
      task.runId
    )
      continue;
    const approval = latestGateByTask.get(task.id);
    if (
      approval?.status !== "pending" ||
      !task.artifactId ||
      approval.artifactIds.length !== 1 ||
      approval.artifactIds[0] !== task.artifactId
    )
      continue;
    const file = filesById.get(task.artifactId);
    // The authoritative file endpoint checks bytes. The desk can offer review
    // only when the saved metadata names the exact output this decision covers.
    const output =
      file?.taskId === task.id &&
      file.employeeId === task.employeeId &&
      Number.isSafeInteger(file.version) &&
      file.version > 0 &&
      file.version === approval.artifactVersions?.[file.id] &&
      /^[a-f0-9]{64}$/.test(file.hash) &&
      file.hash === approval.artifactHashes?.[file.id]
        ? file
        : undefined;
    forEmployee(task.employeeId).approvals.push({ task, approval, output });
  }
  for (const desk of byEmployee.values()) {
    desk.waiting.sort((a, b) => compareQueueOrder(a.task, b.task));
    desk.approvals.sort((a, b) =>
      a.approval.createdAt.localeCompare(b.approval.createdAt),
    );
  }
  return byEmployee;
}
