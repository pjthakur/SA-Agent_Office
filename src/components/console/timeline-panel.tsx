"use client";
import { useMemo } from "react";
import { duration, plural } from "@/lib/format";
import {
  employeeName,
  plainTitle,
  taskOutcome,
  type RecordIndex,
} from "@/lib/run-archive";
import { runTimeline, type TimelineBar } from "@/lib/run-timeline";
import { tokens, usageTotal } from "@/lib/usage";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import Avatar from "../avatar";
import type { RunPanelProps } from "./console-panels";

const stages = [
  { stage: "production", label: "Production", fill: "bg-chart-1" },
  { stage: "review", label: "Review", fill: "bg-chart-3" },
  { stage: "audit", label: "Audit", fill: "bg-chart-4" },
  { stage: "correction", label: "Correction", fill: "bg-chart-5" },
];
const percent = (value: number) => `${(value * 100).toFixed(2)}%`;

/** Who worked when. Every bar is one recorded attempt. */
export function TimelinePanel({ index, run, taskId, onTask }: RunPanelProps) {
  const line = useMemo(() => runTimeline(index, run), [index, run]);
  if (!line.rows.length)
    return (
      <p className="px-4 py-3 text-sm leading-relaxed text-muted-foreground">
        The timeline fills in as soon as the first person starts.
      </p>
    );
  const used = stages.filter(({ stage }) =>
    line.rows.some((row) => row.bars.some((bar) => bar.task.stage === stage)),
  );
  const last = line.ticks.at(-1);
  return (
    <div className="@container/timeline px-4 pb-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-xs text-muted-foreground">
        {used.map(({ stage, label, fill }) => (
          <span key={stage} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn("size-2.5 rounded-[3px]", fill)}
            />
            {label}
          </span>
        ))}
        <span className="ml-auto">
          {duration(line.elapsed)} of work
          {line.breaks.length > 0 &&
            `, with ${plural(line.breaks.length, "pause")}`}
        </span>
      </div>
      <TooltipProvider>
        <div className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 @min-[28rem]/timeline:grid-cols-[minmax(0,9rem)_minmax(0,1fr)]">
          <span />
          <div
            aria-hidden="true"
            className="relative h-5 text-[0.6875rem] leading-4 text-muted-foreground tabular-nums"
          >
            {line.ticks.map((tick) => (
              <span
                key={tick.ms}
                className={cn(
                  "absolute whitespace-nowrap",
                  tick.ms > 0 && "-translate-x-1/2",
                  tick === last && tick.at > 0.92 && "-translate-x-full",
                )}
                style={{ left: percent(tick.at) }}
              >
                {tick.ms ? duration(tick.ms) : "Start"}
              </span>
            ))}
          </div>
          <ul className="col-span-2 grid grid-cols-subgrid">
            {line.rows.map((row) => {
              const employee = index.employees.get(row.employeeId);
              const name = employeeName(index, row.employeeId);
              return (
                <li
                  key={row.employeeId}
                  className="col-span-2 grid h-7 grid-cols-subgrid items-center touch:h-11"
                >
                  <span
                    className="flex min-w-0 items-center gap-2 text-xs"
                    title={`${name}, ${duration(row.ms)}`}
                  >
                    <span aria-hidden="true" className="contents">
                      <Avatar employee={employee} size={22} />
                    </span>
                    <span className="truncate @max-[28rem]/timeline:sr-only">
                      {name}
                    </span>
                  </span>
                  <div className="relative h-full border-b border-border/60">
                    {line.ticks.map((tick) => (
                      <span
                        key={tick.ms}
                        aria-hidden="true"
                        className="absolute inset-y-0 w-px bg-border/60"
                        style={{ left: percent(tick.at) }}
                      />
                    ))}
                    {line.breaks.map((pause) => (
                      <span
                        key={pause.at}
                        aria-hidden="true"
                        className="absolute inset-y-0 w-3 -translate-x-1/2 bg-muted"
                        style={{ left: percent(pause.at) }}
                      />
                    ))}
                    {row.bars.map((bar) => (
                      <Bar
                        key={`${bar.task.id}-${bar.attempt.number}`}
                        index={index}
                        bar={bar}
                        name={name}
                        selected={bar.task.id === taskId}
                        onTask={onTask}
                      />
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </TooltipProvider>
      {line.breaks.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {line.breaks.length === 1
            ? `A pause of ${duration(line.breaks[0].ms)} is drawn short.`
            : `${line.breaks.length} pauses are drawn short, the longest ${duration(Math.max(...line.breaks.map((pause) => pause.ms)))}.`}
        </p>
      )}
    </div>
  );
}

function Bar({
  index,
  bar,
  name,
  selected,
  onTask,
}: {
  index: RecordIndex;
  bar: TimelineBar;
  name: string;
  selected: boolean;
  onTask: (id: string) => void;
}) {
  const { task, attempt } = bar;
  const usage = task.usage?.find((item) => item.attempt === attempt.number);
  const failed = attempt.tone === "bad";
  const title = plainTitle(task.title);
  const facts = [
    bar.live ? "Working now" : attempt.label,
    duration(bar.ms),
    task.attempts > 1 && `attempt ${attempt.number} of ${task.attempts}`,
    usage && `${tokens(usageTotal(usage))} tokens`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-pressed={selected}
          aria-label={`${title}, ${name}: ${facts}`}
          onClick={() => onTask(task.id)}
          className="group absolute inset-y-0 flex min-w-2 items-center focus-visible:outline-none"
          style={{
            left: `min(${percent(bar.start)}, calc(100% - 0.5rem))`,
            width: percent(bar.end - bar.start),
          }}
        >
          <span
            className={cn(
              "block h-3.5 w-full rounded-[4px] transition-[height] group-hover:h-5 group-focus-visible:h-5 group-focus-visible:ring-2 group-focus-visible:ring-ring",
              stages.find(({ stage }) => stage === task.stage)?.fill ??
                "bg-chart-2",
              failed &&
                "border-r-4 border-destructive bg-[repeating-linear-gradient(135deg,transparent_0_4px,var(--card)_4px_6px)]",
              selected && "h-5 ring-2 ring-foreground",
              bar.live && "motion-safe:animate-pulse",
            )}
          />
        </button>
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5">
        <span className="font-medium">{title}</span>
        <span>
          {name}. {facts}.
        </span>
        {failed && taskOutcome(index, task).detail && (
          <span>{taskOutcome(index, task).detail}</span>
        )}
      </TooltipContent>
    </Tooltip>
  );
}
