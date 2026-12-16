import type { Task } from "./contracts";

export const MAX_TASK_DEPENDENCIES = 50;

export function taskDependencies(
  task: Pick<Task, "dependsOn">,
  tasksById: ReadonlyMap<string, Task>,
) {
  return (task.dependsOn ?? []).map((id) => ({ id, task: tasksById.get(id) }));
}

/** Missing records and work awaiting founder approval must continue to hold the dependent. */
export function dependenciesSatisfied(
  task: Pick<Task, "dependsOn">,
  tasksById: ReadonlyMap<string, Task>,
): boolean {
  return (task.dependsOn ?? []).every(
    (id) => tasksById.get(id)?.status === "completed",
  );
}
