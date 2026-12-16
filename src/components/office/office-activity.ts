import type { Employee, Task } from "@/lib/contracts";

export type OfficeActivityKind =
  | "idle"
  | "writing"
  | "revising"
  | "reviewing"
  | "auditing"
  | "queued"
  | "awaiting_approval"
  | "paused"
  | "blocked"
  | "quota_limited"
  | "failed"
  | "last_recorded"
  | "suspended"
  | "configuring"
  | "restricted";
export type OfficeActivity = {
  kind: OfficeActivityKind;
  label: string;
  simulated: boolean;
  animate: boolean;
  genuineWorking: boolean;
  taskId?: string;
  taskTitle?: string;
};
export type OfficeActivityOptions = {
  workerOnline?: boolean;
  runtimeEnabled?: boolean;
  billingConfirmed?: boolean;
  simulationPreview?: boolean;
  now?: number;
};
const labels: Record<OfficeActivityKind, string> = {
  idle: "Available",
  writing: "Writing",
  revising: "Revising",
  reviewing: "Reviewing",
  auditing: "Auditing",
  queued: "Queued",
  awaiting_approval: "Approval",
  paused: "Paused",
  blocked: "Blocked",
  quota_limited: "Usage limit",
  failed: "Failed",
  last_recorded: "Last recorded",
  suspended: "Suspended",
  configuring: "Not ready",
  restricted: "Permission restricted",
};
type TaskIndex = {
  latest?: Task;
  confirmedGenuine?: Task;
  confirmedSimulation?: Task;
  genuineWork?: Task;
  simulatedWork?: Task;
  genuinePending?: Task;
  simulatedPending?: Task;
};
const newer = (a: Task | undefined, b: Task) =>
  !a || (b.startedAt ?? b.createdAt) > (a.startedAt ?? a.createdAt) ? b : a;

function indexTasks(
  tasks: Task[],
  employees: Map<string, Employee>,
  options: OfficeActivityOptions,
) {
  const index = new Map<string, TaskIndex>();
  for (const task of tasks) {
    const employee = employees.get(task.employeeId);
    if (!employee) continue;
    const entry = index.get(task.employeeId) ?? {};
    entry.latest = newer(entry.latest, task);
    if (task.status === "working") {
      if (officeTaskIsRunning(employee, task, options)) {
        if (task.simulated)
          entry.confirmedSimulation = newer(entry.confirmedSimulation, task);
        else entry.confirmedGenuine = newer(entry.confirmedGenuine, task);
      }
      if (task.simulated)
        entry.simulatedWork = newer(entry.simulatedWork, task);
      else entry.genuineWork = newer(entry.genuineWork, task);
    } else if (!["completed", "cancelled", "failed"].includes(task.status)) {
      if (task.simulated)
        entry.simulatedPending = newer(entry.simulatedPending, task);
      else entry.genuinePending = newer(entry.genuinePending, task);
    }
    index.set(task.employeeId, entry);
  }
  return index;
}

function fromIndex(
  employee: Employee,
  index: TaskIndex | undefined,
  options: OfficeActivityOptions,
): OfficeActivity {
  const idle = (kind: OfficeActivityKind = "idle"): OfficeActivity => ({
    kind,
    label: labels[kind],
    simulated: false,
    animate: false,
    genuineWorking: false,
  });
  if (employee.kind !== "claude" || employee.status === "archived")
    return idle();
  if (employee.status === "suspended") return idle("suspended");
  if (!employee.permissions.includes("text_output")) return idle("restricted");
  const work =
    index?.confirmedGenuine ??
    index?.confirmedSimulation ??
    index?.genuineWork ??
    index?.simulatedWork ??
    index?.genuinePending ??
    index?.simulatedPending ??
    (index?.latest?.status === "failed" ? index.latest : undefined);
  if (employee.status === "paused" && work?.status !== "working")
    return idle("paused");
  if (employee.status === "awaiting_approval" && work?.status !== "working")
    return idle("configuring");
  if (!work) return idle();
  const simulated = work.simulated === true;
  const permissionDenied =
    !Array.isArray(work.context?.permissions) ||
    !work.context.permissions.includes("text_output") ||
    !work.context.permissions.every((permission) =>
      employee.permissions.includes(permission),
    );
  const running = officeTaskIsRunning(employee, work, options);
  let kind: OfficeActivityKind;
  if (permissionDenied) kind = "restricted";
  else if (work.status === "working")
    kind = !running
      ? "last_recorded"
      : work.stage === "review"
        ? "reviewing"
        : work.stage === "audit"
          ? "auditing"
          : work.stage === "correction"
            ? "revising"
            : "writing";
  else kind = work.status as OfficeActivityKind;
  const working = running && !permissionDenied;
  return {
    kind,
    label: labels[kind] ?? "Recorded",
    simulated,
    animate: working && (!simulated || options.simulationPreview === true),
    genuineWorking: working && !simulated,
    taskId: work.id,
    taskTitle: work.title,
  };
}

/** Same liveness boundary for the canvas, roster and executive counts. */
export function officeTaskIsRunning(
  employee: Employee,
  task: Task,
  options: OfficeActivityOptions = {},
) {
  if (
    task.employeeId !== employee.id ||
    task.status !== "working" ||
    typeof task.simulated !== "boolean" ||
    employee.kind !== "claude" ||
    ["archived", "suspended"].includes(employee.status) ||
    !employee.permissions.includes("text_output")
  )
    return false;
  if (
    !Array.isArray(task.context?.permissions) ||
    !task.context.permissions.includes("text_output") ||
    !task.context.permissions.every((permission) =>
      employee.permissions.includes(permission),
    )
  )
    return false;
  if (task.simulated && options.simulationPreview === true) return true;
  if (options.workerOnline !== true) return false;
  if (
    !task.simulated &&
    (options.runtimeEnabled !== true || options.billingConfirmed !== true)
  )
    return false;
  const expires = task.leaseExpiresAt
    ? Date.parse(task.leaseExpiresAt)
    : undefined;
  return Boolean(
    task.leaseOwner &&
    expires !== undefined &&
    Number.isFinite(expires) &&
    expires > (options.now ?? Date.now()),
  );
}

/** One task pass for the floor; completed history is never sorted per employee. */
export function officeActivities(
  employees: Employee[],
  tasks: Task[],
  options: OfficeActivityOptions = {},
) {
  const index = indexTasks(
    tasks,
    new Map(employees.map((employee) => [employee.id, employee])),
    options,
  );
  return new Map(
    employees.map((employee) => [
      employee.id,
      fromIndex(employee, index.get(employee.id), options),
    ]),
  );
}

/** Convenience form used by renderer regression tests and isolated previews. */
export function officeActivity(
  employee: Employee,
  tasks: Task[],
  options: OfficeActivityOptions = {},
) {
  return officeActivities([employee], tasks, options).get(employee.id)!;
}

export function officeMotionPhase(id: string) {
  let hash = 0;
  for (const character of id)
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return (hash % 628) / 100;
}

/** Bounded drawing transforms, never a progress estimate or execution event. */
export function officeMotion(
  activity: OfficeActivity,
  seconds: number,
  phase = 0,
  reducedMotion = false,
) {
  const reading = activity.kind === "reviewing" || activity.kind === "auditing";
  const writing = activity.kind === "writing" || activity.kind === "revising";
  const moving = activity.animate && !reducedMotion,
    t = moving ? seconds + phase : 0;
  return {
    leftRotation: reading ? -0.5 : writing ? -0.95 : 0,
    rightRotation: reading ? 0.5 : writing ? 0.95 : 0,
    leftLift: moving && writing ? Math.sin(t * 11) * 1.9 : 0,
    rightLift: moving && writing ? Math.sin(t * 11 + Math.PI) * 1.9 : 0,
    bodyLift: moving ? Math.sin(t * (reading ? 1.3 : 2.1)) * 0.45 : 0,
    documentRotation: moving && reading ? Math.sin(t * 1.4) * 0.055 : 0,
    screenAlpha: moving ? 0.21 + (Math.sin(t * 2) + 1) * 0.08 : 0.24,
    cursorAlpha: moving && writing ? (Math.sin(t * 5) > -0.1 ? 1 : 0.18) : 0.7,
    cursorOffset: moving && writing ? Math.floor((t * 0.65) % 3) * 4 : 0,
  };
}
