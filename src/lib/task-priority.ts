import type { Task } from "./contracts";

const names: Record<number, string> = {
  0: "Urgent",
  2: "High",
  5: "Normal",
  8: "Low",
  10: "Lowest",
};

export function taskPriorityLabel(priority: number): string {
  return names[priority]
    ? `${names[priority]} (${priority})`
    : String(priority);
}

export const taskPriorityOptions = Array.from({ length: 11 }, (_, value) => ({
  value,
  label: taskPriorityLabel(value),
}));

export function compareQueueOrder(
  first: Pick<Task, "priority" | "createdAt">,
  second: Pick<Task, "priority" | "createdAt">,
) {
  return (
    first.priority - second.priority ||
    first.createdAt.localeCompare(second.createdAt)
  );
}
