"use client";
import Link from "next/link";
import type { Task, WorkflowRun } from "@/lib/contracts";
import type { Perform } from "@/lib/client";
import { plural, when } from "@/lib/format";
import {
  employeeName,
  plainTitle,
  summarizeRun,
  taskOutcome,
  taskThread,
  workNumber,
  workTitle,
  type RecordIndex,
  type Release,
} from "@/lib/run-archive";
import { taskEnded } from "@/lib/finished-work";
import { recordHref } from "@/lib/workspace-search";
import { Facts } from "../common/layout";
import { SimulatedBadge, StatusBadge } from "../common/status";
import { RunInstruments } from "../console/run-instruments";
import { DownloadFolder, FinishWork } from "../work/finish-work";
import { RunFiles } from "../work/run-files";
import { WorkCover } from "../work/work-cover";
import { RunFailureNotice, RunStages, ThreadDetail } from "./run-stages";

const linkClass = "text-link hover:underline";

export function ReleaseStatus({ release }: { release: Release }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <StatusBadge tone={release.available ? "good" : "neutral"}>
        {release.label}
      </StatusBadge>
      <span>{release.reason}</span>
    </span>
  );
}

export function RunRecord({
  index,
  run,
  taskId,
  perform,
}: {
  index: RecordIndex;
  run: WorkflowRun;
  taskId?: string;
  perform: Perform;
}) {
  const summary = summarizeRun(index, run);
  const { outcome, release, project } = summary;
  const extras = [
    summary.corrections > 0 && plural(summary.corrections, "correction"),
    summary.retries > 0 && plural(summary.retries, "retry", "retries"),
  ].filter(Boolean);
  return (
    <article
      data-slot="run-record"
      className="grid gap-5 @min-[100rem]/record:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @min-[100rem]/record:gap-10"
    >
      <div className="space-y-5 @max-[100rem]/record:max-w-5xl">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <WorkCover
              id={run.id}
              number={index.runNumbers.get(run.id) ?? 0}
              finished={!!run.finishedAt}
              className="size-16"
            />
            <div className="min-w-0 flex-1 basis-60">
              <h2 className="text-xl leading-7 font-semibold tracking-[-0.02em] wrap-anywhere">
                {workTitle(index, run)}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-muted-foreground">
                <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
                {run.simulated && <SimulatedBadge />}
                <span>
                  No. {workNumber(index, run)}, {plainTitle(run.snapshot.name)}
                </span>
              </div>
            </div>
            <WorkActions>
              <DownloadFolder id={run.id} name={workTitle(index, run)} />
              <FinishWork index={index} run={run} perform={perform} />
            </WorkActions>
          </div>
          {run.finishedAt && (
            <p className="text-muted-foreground">
              You marked this as done on {when(run.finishedAt)}.
            </p>
          )}
          {outcome.detail && (
            <p className="text-muted-foreground">{outcome.detail}</p>
          )}
          <RunInstruments
            index={index}
            run={run}
            className="border-y py-1 xl:grid-cols-3 xl:divide-x-0 @min-[64rem]/record:grid-cols-6 @min-[64rem]/record:divide-x @min-[100rem]/record:grid-cols-3 @min-[100rem]/record:divide-x-0"
          />
          <Facts
            items={[
              {
                label: "Release",
                value: <ReleaseStatus release={release} />,
              },
              {
                label: "Project",
                value: project ? (
                  <Link
                    className={linkClass}
                    href={recordHref("project", project.id)}
                  >
                    {plainTitle(project.name)}
                  </Link>
                ) : (
                  "Standalone run"
                ),
              },
              {
                label: "Started",
                value: when(run.createdAt),
              },
              {
                label: "Latest activity",
                value: `${when(summary.latestAt)}, ${summary.latestMessage}`,
              },
              {
                label: "Work",
                value: `${plural(summary.taskCount, "task")}${extras.length ? `, including ${extras.join(" and ")}` : ""}. ${summary.stagesDone} of ${run.snapshot.nodes.length} stages complete.`,
              },
            ]}
          />
        </header>
        <RunFailureNotice index={index} run={run} />
        <section aria-labelledby="run-files-heading">
          <h3 id="run-files-heading" className="mb-2 font-semibold">
            Files in this folder
          </h3>
          <RunFiles
            index={index}
            run={run}
            taskId={taskId}
            className="rounded-xl border"
          />
        </section>
      </div>
      <section
        aria-labelledby="run-stages-heading"
        className="max-w-5xl min-w-0"
      >
        <h3 id="run-stages-heading" className="mb-2 font-semibold">
          Stages and tasks
        </h3>
        <RunStages index={index} run={run} taskId={taskId} />
      </section>
    </article>
  );
}

function WorkActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
      {children}
    </div>
  );
}

/** A one-off task gets the same record as a task inside a run. */
export function OneOffRecord({
  index,
  task,
  perform,
}: {
  index: RecordIndex;
  task: Task;
  perform: Perform;
}) {
  const outcome = taskOutcome(index, task);
  const project = index.projects.get(task.projectId ?? "");
  return (
    <article data-slot="run-record" className="max-w-5xl space-y-4">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <h2 className="text-lg font-semibold tracking-tight wrap-anywhere">
            {plainTitle(task.title)}
          </h2>
          <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
          {task.simulated && <SimulatedBadge />}
          <span className="flex-1" />
          {taskEnded(task) && (
            <WorkActions>
              <DownloadFolder id={task.id} name={plainTitle(task.title)} />
              <FinishWork index={index} task={task} perform={perform} />
            </WorkActions>
          )}
        </div>
        {task.finishedAt && (
          <p className="text-muted-foreground">
            You marked this as done on {when(task.finishedAt)}.
          </p>
        )}
        <Facts
          items={[
            { label: "Type", value: "One-off task, not part of a run" },
            {
              label: "Owner",
              value: (
                <Link
                  className={linkClass}
                  href={recordHref("person", task.employeeId)}
                >
                  {employeeName(index, task.employeeId)}
                </Link>
              ),
            },
            {
              label: "Project",
              value: project ? (
                <Link
                  className={linkClass}
                  href={recordHref("project", project.id)}
                >
                  {plainTitle(project.name)}
                </Link>
              ) : (
                "None"
              ),
            },
            { label: "Created", value: when(task.createdAt) },
          ]}
        />
      </header>
      <div className="-mx-3 sm:[&>div]:pl-3">
        <ThreadDetail index={index} thread={taskThread(index, task)} />
      </div>
    </article>
  );
}
