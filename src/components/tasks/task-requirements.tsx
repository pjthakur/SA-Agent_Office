"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, X } from "lucide-react";
import type { Snapshot, Task } from "@/lib/contracts";
import {
  MAX_TASK_DEPENDENCIES,
  taskDependencies,
} from "@/lib/task-dependencies";
import { recordHref } from "@/lib/workspace-search";
import { shortId, plainTitle } from "@/lib/run-archive";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CheckField, SearchInput } from "../common/form";
import { RecordStatus } from "../common/status";

const pageSize = 12;

export function TaskRequirementsForm({
  data,
  projectId,
}: {
  data: Snapshot;
  projectId: string;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const records = useMemo(() => {
    const people = new Map(
      data.employees.map((person) => [person.id, person.name]),
    );
    const projects = new Map(
      data.projects.map((project) => [project.id, project.name]),
    );
    return data.tasks
      .filter((item) => item.status !== "cancelled")
      .map((task) => {
        const context = [
          people.get(task.employeeId),
          projects.get(task.projectId ?? ""),
          shortId(task.id),
        ]
          .filter(Boolean)
          .join(", ");
        return {
          task,
          context,
          searchable: [task.title, task.id, context].join(" ").toLowerCase(),
        };
      })
      .sort(
        (a, b) =>
          Number(Boolean(projectId && b.task.projectId === projectId)) -
            Number(Boolean(projectId && a.task.projectId === projectId)) ||
          b.task.createdAt.localeCompare(a.task.createdAt),
      );
  }, [data.tasks, data.employees, data.projects, projectId]);
  const matches = records.filter((item) =>
    item.searchable.includes(query.trim().toLowerCase()),
  );
  function toggle(id: string) {
    setChosen((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length < MAX_TASK_DEPENDENCIES
          ? [...current, id]
          : current,
    );
  }
  return (
    <fieldset className="space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">
        Dependencies and approval
      </legend>
      <CheckField
        name="requiresApproval"
        label="Require my approval"
        help="The assignment stays open until you approve its saved output."
      />
      <details className="group border-t pt-3">
        <summary className="flex list-none items-center gap-2 rounded-md font-medium touch:min-h-11 [&::-webkit-details-marker]:hidden">
          <ChevronRight
            className="size-4 group-open:rotate-90"
            aria-hidden="true"
          />
          Choose prerequisites
          {chosen.length > 0 && <Badge>{chosen.length} selected</Badge>}
        </summary>
        <div className="mt-3 space-y-3">
          <p className="text-xs text-muted-foreground">
            The worker waits for every selected assignment to complete.
          </p>
          <SearchInput
            type="search"
            label="Find prerequisite assignments"
            placeholder="Search by assignment, person or project"
            className="sm:w-full"
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(pageSize);
            }}
          />
          <div
            className="max-h-64 divide-y overflow-y-auto rounded-lg border"
            role="group"
            aria-label="Prerequisite assignments"
          >
            {matches.slice(0, limit).map(({ task, context }) => (
              <label
                key={task.id}
                className="relative flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted touch:min-h-11"
              >
                <Checkbox
                  checked={chosen.includes(task.id)}
                  disabled={
                    !chosen.includes(task.id) &&
                    chosen.length >= MAX_TASK_DEPENDENCIES
                  }
                  onCheckedChange={() => toggle(task.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {plainTitle(task.title)}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {context}
                  </span>
                </span>
                <RecordStatus status={task.status} />
              </label>
            ))}
            {matches.length === 0 && (
              <p
                role="status"
                className="px-3 py-4 text-sm text-muted-foreground"
              >
                {query.trim()
                  ? "No assignments match this search."
                  : "No prerequisite assignments are available."}
              </p>
            )}
          </div>
          {matches.length > limit && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLimit((count) => count + pageSize)}
            >
              Show more assignments
            </Button>
          )}
          {chosen.length >= MAX_TASK_DEPENDENCIES && (
            <p role="status" className="text-xs text-muted-foreground">
              You have selected the maximum of {MAX_TASK_DEPENDENCIES}{" "}
              prerequisites.
            </p>
          )}
        </div>
      </details>
      {chosen.length > 0 && (
        <ul
          className="flex flex-wrap gap-1.5"
          aria-label="Selected prerequisites"
        >
          {chosen.map((id) => {
            const title =
              data.tasks.find((item) => item.id === id)?.title ?? id;
            return (
              <li key={id} className="max-w-full">
                <input type="hidden" name="dependsOn" value={id} />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`Remove prerequisite ${title}`}
                  onClick={() => toggle(id)}
                >
                  <span className="truncate">{title}</span>
                  <X aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}

export function TaskRequirementSummary({
  task,
  tasksById,
}: {
  task: Task;
  tasksById: ReadonlyMap<string, Task>;
}) {
  const pending =
    task.status === "held" || task.status === "queued"
      ? taskDependencies(task, tasksById).filter(
          (item) => item.task?.status !== "completed",
        )
      : [];
  const blocker = pending.find(
    ({ task: item }) =>
      !item ||
      ["failed", "cancelled", "blocked", "quota_limited"].includes(item.status),
  );
  const waitingLabel = blocker
    ? `Prerequisite ${blocker.task?.status.replaceAll("_", " ") ?? "unavailable"}`
    : `Waiting on ${pending.length} ${pending.length === 1 ? "prerequisite" : "prerequisites"}`;
  if (
    !pending.length &&
    (!task.requiresApproval ||
      task.status === "awaiting_approval" ||
      task.status === "completed" ||
      task.status === "cancelled")
  )
    return null;
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
      {pending.length > 0 && (
        <span className={blocker && "text-destructive"}>{waitingLabel}</span>
      )}
      {task.requiresApproval && <span>Founder approval required</span>}
    </span>
  );
}

export function TaskRequirementDetails({
  task,
  data,
  tasksById,
  suffix,
}: {
  task: Task;
  data: Snapshot;
  tasksById: ReadonlyMap<string, Task>;
  suffix: string;
}) {
  const prerequisites = taskDependencies(task, tasksById);
  const dependents = data.tasks.filter((item) =>
    item.dependsOn?.includes(task.id),
  );
  const approval = task.requiresApproval
    ? data.approvals.findLast((item) => item.taskId === task.id)
    : undefined;
  if (!prerequisites.length && !dependents.length && !task.requiresApproval)
    return null;
  return (
    <section
      className="space-y-3"
      aria-label="Assignment dependencies and approval"
    >
      {task.requiresApproval && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2.5">
          <h3 className="text-sm font-semibold">Founder approval</h3>
          {approval ? (
            <Link
              className="text-sm text-link underline-offset-4 hover:underline"
              href={`/approvals${approval.status === "pending" ? "" : "?view=history"}#approval-${encodeURIComponent(approval.id)}`}
            >
              {approval.status === "pending"
                ? "Review saved output"
                : "View last decision"}
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">
              Required after the output is saved.
            </p>
          )}
        </div>
      )}
      <RelatedTasks
        title="Prerequisites"
        suffix={suffix}
        items={prerequisites}
      />
      <RelatedTasks
        title="Depends on this assignment"
        suffix={suffix}
        items={dependents.map((item) => ({ id: item.id, task: item }))}
      />
    </section>
  );
}

function RelatedTasks({
  title,
  items,
  suffix,
}: {
  title: string;
  items: { id: string; task?: Task }[];
  suffix: string;
}) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
      <ul className="divide-y rounded-lg border">
        {items.map(({ id, task }) => (
          <li
            key={id}
            className="flex items-center justify-between gap-3 px-3 py-2"
          >
            {task ? (
              <>
                <Link
                  href={recordHref("task", id) + suffix}
                  className="min-w-0 truncate hover:underline"
                >
                  {plainTitle(task.title)}
                </Link>
                <RecordStatus status={task.status} />
              </>
            ) : (
              <span className="wrap-anywhere text-muted-foreground">
                Unavailable assignment ({id})
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
