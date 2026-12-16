"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Activity,
  BriefcaseBusiness,
  CircleAlert,
  ClipboardList,
  Plus,
  UsersRound,
} from "lucide-react";
import OverviewHeader from "./overview-header";
import QuickAccess from "./quick-access";
import TeamDistribution from "./team-distribution";
import type { Snapshot, Task, TaskStatus } from "@/lib/contracts";
import { recordHref } from "@/lib/workspace-search";
import { workerSeats, workerSeatSummary } from "@/lib/roster";
import { OfficeCanvas } from "../office/office-workspace";
import {
  buildOfficeFloors,
  defaultOfficeFloor,
  officeFloorHref,
} from "../office/office-floors";
import { deriveOfficeRoster } from "../office/office-roster";
import { officeTaskSignals } from "../office/office-task-signals";

import { Avatar } from "../avatar";
import { cn } from "@/lib/cn";
import { plural, when } from "@/lib/format";
import {
  archiveHref,
  plainTitle,
  summarizeRun,
  taskOutcome,
  workNumber,
  workTitle,
} from "@/lib/run-archive";
import { useRecords } from "@/lib/use-records";
import { Button } from "@/components/ui/button";
import { SelectField } from "../common/form";
import { EmptyState, Facts, Panel, ScrollRegion } from "../common/layout";
import { RecordRow } from "../common/record-list";
import { WorkCover } from "../work/work-cover";
import { RecordStatus, StatusBadge } from "../common/status";

type Props = {
  /** Work in hand, without anything the founder marked as done. */
  data: Snapshot;
  /** Everything, for shortcuts that point at finished work. */
  records?: Snapshot;
  onSelect: (id: string) => void;
  onCreate: (kind: "task" | "project") => void;
};

/** A very wide window has room for twice the recent rows. */
const wideRows = 8;
const spareRow = "@max-[150rem]:nth-[n+5]:hidden";

const eventDate = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

const attentionLabels: Partial<Record<TaskStatus, string>> = {
  failed: "Failed assignments",
  blocked: "Blocked assignments",
  quota_limited: "Subscription-limited assignments",
  awaiting_approval: "Assignments awaiting approval",
};

/** Tasks whose approval is already listed are counted there, not twice. */
function summarizeTasks(tasks: readonly Task[], listed: ReadonlySet<string>) {
  const attention = new Map<TaskStatus, Task[]>();
  let queued = 0;
  let working = 0;
  let needsAttention = 0;
  for (const task of tasks) {
    if (task.status === "queued") queued++;
    if (task.status === "working") working++;
    if (attentionLabels[task.status] && !listed.has(task.id)) {
      const group = attention.get(task.status);
      if (group) group.push(task);
      else attention.set(task.status, [task]);
      needsAttention++;
    }
  }
  return { attention, needsAttention, queued, working };
}

export default function CompanyOverview({
  data,
  records = data,
  onSelect,
  onCreate,
}: Props) {
  const router = useRouter();
  const deskSignals = useMemo(
    () => officeTaskSignals(data.tasks, data.approvals, data.artifacts),
    [data.tasks, data.approvals, data.artifacts],
  );
  const index = useRecords(data);
  const library = useRecords(records);
  const activityNow = index.now;
  const roster = useMemo(
    () =>
      deriveOfficeRoster(data.employees, data.tasks, data.departments, {
        workerOnline: data.workerOnline,
        runtimeEnabled: data.settings.runtimeEnabled,
        billingConfirmed: data.settings.billingConfirmed,
        now: activityNow,
      }),
    [
      data.employees,
      data.tasks,
      data.departments,
      data.workerOnline,
      data.settings.runtimeEnabled,
      data.settings.billingConfirmed,
      activityNow,
    ],
  );
  const staff = roster.filter((entry) => entry.employee.kind === "claude");
  const workingPeople = staff.filter((entry) => entry.genuineWorking > 0);
  const simulatedPeople = staff.filter((entry) => entry.simulatedWorking > 0);
  const recordedPeople = staff.filter((entry) => entry.lastRecordedWorking > 0);
  const readyPeople = staff.filter((entry) => entry.available);
  const floors = useMemo(
    () => buildOfficeFloors(data.employees, data.departments),
    [data.employees, data.departments],
  );
  const [floorId, setFloorId] = useState("");
  const requestedFloor = floors.find((floor) => floor.id === floorId);
  const workingIds = new Set(workingPeople.map((entry) => entry.employee.id));
  const liveFloor =
    data.workerOnline &&
    floors.find((floor) =>
      floor.employees.some((employee) => workingIds.has(employee.id)),
    );
  const automaticFloor = liveFloor || defaultOfficeFloor(floors);
  const floor = requestedFloor || automaticFloor;
  const pendingApprovals = useMemo(
    () => data.approvals.filter((item) => item.status === "pending"),
    [data.approvals],
  );
  const { attention, needsAttention, queued, working } = useMemo(
    () =>
      summarizeTasks(
        data.tasks,
        new Set(pendingApprovals.map((item) => item.taskId ?? "")),
      ),
    [data.tasks, pendingApprovals],
  );
  const pendingProfiles = staff.filter(
    (entry) => entry.employee.status === "awaiting_approval",
  );
  const attentionCount =
    needsAttention + pendingApprovals.length + pendingProfiles.length;
  const peoplePreview = [
    ...workingPeople,
    ...simulatedPeople.filter((entry) => !entry.genuineWorking),
    ...staff.filter(
      (entry) => !entry.genuineWorking && !entry.simulatedWorking,
    ),
  ].slice(0, 5);
  const confirmedWorking = staff.reduce(
    (total, entry) => total + entry.genuineWorking + entry.simulatedWorking,
    0,
  );
  const confirmedSimulated = staff.reduce(
    (total, entry) => total + entry.simulatedWorking,
    0,
  );
  const unverifiedWorking = Math.max(0, working - confirmedWorking);
  const founder = data.employees
    .find((employee) => employee.id === "founder")
    ?.name.split(" ")[0];
  const metrics = [
    {
      label: "Team size",
      icon: UsersRound,
      tone: "bg-chart-1/15 text-link",
      value: staff.length,
      note: workerSeatSummary(workerSeats(data.employees)),
      href: "/employees",
    },
    {
      label: "In progress",
      icon: Activity,
      tone: "bg-sunlight/25 text-warning",
      value: confirmedWorking,
      note:
        queued +
        (queued === 1 ? " assignment" : " assignments") +
        " in queue" +
        (confirmedSimulated
          ? ", " + confirmedSimulated + " simulated in progress"
          : "") +
        (unverifiedWorking
          ? ", " + unverifiedWorking + " last recorded / unverified"
          : ""),
      href: working
        ? "/tasks?status=working"
        : queued
          ? "/tasks?status=queued"
          : "/tasks",
    },
    {
      label: "Active projects",
      icon: BriefcaseBusiness,
      tone: "bg-chart-2/15 text-link",
      value: data.projects.filter((project) => project.status === "active")
        .length,
      note:
        data.projects.length +
        (data.projects.length === 1 ? " project total" : " projects total"),
      href: "/projects",
    },
    {
      label: "Needs attention",
      icon: CircleAlert,
      tone: attentionCount
        ? "bg-warning-muted text-warning"
        : "bg-clay/20 text-rose",
      value: attentionCount,
      note: attentionCount
        ? [
            pendingApprovals.length &&
              `${pendingApprovals.length} pending approval${pendingApprovals.length === 1 ? "" : "s"}`,
            needsAttention &&
              `${needsAttention} assignment${needsAttention === 1 ? "" : "s"}`,
            pendingProfiles.length &&
              `${pendingProfiles.length} profile${pendingProfiles.length === 1 ? "" : "s"}`,
          ]
            .filter(Boolean)
            .join(", ")
        : "No outstanding decisions",
      href: attentionCount ? "#overview-attention" : "/approvals",
    },
  ];
  const eventRows = data.events.slice(-wideRows).reverse();
  const recentTasks = data.tasks.slice(-wideRows).reverse();

  const recentRuns = data.runs
    .slice(-wideRows)
    .reverse()
    .map((run) => summarizeRun(index, run));
  return (
    <div className="@container flex min-w-0 flex-col gap-4 xl:gap-5">
      <div className="grid gap-4 xl:gap-5 @min-[150rem]:grid-cols-2">
        <OverviewHeader
          founder={founder}
          onProject={() => onCreate("project")}
        />
        <div className="glass-panel grid grid-cols-2 overflow-hidden rounded-2xl border @min-[47rem]:grid-cols-4">
          {metrics.map(({ label, value, note, href, icon: Icon, tone }) => (
            <Link
              href={href}
              key={label}
              data-slot="metric"
              className="group relative flex min-w-0 flex-col justify-center @min-[58rem]:pl-19 @min-[69rem]:pl-23 even:border-l [&:nth-child(n+3)]:border-t @min-[47rem]:[&:nth-child(n+3)]:border-t-0 @min-[47rem]:not-first:border-l bg-linear-to-br from-transparent to-muted/25 px-3.5 py-3.5 transition-colors hover:bg-muted focus-visible:-outline-offset-2 @min-[62rem]:pr-5 @min-[62rem]:py-4"
            >
              <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-foreground @min-[58rem]:text-sm">
                <span
                  aria-hidden="true"
                  className={`grid size-6 shrink-0 place-items-center rounded-md @min-[58rem]:absolute @min-[58rem]:left-4 @min-[58rem]:top-1/2 @min-[58rem]:-translate-y-1/2 @min-[58rem]:size-12 @min-[58rem]:rounded-xl @min-[69rem]:left-5 @min-[69rem]:size-14 ${tone}`}
                >
                  <Icon className="size-3.5 @min-[58rem]:size-6 @min-[69rem]:size-7" />
                </span>
                {label}
              </span>
              <strong
                data-slot="metric-value"
                className="my-1 text-[1.8rem] leading-10 font-[650] tracking-[-0.055em] tabular-nums @min-[60rem]:text-[2.25rem]"
              >
                {value}
              </strong>
              <small className="text-xs leading-[1.45] text-muted-foreground">
                {note}
              </small>
            </Link>
          ))}
        </div>
      </div>
      <div className="grid min-w-0 items-start gap-4 @min-[51rem]:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] @min-[150rem]:grid-cols-2 xl:gap-5">
        <div className="contents min-w-0 @min-[51rem]:flex @min-[51rem]:flex-col @min-[51rem]:gap-4 @min-[150rem]:grid @min-[150rem]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] @min-[150rem]:grid-rows-[auto_1fr] @min-[150rem]:items-start xl:gap-5">
          <Panel
            title="Virtual office"
            className="@min-[150rem]:row-span-2"
            actions={
              <Button asChild variant="outline" size="sm">
                <Link
                  href={
                    floor ? officeFloorHref("/office", floor.id) : "/office"
                  }
                >
                  Open office
                </Link>
              </Button>
            }
          >
            {floor ? (
              <>
                <div className="relative h-[clamp(17rem,75vw,22rem)] sm:h-[clamp(20rem,42dvh,31rem)] 4xl:h-[clamp(31rem,58dvh,52rem)] overflow-hidden">
                  <OfficeCanvas
                    floor={floor}
                    workerOnline={data.workerOnline}
                    runtimeEnabled={data.settings.runtimeEnabled}
                    billingConfirmed={data.settings.billingConfirmed}
                    employees={floor.employees}
                    tasks={data.tasks}
                    deskSignals={deskSignals}
                    onInspectDesk={(id) =>
                      router.push(officeFloorHref("/office", floor.id, id))
                    }
                    now={activityNow}
                    onSelect={onSelect}
                    compact
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5">
                  <SelectField
                    aria-label="Dashboard office floor"
                    className="w-full max-w-full sm:w-72"
                    value={requestedFloor?.id ?? ""}
                    onChange={(event) => setFloorId(event.target.value)}
                  >
                    <option value="">
                      {requestedFloor
                        ? "Follow activity"
                        : `Follow activity: ${floor.name}`}
                    </option>
                    {floors.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </SelectField>
                  <span className="text-xs text-muted-foreground">
                    Floor {floor.number},{" "}
                    {plural(floor.employees.length, "desk")}
                  </span>
                </div>
              </>
            ) : (
              <p className="p-4 text-muted-foreground">
                No occupied floors yet.
              </p>
            )}
            <section
              className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2.5 border-t px-4 py-3"
              aria-label="Team presence"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold tracking-tight">
                  Team presence
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <span>{workingPeople.length} working</span>,{" "}
                  <span>{simulatedPeople.length} simulated</span>,{" "}
                  {recordedPeople.length > 0 && (
                    <>
                      <span>{recordedPeople.length} last recorded working</span>
                      ,{" "}
                    </>
                  )}
                  <span>{readyPeople.length} ready</span>
                </p>
              </div>
              <div className="flex max-w-full flex-wrap items-center gap-1 touch:gap-0">
                {peoplePreview.map((entry) => (
                  <button
                    key={entry.employee.id}
                    type="button"
                    className="rounded-xl bg-muted transition-transform hover:-translate-y-0.5 motion-reduce:transform-none touch:p-[5px]"
                    aria-label={`Open profile for ${entry.employee.name}`}
                    aria-description={entry.label}
                    title={entry.employee.name + ", " + entry.label}
                    onClick={() => onSelect(entry.employee.id)}
                  >
                    <Avatar employee={entry.employee} size={34} />
                  </button>
                ))}
                {staff.length > 5 && (
                  <Link
                    href="/employees"
                    aria-label="View the full workforce"
                    className="grid size-[34px] place-items-center rounded-xl bg-selected text-xs font-semibold text-link hover:bg-accent touch:size-11"
                  >
                    +{staff.length - 5}
                  </Link>
                )}
              </div>
            </section>
          </Panel>
          <Panel
            title="Recent assignments"
            actions={
              <Button asChild variant="outline" size="sm">
                <Link href="/tasks">All tasks</Link>
              </Button>
            }
          >
            {recentTasks.length ? (
              <ul className="divide-y">
                {recentTasks.map((task) => {
                  const outcome = taskOutcome(index, task);
                  return (
                    <RecordRow
                      key={task.id}
                      className={spareRow}
                      href={recordHref("task", task.id)}
                      title={plainTitle(task.title)}
                      detail={
                        (index.employees.get(task.employeeId)?.name ||
                          "Unassigned") + (task.simulated ? ", simulated" : "")
                      }
                      status={
                        <StatusBadge tone={outcome.tone} title={outcome.detail}>
                          {outcome.label}
                        </StatusBadge>
                      }
                    />
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                icon={ClipboardList}
                title={
                  records.tasks.length
                    ? "No open assignments"
                    : "No assignments yet"
                }
                description={
                  records.tasks.length
                    ? "Everything so far is marked as done. Find it in the work library."
                    : "Create an assignment to give it an owner and track it here."
                }
              >
                <Button variant="outline" onClick={() => onCreate("task")}>
                  <Plus /> Create assignment
                </Button>
              </EmptyState>
            )}
          </Panel>
          <Panel title="Company activity" className="order-1">
            {eventRows.length ? (
              <ol className="mx-5 my-4 border-l border-border">
                {eventRows.map((event) => {
                  const task = event.taskId
                    ? index.tasks.get(event.taskId)
                    : undefined;
                  const employee = event.employeeId
                    ? index.employees.get(event.employeeId)
                    : undefined;
                  const run = event.runId
                    ? data.runs.find((item) => item.id === event.runId)
                    : undefined;
                  return (
                    <li
                      key={event.id}
                      className={cn("relative pb-4 pl-5 last:pb-0", spareRow)}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 -left-[4.5px] size-2 rounded-full bg-link ring-4 ring-card"
                      />
                      <p className="wrap-anywhere">{event.message}</p>
                      <p className="text-xs text-muted-foreground">
                        <time dateTime={event.timestamp}>
                          {eventDate.format(new Date(event.timestamp))}
                        </time>
                        {(task?.simulated || run?.simulated) && (
                          <span>, Simulation</span>
                        )}
                        {(task || employee) && ", "}
                        {task ? (
                          <Link
                            className="text-link hover:underline"
                            href={recordHref("task", task.id)}
                          >
                            {plainTitle(task.title)}
                          </Link>
                        ) : employee ? (
                          <Link
                            className="text-link hover:underline"
                            href={recordHref("person", employee.id)}
                          >
                            {employee.name}
                          </Link>
                        ) : null}
                      </p>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="p-4 text-muted-foreground">
                Recorded company events will appear here.
              </p>
            )}
          </Panel>
        </div>
        <div className="contents min-w-0 @min-[51rem]:flex @min-[51rem]:flex-col @min-[51rem]:gap-4 @min-[150rem]:block @min-[150rem]:columns-2 @min-[150rem]:*:mb-5 @min-[150rem]:*:break-inside-avoid xl:gap-5">
          {attentionCount > 0 && (
            <Panel
              id="overview-attention"
              className="-order-2 scroll-mt-18 border-warning/30 focus-visible:-outline-offset-2 [&>div:first-child]:from-warning-muted/70"
              aria-label="Needs attention"
              tabIndex={-1}
              title="Needs attention"
              count={attentionCount}
            >
              <ScrollRegion
                label="Items requiring a decision"
                className="max-h-64"
              >
                <ul className="divide-y">
                  {pendingApprovals.length > 0 && (
                    <RecordRow
                      href="/approvals"
                      title={plural(
                        pendingApprovals.length,
                        "founder approval",
                      )}
                      detail="Review the submitted deliverables"
                    />
                  )}
                  {Array.from(attention, ([status, group]) => {
                    const task = group.length === 1 ? group[0] : undefined;
                    const simulatedCount = group.filter(
                      (item) => item.simulated,
                    ).length;
                    const owner =
                      task &&
                      data.employees.find(
                        (employee) => employee.id === task.employeeId,
                      );
                    return (
                      <RecordRow
                        key={status}
                        href={
                          task
                            ? recordHref("task", task.id)
                            : `/tasks?status=${status}`
                        }
                        title={
                          task
                            ? plainTitle(task.title)
                            : attentionLabels[status]
                        }
                        detail={
                          (task
                            ? owner?.name || "Unassigned"
                            : `${group.length} assignments`) +
                          (task
                            ? task.simulated
                              ? ", simulated"
                              : ""
                            : simulatedCount > 0
                              ? `, ${simulatedCount} simulated`
                              : "")
                        }
                        status={task && <RecordStatus status={status} />}
                      />
                    );
                  })}
                  {pendingProfiles.map(({ employee }) => (
                    <RecordRow
                      key={employee.id}
                      href={recordHref("person", employee.id)}
                      title={employee.name}
                      detail="Employee configuration awaiting approval"
                    />
                  ))}
                </ul>
              </ScrollRegion>
            </Panel>
          )}
          <QuickAccess index={library} />
          <TeamDistribution data={data} floors={floors} />
          {recentRuns.length > 0 && (
            <Panel
              title="Latest runs"
              actions={
                <Button asChild variant="outline" size="sm">
                  <Link href="/archive">Work library</Link>
                </Button>
              }
            >
              <ul className="divide-y">
                {recentRuns.map(({ run, outcome, taskCount }) => (
                  <RecordRow
                    key={run.id}
                    className={spareRow}
                    href={archiveHref(run.id)}
                    media={
                      <WorkCover
                        id={run.id}
                        number={library.runNumbers.get(run.id) ?? 0}
                        className="size-9"
                      />
                    }
                    title={workTitle(index, run)}
                    detail={`No. ${workNumber(library, run)}, ${when(run.createdAt)}, ${plural(taskCount, "task")}${run.simulated ? ", simulation" : ""}`}
                    status={
                      <StatusBadge tone={outcome.tone}>
                        {outcome.label}
                      </StatusBadge>
                    }
                  />
                ))}
              </ul>
            </Panel>
          )}
          <Panel
            title="Workspace setup"
            bodyClassName="p-4"
            actions={
              <Button asChild size="sm" variant="ghost">
                <Link className="text-link" href="/settings">
                  Settings
                </Link>
              </Button>
            }
          >
            <Facts
              items={[
                {
                  label: "Permanent COO",
                  value: (
                    <Link href="/coo" className="text-link hover:underline">
                      Kuchu Puchu
                    </Link>
                  ),
                },
                {
                  label: "Claude execution",
                  value: data.settings.runtimeEnabled ? "Enabled" : "Disabled",
                },
                {
                  label: "Local worker",
                  value: data.workerOnline ? "Online" : "Offline",
                },
              ]}
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}
