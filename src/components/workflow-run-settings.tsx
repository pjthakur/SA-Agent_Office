"use client";

import Link from "next/link";
import { taskPriorityLabel, taskPriorityOptions } from "@/lib/task-priority";
import {
  DEFAULT_WORKFLOW_PRIORITY,
  MAX_WORKER_CONCURRENCY,
  type WorkflowSettings,
} from "@/lib/workflow-settings";
import type { Employee, Project, WorkflowRun } from "@/lib/contracts";
import { plainTitle } from "@/lib/run-archive";
import { recordHref } from "@/lib/workspace-search";
import { FormField, SelectField } from "./common/form";
import { Facts } from "./common/layout";

function concurrencyLabel(cap?: number) {
  return cap ? `${cap} at once` : "Available capacity";
}

export function workflowExecutionSummary(settings?: WorkflowSettings) {
  const cap = concurrencyLabel(settings?.maxConcurrent).toLowerCase();
  return `Priority ${settings?.priority ?? DEFAULT_WORKFLOW_PRIORITY}, ${cap}`;
}

export function WorkflowDefaults({
  settings,
  onChange,
  disabled,
}: {
  settings?: WorkflowSettings;
  onChange: (next: WorkflowSettings) => void;
  disabled: boolean;
}) {
  const priority = settings?.priority ?? DEFAULT_WORKFLOW_PRIORITY;
  return (
    <details className="border-b">
      <summary className="px-4 py-2.5 hover:bg-muted/60">
        <span className="font-medium">Workflow settings</span>{" "}
        <span className="text-muted-foreground">
          {workflowExecutionSummary(settings)}
        </span>
      </summary>
      <div className="grid gap-4 px-4 pt-1 pb-4 sm:grid-cols-2 xl:max-w-3xl">
        <FormField
          label="Assignment priority"
          help="Lower numbers run first in the queue."
        >
          <SelectField
            value={priority}
            disabled={disabled}
            onChange={(event) =>
              onChange({ ...settings, priority: Number(event.target.value) })
            }
            options={taskPriorityOptions}
          />
        </FormField>
        <FormField
          label="Parallel assignments per run"
          help="Company, worker and employee limits also apply."
        >
          <SelectField
            value={settings?.maxConcurrent ?? ""}
            disabled={disabled}
            onChange={(event) =>
              onChange({
                ...settings,
                maxConcurrent: event.target.value
                  ? Number(event.target.value)
                  : undefined,
              })
            }
            options={[
              { value: "", label: "Follow available capacity" },
              ...Array.from({ length: MAX_WORKER_CONCURRENCY }, (_, index) => ({
                value: index + 1,
                label: `${index + 1} at once`,
              })),
            ]}
          />
        </FormField>
        <p className="col-span-full text-xs text-muted-foreground">
          Saved settings apply to future runs, including reviews and
          corrections.
        </p>
      </div>
    </details>
  );
}

export function RunSettingsSnapshot({
  run,
  project,
  employees,
}: {
  run: WorkflowRun;
  project?: Project;
  employees: Employee[];
}) {
  const settings = run.snapshot.settings;
  const items = [
    {
      label: "Project",
      value: project ? (
        <Link
          className="text-link hover:underline"
          href={recordHref("project", project.id)}
        >
          {plainTitle(project.name)}
        </Link>
      ) : run.projectId ? (
        "Unavailable project"
      ) : (
        "Standalone run"
      ),
    },
    {
      label: "Assignment priority",
      value: taskPriorityLabel(settings?.priority ?? DEFAULT_WORKFLOW_PRIORITY),
    },
    {
      label: "Parallel assignments",
      value: concurrencyLabel(settings?.maxConcurrent),
    },
  ];
  if (run.brief)
    items.push({
      label: `Project brief, version ${run.brief.version}`,
      value: run.brief.assignments
        .map(({ sectionId, employeeId }) => {
          const title = run.brief!.content.sections.find(
            (section) => section.id === sectionId,
          )?.title;
          const owner = employees.find((e) => e.id === employeeId)?.name;
          return `${title ?? sectionId}: ${owner ?? employeeId}`;
        })
        .join("; "),
    });
  return <Facts aria-label="Recorded run settings" items={items} />;
}
