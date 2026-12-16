"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Archive, Maximize2, Minimize2, Plus } from "lucide-react";
import type { Perform } from "@/lib/client";
import type { Snapshot, Task } from "@/lib/contracts";
import { plural, when } from "@/lib/format";
import {
  employeeName,
  plainTitle,
  shortId,
  taskOutcome,
  type RecordIndex,
} from "@/lib/run-archive";
import { compareQueueOrder, taskPriorityLabel } from "@/lib/task-priority";
import { useRecords } from "@/lib/use-records";
import { recordHref, recordIdFromPath } from "@/lib/workspace-search";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import Avatar from "../avatar";
import { FilterSelect, focusField } from "../common/form";
import { PageHeader, ScrollRegion } from "../common/layout";
import { MissingRecord } from "../common/missing-record";
import { SimulatedBadge, StatusBadge } from "../common/status";
import TaskDialog from "./task-dialog";
import { TaskRequirementSummary } from "./task-requirements";
import {
  assignmentLanes as columns,
  type AssignmentLane,
} from "./assignment-lanes";

const statuses = columns.flatMap((column) => column.statuses);
const recentlyClosed = 12;
const pageSize = 40;

/** Cancelling records an event, not a completion time. */
const closedAt = (index: RecordIndex, task: Task) =>
  task.completedAt ??
  index.eventsByTask
    .get(task.id)
    ?.findLast((event) => event.type === "task.cancelled")?.timestamp ??
  task.createdAt;
const taskLinkClass =
  "line-clamp-2 leading-5 wrap-anywhere after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:inset-px focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring";

export default function TaskBoard({
  data,
  current = data,
  onCreate,
  perform,
}: {
  data: Snapshot;
  /** The same record without finished work. The columns show only this. */
  current?: Snapshot;
  onCreate: () => void;
  perform: Perform;
}) {
  const path = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const index = useRecords(data);
  const runNames = useMemo(
    () => new Map(data.runs.map((run) => [run.id, plainTitle(run.name)])),
    [data.runs],
  );
  const selectedId = recordIdFromPath(path, "tasks");
  const selected = selectedId ? index.tasks.get(selectedId) : undefined;

  const requested = params.get("status") ?? "";
  const status = statuses.find((value) => value === requested) ?? "";
  const focused =
    !status && columns.find((column) => column.id === params.get("lane"));
  const projectId = params.get("projectId") ?? "";
  const milestoneId = params.get("milestoneId") ?? "";
  const assigneeId = params.get("assigneeId") ?? "";
  const milestones = (data.milestones ?? []).filter(
    (item) => item.projectId === projectId,
  );
  const filters = [
    {
      key: "status",
      label: "Status",
      all: "All statuses",
      value: status,
      options: statuses.map((value) => ({
        value,
        label: value[0].toUpperCase() + value.slice(1).replaceAll("_", " "),
      })),
    },
    {
      key: "projectId",
      label: "Project",
      all: "All projects",
      value: projectId,
      options: data.projects.map((item) => ({
        value: item.id,
        label: item.name,
      })),
    },
    ...(milestones.length || milestoneId
      ? [
          {
            key: "milestoneId",
            label: "Milestone",
            all: "All milestones",
            value: milestoneId,
            options: milestones.map((item) => ({
              value: item.id,
              label: item.title,
            })),
          },
        ]
      : []),
    {
      key: "assigneeId",
      label: "Assignee",
      all: "All assignees",
      value: assigneeId,
      options: data.employees
        .filter((person) => person.kind === "claude")
        .map((person) => ({ value: person.id, label: person.name })),
    },
  ];
  const active = new URLSearchParams(
    filters
      .filter((filter) => filter.value)
      .map((filter) => [filter.key, filter.value]),
  );
  if (focused) active.set("lane", focused.id);
  const suffix = active.size ? `?${active}` : "";
  const finished = data.tasks.length - current.tasks.length;
  const filtered = current.tasks.filter(
    (task) =>
      (!status || task.status === status) &&
      (!focused || focused.statuses.includes(task.status)) &&
      (!projectId || task.projectId === projectId) &&
      (!milestoneId || task.milestoneId === milestoneId) &&
      (!assigneeId || task.employeeId === assigneeId),
  );
  function setFilter(key?: string, value?: string) {
    const url = new URL(window.location.href);
    if (key) {
      if (key === "status") {
        url.searchParams.delete("lane");
        if (value?.startsWith("lane:")) {
          url.searchParams.set("lane", value.slice(5));
          value = "";
        }
      }
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
      if (key === "projectId") url.searchParams.delete("milestoneId");
    } else {
      for (const filter of filters) url.searchParams.delete(filter.key);
      url.searchParams.delete("lane");
    }
    window.history.replaceState(null, "", url);
  }
  const visible = focused
    ? [focused]
    : columns.filter((column) => !status || column.statuses.includes(status));

  return (
    <>
      <PageHeader
        title="Task board"
        description="Focus a column to see more detail. Find older work in the work library."
      >
        <Button onClick={onCreate}>
          <Plus /> Create assignment
        </Button>
      </PageHeader>
      {selectedId && !selected && (
        <MissingRecord
          title="Assignment unavailable"
          description="This assignment is not in the current company records. Check the link or choose another task below."
          href="/tasks"
          action="Show the task board"
        />
      )}
      <div
        className="mb-3 flex shrink-0 flex-wrap items-center gap-2"
        role="group"
        aria-label="Assignment filters"
      >
        {filters.map((filter) => (
          <FilterSelect
            key={filter.key}
            label={`Filter assignments by ${filter.label.toLowerCase()}`}
            value={
              filter.key === "status" && focused
                ? "lane:" + focused.id
                : filter.value
            }
            onChange={(event) => setFilter(filter.key, event.target.value)}
            className="sm:max-w-56 max-sm:basis-[calc(50%-0.25rem)]"
          >
            <option value="">{filter.all}</option>
            {filter.key === "status" && (
              <optgroup label="Focus a column">
                {columns.map((column) => (
                  <option key={column.id} value={"lane:" + column.id}>
                    {column.label}
                  </option>
                ))}
              </optgroup>
            )}
            {filter.value &&
              !filter.options.some(
                (option) => option.value === filter.value,
              ) && (
                <option value={filter.value}>
                  Unavailable {filter.label.toLowerCase()}
                </option>
              )}
            {filter.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </FilterSelect>
        ))}
        <span
          role="status"
          className="ml-auto px-1 text-xs text-muted-foreground tabular-nums"
        >
          {plural(filtered.length, "assignment")}
          {finished > 0 && (
            <>
              ,{" "}
              <Link
                href="/archive?shelf=finished"
                className="text-link underline underline-offset-3"
              >
                {finished} more in finished work
              </Link>
            </>
          )}
        </span>
        {active.size > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) => {
              focusField(event.currentTarget);
              setFilter();
            }}
          >
            {active.size === 1 ? "Clear filter" : "Clear filters"}
          </Button>
        )}
      </div>
      <div
        className={cn(
          "grid gap-4 fit:min-h-0 fit:flex-1 fit:grid-rows-1",
          visible.length > 1 &&
            "md:grid-cols-2 fit:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.4fr)] 2xl:fit:grid-cols-4",
        )}
      >
        {visible.map((column) => {
          const tasks = filtered.filter((task) =>
            column.statuses.includes(task.status),
          );
          if (column.id === "queue")
            tasks.sort(
              (first, second) =>
                column.statuses.indexOf(first.status) -
                  column.statuses.indexOf(second.status) ||
                compareQueueOrder(first, second),
            );
          if (column.id === "closed")
            tasks.sort((a, b) =>
              closedAt(index, b).localeCompare(closedAt(index, a)),
            );
          return (
            <Column
              key={column.id}
              column={column}
              expanded={visible.length === 1}
              onFocusColumn={() =>
                setFilter(
                  "status",
                  visible.length === 1 ? "" : "lane:" + column.id,
                )
              }
              tasks={tasks}
              index={index}
              suffix={suffix}
              filtered={active.size > 0}
              selectedId={selectedId}
              runNames={runNames}
            />
          );
        })}
      </div>
      <TaskDialog
        task={selected}
        data={data}
        index={index}
        suffix={suffix}
        perform={perform}
        onClose={() => router.replace("/tasks" + suffix, { scroll: false })}
      />
    </>
  );
}

function Column({
  column,
  expanded,
  onFocusColumn,
  tasks,
  index,
  suffix,
  filtered,
  selectedId,
  runNames,
}: {
  column: AssignmentLane;
  expanded: boolean;
  onFocusColumn: () => void;
  tasks: Task[];
  index: RecordIndex;
  suffix: string;
  filtered: boolean;
  selectedId: string | null;
  runNames: ReadonlyMap<string, string>;
}) {
  const { label, icon: Icon, tint } = column;
  const closed = column.id === "closed";
  const brief = closed && !filtered;
  const [extra, setExtra] = useState(0);
  const limit = (brief ? recentlyClosed : pageSize) + extra;
  const shown = tasks.slice(0, limit);
  const focusLabel = expanded ? "Show all columns" : `Focus ${label} column`;
  return (
    <section
      data-slot="task-column"
      aria-label={`${label} column`}
      className="@container/lane flex min-w-0 flex-col overflow-hidden rounded-2xl border glass-panel shadow-panel fit:min-h-0"
    >
      <div className="flex min-h-14 shrink-0 items-center gap-1.5 border-b px-2.5 py-2">
        <span
          className={cn(
            "hidden size-7 shrink-0 place-items-center rounded-lg @min-[14rem]/lane:grid",
            tint,
          )}
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        <h2 className="mr-auto flex min-w-0 items-center gap-1.5 text-sm font-semibold tracking-tight">
          <span className="min-w-0 leading-tight wrap-anywhere">{label}</span>
          <Badge
            variant="secondary"
            className="min-w-6 justify-center font-medium tabular-nums"
          >
            {tasks.length}
          </Badge>
        </h2>
        {closed && (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="px-1.5 text-link @max-[17rem]/lane:size-8 @max-[17rem]/lane:p-0 touch:@max-[17rem]/lane:size-11"
          >
            <Link href="/archive" title="Work library">
              <Archive aria-hidden className="@min-[17rem]/lane:hidden" />
              <span className="@max-[17rem]/lane:sr-only">Work library</span>
            </Link>
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground"
          aria-label={focusLabel}
          title={focusLabel}
          onClick={onFocusColumn}
        >
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </Button>
      </div>
      <ScrollRegion
        label={`${label} assignments`}
        className="bg-muted/50 max-lg:max-h-[70dvh] fit:flex-1"
      >
        {shown.length > 0 && (
          <div
            className={cn(
              expanded
                ? "grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-3 p-3"
                : closed
                  ? "divide-y bg-card"
                  : "space-y-2 p-2",
            )}
          >
            {shown.map((task) =>
              closed ? (
                <ClosedRow
                  key={task.id}
                  task={task}
                  index={index}
                  suffix={suffix}
                  selected={selectedId === task.id}
                  expanded={expanded}
                />
              ) : (
                <TaskCard
                  key={task.id}
                  task={task}
                  index={index}
                  suffix={suffix}
                  selected={selectedId === task.id}
                  expanded={expanded}
                  runName={runNames.get(task.runId ?? "")}
                />
              ),
            )}
          </div>
        )}
        {!tasks.length && (
          <div className="mx-auto flex max-w-64 flex-col items-center gap-2 px-4 py-8 text-center text-muted-foreground">
            <Icon aria-hidden className="size-7 stroke-[1.5]" />
            <p className="text-sm font-medium text-foreground">
              {filtered ? "No matching assignments" : "No assignments"}
            </p>
            {!filtered && (
              <p className="text-xs leading-relaxed">{column.empty}</p>
            )}
          </div>
        )}
        {tasks.length > limit &&
          (brief ? (
            <p className="px-3 py-3 text-xs leading-relaxed text-muted-foreground">
              {shown.length} most recent of {tasks.length}.{" "}
              <Link href="/archive" className="text-link hover:underline">
                Open the rest in the work library
              </Link>
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 p-3">
              <span className="text-xs text-muted-foreground tabular-nums">
                {shown.length} of {tasks.length} shown
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setExtra((count) => count + pageSize)}
              >
                Show more
              </Button>
            </div>
          ))}
      </ScrollRegion>
    </section>
  );
}

interface TaskProps {
  task: Task;
  index: RecordIndex;
  suffix: string;
  selected: boolean;
  runName?: string;
  expanded: boolean;
}

function TaskCard({
  task,
  index,
  suffix,
  selected,
  runName,
  expanded,
}: TaskProps) {
  const outcome = taskOutcome(index, task);
  const assignee = employeeName(index, task.employeeId);
  const projectName = task.projectId
    ? plainTitle(
        index.projects.get(task.projectId)?.name ?? "Unavailable project",
      )
    : undefined;
  const workflowName =
    runName || (task.runId ? "Unavailable workflow" : undefined);
  const context =
    [...new Set([projectName, workflowName].filter(Boolean))].join(", ") ||
    "One-off assignment";
  return (
    <article
      data-slot="task-card"
      data-selected={selected || undefined}
      className={cn(
        "@container/task relative min-w-0 space-y-2 rounded-lg border p-3 transition-colors hover:border-input/70 focus-within:bg-selected",
        selected ? "border-ring bg-selected" : "bg-card",
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge tone={outcome.tone} title={outcome.detail}>
          {outcome.label}
        </StatusBadge>
        {task.simulated && <SimulatedBadge />}
        <span className="ml-auto font-mono text-xs text-muted-foreground">
          {shortId(task.id)}
        </span>
      </div>
      <h3 className="font-semibold tracking-tight">
        <Link
          href={recordHref("task", task.id) + suffix}
          scroll={false}
          className={cn(taskLinkClass, expanded && "line-clamp-none")}
          aria-current={selected ? "true" : undefined}
        >
          {plainTitle(task.title)}
        </Link>
      </h3>
      <div className="space-y-1 text-xs text-muted-foreground">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          {index.employees.has(task.employeeId) && (
            <span aria-hidden="true" className="shrink-0">
              <Avatar
                employee={index.employees.get(task.employeeId)}
                size={24}
              />
            </span>
          )}
          <p
            className={cn(
              "min-w-0 flex-1 @max-[12rem]/task:basis-[calc(100%-2rem)]",
              expanded ? "wrap-anywhere" : "truncate",
            )}
            title={assignee}
          >
            <span className="sr-only">Assignee: </span>
            {assignee}
          </p>
          <span className="shrink-0 capitalize">{task.stage}</span>
        </div>
        <p className={expanded ? "wrap-anywhere" : "truncate"} title={context}>
          <span className="sr-only">Context: </span>
          {context}
        </p>
      </div>
      {task.error && (
        <p
          className="line-clamp-2 text-xs leading-relaxed wrap-anywhere text-destructive"
          title={task.error}
        >
          {task.error}
        </p>
      )}
      <TaskRequirementSummary task={task} tasksById={index.tasks} />
      {(task.status === "queued" || task.status === "held") && (
        <p
          className={cn(
            "text-xs text-muted-foreground",
            task.priority <= 2 && "font-medium text-foreground",
          )}
        >
          Priority: {taskPriorityLabel(task.priority)}
        </p>
      )}
    </article>
  );
}

function ClosedRow({ task, index, suffix, selected, expanded }: TaskProps) {
  const outcome = taskOutcome(index, task);
  const assignee = employeeName(index, task.employeeId);
  const closed = closedAt(index, task);
  return (
    <article
      data-slot="task-card"
      data-selected={selected || undefined}
      className={cn(
        "relative min-w-0 space-y-1.5 px-3 py-2.5 transition-colors focus-within:bg-selected",
        expanded && "rounded-lg border hover:border-input/70",
        selected ? "bg-selected" : "bg-card hover:bg-muted/50",
      )}
    >
      <h3>
        <Link
          href={recordHref("task", task.id) + suffix}
          scroll={false}
          className={cn(taskLinkClass, expanded && "line-clamp-none")}
          aria-current={selected ? "true" : undefined}
        >
          {plainTitle(task.title)}
        </Link>
      </h3>
      <div className="flex items-center justify-between gap-2">
        <p
          className="min-w-0 truncate text-xs text-muted-foreground"
          title={assignee}
        >
          <span className="sr-only">Assignee: </span>
          {assignee}
        </p>
        <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <time dateTime={closed}>{when(closed)}</time>
        {task.simulated && <SimulatedBadge />}
      </div>
    </article>
  );
}
