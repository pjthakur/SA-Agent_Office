"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  FileClock,
  FileText,
  FolderOpen,
  X,
} from "lucide-react";
import type { Snapshot } from "@/lib/contracts";
import { artifactPreviewHref, artifactVersionUrl } from "@/lib/artifact-url";
import { plural, when } from "@/lib/format";
import { currentWork } from "@/lib/finished-work";
import {
  archiveHref,
  plainTitle,
  workNumber,
  workTitle,
} from "@/lib/run-archive";
import { WorkCover } from "../work/work-cover";
import { useRecords } from "@/lib/use-records";
import { useUrlFilters } from "@/lib/use-url-filters";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FilterSelect, focusField, SearchInput } from "../common/form";
import { EmptyState, PageHeader, Panel } from "../common/layout";
import { Segmented } from "../common/segmented";
import { RecordStatus, SimulatedBadge } from "../common/status";
import { ProjectFolders, folderKey } from "./project-folders";

const pageSize = 50;

const filterKeys = ["q", "status", "project", "view", "shelf"] as const;

export default function Deliverables({ data }: { data: Snapshot }) {
  const { filters, update } = useUrlFilters(filterKeys);
  const { q: query, status, project: projectId } = filters;
  const view = filters.view === "folders" ? "folders" : "files";
  const [shown, setShown] = useState(pageSize);
  const index = useRecords(data);
  const finishedFiles = useMemo(() => {
    const kept = new Set(currentWork(data).artifacts.map((file) => file.id));
    return new Set(
      data.artifacts.flatMap((file) => (kept.has(file.id) ? [] : [file.id])),
    );
  }, [data]);
  // With nothing finished there is only one shelf, so there is nothing to pick.
  const shelf = !finishedFiles.size
    ? "all"
    : ["all", "finished"].includes(filters.shelf)
      ? filters.shelf
      : "";
  function change(next: Parameters<typeof update>[0]) {
    update(next);
    setShown(pageSize);
  }
  const people = useMemo(
    () => new Map(data.employees.map((person) => [person.id, person.name])),
    [data.employees],
  );
  const creator = (id: string) =>
    people.get(id) ?? (id === "system" ? "System workflow" : id);
  const table = useRef<HTMLDivElement>(null);
  const runs = useMemo(
    () => new Map(data.runs.map((run) => [run.id, run])),
    [data.runs],
  );
  const projects = useMemo(() => {
    const result = new Map(
      data.projects.map((project) => [
        folderKey(project.id),
        plainTitle(project.name),
      ]),
    );
    for (const file of data.artifacts) {
      const key = folderKey(file.projectId);
      if (!result.has(key))
        result.set(
          key,
          file.projectId ? `Project ${file.projectId}` : "Without a project",
        );
    }
    return result;
  }, [data.projects, data.artifacts]);
  const term = query.trim().toLowerCase();
  const files = data.artifacts
    .filter(
      (file) =>
        (shelf === "all" ||
          finishedFiles.has(file.id) === (shelf === "finished")) &&
        (!status || file.status === status) &&
        (!projectId || folderKey(file.projectId) === projectId) &&
        (!term ||
          `${file.title} ${creator(file.employeeId)} ${file.id} ${projects.get(folderKey(file.projectId))}`
            .toLowerCase()
            .includes(term)),
    )
    .reverse();
  const statuses = [...new Set(data.artifacts.map((file) => file.status))];
  const folderView = view === "folders";
  const filtered = term || status || projectId;
  return (
    <>
      <PageHeader
        title="Deliverables"
        description="Browse saved work, inspect revisions and download the exact version you need."
      >
        {data.artifacts.length > 0 && (
          <Segmented
            label="Deliverable view"
            value={view}
            onChange={(next) => {
              if (next !== view)
                change({ view: next === "folders" ? next : "", project: "" });
            }}
            options={[
              { value: "files", label: "Files" },
              { value: "folders", label: "Project folders" },
            ]}
          />
        )}
      </PageHeader>
      {data.artifacts.length > 0 && (
        <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2">
          {finishedFiles.size > 0 && (
            <Segmented
              label="Show files from"
              className="max-sm:w-full max-sm:*:flex-1"
              value={shelf}
              onChange={(value) => change({ shelf: value })}
              options={[
                { value: "", label: "Current work" },
                { value: "finished", label: "Finished" },
                { value: "all", label: "All" },
              ]}
            />
          )}
          <SearchInput
            label="Search deliverables"
            placeholder="File, creator or project"
            value={query}
            onChange={(event) => {
              change({ q: event.target.value });
            }}
          />
          <FilterSelect
            label="Filter deliverables by status"
            className="max-sm:w-full max-sm:flex-none"
            value={status}
            onChange={(event) => {
              change({ status: event.target.value });
            }}
            options={[
              { value: "", label: "All statuses" },
              ...statuses.map((value) => ({
                value,
                label:
                  value[0].toUpperCase() + value.slice(1).replaceAll("_", " "),
              })),
            ]}
          />
          {!folderView && projects.size > 0 && (
            <FilterSelect
              label="Filter deliverables by project"
              className="max-w-full max-sm:w-full max-sm:flex-none sm:max-w-56"
              value={projectId}
              onChange={(event) => {
                change({ project: event.target.value });
              }}
              options={[
                { value: "", label: "All projects" },
                ...Array.from(projects, ([value, label]) => ({ value, label })),
              ]}
            />
          )}
          {filtered && (
            <Button
              size="sm"
              variant="ghost"
              onClick={(event) => {
                focusField(event.currentTarget);
                change({ q: "", status: "", project: "" });
              }}
            >
              <X aria-hidden="true" /> Clear filters
            </Button>
          )}
          <span
            role="status"
            className="ml-auto text-sm font-medium tabular-nums text-muted-foreground"
          >
            {plural(files.length, "file")}
          </span>
        </div>
      )}
      <Panel
        className={
          folderView && files.length
            ? "rounded-none border-0 bg-transparent shadow-none fit:min-h-0"
            : "fit:min-h-0"
        }
        bodyClassName="flex min-h-0 flex-col max-lg:max-h-[75dvh]"
      >
        {files.length && folderView ? (
          <ProjectFolders
            files={files}
            projects={projects}
            onOpen={(key) => {
              change({ project: key, view: "" });
              requestAnimationFrame(() => table.current?.focus());
            }}
          />
        ) : files.length ? (
          <Table
            containerProps={{
              ref: table,
              className: "min-h-0 overflow-y-auto overscroll-auto",
              role: "region",
              "aria-label": "Deliverables list",
              tabIndex: 0,
            }}
          >
            <TableHeader className="sticky top-0 z-10 max-md:sr-only">
              <TableRow>
                <TableHead>File</TableHead>
                <TableHead>Creator</TableHead>
                <TableHead className="max-xl:hidden">Run</TableHead>
                <TableHead>Saved</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Download</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {files.slice(0, shown).map((file) => {
                const run = file.runId ? runs.get(file.runId) : undefined;
                const FileIcon = file.version > 1 ? FileClock : FileText;
                return (
                  <TableRow
                    key={file.id}
                    data-slot="deliverable-row"
                    className="relative has-[:focus-visible]:bg-selected max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1.5 max-md:px-4 max-md:py-3"
                  >
                    <TableCell className="max-md:p-0!">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className={
                            file.version > 1
                              ? "grid size-9 shrink-0 place-items-center rounded-lg bg-chart-3/10 text-sky"
                              : "grid size-9 shrink-0 place-items-center rounded-lg bg-chart-2/10 text-link"
                          }
                        >
                          <FileIcon className="size-5" />
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={artifactPreviewHref(file)}
                            className="font-medium wrap-anywhere hover:text-link after:absolute after:inset-0"
                          >
                            {plainTitle(file.title)}
                          </Link>
                          {file.simulated && (
                            <SimulatedBadge className="ml-2" />
                          )}
                          <p className="mt-0.5 text-xs wrap-anywhere text-muted-foreground">
                            {projects.get(folderKey(file.projectId))}
                          </p>
                          <p className="mt-0.5 text-xs wrap-anywhere text-muted-foreground md:hidden">
                            {creator(file.employeeId)}, version {file.version},{" "}
                            {when(file.createdAt)}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-48 wrap-anywhere max-md:hidden">
                      {creator(file.employeeId)}
                    </TableCell>
                    <TableCell className="max-w-72 truncate max-xl:hidden">
                      {run ? (
                        <Link
                          href={archiveHref(run.id, { task: file.taskId })}
                          className="relative flex min-w-0 items-center gap-2.5 text-link hover:underline"
                        >
                          <WorkCover
                            id={run.id}
                            number={index.runNumbers.get(run.id) ?? 0}
                            className="size-8"
                          />
                          <span
                            className="truncate"
                            title={workTitle(index, run)}
                          >
                            No. {workNumber(index, run)},{" "}
                            {workTitle(index, run)}
                          </span>
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">
                          One-off task
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums max-md:hidden">
                      {when(file.createdAt)}
                    </TableCell>
                    <TableCell className="tabular-nums max-md:hidden">
                      {file.version}
                    </TableCell>
                    <TableCell className="max-md:order-3 max-md:py-0! max-md:pl-[2.875rem]!">
                      <RecordStatus status={file.status} />
                    </TableCell>
                    <TableCell className="relative text-right max-md:p-0!">
                      <Button asChild variant="ghost" size="icon">
                        <a
                          href={artifactVersionUrl(file)}
                          aria-label={`Download ${file.title}`}
                        >
                          <ArrowDownToLine />
                        </a>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        ) : (
          <EmptyState
            icon={FolderOpen}
            title={
              data.artifacts.length
                ? !filtered && !shelf
                  ? "No files in current work"
                  : "No files match these filters"
                : "No deliverables yet"
            }
            className="bg-linear-to-b from-chart-4/5 to-transparent **:data-[slot=empty-icon]:bg-chart-4/15 **:data-[slot=empty-icon]:text-warning"
            description={
              data.artifacts.length
                ? !filtered && !shelf
                  ? "Everything saved so far belongs to finished work. Choose Finished to see it."
                  : "Try another search, status or project."
                : "Completed assignments save their outputs here. Simulated outputs are labeled."
            }
          >
            {!data.artifacts.length && (
              <Button variant="outline" asChild>
                <Link href="/tasks">Open task board</Link>
              </Button>
            )}
          </EmptyState>
        )}
        {!folderView && files.length > shown && (
          <div className="border-t p-3 text-center">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShown((count) => count + pageSize)}
            >
              Show more files
            </Button>
          </div>
        )}
      </Panel>
    </>
  );
}
