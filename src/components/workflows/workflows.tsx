"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  Pause,
  Play,
  Plus,
  Workflow as WorkflowIcon,
  X,
} from "lucide-react";
import type { Perform } from "@/lib/client";
import type { Snapshot, Workflow, WorkflowRun } from "@/lib/contracts";
import { plural, when } from "@/lib/format";
import {
  archiveHref,
  plainTitle,
  runOutcome,
  runStages,
  type RecordIndex,
  workNumber,
  workTitle,
} from "@/lib/run-archive";
import { DownloadFolder, FinishWork } from "../work/finish-work";
import { WorkCover } from "../work/work-cover";
import { PLANNED_TEMPLATES } from "@/lib/role-playbooks";
import { useRecords } from "@/lib/use-records";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { confirmAction } from "../common/confirm";
import { EmptyState, PageHeader, Panel } from "../common/layout";
import { SimulatedBadge, StageStatus, StatusBadge } from "../common/status";
import { RunSettingsSnapshot } from "../workflow-run-settings";
import { stageIcons, WorkflowPreview } from "./workflow-preview";

const WorkflowStudio = dynamic(() => import("../workflow-studio"), {
  loading: () => (
    <p role="status" className="flex items-center gap-2 text-muted-foreground">
      <Spinner /> Opening the workflow editor
    </p>
  ),
});

const recentRuns = 12;
const staffing = [
  { type: "assignment", noun: "creator" },
  { type: "review", noun: "reviewer" },
  { type: "audit", noun: "auditor" },
] as const;

export default function Workflows({
  data,
  perform,
}: {
  data: Snapshot;
  perform: Perform;
}) {
  const index = useRecords(data);
  // The address picks a saved template. It never supplies contents or starts one.
  const selected = useSearchParams().get("workflow");
  const [creating, setCreating] = useState(false);
  const workflow = data.workflows.find((item) => item.id === selected);

  function open(id?: string) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("workflow", id);
    else url.searchParams.delete("workflow");
    window.history.pushState(null, "", url);
    window.scrollTo(0, 0);
  }

  async function createWorkflow() {
    if (creating) return;
    setCreating(true);
    const config = {
      count: 1,
      employeeIds: [],
      requiredSkills: [],
      instructions: "",
      acceptanceCriteria: "",
      model: "auto",
      approvalPolicy: "unanimous",
      maxCorrections: 1,
    };
    try {
      const result = await perform("workflow.save", {
        name: "Untitled workflow",
        description: "",
        nodes: [
          {
            id: "start",
            type: "start",
            label: "Start",
            position: { x: 50, y: 100 },
            config: { ...config },
          },
          {
            id: "end",
            type: "end",
            label: "Complete",
            position: { x: 450, y: 100 },
            config: { ...config },
          },
        ],
        edges: [{ id: "start-end", source: "start", target: "end" }],
      });
      open((result as Workflow).id);
    } catch {
      // Keep the library open when creation fails; the shared handler reports it.
    } finally {
      setCreating(false);
    }
  }

  if (workflow)
    return (
      <>
        <Button
          variant="ghost"
          className="mb-3 -ml-2 self-start text-muted-foreground"
          onClick={() => open()}
        >
          <ChevronLeft /> All workflows
        </Button>
        <WorkflowStudio
          key={workflow.id}
          workflow={workflow}
          onClose={() => open()}
        />
      </>
    );

  const runs = data.runs
    .filter((run) => !run.finishedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const finished = data.runs.length - runs.length;
  return (
    <>
      <PageHeader
        title="Workflow studio"
        description="Connect production, independent review and founder approval."
      >
        <Button onClick={() => void createWorkflow()} disabled={creating}>
          {creating ? <Spinner /> : <Plus />}
          {creating ? "Creating…" : "New workflow"}
        </Button>
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-2 fit:min-h-0 fit:flex-1 xl:fit:grid-rows-1 max-xl:fit:overflow-y-auto">
        <Panel
          title="Workflow library"
          count={data.workflows.length}
          className="xl:fit:min-h-0"
          bodyClassName="xl:overflow-y-auto"
        >
          <ul className="divide-y">
            {data.workflows.map((item) => (
              <li
                key={item.id}
                data-slot="workflow-row"
                className="relative grid gap-x-5 gap-y-3 px-4 py-4 hover:bg-muted/60 sm:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] sm:items-center"
              >
                <div className="min-w-0">
                  <h3 className="font-medium wrap-anywhere">
                    <button
                      type="button"
                      className="text-left after:absolute after:inset-0"
                      onClick={() => open(item.id)}
                      aria-label={`Open ${item.name} in workflow studio`}
                      aria-describedby={`workflow-description-${item.id}`}
                    >
                      {item.name}
                    </button>
                  </h3>
                  <p
                    id={`workflow-description-${item.id}`}
                    className="mt-0.5 line-clamp-3 text-muted-foreground"
                  >
                    {item.description || "No description yet."}
                  </p>
                  <p className="mt-2 text-xs text-balance text-muted-foreground">
                    {[
                      ...staffing.flatMap(({ type, noun }) => {
                        const count = item.nodes
                          .filter((node) => node.type === type)
                          .reduce((sum, node) => sum + node.config.count, 0);
                        return count ? [plural(count, noun)] : [];
                      }),
                      plural(item.nodes.length, "stage"),
                      `version ${item.version}`,
                    ].join(", ")}
                  </p>
                </div>
                <WorkflowPreview workflow={item} />
              </li>
            ))}
          </ul>
          {PLANNED_TEMPLATES.map((template) => (
            <p
              key={template.name}
              className="border-t px-4 py-3 text-muted-foreground"
            >
              <strong className="font-medium text-foreground">
                {template.name}
              </strong>{" "}
              {template.note}
            </p>
          ))}
        </Panel>
        <Panel
          title="Workflow run history"
          count={runs.length}
          className="xl:fit:min-h-0"
          bodyClassName="xl:overflow-y-auto"
          actions={
            <Button asChild variant="outline" size="sm">
              <Link href="/archive">Work library</Link>
            </Button>
          }
        >
          {runs.length ? (
            <div className="divide-y">
              {runs.slice(0, recentRuns).map((run) => (
                <Run
                  key={run.id}
                  run={run}
                  data={data}
                  index={index}
                  perform={perform}
                />
              ))}
              {finished > 0 && (
                <p className="px-4 py-3 text-muted-foreground">
                  <Link
                    href="/archive?shelf=finished"
                    className="text-link underline underline-offset-3"
                  >
                    {plural(finished, "finished run")}
                  </Link>{" "}
                  {finished === 1 ? "is" : "are"} in the work library.
                </p>
              )}
              {runs.length > recentRuns && (
                <p className="px-4 py-3 text-muted-foreground">
                  {recentRuns} most recent of {runs.length}.{" "}
                  <Link href="/archive" className="text-link hover:underline">
                    Open the rest in the work library
                  </Link>
                </p>
              )}
            </div>
          ) : (
            <EmptyState
              icon={WorkflowIcon}
              title={finished ? "No runs in progress" : "No runs yet"}
              description={
                finished
                  ? "Everything so far is marked as done. Find it in the work library."
                  : "Open a workflow and run it as a labeled simulation first. Every run is kept here and in the work library."
              }
            />
          )}
        </Panel>
      </div>
    </>
  );
}

function Run({
  run,
  data,
  index,
  perform,
}: {
  run: WorkflowRun;
  data: Snapshot;
  index: RecordIndex;
  perform: Perform;
}) {
  const [busy, setBusy] = useState(false);
  const outcome = runOutcome(index, run);
  const stages = Object.values(run.nodes);
  const completed = stages.filter((node) => node.status === "completed").length;
  const attention = stages.filter(
    (node) => node.status === "blocked" || node.status === "failed",
  ).length;
  const stopped = run.status === "paused" && data.settings.emergencyStop;
  const ended = ["completed", "cancelled", "failed"].includes(run.status);

  async function control(action: "pause" | "resume" | "cancel") {
    if (busy) return;
    if (
      action === "cancel" &&
      !(await confirmAction({
        title: "Cancel this workflow?",
        description:
          "Unfinished assignments will stop. Completed work and history will be preserved.",
        action: "Cancel workflow",
        destructive: true,
      }))
    )
      return;
    setBusy(true);
    try {
      await perform("run.control", { id: run.id, action });
    } catch {
      // The shared action handler displays the server's actionable error.
    } finally {
      setBusy(false);
    }
  }

  return (
    <article data-slot="run-row" className="space-y-2 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
          <WorkCover
            id={run.id}
            number={index.runNumbers.get(run.id) ?? 0}
            className="size-10"
          />
          <div className="min-w-0">
            <h3 className="font-medium wrap-anywhere">
              <Link href={archiveHref(run.id)} className="hover:underline">
                {workTitle(index, run)}
              </Link>
            </h3>
            <p className="text-xs text-muted-foreground">
              No. {workNumber(index, run)}, {when(run.createdAt)},{" "}
              {workTitle(index, run) === plainTitle(run.snapshot.name)
                ? ""
                : `${plainTitle(run.snapshot.name)}, `}
              version {run.workflowVersion}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {run.simulated ? (
            <SimulatedBadge />
          ) : (
            <Badge variant="outline">Claude subscription</Badge>
          )}
          <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
        </div>
      </div>
      {ended ? (
        <div className="flex flex-wrap gap-2">
          <FinishWork
            index={index}
            run={run}
            perform={perform}
            size="sm"
            variant="outline"
          />
          <DownloadFolder id={run.id} name={workTitle(index, run)} size="sm" />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy || stopped}
            onClick={() =>
              void control(run.status === "paused" ? "resume" : "pause")
            }
          >
            {busy ? (
              <Spinner />
            ) : run.status === "paused" ? (
              <Play />
            ) : (
              <Pause />
            )}
            {run.status === "paused" ? "Resume" : "Pause"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void control("cancel")}
            aria-label={`Cancel workflow run ${workTitle(index, run)}`}
          >
            <X /> Cancel
          </Button>
          {stopped && (
            <p className="text-xs text-muted-foreground">
              Reset the emergency stop before resuming.
            </p>
          )}
        </div>
      )}
      <details>
        <summary className="w-fit text-muted-foreground hover:text-foreground touch:py-3">
          {completed} of {run.snapshot.nodes.length} stages complete
          {attention > 0 &&
            `, ${plural(attention, "stage needs", "stages need")} attention`}
        </summary>
        <div className="mt-3 space-y-3">
          <RunSettingsSnapshot
            run={run}
            project={data.projects.find((item) => item.id === run.projectId)}
            employees={data.employees}
          />
          <ol className="divide-y rounded-lg border">
            {runStages(index, run).map(({ node, status, error }) => {
              const Icon = stageIcons[node.type];
              const { taskIds = [], correctionCycle = 0 } =
                run.nodes[node.id] ?? {};
              return (
                <li
                  key={node.id}
                  className="flex items-start gap-2.5 px-3 py-2"
                >
                  <Icon
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  />
                  <div className="min-w-0 flex-1">
                    <p>{node.label}</p>
                    {(taskIds.length > 0 || correctionCycle > 0) && (
                      <p className="text-xs text-muted-foreground">
                        {plural(taskIds.length, "assignment")}
                        {correctionCycle > 0 &&
                          `, ${plural(correctionCycle, "correction round")}`}
                      </p>
                    )}
                    {error && (
                      <p className="text-xs wrap-anywhere text-destructive">
                        {error}
                      </p>
                    )}
                  </div>
                  <StageStatus status={status} />
                </li>
              );
            })}
          </ol>
        </div>
      </details>
    </article>
  );
}
