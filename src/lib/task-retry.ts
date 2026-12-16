import type { Snapshot, Task } from "./contracts";

/**
 * Why a stopped assignment cannot be retried, in the order the engine checks.
 * The engine still decides. This keeps the button from promising too much.
 */
export function retryBlock(
  records: Pick<Snapshot, "employees" | "runs" | "artifacts" | "settings">,
  task: Task,
): string | undefined {
  const run = records.runs.find((item) => item.id === task.runId);
  if (run && ["cancelled", "completed"].includes(run.status))
    return "This workflow has ended.";
  if (task.attempts >= task.maxAttempts) return "Retry limit reached.";
  const employee = records.employees.find(
    (item) => item.id === task.employeeId,
  );
  if (!employee) return "The assignee is no longer in the company.";
  if (employee.status !== "ready")
    return `${employee.name} is not ready. Resume them first.`;
  if (records.settings.emergencyStop) return "Reset the emergency stop first.";
  if (
    task.context.permissions.some(
      (permission) => !employee.permissions.includes(permission),
    )
  )
    return `${employee.name} no longer has a permission this needs. Create a new assignment.`;
  if (task.failedCheck) {
    const file = records.artifacts.find(
      (item) => item.id === task.failedCheck!.artifactId,
    );
    if (!run?.brief || !file || file.employeeId !== employee.id)
      return "The file or brief behind this assignment is missing. Start a new run.";
  }
}
