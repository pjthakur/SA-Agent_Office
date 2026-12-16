"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDownToLine,
  CalendarDays,
  CircleAlert,
  Files,
  Folder,
  FolderOpen,
  ListTodo,
  Plus,
  Workflow,
} from "lucide-react";
import type { Project, Snapshot } from "@/lib/contracts";
import { artifactPreviewHref, artifactVersionUrl } from "@/lib/artifact-url";
import { dateLong, plural } from "@/lib/format";
import { plainTitle } from "@/lib/run-archive";
import { recordHref, recordIdFromPath } from "@/lib/workspace-search";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { Progress } from "@/components/ui/progress";
import { FilterSelect, SearchInput, focusField } from "../common/form";
import { projectSummaries, type ProjectSummary } from "./project-summaries";
import { Crumbs } from "../common/crumbs";
import { EmptyState, PageHeader, Panel } from "../common/layout";
import { RecordRow } from "../common/record-list";
import { MissingRecord } from "../common/missing-record";
import { RecordStatus } from "../common/status";
import ProjectBriefPanel from "./project-brief";
import ProjectMilestones from "./project-milestones";

export default function Projects({
  data,
  onCreate,
  onTask,
}: {
  data: Snapshot;
  onCreate: () => void;
  onTask: (projectId: string) => void;
}) {
  const selectedId = recordIdFromPath(usePathname(), "projects");
  const selected = data.projects.find((project) => project.id === selectedId);
  if (selected)
    return <ProjectDetail project={selected} data={data} onTask={onTask} />;
  return (
    <>
      <PageHeader
        title="Projects"
        description="Track delivery, check deadlines and open the assignments that need you."
      >
        <Button onClick={onCreate}>
          <Plus /> New project
        </Button>
      </PageHeader>
      {selectedId && (
        <MissingRecord
          title="Project unavailable"
          description="This project is not in the current company records. It may have been removed or the link may be incorrect."
          href="/projects"
          action="Show all projects"
        />
      )}
      {data.projects.length ? (
        <ProjectGallery data={data} onTask={onTask} />
      ) : (
        <Panel className="overflow-hidden">
          <EmptyState
            icon={FolderOpen}
            title="No projects yet"
            description="Give your first project an objective. Then add milestones, assign the work and track its files here."
            className="bg-linear-to-br from-chart-1/10 via-card to-chart-3/5 py-16 [&_[data-slot=empty-icon]]:size-16 [&_[data-slot=empty-icon]]:rotate-[-8deg] [&_[data-slot=empty-icon]]:rounded-2xl [&_[data-slot=empty-icon]]:bg-chart-1/15 [&_[data-slot=empty-icon]]:text-chart-1 [&_[data-slot=empty-icon]_svg]:size-9!"
          >
            <Button onClick={onCreate}>
              <Plus /> Create your first project
            </Button>
          </EmptyState>
        </Panel>
      )}
    </>
  );
}

const pageSize = 24;

function ProjectGallery({
  data,
  onTask,
}: {
  data: Snapshot;
  onTask: (projectId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const projects = useMemo(
    () => projectSummaries(data),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a heartbeat changes none of these
    [data.projects, data.tasks, data.runs, data.artifacts, data.milestones],
  );
  const search = query.trim().toLowerCase();
  const matches = projects.filter(
    ({ project, attention }) =>
      (!filter ||
        (filter === "attention" ? attention > 0 : project.status === filter)) &&
      (!search ||
        project.name.toLowerCase().includes(search) ||
        project.objective.toLowerCase().includes(search)),
  );
  return (
    <>
      <div
        className="mb-4 flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Project filters"
      >
        <SearchInput
          label="Search projects"
          placeholder="Find a project or objective"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setLimit(pageSize);
          }}
        />
        <FilterSelect
          label="Filter projects"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
            setLimit(pageSize);
          }}
          options={[
            { value: "", label: "All projects" },
            { value: "attention", label: "Needs attention" },
            { value: "active", label: "Active" },
            { value: "paused", label: "Paused" },
            { value: "completed", label: "Completed" },
          ]}
        />
        {(query || filter) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) => {
              focusField(event.currentTarget);
              setQuery("");
              setFilter("");
              setLimit(pageSize);
            }}
          >
            Clear filters
          </Button>
        )}
        <span
          className="ml-auto text-xs tabular-nums text-muted-foreground"
          role="status"
        >
          {plural(matches.length, "project")}
        </span>
      </div>
      {matches.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No matching projects"
          description="Try another name, objective or filter."
        />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] gap-4">
          {matches.slice(0, limit).map((summary) => (
            <ProjectCard
              key={summary.project.id}
              summary={summary}
              onTask={onTask}
            />
          ))}
        </div>
      )}
      {matches.length > limit && (
        <Button
          variant="outline"
          className="mt-4 self-center"
          onClick={() => setLimit(limit + pageSize)}
        >
          Show more projects
        </Button>
      )}
    </>
  );
}

function ProjectCard({
  summary,
  onTask,
}: {
  summary: ProjectSummary;
  onTask: (projectId: string) => void;
}) {
  const {
    project,
    assignments,
    complete,
    cancelled,
    attention,
    simulated,
    next,
  } = summary;
  // Cancelled work can never finish, so the bar does not wait for it.
  const total = assignments - cancelled;
  const href = recordHref("project", project.id);
  const tasks = `/tasks?projectId=${encodeURIComponent(project.id)}`;
  const completeLabel = [
    total > 0 && `${complete} of ${total} complete`,
    cancelled > 0 && `${cancelled} cancelled`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <article
      data-slot="project-row"
      className="flex min-w-0 flex-col overflow-hidden rounded-2xl border glass-panel shadow-panel transition-colors hover:border-input/70 focus-within:border-ring"
    >
      <div className="flex flex-1 flex-col gap-3 px-4 pt-4 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Folder
            aria-hidden
            className={cn(
              "mr-auto size-9 fill-current/20 stroke-[1.6]",
              project.status === "completed"
                ? "text-chart-2"
                : project.status === "paused"
                  ? "text-chart-3"
                  : "text-chart-1",
            )}
          />
          <RecordStatus status={project.status} />
        </div>
        <div className="mb-auto">
          <h2 className="text-lg leading-snug font-semibold tracking-tight wrap-anywhere">
            <Link
              href={href}
              className="line-clamp-2 hover:text-link focus-visible:-outline-offset-2"
              title={plainTitle(project.name)}
            >
              {plainTitle(project.name)}
            </Link>
          </h2>
          <p className="mt-1 line-clamp-2 text-sm wrap-anywhere text-muted-foreground">
            {project.objective}
          </p>
        </div>
        {next?.dueDate && (
          <Link
            href={href + "#project-milestones"}
            className="flex min-w-0 items-center gap-1.5 rounded-md text-xs hover:underline touch:min-h-11"
          >
            <CalendarDays
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            <span className="truncate" title={next.title}>
              {next.title}
            </span>
            <time
              dateTime={next.dueDate}
              className="ml-auto shrink-0 text-muted-foreground"
            >
              Due {dateLong(next.dueDate + "T12:00:00")}
            </time>
          </Link>
        )}
        <div className="mt-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs tabular-nums">
            <Link
              className="inline-flex items-center gap-1.5 font-medium text-link hover:underline touch:min-h-11"
              href={tasks}
              aria-label={`Assignments for ${project.name}`}
            >
              <ListTodo className="size-4" aria-hidden /> Assignments
            </Link>
            <span>{assignments ? completeLabel : "None yet"}</span>
          </div>
          {total > 0 && (
            <Progress
              className="mt-2 h-1.5 bg-secondary [&_[data-slot=progress-indicator]]:bg-chart-2"
              value={(complete / total) * 100}
              aria-label={`Assignment completion for ${project.name}`}
              getValueLabel={() => completeLabel}
            />
          )}
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 text-xs tabular-nums">
            {simulated > 0 && (
              <span className="text-muted-foreground">
                {simulated} simulated
              </span>
            )}
            {attention > 0 && (
              <Link
                href={tasks + "&lane=attention"}
                className="inline-flex items-center gap-1 font-medium text-warning hover:underline touch:min-h-11"
              >
                <CircleAlert className="size-3.5" aria-hidden />
                {attention} {attention === 1 ? "needs" : "need"} attention
              </Link>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Workflow className="size-4" aria-hidden />
            {plural(summary.runs, "run")}
            {summary.simulatedRuns > 0 &&
              ` (${summary.simulatedRuns} simulated)`}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Files className="size-4" aria-hidden />
            {plural(summary.outputs, "output")}
            {summary.simulatedOutputs > 0 &&
              ` (${summary.simulatedOutputs} simulated)`}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/30 px-3 py-2.5">
        <Button asChild variant="ghost" size="sm">
          <Link href={href}>Open project</Link>
        </Button>
        <Button variant="outline" size="sm" onClick={() => onTask(project.id)}>
          <Plus /> Create assignment
        </Button>
      </div>
    </article>
  );
}

function ProjectDetail({
  project,
  data,
  onTask,
}: {
  project: Project;
  data: Snapshot;
  onTask: (projectId: string) => void;
}) {
  const tasks = data.tasks.filter((task) => task.projectId === project.id);
  const outputs = data.artifacts.filter(
    (artifact) => artifact.projectId === project.id,
  );
  const runs = data.runs.filter((run) => run.projectId === project.id).length;
  return (
    <>
      <Crumbs
        items={[
          { label: "All projects", href: "/projects" },
          { label: plainTitle(project.name) },
        ]}
      />
      <PageHeader
        title={plainTitle(project.name)}
        description={<Objective key={project.id} text={project.objective} />}
        badges={<RecordStatus status={project.status} />}
      >
        {runs > 0 && (
          <Button asChild variant="outline">
            <Link href={`/archive?q=${encodeURIComponent(project.name)}`}>
              View {plural(runs, "run")} in archive
            </Link>
          </Button>
        )}
        <Button onClick={() => onTask(project.id)}>
          <Plus /> Create assignment
        </Button>
      </PageHeader>
      <div className="space-y-4">
        <ProjectBriefPanel
          key={`brief-${project.id}`}
          project={project}
          employees={data.employees}
        />
        <ProjectMilestones
          key={project.id}
          projectId={project.id}
          milestones={(data.milestones ?? []).filter(
            (milestone) => milestone.projectId === project.id,
          )}
          tasks={tasks}
        />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Panel
            title="Assignments"
            count={tasks.length}
            bodyClassName="max-h-128 overflow-y-auto"
          >
            {tasks.length ? (
              <ul className="divide-y">
                {tasks.toReversed().map((task) => (
                  <RecordRow
                    key={task.id}
                    href={recordHref("task", task.id)}
                    title={plainTitle(task.title)}
                    detail={`${
                      data.employees.find(
                        (employee) => employee.id === task.employeeId,
                      )?.name ?? task.employeeId
                    }${task.simulated ? ", simulation" : ""}`}
                    status={<RecordStatus status={task.status} />}
                  />
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={ListTodo}
                title="No assignments linked yet"
                description="Create an assignment to start work on this objective."
              />
            )}
          </Panel>
          <Panel
            title="Saved outputs"
            count={outputs.length}
            bodyClassName="max-h-128 overflow-y-auto"
          >
            {outputs.length ? (
              <ul className="divide-y">
                {outputs.toReversed().map((artifact) => (
                  <RecordRow
                    key={artifact.id}
                    href={artifactPreviewHref(artifact)}
                    title={plainTitle(artifact.title)}
                    detail={`Version ${artifact.version}, saved ${dateLong(artifact.createdAt)}${artifact.simulated ? ", simulation" : ""}`}
                    status={<RecordStatus status={artifact.status} />}
                    actions={
                      <Button asChild variant="ghost" size="icon">
                        <a
                          href={artifactVersionUrl(artifact)}
                          aria-label={`Download ${artifact.title}`}
                        >
                          <ArrowDownToLine />
                        </a>
                      </Button>
                    }
                  />
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={FolderOpen}
                title="No outputs recorded yet"
                description="Files appear here once a linked assignment saves one."
              />
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

/** Long objectives start at three lines so the work below stays in reach. */
function Objective({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 260;
  return (
    <>
      <span className={cn("wrap-anywhere", long && !open && "line-clamp-3")}>
        {text}
      </span>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          className="block text-link hover:underline touch:py-3"
          onClick={() => setOpen(!open)}
        >
          {open ? "Show less" : "Show the full objective"}
        </button>
      )}
    </>
  );
}
