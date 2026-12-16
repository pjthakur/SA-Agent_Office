import type { Employee } from "./contracts";

/** The founder's staffing goal. It explains the counts on screen; it never
 * deactivates anyone, blocks a hire or chooses who should hold a seat. */
export const ACTIVE_WORKER_SEAT_GOAL = 10;

/** Founder and COO are permanent executives and never occupy a worker seat. */
export function workerSeats(employees: readonly Employee[]) {
  const workers = employees.filter(
    (employee) => employee.kind === "claude" && employee.status !== "archived",
  );
  const active = workers.filter(
    (employee) => employee.status === "ready",
  ).length;
  const difference = active - ACTIVE_WORKER_SEAT_GOAL;
  return {
    onRoster: workers.length,
    active,
    goal: ACTIVE_WORKER_SEAT_GOAL,
    overGoal: Math.max(0, difference),
    open: Math.max(0, -difference),
  };
}

export function workerSeatSummary(
  seats: ReturnType<typeof workerSeats>,
): string {
  const gap = seats.overGoal
    ? ` (${seats.overGoal} over)`
    : seats.open
      ? ` (${seats.open} open)`
      : "";
  return `${seats.active} active ${seats.active === 1 ? "employee" : "employees"}, goal ${seats.goal}${gap}`;
}
