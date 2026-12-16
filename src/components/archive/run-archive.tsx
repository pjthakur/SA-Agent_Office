"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronRight, Folder, FolderSearch } from "lucide-react";
import type { Perform } from "@/lib/client";
import type { Snapshot } from "@/lib/contracts";
import { dateShort, plural, when } from "@/lib/format";
import {
  archiveGroups,
  archiveHref,
  archiveStatuses,
  employeeName,
  filterArchive,
  matchingTask,
  plainTitle,
  runStages,
  shortId,
  STANDALONE,
  taskOutcome,
  workNumber,
  workTitle,
  type ArchiveEntry,
  type ArchiveGroup,
  type RecordIndex,
} from "@/lib/run-archive";
import { useRecords } from "@/lib/use-records";
import { useUrlFilters } from "@/lib/use-url-filters";
import { recordIdFromPath } from "@/lib/workspace-search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { Crumbs } from "../common/crumbs";
import { FilterSelect, SearchInput, focusField } from "../common/form";
import { EmptyState, PageHeader, ScrollRegion } from "../common/layout";
import { MissingRecord } from "../common/missing-record";
import { Segmented } from "../common/segmented";
import { SimulatedBadge, StageStatus, StatusBadge } from "../common/status";
import { DownloadFolder } from "../work/finish-work";
import { WorkCover } from "../work/work-cover";
import { OneOffRecord, RunRecord } from "./run-record";

const filterKeys = ["q", "status", "from", "to", "shelf"] as const;
const pageSize = 20;
const lastPlace = "sa-archive-place";

export default function RunArchive({
  data,
  perform,
}: {
  data: Snapshot;
  perform: Perform;
}) {
  const path = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const index = useRecords(data);
  const { filters, search, update } = useUrlFilters(filterKeys);
  const groups = useMemo(() => archiveGroups(index), [index]);
  const shown = useMemo(
    () =>
      filterArchive(index, groups, {
        query: filters.q,
        status: filters.status,
        from: filters.from,
        to: filters.to,
        shelf: filters.shelf,
      }),
    [
      index,
      groups,
      filters.q,
      filters.status,
      filters.from,
      filters.to,
      filters.shelf,
    ],
  );
  const shelf = ["current", "finished"].includes(filters.shelf)
    ? filters.shelf
    : "";
  const selectedId = recordIdFromPath(path, "archive") ?? undefined;
  const run = data.runs.find((item) => item.id === selectedId);
  const task = selectedId ? index.tasks.get(selectedId) : undefined;
  const oneOff = task && !task.runId ? task : undefined;
  const taskId = params.get("task") ?? undefined;
  const entryCount = shown.reduce(
    (sum, group) => sum + group.entries.length,
    0,
  );

  // Come back to the run and filters that were open last, once per visit.
  const arrived = useRef(false);
  useEffect(() => {
    const here = window.location.pathname + window.location.search;
    if (!arrived.current) {
      arrived.current = true;
      const saved = sessionStorage.getItem(lastPlace);
      if (here === "/archive" && saved?.startsWith("/archive")) {
        if (saved !== here) router.replace(saved, { scroll: false });
        return;
      }
    }
    sessionStorage.setItem(lastPlace, here);
  }, [path, params, router]);

  const detail = run ? (
    <RunRecord index={index} run={run} taskId={taskId} perform={perform} />
  ) : oneOff ? (
    <OneOffRecord index={index} task={oneOff} perform={perform} />
  ) : null;
  const project = index.projects.get(
    (run ? run.projectId : oneOff?.projectId) ?? "",
  );

  return (
    <>
      <PageHeader
        title="Work library"
        description="Every run and one-off task, filed by project. What you mark as done gets a folder you can download."
        className={cn(selectedId && "max-xl:sr-only")}
      />
      {selectedId && (
        <Crumbs
          items={[
            {
              label: "Work library",
              href: `/archive${search ? `?${search}` : ""}`,
            },
            ...(run || oneOff
              ? [
                  {
                    label: plainTitle(project?.name ?? "Standalone work"),
                    href: `/archive?q=${encodeURIComponent(project?.name ?? "Standalone work")}`,
                  },
                  {
                    label: run
                      ? workTitle(index, run)
                      : plainTitle(oneOff!.title),
                  },
                ]
              : [{ label: "Unavailable run" }]),
          ]}
        />
      )}
      {selectedId && !detail && (
        <MissingRecord
          title="Run unavailable"
          description="This run is not in the current company records. Check the link or choose another one."
          href="/archive"
          action="Show the library"
        />
      )}
      <div
        className={cn(
          "fit:min-h-0 fit:flex-1",
          detail &&
            "xl:grid xl:grid-cols-[minmax(22rem,26rem)_minmax(0,1fr)] xl:gap-4 fit:grid-rows-1 3xl:grid-cols-[minmax(26rem,32rem)_minmax(0,1fr)]",
        )}
      >
        <section
          aria-label="Library list"
          className={cn(
            "@container/list flex min-w-0 flex-col overflow-hidden rounded-2xl border glass-panel fit:h-full fit:min-h-0",
            detail && "max-xl:hidden",
          )}
        >
          <div
            role="group"
            aria-label="Library filters"
            className="flex shrink-0 flex-wrap items-center gap-2 border-b p-3"
          >
            <Segmented
              label="Show"
              className="max-sm:w-full max-sm:*:flex-1"
              value={shelf}
              onChange={(value) => update({ shelf: value })}
              options={[
                { value: "", label: "All" },
                { value: "current", label: "Current" },
                { value: "finished", label: "Finished" },
              ]}
            />
            <SearchInput
              label="Search the library"
              placeholder="Project, run name or task ID"
              value={filters.q}
              onChange={(event) => update({ q: event.target.value })}
            />
            <FilterSelect
              label="Filter runs by status"
              className="max-sm:basis-full"
              value={filters.status}
              onChange={(event) => update({ status: event.target.value })}
              options={[
                { value: "", label: "All statuses" },
                ...archiveStatuses,
              ]}
            />
            <div className="flex items-center gap-2 max-sm:w-full">
              <Input
                type="date"
                aria-label="From date"
                className="w-36 max-sm:min-w-0 max-sm:flex-1"
                value={filters.from}
                max={filters.to || undefined}
                onChange={(event) => update({ from: event.target.value })}
              />
              <span className="text-muted-foreground">to</span>
              <Input
                type="date"
                aria-label="To date"
                className="w-36 max-sm:min-w-0 max-sm:flex-1"
                value={filters.to}
                min={filters.from || undefined}
                onChange={(event) => update({ to: event.target.value })}
              />
            </div>
            <span role="status" className="text-muted-foreground">
              {plural(entryCount, "record")}
            </span>
            {search && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(event) => {
                  focusField(event.currentTarget);
                  update({ q: "", status: "", from: "", to: "", shelf: "" });
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
          <ScrollRegion label="Runs and tasks" className="fit:flex-1">
            <div
              aria-hidden="true"
              className={cn(
                "sticky top-0 z-10 hidden border-b bg-muted px-3 py-1.5 text-xs text-muted-foreground @min-[56rem]/list:grid",
                columns,
              )}
            >
              <span className="pl-21">Run or task</span>
              <span>Status</span>
              <span>Tasks</span>
              <span>Started</span>
              <span>Latest activity</span>
            </div>
            {shown.map((group) => (
              <GroupFolder
                key={group.id}
                group={group}
                index={index}
                selectedId={selectedId}
                query={filters.q}
                search={search}
                newest={
                  !search && !selectedId ? data.runs.at(-1)?.id : undefined
                }
              />
            ))}
            {!shown.length && (
              <EmptyState
                icon={FolderSearch}
                title={
                  shelf === "finished" && !filters.q
                    ? "Nothing marked as done yet"
                    : groups.length
                      ? "No runs match these filters"
                      : "The library is empty"
                }
                description={
                  shelf === "finished" && !filters.q
                    ? "Open a piece of work and choose Mark as done. It is then kept here in its own folder."
                    : groups.length
                      ? "Search by project, run name or a task ID such as SA-1A2B3."
                      : "Workflow runs and one-off tasks appear here as soon as they are created."
                }
              />
            )}
          </ScrollRegion>
        </section>
        {detail && (
          <ScrollRegion
            key={selectedId}
            label="Selected record"
            className="min-w-0 rounded-2xl border glass-panel p-4 sm:p-5 fit:h-full"
          >
            <div className="@container/record">{detail}</div>
          </ScrollRegion>
        )}
      </div>
    </>
  );
}

const columns =
  "@min-[56rem]/list:grid-cols-[minmax(0,2.2fr)_11rem_10rem_9rem_minmax(0,1.6fr)] @min-[56rem]/list:items-center @min-[56rem]/list:gap-x-4";

function GroupFolder({
  group,
  index,
  selectedId,
  query,
  search,
  newest,
}: {
  group: ArchiveGroup;
  index: RecordIndex;
  selectedId?: string;
  query: string;
  search: string;
  newest?: string;
}) {
  const [limit, setLimit] = useState(pageSize);
  const runs = group.entries.filter((entry) => entry.kind === "run").length;
  const tasks = group.entries.length - runs;
  const at = group.entries.findIndex((entry) => entry.id === selectedId);
  const visible = group.entries.slice(0, Math.max(limit, at + 1));
  return (
    <details
      open
      data-slot="archive-folder"
      className="border-b last:border-b-0"
    >
      <summary className="flex items-center gap-2 bg-muted/50 px-3 py-2 hover:bg-muted touch:min-h-11">
        <Folder
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span className="min-w-0 truncate font-semibold">
          {plainTitle(group.name)}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {[
            runs > 0 && plural(runs, "run"),
            tasks > 0 && plural(tasks, "one-off task"),
          ]
            .filter(Boolean)
            .join(", ")}
        </span>
      </summary>
      {group.id === STANDALONE && (
        <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">
          Runs and tasks that were started without a project.
        </p>
      )}
      <ul className="divide-y border-t">
        {visible.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            index={index}
            selected={entry.id === selectedId}
            search={search}
            match={
              entry.kind === "run"
                ? matchingTask(index, entry.id, query)
                : undefined
            }
            initiallyOpen={entry.id === newest}
          />
        ))}
      </ul>
      {group.entries.length > visible.length && (
        <div className="border-t p-2.5 text-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLimit((count) => count + pageSize)}
          >
            Show {Math.min(pageSize, group.entries.length - visible.length)}{" "}
            more
          </Button>
        </div>
      )}
    </details>
  );
}

function EntryRow({
  entry,
  index,
  selected,
  search,
  match,
  initiallyOpen,
}: {
  entry: ArchiveEntry;
  index: RecordIndex;
  selected: boolean;
  search: string;
  match?: { id: string; title: string };
  initiallyOpen: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const isRun = entry.kind === "run";
  const title = isRun
    ? workTitle(index, entry.summary.run)
    : plainTitle(entry.task.title);
  const work = isRun ? entry.summary.run : entry.task;
  const outcome = isRun
    ? entry.summary.outcome
    : taskOutcome(index, entry.task);
  const simulated = isRun ? entry.summary.run.simulated : entry.task.simulated;
  const tasks = isRun
    ? `${plural(entry.summary.taskCount, "task")}${entry.summary.corrections ? `, ${plural(entry.summary.corrections, "correction")}` : ""}`
    : `One-off, ${employeeName(index, entry.task.employeeId)}`;
  const latestAt = isRun
    ? entry.summary.latestAt
    : (entry.task.completedAt ?? entry.task.createdAt);
  return (
    <li data-slot="archive-entry" className={cn(selected && "bg-selected")}>
      <div
        className={cn(
          "relative grid gap-y-1 px-3 py-2.5 hover:bg-muted/60",
          columns,
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          {isRun ? (
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative z-1 text-muted-foreground"
              aria-expanded={open}
              aria-label={`${open ? "Hide" : "Show"} the stages of ${title}`}
              onClick={() => setOpen((value) => !value)}
            >
              <ChevronRight
                className={cn("transition-transform", open && "rotate-90")}
              />
            </Button>
          ) : (
            <span className="w-7 shrink-0" />
          )}
          <WorkCover
            id={entry.id}
            number={isRun ? (index.runNumbers.get(entry.id) ?? 0) : 3}
            finished={!!work.finishedAt}
            className="size-10"
          />
          <div className="min-w-0 pl-1">
            <Link
              href={archiveHref(entry.id, { filters: search })}
              aria-current={selected ? "page" : undefined}
              className="font-medium wrap-anywhere after:absolute after:inset-0"
            >
              {title}
            </Link>
            {simulated && <SimulatedBadge className="ml-2" />}
            <p className="truncate text-xs leading-5 text-muted-foreground">
              {isRun
                ? `No. ${workNumber(index, entry.summary.run)}, ${plainTitle(entry.summary.run.snapshot.name)}`
                : "One-off task"}
              {work.finishedAt && `, done ${dateShort(work.finishedAt)}`}
            </p>
          </div>
          {work.finishedAt && (
            <DownloadFolder
              id={entry.id}
              name={title}
              compact
              variant="ghost"
              size="icon"
              className="relative z-1 ml-auto shrink-0 text-muted-foreground"
            />
          )}
        </div>
        <div className="pl-21 @min-[56rem]/list:pl-0">
          <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
        </div>
        <p className="pl-21 text-sm @min-[56rem]/list:pl-0">
          {tasks}
          <span className="text-muted-foreground @min-[56rem]/list:hidden">
            , {when(entry.at)}
          </span>
        </p>
        <p className="hidden text-muted-foreground @min-[56rem]/list:block">
          {when(entry.at)}
        </p>
        <p
          title={isRun ? entry.summary.latestMessage : undefined}
          className="truncate pl-21 text-xs text-muted-foreground @min-[56rem]/list:pl-0 @min-[56rem]/list:text-sm"
        >
          <span className="@min-[56rem]/list:hidden">Latest: </span>
          {when(latestAt)}
          {isRun && `, ${entry.summary.latestMessage}`}
        </p>
      </div>
      {match && (
        <p className="px-3 pb-2.5 pl-24">
          <Link
            className="text-link underline underline-offset-2"
            href={archiveHref(entry.id, { task: match.id, filters: search })}
          >
            Open {shortId(match.id)}, {plainTitle(match.title)}
          </Link>
        </p>
      )}
      {isRun && open && (
        <StageTree index={index} entry={entry} search={search} />
      )}
    </li>
  );
}

/** The folder view of one run: stages and the original tasks inside them. */
function StageTree({
  index,
  entry,
  search,
}: {
  index: RecordIndex;
  entry: Extract<ArchiveEntry, { kind: "run" }>;
  search: string;
}) {
  return (
    <ol className="space-y-2 border-t bg-background py-3 pr-3 pl-24 max-sm:pl-12">
      {runStages(index, entry.summary.run).map((stage) => (
        <li key={stage.node.id}>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-medium">{plainTitle(stage.node.label)}</span>
            <StageStatus status={stage.status} />
          </div>
          {(stage.threads.length > 0 || stage.rounds.length > 0) && (
            <ul className="mt-1 space-y-1 pl-4">
              {stage.threads.map(({ task, corrections }) => {
                const outcome = taskOutcome(index, task);
                return (
                  <li key={task.id} className="flex flex-wrap gap-x-3">
                    <Link
                      className="min-w-0 wrap-anywhere text-link hover:underline"
                      href={archiveHref(entry.id, {
                        task: task.id,
                        filters: search,
                      })}
                    >
                      {plainTitle(task.title)}
                    </Link>
                    <span className="text-muted-foreground">
                      {employeeName(index, task.employeeId)},{" "}
                      {outcome.label.toLowerCase()}
                      {corrections.length > 0 &&
                        `, ${plural(corrections.length, "correction")}`}
                    </span>
                  </li>
                );
              })}
              {stage.rounds.map((round) => (
                <li key={round.number}>
                  <Link
                    className="text-link underline underline-offset-2"
                    href={archiveHref(entry.id, {
                      task: round.reviews[0].task.id,
                      filters: search,
                    })}
                  >
                    Round {round.number}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    {round.reviews
                      .map(({ task }) => employeeName(index, task.employeeId))
                      .join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}
