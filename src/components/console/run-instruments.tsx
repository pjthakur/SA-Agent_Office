"use client";
import { useMemo, type ReactNode } from "react";
import type { WorkflowRun } from "@/lib/contracts";
import { duration, plural } from "@/lib/format";
import {
  plainTitle,
  runStages,
  taskIsLive,
  type RecordIndex,
} from "@/lib/run-archive";
import { runTimeline } from "@/lib/run-timeline";
import { summarizeUsage, tokens } from "@/lib/usage";
import { cn } from "@/lib/cn";
import Avatar from "../avatar";
import { DialGauge, hatched, SplitBar, StageRing } from "../work/gauges";
import { usageNote, usageParts } from "../work/usage-view";

function Reading({
  graphic,
  value,
  detail,
  title,
  below = false,
}: {
  graphic: ReactNode;
  value: ReactNode;
  detail: ReactNode;
  title?: string;
  /** Wide graphics sit under the words, square ones beside them. */
  below?: boolean;
}) {
  return (
    <li
      title={title}
      className="flex min-w-0 items-center gap-3 px-4 py-2 @max-[80rem]/readings:px-3 @max-[22rem]/readings:gap-2 @max-[22rem]/readings:px-1"
    >
      {!below && graphic}
      <div className="min-w-0 flex-1">
        <p className="truncate @max-[22rem]/readings:whitespace-normal text-[0.9375rem] leading-5 font-semibold tracking-[-0.015em]">
          {value}
        </p>
        <p className="truncate @max-[22rem]/readings:whitespace-normal text-xs leading-5 text-muted-foreground">
          {detail}
        </p>
        {below && graphic}
      </div>
    </li>
  );
}

const faces = 5;

/** The state of one piece of work at a glance. Every reading is recorded. */
export function RunInstruments({
  index,
  run,
  className,
}: {
  index: RecordIndex;
  run: WorkflowRun;
  className?: string;
}) {
  const readings = useMemo(() => {
    const tasks = index.tasksByRun.get(run.id) ?? [];
    return {
      tasks,
      stages: runStages(index, run),
      line: runTimeline(index, run),
      usage: summarizeUsage(tasks),
      people: [...new Set(tasks.map((task) => task.employeeId))],
      working: tasks.filter((task) => taskIsLive(index, task)).length,
      reviews: tasks.flatMap((task) => index.reviewsByTask.get(task.id) ?? []),
    };
  }, [index, run]);
  const { stages, line, usage, people, working, reviews, tasks } = readings;
  const done = stages.filter((stage) => stage.status === "completed").length;
  const next = stages.find((stage) => stage.status !== "completed");
  const passed = reviews.filter((review) => review.verdict === "pass").length;
  const sentBack = reviews.length - passed;
  const lane = 30 / Math.max(1, line.rows.length);
  return (
    <ul
      aria-label="Readings for this work"
      data-slot="run-instruments"
      className={cn(
        "@container/readings grid min-w-0 grid-cols-2 gap-px overflow-hidden sm:grid-cols-3 xl:grid-cols-6 xl:divide-x xl:divide-border",
        className,
      )}
    >
      <Reading
        graphic={<StageRing statuses={stages.map((stage) => stage.status)} />}
        value={`${done} of ${stages.length} stages`}
        detail={next ? `Next: ${plainTitle(next.node.label)}` : "All complete"}
      />
      <Reading
        graphic={
          <span className="flex shrink-0 *:not-first:-ml-2" aria-hidden="true">
            {people.slice(0, faces).map((id) => (
              <Avatar
                key={id}
                employee={index.employees.get(id)}
                size={30}
                className="bg-card ring-2 ring-background @max-[90rem]/readings:nth-[n+4]:hidden @max-[22rem]/readings:nth-[n+2]:hidden"
              />
            ))}
          </span>
        }
        value={plural(people.length, "person", "people")}
        detail={
          working ? `${working} working now` : plural(tasks.length, "task")
        }
      />
      <Reading
        graphic={
          <svg
            viewBox="0 0 48 34"
            aria-hidden="true"
            className="h-10 w-12 shrink-0"
          >
            {line.rows.length ? (
              line.rows.flatMap((row, position) =>
                row.bars.map((bar) => (
                  <rect
                    key={`${bar.task.id}-${bar.attempt.number}`}
                    x={Math.min(46.5, bar.start * 48)}
                    y={2 + position * lane}
                    width={Math.max(1.5, (bar.end - bar.start) * 48)}
                    height={Math.max(1, lane - 1)}
                    rx="0.75"
                    className="fill-chart-1"
                  />
                )),
              )
            ) : (
              <path
                d="M0 17H48"
                className="stroke-input/50"
                strokeDasharray="1 4"
              />
            )}
          </svg>
        }
        value={line.rows.length ? duration(line.elapsed) : "Not started"}
        detail={
          line.rows.length ? `${duration(line.effort)} effort` : "Working time"
        }
        title="Time with somebody at work, and everyone's time added together"
      />
      <Reading
        below
        title={usageNote(usage)}
        value={
          usage.measured
            ? `${tokens(usage.total)} tokens`
            : usage.estimate
              ? `About ${tokens(usage.estimate)} sent`
              : "No tokens used"
        }
        detail={
          usage.measured
            ? `${tokens(usage.output)} written back`
            : usage.estimate
              ? "Estimate, not recorded"
              : usage.simulated
                ? "Simulation"
                : "Nothing sent yet"
        }
        graphic={
          usage.measured ? (
            <SplitBar parts={usageParts(usage)} className="mt-0.5 h-1.5" />
          ) : (
            <span
              aria-hidden="true"
              className={cn("mt-0.5 block h-1.5 rounded-full", hatched)}
            />
          )
        }
      />
      <Reading
        graphic={<DialGauge share={usage.peak?.share} />}
        value={usage.peak ? `${tokens(usage.peak.tokens)} context` : "Context"}
        detail={
          usage.peak
            ? `Fullest, of ${tokens(usage.peak.window)}`
            : "Not recorded"
        }
      />
      <Reading
        below
        value={
          reviews.length
            ? `${passed} of ${reviews.length} passed`
            : "No checks yet"
        }
        detail={
          sentBack
            ? `${plural(sentBack, "file check")} sent back`
            : "File checks"
        }
        graphic={
          <SplitBar
            className={cn("mt-0.5 h-1.5", !reviews.length && "bg-input/35")}
            parts={[
              { label: "Passed", value: passed, className: "bg-success" },
              {
                label: "Sent back",
                value: sentBack,
                className: "bg-destructive",
              },
            ]}
          />
        }
      />
    </ul>
  );
}
