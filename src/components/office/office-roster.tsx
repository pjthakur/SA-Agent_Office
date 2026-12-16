"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { recordHref } from "../../lib/workspace-search";
import { Crosshair, Search, X } from "lucide-react";
import type {
  Department,
  Employee,
  Task,
  TaskStatus,
} from "../../lib/contracts";
import { Avatar } from "../avatar";
import {
  officeTaskIsRunning,
  type OfficeActivityOptions,
} from "./office-activity";
import { compareQueueOrder } from "../../lib/task-priority";
import { DeskActivityTimeline } from "./desk-activity-timeline";
import { DeskTaskReview } from "./desk-task-review";
import type { DeskRecords } from "./desk-timeline";
import type { OfficeTaskSignals } from "./office-task-signals";
import { useOfficeLeaseClock } from "./use-office-lease-clock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/format";
import { plainTitle, type Tone } from "@/lib/run-archive";
import { FilterSelect, FormField, SearchInput } from "../common/form";
import { EmptyState, Facts } from "../common/layout";
import { Segmented } from "../common/segmented";
import { StatusBadge } from "../common/status";

const rosterTones: Record<OfficeRosterEntry["tone"], Tone> = {
  quiet: "neutral",
  executive: "neutral",
  active: "info",
  simulation: "info",
  attention: "warn",
};

export type OfficeAvailability = Pick<
  OfficeActivityOptions,
  "workerOnline" | "runtimeEnabled" | "billingConfirmed" | "now"
>;
export interface OfficeRosterProps extends OfficeAvailability {
  employees: readonly Employee[];
  tasks: readonly Task[];
  activity?: DeskRecords;
  deskSignals?: ReadonlyMap<string, OfficeTaskSignals>;
  departments: readonly Department[];
  selectedId?: string | null;
  onFocus: (employeeId: string) => void;
  onOpenProfile: (employeeId: string) => void;
  onLocate?: (employeeId: string) => void;
  floorEmployees?: readonly Employee[];
  onClearSelection?: () => void;
  onMove?: (employeeId: string, x: number, y: number) => void;
  className?: string;
}

export type OfficeRosterFilter =
  | "all"
  | "available"
  | "genuine"
  | "simulation"
  | "attention"
  | "waiting"
  | "approval"
  | "paused"
  | "executive";

export interface OfficeRosterEntry {
  employee: Employee;
  departmentName: string;
  label: string;
  tone: "quiet" | "active" | "simulation" | "attention" | "executive";
  genuineWorking: number;
  simulatedWorking: number;
  lastRecordedWorking: number;
  queued: number;
  needsAttention: boolean;
  available: boolean;
  paused: boolean;
  currentTask?: Task;
  attentionTask?: Task;
  currentTaskRunning: boolean;
  signals?: OfficeTaskSignals;
}

const attentionStatuses = new Set<TaskStatus>([
  "blocked",
  "failed",
  "quota_limited",
  "awaiting_approval",
]);
const statusLabels: Record<TaskStatus, string> = {
  held: "Held for later",
  queued: "Queued",
  working: "Working",
  completed: "Completed",
  failed: "Failed",
  blocked: "Blocked",
  paused: "Paused",
  quota_limited: "Subscription limit",
  awaiting_approval: "Awaiting approval",
  cancelled: "Cancelled",
};
const employeeStatusLabels: Record<Employee["status"], string> = {
  ready: "Ready",
  paused: "Paused",
  suspended: "Suspended",
  archived: "Archived",
  awaiting_approval: "Configuration approval",
};
const filters: { value: OfficeRosterFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "available", label: "Ready for assignment" },
  { value: "genuine", label: "Claude working" },
  { value: "simulation", label: "Simulation running" },
  { value: "attention", label: "Needs attention" },
  { value: "waiting", label: "Waiting on tasks" },
  { value: "approval", label: "Needs your approval" },
  { value: "paused", label: "Paused or suspended" },
  { value: "executive", label: "Executive team" },
];
const newestFirst = (left: Task, right: Task) =>
  (Date.parse(right.startedAt || right.createdAt) || 0) -
  (Date.parse(left.startedAt || left.createdAt) || 0);

interface AssignmentSummary {
  working: number;
  genuineWorking: number;
  simulatedWorking: number;
  lastRecordedWorking: number;
  attention: number;
  queued: number;
  paused: number;
  currentWorking?: Task;
  currentRecordedWorking?: Task;
  currentAttention?: Task;
  currentQueued?: Task;
  currentHeld?: Task;
  currentPaused?: Task;
}

function indexAssignments(
  tasks: readonly Task[],
  workers: ReadonlyMap<string, Employee>,
  availability: OfficeAvailability,
): Map<string, AssignmentSummary> {
  const index = new Map<string, AssignmentSummary>();
  for (const task of tasks) {
    if (task.status === "completed" || task.status === "cancelled") continue;
    const employeeId = task.employeeId;
    const employee = workers.get(employeeId);
    if (!employee) continue;
    let summary = index.get(employeeId);
    if (!summary) {
      summary = {
        working: 0,
        genuineWorking: 0,
        simulatedWorking: 0,
        lastRecordedWorking: 0,
        attention: 0,
        queued: 0,
        paused: 0,
      };
      index.set(employeeId, summary);
    }
    if (task.status === "working") {
      summary.working++;
      const running = officeTaskIsRunning(employee, task, availability);
      if (running && task.simulated === false) summary.genuineWorking++;
      if (running && task.simulated === true) summary.simulatedWorking++;
      if (!running && typeof task.simulated === "boolean")
        summary.lastRecordedWorking++;
      if (
        !summary.currentRecordedWorking ||
        newestFirst(task, summary.currentRecordedWorking) < 0
      )
        summary.currentRecordedWorking = task;
      if (
        running &&
        (!summary.currentWorking ||
          newestFirst(task, summary.currentWorking) < 0)
      )
        summary.currentWorking = task;
    } else if (attentionStatuses.has(task.status)) {
      summary.attention++;
      if (
        !summary.currentAttention ||
        newestFirst(task, summary.currentAttention) < 0
      )
        summary.currentAttention = task;
    } else if (task.status === "queued") {
      summary.queued++;
      const current = summary.currentQueued;
      if (
        !current ||
        task.priority < current.priority ||
        (task.priority === current.priority && newestFirst(task, current) < 0)
      )
        summary.currentQueued = task;
    } else if (task.status === "held") {
      if (
        !summary.currentHeld ||
        compareQueueOrder(task, summary.currentHeld) < 0
      )
        summary.currentHeld = task;
    } else if (task.status === "paused") {
      summary.paused++;
      if (
        !summary.currentPaused ||
        newestFirst(task, summary.currentPaused) < 0
      )
        summary.currentPaused = task;
    }
  }
  return index;
}

/** Derive visible office activity from recorded work; decorative motion is never work. */
export function deriveOfficeRoster(
  employees: readonly Employee[],
  tasks: readonly Task[],
  departments: readonly Department[],
  availability: OfficeAvailability = {},
  deskSignals?: ReadonlyMap<string, OfficeTaskSignals>,
): OfficeRosterEntry[] {
  const workers = new Map(
    employees
      .filter(
        (employee) =>
          employee.kind === "claude" && employee.status !== "archived",
      )
      .map((employee) => [employee.id, employee] as const),
  );
  const assignments = indexAssignments(tasks, workers, availability);
  const departmentNames = new Map(
    departments.map((department) => [department.id, department.name]),
  );
  return employees
    .filter((employee) => employee.status !== "archived")
    .map((employee) => {
      // One shared task index keeps completed history and other employees' work
      // out of each person's lookup. Executive identities never enter that index.
      const assigned = assignments.get(employee.id);
      const signals = deskSignals?.get(employee.id);
      const working = assigned?.working ?? 0;
      const attention = assigned?.attention ?? 0;
      const queued = assigned?.queued ?? 0;
      const pausedTasks = assigned?.paused ?? 0;
      const genuineWorking = assigned?.genuineWorking ?? 0;
      const simulatedWorking = assigned?.simulatedWorking ?? 0;
      const lastRecordedWorking = assigned?.lastRecordedWorking ?? 0;
      const paused =
        employee.status === "paused" ||
        employee.status === "suspended" ||
        pausedTasks > 0;
      const needsAttention =
        attention > 0 ||
        Boolean(signals?.waiting.length) ||
        employee.status === "awaiting_approval" ||
        employee.status === "suspended" ||
        lastRecordedWorking > 0;
      const available =
        employee.kind === "claude" &&
        employee.status === "ready" &&
        employee.permissions.includes("text_output") &&
        working === 0 &&
        queued === 0 &&
        attention === 0 &&
        pausedTasks === 0;
      let label = "Ready";
      let tone: OfficeRosterEntry["tone"] = "quiet";
      if (employee.kind === "human") {
        label = "Human founder";
        tone = "executive";
      } else if (employee.kind === "dot") {
        label =
          employee.status === "ready"
            ? "COO, manual handoff"
            : `COO, ${employeeStatusLabels[employee.status].toLocaleLowerCase()}`;
        tone = "executive";
      } else if (employee.status !== "ready") {
        label = employeeStatusLabels[employee.status];
        if (genuineWorking || simulatedWorking) label += ", draining";
        tone = needsAttention ? "attention" : "quiet";
      } else if (genuineWorking && simulatedWorking) {
        label = "Claude + simulation";
        tone = "active";
      } else if (genuineWorking) {
        label = "Claude working";
        tone = "active";
      } else if (simulatedWorking) {
        label = "Simulation running";
        tone = "simulation";
      } else if (working && !employee.permissions.includes("text_output"))
        label = "Permission revoked";
      else if (lastRecordedWorking) label = "Last recorded working";
      else if (working) label = "Execution type unavailable";
      else if (attention) {
        label = "Needs attention";
        tone = "attention";
      } else if (queued) label = `${queued} queued`;
      else if (pausedTasks) label = "Assignment paused";
      else if (assigned?.currentHeld) label = "Assignment on hold";
      else if (!employee.permissions.includes("text_output"))
        label = "Text output disabled";
      return {
        employee,
        signals,
        departmentName:
          departmentNames.get(employee.departmentId) ||
          employee.departmentId ||
          "Unassigned",
        label,
        tone,
        genuineWorking,
        simulatedWorking,
        lastRecordedWorking,
        queued,
        needsAttention,
        available,
        paused,
        currentTaskRunning: Boolean(assigned?.currentWorking),
        attentionTask: assigned?.currentAttention,
        currentTask:
          assigned?.currentWorking ||
          assigned?.currentRecordedWorking ||
          assigned?.currentAttention ||
          assigned?.currentQueued ||
          assigned?.currentPaused ||
          assigned?.currentHeld,
      };
    });
}

export function filterOfficeRoster(
  entries: readonly OfficeRosterEntry[],
  query: string,
  filter: OfficeRosterFilter,
): OfficeRosterEntry[] {
  const search = query.trim().toLocaleLowerCase();
  return entries.filter((entry) => {
    if (
      search &&
      !`${entry.employee.name} ${entry.employee.designation} ${entry.departmentName}`
        .toLocaleLowerCase()
        .includes(search)
    )
      return false;
    if (filter === "available") return entry.available;
    if (filter === "genuine") return entry.genuineWorking > 0;
    if (filter === "simulation") return entry.simulatedWorking > 0;
    if (filter === "attention") return entry.needsAttention;
    if (filter === "waiting") return Boolean(entry.signals?.waiting.length);
    if (filter === "approval") return Boolean(entry.signals?.approvals.length);
    if (filter === "paused") return entry.paused;
    if (filter === "executive") return entry.employee.kind !== "claude";
    return true;
  });
}

export default function OfficeRoster({
  activity,
  deskSignals,
  employees,
  tasks,
  departments,
  selectedId,
  onFocus,
  onOpenProfile,
  onLocate,
  floorEmployees,
  onClearSelection,
  onMove,
  className = "",
  workerOnline,
  runtimeEnabled,
  billingConfirmed,
  now,
}: OfficeRosterProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OfficeRosterFilter>("all");
  const [floorOnly, setFloorOnly] = useState(false);
  const headingId = useId();
  const descriptionId = useId();
  const activityNow = useOfficeLeaseClock(tasks, workerOnline === true, now);
  const entries = useMemo(
    () =>
      deriveOfficeRoster(
        employees,
        tasks,
        departments,
        { workerOnline, runtimeEnabled, billingConfirmed, now: activityNow },
        deskSignals,
      ),
    [
      employees,
      tasks,
      departments,
      deskSignals,
      workerOnline,
      runtimeEnabled,
      billingConfirmed,
      activityNow,
    ],
  );
  const scopedEntries = useMemo(() => {
    if (!floorEmployees) return entries;
    const ids = new Set(floorEmployees.map((employee) => employee.id));
    const onFloor = entries.filter((entry) => ids.has(entry.employee.id));
    return floorOnly
      ? onFloor
      : [...onFloor, ...entries.filter((entry) => !ids.has(entry.employee.id))];
  }, [entries, floorEmployees, floorOnly]);
  const visible = useMemo(
    () => filterOfficeRoster(scopedEntries, query, filter),
    [scopedEntries, query, filter],
  );
  const selected = entries.find((entry) => entry.employee.id === selectedId);
  const selectedEmployee = selected?.employee;
  const currentTask =
    filter === "attention" && selected?.attentionTask
      ? selected.attentionTask
      : selected?.currentTask;
  const desk = floorEmployees?.find(
    (employee) => employee.id === selectedId,
  )?.workstation;
  const genuineCount = entries.filter(
    (entry) => entry.genuineWorking > 0,
  ).length;
  const simulatedCount = entries.filter(
    (entry) => entry.simulatedWorking > 0,
  ).length;
  const readyCount = entries.filter((entry) => entry.available).length;
  const workerCount = entries.filter(
    (entry) => entry.employee.kind === "claude",
  ).length;
  const recordedCount = entries.filter(
    (entry) => entry.lastRecordedWorking > 0,
  ).length;
  const filtered = Boolean(query) || filter !== "all";
  return (
    <section
      className={cn(
        "relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card",
        className,
      )}
      aria-labelledby={headingId}
      data-testid="office-roster"
    >
      <header className="shrink-0 border-b px-4 py-3">
        <h2
          id={headingId}
          tabIndex={-1}
          className="text-sm font-semibold focus:outline-none"
        >
          Team desk
        </h2>
        <p
          className="text-xs text-muted-foreground"
          aria-label="Recorded assignment status"
        >
          {[
            plural(workerCount, "worker"),
            plural(entries.length - workerCount, "executive"),
            `${genuineCount} Claude working`,
            `${simulatedCount} simulated`,
            `${readyCount} ready`,
            ...(recordedCount > 0 ? [`${recordedCount} last recorded`] : []),
          ].join(", ")}
        </p>
      </header>

      {selectedEmployee && selected ? (
        <section
          className="shrink-0 scroll-mt-20 space-y-4 border-b p-4 focus:outline-none lg:max-h-[60dvh] lg:overflow-y-auto"
          aria-label="Selected colleague"
          data-selected-colleague
          tabIndex={-1}
        >
          <div className="flex items-start gap-3">
            <Avatar employee={selectedEmployee} size={40} />
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold wrap-anywhere">
                {selectedEmployee.name}
              </h3>
              <p className="text-muted-foreground">
                {selectedEmployee.designation}
              </p>
            </div>
            {onClearSelection && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close colleague details"
                onClick={() => {
                  onClearSelection();
                  document
                    .getElementById(headingId)
                    ?.focus({ preventScroll: true });
                }}
              >
                <X />
              </Button>
            )}
          </div>
          {deskSignals && selectedEmployee.kind === "claude" && (
            <DeskTaskReview
              key={`review-${selectedEmployee.id}`}
              employeeId={selectedEmployee.id}
              deskSignals={deskSignals}
              employees={employees}
            />
          )}
          <Facts
            items={[
              { label: "Department", value: selected.departmentName },
              {
                label: "Reports to",
                value:
                  selectedEmployee.kind === "human"
                    ? "Founder authority"
                    : employees.find(
                        (employee) =>
                          employee.id === selectedEmployee.managerId,
                      )?.name || "Not configured",
              },
            ]}
          />
          {selectedEmployee.kind === "dot" ? (
            <p>
              Kuchu Puchu remains the permanent COO. Direct connection is
              unverified; executive coordination uses manual handoff.
            </p>
          ) : selectedEmployee.kind === "human" ? (
            <p>
              Human Founder & CEO. Ultimate company authority; this identity is
              separate from the Claude workforce.
            </p>
          ) : currentTask ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-medium text-muted-foreground">
                  {currentTask.status === "working" &&
                  !selected.currentTaskRunning
                    ? "Recorded assignment"
                    : "Current assignment"}
                </h4>
                <Badge variant="outline">
                  {currentTask.simulated === true
                    ? "Simulation"
                    : currentTask.simulated === false
                      ? "Claude assignment"
                      : "Execution type unavailable"}
                </Badge>
              </div>
              <p className="font-medium wrap-anywhere">
                <Link
                  href={recordHref("task", currentTask.id)}
                  className="text-link hover:underline"
                >
                  {plainTitle(currentTask.title)}
                </Link>
              </p>
              <p className="text-xs text-muted-foreground">
                <span>
                  {currentTask.status === "working" &&
                  !selected.currentTaskRunning
                    ? "Last recorded working"
                    : statusLabels[currentTask.status]}
                </span>
                ,{" "}
                <span>
                  {currentTask.stage === "audit"
                    ? "final audit"
                    : currentTask.stage === "review"
                      ? "independent review"
                      : currentTask.stage === "correction"
                        ? "correction"
                        : "production"}
                </span>
                {currentTask.chosenModel && `, ${currentTask.chosenModel}`}
              </p>
              {currentTask.simulated && (
                <p className="text-muted-foreground">
                  Test execution. This is not genuine Claude work.
                </p>
              )}
              {currentTask.error && (
                <p className="rounded-lg bg-destructive-muted px-3 py-2 wrap-anywhere text-destructive">
                  <strong className="font-medium">Recorded blocker: </strong>
                  {currentTask.error}
                </p>
              )}
              <details>
                <summary className="w-fit text-muted-foreground hover:text-foreground touch:py-3">
                  Assignment brief
                </summary>
                <p
                  tabIndex={0}
                  role="region"
                  aria-label="Current assignment instructions"
                  className="mt-2 max-h-48 overflow-y-auto rounded-lg bg-muted/60 p-3 whitespace-pre-wrap wrap-anywhere"
                >
                  {currentTask.instructions}
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Task context v{currentTask.context.employeeVersion}, current
                  role v{selectedEmployee.version}
                </p>
              </details>
            </div>
          ) : (
            <div>
              <p className="font-medium">No active assignment</p>
              <p className="text-muted-foreground">
                {selected.label}. No work is recorded as running or queued.
                Completed work stays in the employee profile.
              </p>
            </div>
          )}
          {activity && (
            <DeskActivityTimeline
              key={selectedEmployee.id}
              employeeId={selectedEmployee.id}
              currentTask={currentTask}
              data={activity}
            />
          )}
          {onMove && selectedEmployee.kind === "claude" && desk && (
            <form
              key={`${selectedEmployee.id}-${desk.x}-${desk.y}`}
              aria-label={`Position desk for ${selectedEmployee.name}`}
              onSubmit={(event) => {
                event.preventDefault();
                const values = new FormData(event.currentTarget);
                const x = Number(values.get("x"));
                const y = Number(values.get("y"));
                if (x !== desk.x || y !== desk.y)
                  onMove(selectedEmployee.id, x, y);
              }}
            >
              <fieldset className="grid grid-cols-2 gap-3">
                <legend className="mb-2 font-medium">Desk position</legend>
                <FormField label="Across (x)">
                  <Input
                    required
                    name="x"
                    type="number"
                    step="1"
                    min="65"
                    max="1130"
                    defaultValue={desk.x}
                  />
                </FormField>
                <FormField label="Depth (y)">
                  <Input
                    required
                    name="y"
                    type="number"
                    step="1"
                    min="65"
                    max="20000"
                    defaultValue={desk.y}
                  />
                </FormField>
                <Button type="submit" variant="outline" className="w-fit">
                  Move desk
                </Button>
              </fieldset>
            </form>
          )}
          <div className="flex flex-wrap gap-2">
            {onLocate && (
              <Button
                variant="outline"
                onClick={() => onLocate(selectedEmployee.id)}
                aria-label={`Show ${selectedEmployee.name} on floor`}
              >
                <Crosshair />
                Show on floor
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => onOpenProfile(selectedEmployee.id)}
              aria-label={`Open profile for ${selectedEmployee.name}`}
            >
              Open profile
            </Button>
          </div>
        </section>
      ) : (
        <p className="shrink-0 border-b px-4 py-2.5 text-muted-foreground">
          Choose a colleague to inspect their current assignment.
        </p>
      )}

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-3">
        {floorEmployees && (
          <Segmented
            label="Directory scope"
            value={floorOnly ? "floor" : "team"}
            onChange={(value) => setFloorOnly(value === "floor")}
            options={[
              { value: "team", label: "Whole team", count: entries.length },
              {
                value: "floor",
                label: "This floor",
                count: floorEmployees.length,
              },
            ]}
          />
        )}
        <div className="relative w-full">
          <SearchInput
            label="Search office team"
            placeholder="Name, role or department"
            value={query}
            className="sm:w-full"
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="absolute top-1/2 right-1 -translate-y-1/2"
              onClick={() => setQuery("")}
              aria-label="Clear team search"
            >
              <X />
            </Button>
          )}
        </div>
        <FilterSelect
          label="Filter office team"
          value={filter}
          onChange={(event) =>
            setFilter(event.target.value as OfficeRosterFilter)
          }
          options={filters}
        />
        <span
          aria-live="polite"
          className="ml-auto text-xs text-muted-foreground"
        >
          {plural(visible.length, "person", "people")}
        </span>
      </div>
      {visible.length ? (
        <ul
          className="max-h-[70dvh] min-h-48 flex-1 divide-y overflow-y-auto"
          aria-label="Office colleagues"
        >
          {visible.map((entry, index) => {
            const employee = entry.employee;
            const selectedRow = employee.id === selectedId;
            const stateId = `${descriptionId}-${index}`;
            return (
              <li key={employee.id}>
                <button
                  className={cn(
                    "relative flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/60 focus-visible:-outline-offset-2",
                    selectedRow && "bg-selected hover:bg-selected",
                  )}
                  type="button"
                  aria-label={`Focus on ${employee.name}`}
                  aria-describedby={stateId}
                  aria-pressed={selectedRow}
                  onClick={() => onFocus(employee.id)}
                  data-employee-id={employee.id}
                >
                  <Avatar employee={employee} size={34} />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate font-medium">
                      {employee.name}
                    </strong>
                    <span className="block truncate text-xs text-muted-foreground">
                      {employee.designation}, {entry.departmentName}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <StatusBadge tone={rosterTones[entry.tone]}>
                      {entry.label}
                    </StatusBadge>
                    {entry.signals?.approvals.length ? (
                      <span className="text-xs text-warning">
                        Needs your approval
                      </span>
                    ) : entry.signals?.waiting.length ? (
                      <span className="text-xs text-warning">
                        Waiting on tasks
                      </span>
                    ) : null}
                  </span>
                  <span className="sr-only" id={stateId}>
                    {employee.designation}. {entry.departmentName}.{" "}
                    {entry.label}.
                    {entry.signals?.waiting.length ? " Waiting on tasks." : ""}
                    {entry.signals?.approvals.length
                      ? " Needs your approval."
                      : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div role="status">
          <EmptyState
            icon={Search}
            title={
              filtered
                ? "No colleagues match this view."
                : "No colleagues in the office yet."
            }
            description={
              filtered
                ? "Try another name, role or department, or reset the filters."
                : "Configured employees will appear here when they join the active workforce."
            }
          >
            {filtered && (
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
              >
                Reset view
              </Button>
            )}
          </EmptyState>
        </div>
      )}
      <p className="shrink-0 border-t px-4 py-2 text-xs text-muted-foreground">
        Work states reflect recorded assignments. Idle motion is decorative.
      </p>
    </section>
  );
}
