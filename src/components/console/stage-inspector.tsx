"use client";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { WorkflowRun } from "@/lib/contracts";
import { cn } from "@/lib/cn";
import {
  plainTitle,
  runStages,
  type RecordIndex,
  type Stage,
} from "@/lib/run-archive";
import { RunStages } from "../archive/run-stages";
import Avatar from "../avatar";
import { FilterSelect } from "../common/form";
import { stageIcons } from "../workflows/workflow-preview";

// Balance incomplete rows while allowing at least 44px per touch target.
// Breakpoints measure the available space inside a resized panel.
const stageColumns: Record<number, string> = {
  5: "grid-cols-3 @min-[15.5rem]/stages:grid-cols-5",
  6: "grid-cols-3 @min-[19rem]/stages:grid-cols-6",
  7: "grid-cols-4 @min-[22rem]/stages:grid-cols-7",
  8: "grid-cols-4 @min-[25rem]/stages:grid-cols-8",
  9: "grid-cols-3 @min-[28rem]/stages:grid-cols-9",
  10: "grid-cols-4 @min-[15.5rem]/stages:grid-cols-5 @min-[31.25rem]/stages:grid-cols-10",
};

const appearances = {
  completed: { label: "Completed", color: "bg-success-muted text-success" },
  pending: { label: "Not reached", color: "bg-muted text-muted-foreground" },
  running: { label: "Running", color: "bg-info-muted text-info" },
  not_running: { label: "Not running", color: "bg-warning-muted text-warning" },
  failed: { label: "Failed", color: "bg-destructive-muted text-destructive" },
  blocked: { label: "Blocked", color: "bg-destructive-muted text-destructive" },
  awaiting_approval: {
    label: "Awaiting approval",
    color: "bg-warning-muted text-warning",
  },
};

function appearance(status: string) {
  return appearances[status as keyof typeof appearances] ?? appearances.pending;
}

/** Inspect a stage without running anything or hiding the run's failure notice. */
export function StageInspector({
  index,
  run,
  taskId,
}: {
  index: RecordIndex;
  run: WorkflowRun;
  taskId?: string;
}) {
  const [id, setId] = useState("");
  const stages = useMemo(() => runStages(index, run), [index, run]);
  const selected = stages.find((stage) => stage.node.id === id);
  if (!stages.length)
    return <p className="text-muted-foreground">No stages recorded.</p>;
  return (
    <section aria-label="Inspect stages" className="min-w-0 space-y-4">
      <div className="@container/stages">
        {stages.length <= 10 && (
          <TooltipProvider>
            <div
              role="group"
              aria-label="Stage shortcuts"
              className={cn(
                "grid gap-y-3",
                stageColumns[stages.length] ?? "grid-flow-col auto-cols-fr",
              )}
            >
              {stages.map((stage, position) => {
                const { node, status } = stage;
                const Icon = stageIcons[node.type];
                const { color, label } = appearance(status);
                const name = `${plainTitle(node.label)}, ${label}`;
                const people = stagePeople(stage);
                const before = stages[position - 1]?.status === "completed";
                return (
                  <div
                    key={node.id}
                    className="relative flex flex-col items-center"
                  >
                    {position > 0 && <Connector done={before} side="left" />}
                    {position < stages.length - 1 && (
                      <Connector
                        done={status === "completed"}
                        moving={status === "running"}
                        side="right"
                      />
                    )}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={name}
                          aria-pressed={node.id === selected?.node.id}
                          className={cn(
                            "relative size-10 rounded-full ring-1 ring-current/35 ring-inset hover:brightness-95 aria-pressed:ring-2 aria-pressed:ring-ring dark:hover:brightness-125",
                            color,
                          )}
                          onClick={() => setId(node.id === id ? "" : node.id)}
                        >
                          <Icon aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent className="wrap-anywhere">
                        {name}
                      </TooltipContent>
                    </Tooltip>
                    <span
                      aria-hidden="true"
                      className="mt-1.5 line-clamp-2 hidden px-1 text-center text-xs leading-4 font-medium @min-[30rem]/stages:block"
                    >
                      {shortStage(plainTitle(node.label))}
                    </span>
                    {people.length > 0 && (
                      <span
                        aria-hidden="true"
                        className="mt-1.5 hidden -space-x-1.5 @min-[30rem]/stages:flex"
                      >
                        {people.slice(0, 3).map((person) => (
                          <Avatar
                            key={person}
                            employee={index.employees.get(person)}
                            size={20}
                            className="bg-card ring-2 ring-card"
                          />
                        ))}
                        {people.length > 3 && (
                          <span className="pl-2.5 text-xs leading-5 text-muted-foreground tabular-nums">
                            +{people.length - 3}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </TooltipProvider>
        )}
      </div>
      <FilterSelect
        className="w-full min-w-0"
        label="Filter stage details"
        value={selected?.node.id ?? ""}
        onChange={(event) => setId(event.target.value)}
      >
        <option value="">All stages</option>
        {stages.map(({ node, status }) => (
          <option key={node.id} value={node.id}>
            {plainTitle(node.label)}, {appearance(status).label}
          </option>
        ))}
      </FilterSelect>
      <RunStages
        index={index}
        run={run}
        taskId={taskId}
        stages={selected ? [selected] : stages}
      />
    </section>
  );
}

/** "Production, 5 employees" under a small circle needs only the first part. */
const shortStage = (label: string) => label.split(",")[0];

const stagePeople = (stage: Stage) => [
  ...new Set([
    ...stage.threads.map(({ task }) => task.employeeId),
    ...stage.rounds.flatMap((round) =>
      round.reviews.map(({ task }) => task.employeeId),
    ),
  ]),
];

/** Half of the line between two stages, so a wrapped row stays joined up. */
function Connector({
  side,
  done,
  moving = false,
}: {
  side: "left" | "right";
  done: boolean;
  moving?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute top-5 h-0.5 w-[calc(50%-1.375rem)] -translate-y-1/2",
        side === "left" ? "left-0" : "right-0",
        done ? "bg-success/70" : "bg-input/40",
        moving &&
          "bg-info/30 bg-[linear-gradient(90deg,var(--info)_50%,transparent_50%)] bg-size-[10px_2px] motion-safe:animate-flow",
      )}
    />
  );
}
