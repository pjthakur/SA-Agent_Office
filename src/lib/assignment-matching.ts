import type { Employee, Task } from "./contracts";

export function canAssignWork(employee: Employee) {
  return (
    employee.kind === "claude" &&
    employee.status === "ready" &&
    employee.permissions.includes("text_output")
  );
}

/** The form and the create transaction use the same eligibility rules and tie-breaker. */
export function assignmentCandidates(
  employees: readonly Employee[],
  tasks: readonly Task[],
  requiredSkills: readonly string[],
  excluded?: ReadonlySet<string>,
) {
  const workload = new Map<string, number>();
  for (const task of tasks) {
    if (task.status === "queued" || task.status === "working")
      workload.set(task.employeeId, (workload.get(task.employeeId) ?? 0) + 1);
  }
  const skills = requiredSkills.map((skill) => skill.trim().toLowerCase());
  return employees
    .filter(
      (employee) =>
        canAssignWork(employee) &&
        !excluded?.has(employee.id) &&
        skills.every((skill) =>
          employee.skills.some((item) => item.toLowerCase() === skill),
        ),
    )
    .map((employee) => ({ employee, workload: workload.get(employee.id) ?? 0 }))
    .sort(
      (a, b) =>
        a.workload - b.workload ||
        a.employee.createdAt.localeCompare(b.employee.createdAt),
    );
}
