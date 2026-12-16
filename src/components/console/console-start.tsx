"use client";
import { useState } from "react";
import Link from "next/link";
import { Building2, Check, Layers, ListTodo, Workflow } from "lucide-react";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/format";
import { plainTitle, type RecordIndex } from "@/lib/run-archive";
import { Button } from "@/components/ui/button";
import { SelectField } from "../common/form";
import { ScrollRegion } from "../common/layout";
import { stageIcons, WorkflowPreview } from "../workflows/workflow-preview";
import { OfficePanel } from "./console-panels";
import { LibraryItem } from "./work-library";

const roles = [
  { type: "assignment", label: "Create", tone: "text-chart-1" },
  { type: "review", label: "Review", tone: "text-chart-2" },
  { type: "audit", label: "Audit", tone: "text-chart-3" },
] as const;

/** Before the first run, preview the real staffing plan and inspect the office. */
export function ConsoleStart({
  index,
  onRun,
}: {
  index: RecordIndex;
  onRun: (id: string) => void;
}) {
  const finished = index.data.runs
    .filter((run) => run.finishedAt)
    .sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!));
  const { workflows } = index.data;
  const [id, setId] = useState("");
  const draft = workflows.find((item) => item.id === id) ?? workflows[0];
  return (
    <div className="@container/start flex min-h-0 flex-1 flex-col fit:overflow-y-auto">
      <div
        className={cn(
          "grid w-full flex-1 grid-cols-[minmax(0,1fr)] gap-3 p-3 @min-[54rem]/start:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @min-[54rem]/start:gap-4 @min-[54rem]/start:p-4",
          draft &&
            "@min-[120rem]/start:grid-cols-[minmax(0,1.4fr)_minmax(0,1.8fr)_minmax(0,3fr)]",
        )}
      >
        {draft && (
          <section
            aria-label="Saved workflows"
            className="glass-panel relative hidden min-w-0 overflow-hidden rounded-xl border @min-[120rem]/start:block"
          >
            <div className="absolute inset-0 flex flex-col">
              <h2 className="flex h-12 shrink-0 items-center gap-2 border-b px-4 text-sm font-semibold">
                <Workflow className="size-4 text-chart-1" aria-hidden="true" />
                Saved workflows
                <span className="text-xs font-normal text-muted-foreground tabular-nums">
                  {workflows.length}
                </span>
              </h2>
              <ScrollRegion
                label="Choose a workflow to preview"
                className="flex-1"
              >
                <ul className="divide-y">
                  {workflows.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        aria-pressed={item.id === draft.id}
                        className="flex w-full items-start justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-muted focus-visible:-outline-offset-2 aria-pressed:bg-selected"
                        onClick={() => setId(item.id)}
                      >
                        <span className="min-w-0">
                          <span className="block font-medium wrap-anywhere">
                            {plainTitle(item.name)}
                          </span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {plural(item.nodes.length, "stage")}, version{" "}
                            {item.version}
                          </span>
                        </span>
                        {item.id === draft.id && (
                          <Check
                            aria-hidden="true"
                            className="mt-0.5 size-4 shrink-0 text-link"
                          />
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </ScrollRegion>
            </div>
          </section>
        )}
        <section
          aria-label="Workflow setup"
          className="glass-panel @container/plan flex min-w-0 flex-col justify-center gap-5 rounded-xl border bg-linear-to-br from-primary/10 via-primary/3 to-transparent p-5 @min-[64rem]/start:p-8"
        >
          <div>
            <h2 className="text-[clamp(1.5rem,2.3vw,2.5rem)] leading-[1.12] font-semibold tracking-[-0.04em] text-balance">
              {finished.length ? "Nothing in progress" : "No workflow runs yet"}
            </h2>
            <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
              {finished.length
                ? "Everything you started is marked as done. Open the studio to start the next piece of work."
                : draft
                  ? "Preview a saved workflow, then open it in the studio to start a simulation."
                  : "Create a workflow in the studio to follow assignments, reviews and files here."}
            </p>
          </div>
          {draft && (
            <>
              <h3 className="hidden text-xl font-semibold tracking-tight wrap-anywhere @min-[120rem]/start:block">
                {plainTitle(draft.name)}
              </h3>
              <label className="flex min-w-0 flex-col gap-2 text-sm font-medium @min-[120rem]/start:hidden">
                <span className="flex flex-wrap items-center justify-between gap-1.5">
                  Saved workflow
                  <span className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
                    <Layers className="size-3.5" aria-hidden="true" />
                    {plural(draft.nodes.length, "stage")}, version{" "}
                    {draft.version}
                  </span>
                </span>
                <SelectField
                  aria-label="Saved workflow"
                  className="min-w-0 rounded-lg bg-card [&_select]:min-h-10"
                  value={draft.id}
                  onChange={(event) => setId(event.target.value)}
                  options={workflows.map((item) => ({
                    value: item.id,
                    label: plainTitle(item.name),
                  }))}
                />
              </label>
              {draft.description && (
                <p className="-mt-2 line-clamp-3 text-sm leading-5 wrap-anywhere text-muted-foreground">
                  {draft.description}
                </p>
              )}
              <div className="hidden rounded-lg border bg-background/65 bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[14px_14px] px-3 py-5 @min-[26rem]/plan:block">
                <WorkflowPreview workflow={draft} />
              </div>
              <dl
                className="grid grid-cols-3 divide-x border-y border-border/80 py-3"
                aria-label="Planned assignments by role"
              >
                {roles.map(({ type, label, tone }) => {
                  const count = draft.nodes
                    .filter((node) => node.type === type)
                    .reduce((sum, node) => sum + node.config.count, 0);
                  const Icon = stageIcons[type];
                  return (
                    <div
                      key={type}
                      className="min-w-0 px-2 first:pl-0 last:pr-0 @min-[25rem]/plan:px-5"
                    >
                      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Icon
                          aria-hidden="true"
                          className={`size-4 shrink-0 ${tone}`}
                        />
                        {label}
                      </dt>
                      <dd className="mt-1 text-2xl leading-tight font-semibold tracking-tight tabular-nums">
                        {count}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="lg">
              <Link
                href={
                  draft
                    ? `/workflows?workflow=${encodeURIComponent(draft.id)}`
                    : "/workflows"
                }
              >
                <Workflow aria-hidden="true" />
                Open workflow studio
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/tasks">
                <ListTodo aria-hidden="true" />
                Task board
              </Link>
            </Button>
          </div>
          {finished.length > 0 && (
            <section aria-label="Finished work" className="border-t pt-4">
              <h3 className="text-sm font-semibold">Finished work</h3>
              <ul className="@container/library -mx-2.5 mt-1.5 space-y-0.5">
                {finished.slice(0, 3).map((run) => (
                  <LibraryItem
                    key={run.id}
                    index={index}
                    run={run}
                    selected={false}
                    onRun={onRun}
                  />
                ))}
              </ul>
              <Link
                href="/archive"
                className="mt-2 inline-flex min-h-8 items-center text-sm text-link underline-offset-4 hover:underline touch:min-h-11"
              >
                Open the work library
              </Link>
            </section>
          )}
        </section>
        <section
          aria-label="Virtual office"
          className="glass-panel flex min-h-[24rem] min-w-0 flex-col overflow-hidden rounded-xl border @max-[54rem]/start:h-[65dvh]"
        >
          <h2 className="flex h-12 shrink-0 items-center gap-2 border-b px-4 text-sm font-semibold">
            <Building2 aria-hidden="true" className="size-4 text-chart-2" />
            Virtual office
          </h2>
          <div className="min-h-0 flex-1">
            <OfficePanel index={index} />
          </div>
        </section>
      </div>
    </div>
  );
}
