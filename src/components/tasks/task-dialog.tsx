"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import type { Perform } from "@/lib/client";
import type { Snapshot, Task } from "@/lib/contracts";
import { artifactPreviewHref } from "@/lib/artifact-url";
import { dateLong, when } from "@/lib/format";
import {
  archiveHref,
  employeeName,
  plainTitle,
  taskOutcome,
  type RecordIndex,
} from "@/lib/run-archive";
import { retryBlock } from "@/lib/task-retry";
import { recordHref } from "@/lib/workspace-search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { confirmAction } from "../common/confirm";
import { FormActions, FormDialog } from "../common/form-dialog";
import { DocumentText, Facts } from "../common/layout";
import { RecordRow } from "../common/record-list";
import { SimulatedBadge, StatusBadge } from "../common/status";
import TaskQueueSettings from "./task-queue-settings";
import { TaskRequirementDetails } from "./task-requirements";

const linkClass = "text-link hover:underline";

export default function TaskDialog({
  task,
  data,
  index,
  suffix,
  perform,
  onClose,
}: {
  task?: Task;
  data: Snapshot;
  index: RecordIndex;
  suffix: string;
  perform: Perform;
  onClose: () => void;
}) {
  const outcome = task && taskOutcome(index, task);
  return (
    <FormDialog
      open={!!task}
      onOpenChange={(open) => !open && onClose()}
      title={task ? plainTitle(task.title) : "Assignment"}
      badges={
        task &&
        outcome && (
          <>
            <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
            {task.simulated && (
              <SimulatedBadge>Simulated execution</SimulatedBadge>
            )}
            <Badge variant="outline">
              Configuration v{task.context.employeeVersion}
            </Badge>
          </>
        )
      }
      description="Recorded execution details and original instructions."
      wide
    >
      {task && (
        <TaskRecord
          task={task}
          data={data}
          index={index}
          suffix={suffix}
          perform={perform}
        />
      )}
    </FormDialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function TaskRecord({
  task,
  data,
  index,
  suffix,
  perform,
}: {
  task: Task;
  data: Snapshot;
  index: RecordIndex;
  suffix: string;
  perform: Perform;
}) {
  const outputs = data.artifacts.filter(
    (file) => file.taskId === task.id || file.id === task.artifactId,
  );
  const milestone = (data.milestones ?? []).find(
    (item) => item.id === task.milestoneId && item.projectId === task.projectId,
  );
  const run = data.runs.find((item) => item.id === task.runId);
  const runEnded =
    !!task.runId &&
    (!run || ["completed", "cancelled", "failed"].includes(run.status));
  const retryStatus = ["blocked", "failed", "quota_limited", "paused"].includes(
    task.status,
  );
  const blocked = retryStatus ? retryBlock(data, task) : undefined;
  const open = !["completed", "cancelled"].includes(task.status);

  async function retry() {
    if (
      await confirmAction({
        title: "Retry this assignment?",
        description: task.failedCheck
          ? "Return this file to its producer with the failed rules? This uses the next attempt."
          : "Confirm the previous execution process has stopped before retrying this assignment.",
        action: "Retry",
      })
    )
      void perform("task.retry", { id: task.id }).catch(() => {});
  }

  return (
    <div className="space-y-5">
      <Facts
        items={[
          {
            label: "Assignee",
            value: (
              <Link
                href={recordHref("person", task.employeeId)}
                className={linkClass}
              >
                {employeeName(index, task.employeeId)}
              </Link>
            ),
          },
          ...(run
            ? [
                {
                  label: "Run",
                  value: (
                    <Link
                      href={archiveHref(run.id, { task: task.id })}
                      className={linkClass}
                    >
                      {run.name}
                    </Link>
                  ),
                },
              ]
            : []),
          ...(milestone
            ? [
                {
                  label: "Milestone",
                  value: (
                    <Link
                      href={`${recordHref("project", milestone.projectId)}#milestone-${encodeURIComponent(milestone.id)}`}
                      className={linkClass}
                    >
                      {milestone.title}
                    </Link>
                  ),
                },
              ]
            : []),
          { label: "Created", value: dateLong(task.createdAt) },
          ...(task.completedAt
            ? [{ label: "Finished", value: when(task.completedAt) }]
            : []),
        ]}
      />
      {task.error && (
        <p
          role="status"
          className="rounded-lg bg-destructive-muted px-3 py-2.5 wrap-anywhere text-destructive"
        >
          {task.error}
        </p>
      )}
      <TaskQueueSettings key={task.id} task={task} ended={runEnded} />
      <TaskRequirementDetails
        task={task}
        data={data}
        tasksById={index.tasks}
        suffix={suffix}
      />
      {outputs.length > 0 && (
        <Section title="Saved outputs">
          <ul className="divide-y rounded-lg border">
            {outputs.map((file) => (
              <RecordRow
                key={file.id}
                href={artifactPreviewHref(file)}
                title={plainTitle(file.title)}
                detail={`Version ${file.version}${file.simulated ? ", simulation" : ""}`}
                className="px-3 py-2"
              />
            ))}
          </ul>
        </Section>
      )}
      <Section title="Assignment">
        <DocumentText>{task.instructions}</DocumentText>
      </Section>
      <Section title="Acceptance criteria">
        <p className="whitespace-pre-wrap wrap-anywhere">
          {task.acceptanceCriteria || "No additional criteria supplied."}
        </p>
      </Section>
      <Section title="Routing decision">
        <p className="text-muted-foreground">
          {task.routingReason ||
            "Model selected when the worker leases this assignment."}
        </p>
      </Section>
      <details>
        <summary className="font-medium touch:py-3">
          Recorded execution context
        </summary>
        <DocumentText className="mt-2">{task.context.prompt}</DocumentText>
      </details>
      {open ? (
        <FormActions note={blocked}>
          <Button
            variant="destructive"
            onClick={() =>
              void perform("task.cancel", { id: task.id }).catch(() => {})
            }
          >
            Cancel assignment
          </Button>
          {retryStatus && !blocked && (
            <Button onClick={() => void retry()}>Retry assignment</Button>
          )}
        </FormActions>
      ) : (
        <div className="pb-1" />
      )}
    </div>
  );
}
