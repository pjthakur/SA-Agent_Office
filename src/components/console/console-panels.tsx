"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { LockKeyhole, PackageCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Task, WorkflowRun } from "@/lib/contracts";
import { recordedArtifactVersions } from "@/lib/artifact-versions";
import { plural } from "@/lib/format";
import {
  employeeName,
  plainTitle,
  runRelease,
  shortId,
  taskOutcome,
  type RecordIndex,
} from "@/lib/run-archive";
import { compareQueueOrder } from "@/lib/task-priority";
import { recordHref } from "@/lib/workspace-search";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/cn";
import { RunFailureNotice, VersionLink } from "../archive/run-stages";
import { ReleaseStatus } from "../archive/run-record";
import Avatar from "../avatar";
import { StageInspector } from "./stage-inspector";
import { FilterSelect } from "../common/form";
import { SimulatedBadge, StatusBadge } from "../common/status";
import {
  buildOfficeFloors,
  defaultOfficeFloor,
  officeFloorHref,
} from "../office/office-floors";
import { OfficeLoading } from "../office/office-loading";
import { officeTaskSignals } from "../office/office-task-signals";
import ApprovalQueue from "../quality/approval-queue";
import { ReviewRecord } from "../quality/review-record";
import { RunFiles } from "../work/run-files";

const OfficeCanvas = dynamic(() => import("../office/office-canvas"), {
  ssr: false,
  loading: OfficeLoading,
});

export interface RunPanelProps {
  index: RecordIndex;
  run: WorkflowRun;
  taskId?: string;
  /** Point every panel at one task of the run. */
  onTask: (id: string) => void;
  /** Follow another piece of work. */
  onRun: (id: string) => void;
}

const linkClass =
  "inline-flex min-h-8 items-center text-xs font-medium text-link hover:underline touch:min-h-11";
const closed = new Set(["completed", "cancelled"]);

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="px-4 py-3 text-sm leading-relaxed text-muted-foreground">
      {children}
    </p>
  );
}

/** The Task Board's open work for this run, then what already finished. */
export function AssignmentsPanel({
  index,
  run,
  taskId,
  onTask,
}: RunPanelProps) {
  const tasks = index.tasksByRun.get(run.id) ?? [];
  const open = tasks
    .filter((task) => !closed.has(task.status))
    .sort(compareQueueOrder);
  const done = tasks.filter((task) => closed.has(task.status)).reverse();
  const selected = taskId ? index.tasks.get(taskId) : undefined;
  const selectedClosedId =
    selected?.runId === run.id && closed.has(selected.status)
      ? selected.id
      : undefined;
  const revealClosed = done.length > 0 && (!open.length || !!selectedClosedId);
  const [showClosed, setShowClosed] = useState(revealClosed);
  // Reveal a selection that just finished. Clearing it should leave the
  // disclosure open so the user can keep browsing the same list.
  useEffect(() => {
    if (revealClosed) setShowClosed(true);
  }, [revealClosed, selectedClosedId]);
  const elsewhere = index.data.tasks.filter(
    (task) => task.runId !== run.id && !closed.has(task.status),
  ).length;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-2">
        <h3 className="text-xs font-medium text-muted-foreground">
          {plural(open.length, "open assignment")}
        </h3>
        <Link className={linkClass} href="/tasks">
          Task board
        </Link>
      </div>
      {open.length ? (
        <ul className="divide-y border-b" aria-label="Open assignments">
          {open.map((task) => (
            <TaskRow
              key={task.id}
              index={index}
              task={task}
              selected={task.id === taskId}
              onTask={onTask}
            />
          ))}
        </ul>
      ) : (
        <Notice>No open assignments in this run.</Notice>
      )}
      {elsewhere > 0 && (
        <Notice>
          {plural(elsewhere, "other assignment is", "other assignments are")}{" "}
          open outside this run.{" "}
          <Link className={linkClass} href="/tasks">
            Open the task board
          </Link>
        </Notice>
      )}
      {done.length > 0 && (
        <details
          open={showClosed}
          onToggle={(event) => setShowClosed(event.currentTarget.open)}
          className="border-t"
        >
          <summary className="px-4 py-3 text-sm font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground">
            {plural(done.length, "closed assignment")}
          </summary>
          <ul className="divide-y border-t">
            {done.map((task) => (
              <TaskRow
                key={task.id}
                index={index}
                task={task}
                selected={task.id === taskId}
                onTask={onTask}
              />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function TaskRow({
  index,
  task,
  selected,
  onTask,
}: {
  index: RecordIndex;
  task: Task;
  selected: boolean;
  onTask: (id: string) => void;
}) {
  const outcome = taskOutcome(index, task);
  const employee = index.employees.get(task.employeeId);
  return (
    <li
      data-slot="console-task"
      className={cn(
        "relative px-4 py-3 hover:bg-muted/50",
        selected &&
          "bg-selected ring-1 ring-inset ring-ring/35 hover:bg-selected",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {employee && (
          <span aria-hidden="true" className="mt-0.5">
            <Avatar employee={employee} size={32} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              aria-pressed={selected}
              className="line-clamp-2 min-w-0 text-left text-sm leading-5 font-medium wrap-anywhere after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
              title={plainTitle(task.title)}
              onClick={() => onTask(task.id)}
            >
              {plainTitle(task.title)}
            </button>
            <StatusBadge
              tone={outcome.tone}
              title={outcome.detail}
              className="shrink-0"
            >
              {outcome.label}
            </StatusBadge>
          </div>
          <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 text-xs leading-5 text-muted-foreground">
            <span className="min-w-0 wrap-anywhere">
              {employeeName(index, task.employeeId)}, {task.stage}
            </span>
            {task.simulated && <SimulatedBadge />}
            {selected && (
              <span className="font-medium text-link">Selected</span>
            )}
            <Link
              className="relative ml-auto inline-flex min-h-6 items-center font-medium text-link hover:underline touch:min-h-11"
              href={recordHref("task", task.id)}
            >
              Open assignment
              <span className="sr-only"> {shortId(task.id)}</span>
            </Link>
          </div>
        </div>
      </div>
    </li>
  );
}

/** The startup view shows the whole company. A selected run scopes the map. */
export function OfficePanel({
  index,
  run,
}: {
  index: RecordIndex;
  run?: WorkflowRun;
}) {
  const router = useRouter();
  const { data } = index;
  const tasks = run ? index.tasksByRun.get(run.id) : data.tasks;
  const [floorId, setFloorId] = useState("");
  const floors = useMemo(
    () => buildOfficeFloors(data.employees, data.departments),
    [data.employees, data.departments],
  );
  const runTasks = useMemo(() => tasks ?? [], [tasks]);
  const signals = useMemo(
    () => officeTaskSignals(runTasks, data.approvals, data.artifacts),
    [runTasks, data.approvals, data.artifacts],
  );
  // Follow confirmed work first, then the floor with most of this run's team.
  const following = useMemo(() => {
    const weight = new Map<string, number>();
    for (const task of runTasks) {
      const live = taskOutcome(index, task).label === "Working";
      weight.set(
        task.employeeId,
        (weight.get(task.employeeId) ?? 0) + (live ? 1000 : 1),
      );
    }
    const score = (floor: (typeof floors)[number]) =>
      floor.employees.reduce((sum, e) => sum + (weight.get(e.id) ?? 0), 0);
    return (
      floors.slice().sort((a, b) => score(b) - score(a))[0] ??
      defaultOfficeFloor(floors)
    );
  }, [floors, runTasks, index]);
  const floor = floors.find((item) => item.id === floorId) ?? following;
  if (!floor) return <Notice>No occupied floors yet.</Notice>;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative min-h-0 flex-1">
        <OfficeCanvas
          compact
          floor={floor}
          employees={floor.employees}
          tasks={runTasks}
          deskSignals={signals}
          workerOnline={data.workerOnline}
          runtimeEnabled={data.settings.runtimeEnabled}
          billingConfirmed={data.settings.billingConfirmed}
          now={index.now}
          onSelect={(id) => router.push(recordHref("person", id))}
          onInspectDesk={(id) =>
            router.push(officeFloorHref("/office", floor.id, id))
          }
        />
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t bg-muted/20 px-3 py-2.5">
        <FilterSelect
          label="Office floor"
          className="min-w-0 flex-1"
          value={floors.some((item) => item.id === floorId) ? floorId : ""}
          onChange={(event) => setFloorId(event.target.value)}
        >
          <option value="">
            {run ? "Follow this run" : "Follow activity"}: {floor.name}
          </option>
          {floors.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </FilterSelect>
        <Link
          className={cn(linkClass, "ml-auto")}
          href={officeFloorHref("/office", floor.id)}
        >
          Open office
        </Link>
      </div>
    </div>
  );
}

export function ProgressPanel({ index, run, taskId }: RunPanelProps) {
  return (
    <div className="space-y-5 p-4">
      <RunFailureNotice
        index={index}
        run={run}
        className="bg-destructive-muted/35"
      />
      <StageInspector key={run.id} index={index} run={run} taskId={taskId} />
    </div>
  );
}

const reviewPage = 15;

export function QualityPanel({ index, run }: RunPanelProps) {
  const [limit, setLimit] = useState(reviewPage);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const { data } = index;
  const tasks = index.tasksByRun.get(run.id);
  const reviews = useMemo(
    () =>
      (tasks ?? [])
        .flatMap((task) => index.reviewsByTask.get(task.id) ?? [])
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [tasks, index],
  );
  const versionsByFile = useMemo(
    () =>
      new Map(
        (index.artifactsByRun.get(run.id) ?? []).map((file) => [
          file.id,
          recordedArtifactVersions(file, data.events, data.reviews),
        ]),
      ),
    [index, run.id, data.events, data.reviews],
  );
  const issues = reviews.filter((review) => review.verdict !== "pass");
  const filtered = issuesOnly && issues.length > 0;
  const displayed = filtered ? issues : reviews;
  const passed = reviews.length - issues.length;
  return (
    <div className="divide-y">
      <section aria-label="Founder approval for this run">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-2.5">
          <h3 className="text-sm font-semibold">Founder decisions</h3>
          <Link className={linkClass} href="/reviews">
            Quality center
          </Link>
        </div>
        <ApprovalQueue
          data={data}
          runId={run.id}
          versionsByFile={versionsByFile}
        />
      </section>
      <section aria-label="Findings for this run">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 bg-muted/30 px-4 py-3">
          <h3 className="text-sm font-semibold">Review evidence</h3>
          <p className="text-xs text-muted-foreground">
            {plural(reviews.length, "file check")}, newest first
          </p>
          {reviews.length > 0 && (
            <div className="mt-1.5 flex w-full min-w-0 flex-col gap-2">
              <Progress
                value={(passed / reviews.length) * 100}
                aria-label="File checks passed"
                aria-valuetext={`${passed} of ${reviews.length} checks passed`}
                className="h-1.5 bg-destructive/65 [&_[data-slot=progress-indicator]]:bg-success"
              />
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs tabular-nums">
                <span>{passed} passed</span>
                {issues.length > 0 && (
                  <span className="text-destructive">
                    {issues.length} rejected or blocked
                  </span>
                )}
                {issues.length > 0 && passed > 0 && (
                  <Button
                    variant={filtered ? "secondary" : "outline"}
                    size="sm"
                    aria-pressed={filtered}
                    onClick={() => {
                      setIssuesOnly(!filtered);
                      setLimit(reviewPage);
                    }}
                  >
                    {filtered ? "Show all checks" : "Show issues only"}
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
        {reviews.length ? (
          <ul className="divide-y">
            {displayed.slice(0, limit).map((review) => {
              const file = index.artifacts.get(review.artifactId);
              return (
                <ReviewRecord
                  key={review.id}
                  review={review}
                  reviewer={employeeName(index, review.reviewerId)}
                  file={
                    <VersionLink
                      file={{ id: review.artifactId }}
                      version={{
                        version: review.artifactVersion,
                        hash: review.artifactHash,
                      }}
                    >
                      {file ? plainTitle(file.title) : review.artifactId},
                      version {review.artifactVersion}
                    </VersionLink>
                  }
                />
              );
            })}
          </ul>
        ) : (
          <Notice>No reviews recorded for this run yet.</Notice>
        )}
        {displayed.length > limit && (
          <div className="border-t p-3 text-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLimit((count) => count + reviewPage)}
            >
              Show more
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

export function DeliverablesPanel({ index, run, taskId }: RunPanelProps) {
  const release = runRelease(index, run);
  const ReleaseIcon = release.available ? PackageCheck : LockKeyhole;
  return (
    <div className="divide-y">
      <div data-slot="run-release" className="space-y-2 bg-muted/30 px-4 py-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <ReleaseIcon
            aria-hidden="true"
            className={cn(
              "size-4",
              release.available ? "text-success" : "text-muted-foreground",
            )}
          />
          Release status
        </h3>
        <ReleaseStatus release={release} />
      </div>
      <RunFiles index={index} run={run} taskId={taskId} />
    </div>
  );
}
