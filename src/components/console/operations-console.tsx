"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Building2,
  ChartNoAxesGantt,
  Expand,
  Files,
  Gauge,
  GitCommitHorizontal,
  LibraryBig,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  PanelTopClose,
  PanelTopOpen,
  ShieldCheck,
  Shrink,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { useDefaultLayout, usePanelRef } from "react-resizable-panels";
import type { Perform } from "@/lib/client";
import type { Snapshot, WorkflowRun } from "@/lib/contracts";
import { plural, when } from "@/lib/format";
import {
  archiveHref,
  defaultRun,
  runOutcome,
  summarizeRun,
  plainTitle,
  workNumber,
  workTitle,
  type RecordIndex,
} from "@/lib/run-archive";
import { useRecords } from "@/lib/use-records";
import { recordHref } from "@/lib/workspace-search";
import { Button } from "@/components/ui/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { EmptyState, ScrollRegion } from "../common/layout";
import { SimulatedBadge, StatusBadge } from "../common/status";
import { EmergencyStopButton } from "../operations/emergency-stop";
import { DownloadFolder, FinishWork } from "../work/finish-work";
import { ConsoleStart } from "./console-start";
import { RunInstruments } from "./run-instruments";
import { TimelinePanel } from "./timeline-panel";
import { UsagePanel } from "./usage-panel";
import { LibraryPanel, RunCover, WorkPicker } from "./work-library";
import {
  AssignmentsPanel,
  DeliverablesPanel,
  OfficePanel,
  ProgressPanel,
  QualityPanel,
  type RunPanelProps,
} from "./console-panels";

const panels = {
  library: {
    title: "Work library",
    short: "Library",
    Icon: LibraryBig,
    tone: "text-chart-4",
    View: LibraryPanel,
  },
  office: {
    title: "Virtual office",
    short: "Office",
    Icon: Building2,
    tone: "text-chart-2",
    View: OfficePanel,
  },
  assignments: {
    title: "Assignments",
    short: "Tasks",
    Icon: ListChecks,
    tone: "text-chart-3",
    View: AssignmentsPanel,
  },
  progress: {
    title: "Run progress",
    short: "Progress",
    Icon: GitCommitHorizontal,
    tone: "text-chart-1",
    View: ProgressPanel,
  },
  timeline: {
    title: "Timeline",
    short: "Timeline",
    Icon: ChartNoAxesGantt,
    tone: "text-chart-3",
    View: TimelinePanel,
  },
  usage: {
    title: "Usage",
    short: "Usage",
    Icon: Gauge,
    tone: "text-chart-5",
    View: UsagePanel,
  },
  quality: {
    title: "Quality and approvals",
    short: "Checks",
    Icon: ShieldCheck,
    tone: "text-chart-4",
    View: QualityPanel,
  },
  files: {
    title: "Deliverables",
    short: "Files",
    Icon: Files,
    tone: "text-chart-2",
    View: DeliverablesPanel,
  },
} satisfies Record<
  string,
  {
    title: string;
    short: string;
    Icon: LucideIcon;
    tone: string;
    View: ComponentType<RunPanelProps>;
  }
>;
type PanelId = keyof typeof panels;

function panelCount(
  id: PanelId,
  { index, run }: RunPanelProps,
): string | undefined {
  if (id === "library") return String(index.data.runs.length);
  if (id === "assignments")
    return plural((index.tasksByRun.get(run.id) ?? []).length, "task");
  if (id === "progress") return plural(run.snapshot.nodes.length, "stage");
  if (id === "files")
    return plural((index.artifactsByRun.get(run.id) ?? []).length, "file");
  if (id === "quality") {
    const waiting = (index.approvalsByRun.get(run.id) ?? []).filter(
      (record) => record.status === "pending",
    ).length;
    return waiting ? `${waiting} waiting` : undefined;
  }
}

/**
 * Side-by-side layouts, widest first, chosen from the console's own width so a
 * resized window or an open sidebar counts. Sizes are percentages.
 */
interface Column {
  size: number;
  rows: { id: PanelId; size: number }[];
}
const layouts: {
  name: string;
  from: number;
  columns: Column[];
  tabs?: PanelId[];
}[] = [
  {
    name: "ultrawide",
    from: 2200,
    columns: [
      { size: 12, rows: [{ id: "library", size: 100 }] },
      { size: 13, rows: [{ id: "assignments", size: 100 }] },
      {
        size: 31,
        rows: [
          { id: "office", size: 62 },
          { id: "timeline", size: 38 },
        ],
      },
      {
        size: 18,
        rows: [
          { id: "progress", size: 58 },
          { id: "usage", size: 42 },
        ],
      },
      { size: 14, rows: [{ id: "quality", size: 100 }] },
      { size: 12, rows: [{ id: "files", size: 100 }] },
    ],
  },
  {
    name: "wide",
    from: 1500,
    columns: [
      { size: 17, rows: [{ id: "library", size: 100 }] },
      {
        size: 33,
        rows: [
          { id: "office", size: 56 },
          { id: "timeline", size: 44 },
        ],
      },
      {
        size: 25,
        rows: [
          { id: "progress", size: 55 },
          { id: "usage", size: 45 },
        ],
      },
    ],
    tabs: ["assignments", "quality", "files"],
  },
  {
    name: "laptop",
    from: 900,
    columns: [
      {
        size: 50,
        rows: [
          { id: "office", size: 56 },
          { id: "timeline", size: 44 },
        ],
      },
    ],
    tabs: ["progress", "assignments", "quality", "files", "usage"],
  },
];
const narrowTabs: PanelId[] = [
  "progress",
  "assignments",
  "quality",
  "files",
  "usage",
  "office",
];

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry.contentRect.width)),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Change the address without a navigation, so the stream keeps its place. */
function setAddress(next: Record<string, string | undefined>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(next))
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  window.history.replaceState(null, "", url);
}

export default function OperationsConsole({
  data,
  perform,
  focused,
}: {
  data: Snapshot;
  perform: Perform;
  focused: boolean;
}) {
  const params = useSearchParams();
  const index = useRecords(data);
  const [ref, width] = useWidth();
  // The first run is pinned: a new run starting later never steals the view.
  const [pinned, setPinned] = useState(() => defaultRun(index)?.id);
  const chosen = params.get("run") ?? undefined;
  const pinnedRun = data.runs.find((item) => item.id === pinned);
  useEffect(() => {
    // Finishing the pinned work moves on to whatever is current next.
    if (!pinnedRun || pinnedRun.finishedAt) setPinned(defaultRun(index)?.id);
  }, [pinnedRun, index]);
  const requested = chosen ?? pinned;
  const run = data.runs.find((item) => item.id === requested);
  const taskId = params.get("task") ?? undefined;
  const live = data.runs.find(
    (item) => item.id !== run?.id && runOutcome(index, item).key === "running",
  );
  const select = (id: string) => setAddress({ run: id, task: undefined });

  function setFocus(on: boolean) {
    setAddress({ focus: on ? "1" : undefined });
    if (!on && document.fullscreenElement) void document.exitFullscreen();
  }
  useEffect(() => {
    if (!focused) return;
    const leave = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]'))
        return;
      setFocus(false);
    };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [focused]);

  const layout = layouts.find((item) => width >= item.from);
  const empty = !run && (!chosen || !data.runs.length);
  const props = run && {
    index,
    run,
    taskId,
    onTask: (id: string) =>
      setAddress({ run: run.id, task: id === taskId ? undefined : id }),
    onRun: select,
  };

  return (
    <div
      ref={ref}
      data-slot="console"
      data-layout={width ? (layout?.name ?? "narrow") : undefined}
      className={cn(
        "@container/console flex min-w-0 flex-col",
        // A narrow console is one long page. It has to be as tall as its
        // content, or the stop control scrolls away with a short parent.
        layout || empty || !run ? "min-h-0 flex-1" : "min-h-full flex-none",
      )}
    >
      <div
        className={cn(
          "glass-chrome sticky z-10 shrink-0 border-b px-gutter py-2.5 max-lg:px-3 fit:top-0 [@media(max-height:31rem)]:static",
          focused ? "top-0" : "top-16",
          layout &&
            "fit:border-transparent fit:bg-transparent fit:pt-3 fit:pb-1 fit:shadow-none fit:backdrop-filter-none",
        )}
      >
        <header className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
            {run && !empty && (
              <RunCover index={index} run={run} className="size-12" />
            )}
            <div className="min-w-0 flex-1">
              <h1
                className={cn(
                  "text-xl leading-8 font-semibold tracking-[-0.03em]",
                  !empty && "sr-only",
                )}
              >
                Operations console
              </h1>
              {!empty && (
                <WorkPicker index={index} run={run} onSelect={select} />
              )}
              {run && !empty && <RunStatusLine index={index} run={run} />}
            </div>
          </div>
          {run && !empty && (
            <RunInstruments
              index={index}
              run={run}
              className="hidden max-w-[100rem] flex-4 @min-[180rem]/console:grid"
            />
          )}
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 max-sm:w-full max-sm:justify-between">
            {run && !empty && (
              <FinishWork
                index={index}
                run={run}
                perform={perform}
                className="max-lg:min-h-11"
                onFinished={() =>
                  setAddress({ run: undefined, task: undefined })
                }
              />
            )}
            {run && !empty && (
              <DownloadFolder
                id={run.id}
                name={workTitle(index, run)}
                compact
                size="icon"
                className="max-lg:size-11"
              />
            )}
            <Button
              variant="outline"
              size="icon"
              className="max-lg:size-11 max-sm:hidden"
              aria-label={focused ? "Exit focus" : "Focus mode"}
              title={
                focused
                  ? "Exit focus"
                  : "Focus mode: hide the menu and the top bar"
              }
              onClick={() => setFocus(!focused)}
            >
              {focused ? <Shrink /> : <Expand />}
            </Button>
            {focused && <FullscreenButton />}
            <EmergencyStopButton
              data={data}
              perform={perform}
              className="flex-wrap sm:border-l sm:pl-3 [&>button]:border-destructive/70"
            />
          </div>
        </header>
      </div>
      {run && !empty && (
        <RunInstruments
          index={index}
          run={run}
          className="shrink-0 px-gutter py-1 max-lg:border-b max-lg:px-0 xl:[&>li:first-child]:pl-0 @min-[180rem]/console:hidden"
        />
      )}
      {live && !empty && (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y bg-info-muted/65 px-gutter py-1.5 text-sm max-lg:px-3"
        >
          <span
            className="min-w-0 flex-1 basis-40 truncate"
            title={workTitle(index, live)}
          >
            {live.simulated && <SimulatedBadge className="mr-2 align-middle" />}
            {workTitle(index, live)}:{" "}
            {runOutcome(index, live).label.toLowerCase()}.
          </span>
          <Button variant="outline" size="sm" onClick={() => select(live.id)}>
            Follow it
          </Button>
        </div>
      )}
      {empty ? (
        <ConsoleStart index={index} onRun={select} />
      ) : !props ? (
        <EmptyState
          icon={Workflow}
          title="Run unavailable"
          description="This run is not in the current records. Choose another one above."
        >
          <Button asChild variant="outline">
            <Link href="/workflows">Open workflow studio</Link>
          </Button>
        </EmptyState>
      ) : width === 0 ? null : layout ? (
        <div className="h-[max(34rem,calc(100dvh-8.5rem))] min-h-0 p-2.5 fit:h-auto fit:flex-1">
          <SplitLayout
            key={layout.name}
            layout={layout}
            panelProps={props}
            side={
              layout.tabs && (
                <PanelTabs ids={layout.tabs} panelProps={props} fill />
              )
            }
          />
        </div>
      ) : (
        <PanelTabs ids={narrowTabs} panelProps={props} />
      )}
    </div>
  );
}

/** What the record says about this work, and what is left for the founder. */
function RunStatusLine({
  index,
  run,
}: {
  index: RecordIndex;
  run: WorkflowRun;
}) {
  const summary = summarizeRun(index, run);
  const stopped = ["completed", "failed", "cancelled"].includes(run.status);
  return (
    <div
      role="status"
      aria-label="Selected run"
      className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted-foreground"
    >
      <StatusBadge tone={summary.outcome.tone} title={summary.outcome.detail}>
        {summary.outcome.label}
      </StatusBadge>
      {run.simulated && <SimulatedBadge />}
      <span className="tabular-nums">No. {workNumber(index, run)}</span>
      <span title={summary.release.reason}>
        Release:{" "}
        <span className="font-medium text-foreground">
          {summary.release.label}
        </span>
      </span>
      <span className="max-3xl:hidden">Started {when(run.createdAt)}</span>
      <Link
        className="inline-flex min-h-6 items-center font-medium text-link hover:underline touch:min-h-11"
        href={archiveHref(run.id)}
      >
        Full record
      </Link>
      {run.finishedAt ? (
        <span className="max-md:hidden">
          You marked this as done on {when(run.finishedAt)}.
        </span>
      ) : (
        stopped && (
          <span className="max-md:hidden">
            Everyone has stopped. Check the files, then mark it as done.
          </span>
        )
      )}
    </div>
  );
}

function FullscreenButton() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const read = () => setActive(!!document.fullscreenElement);
    read();
    document.addEventListener("fullscreenchange", read);
    return () => document.removeEventListener("fullscreenchange", read);
  }, []);
  return (
    <Button
      variant="outline"
      className="max-lg:hidden"
      onClick={() =>
        void (
          active
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen()
        ).catch(() => {})
      }
    >
      {active ? "Exit full screen" : "Full screen"}
    </Button>
  );
}

const storage = {
  getItem: (key: string) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // The layout still works for this visit.
    }
  },
};

/** A narrow gutter separates panes and keeps the full drag target visible. */
function PanelHandle() {
  return (
    <ResizableHandle
      withHandle
      className="w-2.5 bg-transparent aria-[orientation=horizontal]:h-2.5 [&>div]:w-0.75 [&>div]:bg-input/60 [&>div]:transition-colors hover:[&>div]:bg-primary focus-visible:[&>div]:bg-primary"
    />
  );
}

function SplitLayout({
  layout,
  panelProps,
  side,
}: {
  layout: (typeof layouts)[number];
  panelProps: RunPanelProps;
  side?: ReactNode;
}) {
  const ids = [
    ...layout.columns.map((_, position) => `column-${position}`),
    ...(side ? ["side"] : []),
  ];
  const saved = useDefaultLayout({
    id: `sa-console-v2-${layout.name}`,
    panelIds: ids,
    storage,
  });
  return (
    <ResizablePanelGroup
      id={`console-${layout.name}`}
      orientation="horizontal"
      {...saved}
    >
      {layout.columns.flatMap((column, position) => {
        const single = column.rows.length === 1;
        const id = `column-${position}`;
        return [
          position > 0 && <PanelHandle key={`${id}-handle`} />,
          single ? (
            <ConsolePanel
              key={id}
              panelId={id}
              id={column.rows[0].id}
              size={column.size}
              panelProps={panelProps}
              direction="row"
            />
          ) : (
            <ResizablePanel
              key={id}
              id={id}
              defaultSize={`${column.size}%`}
              minSize={300}
            >
              <ColumnRows
                name={`${layout.name}-${position}`}
                column={column}
                panelProps={panelProps}
              />
            </ResizablePanel>
          ),
        ];
      })}
      {side && <PanelHandle />}
      {side && (
        <ResizablePanel id="side" minSize={360}>
          {side}
        </ResizablePanel>
      )}
    </ResizablePanelGroup>
  );
}

function ColumnRows({
  name,
  column,
  panelProps,
}: {
  name: string;
  column: Column;
  panelProps: RunPanelProps;
}) {
  const saved = useDefaultLayout({
    id: `sa-console-v2-${name}`,
    panelIds: column.rows.map((row) => row.id),
    storage,
  });
  return (
    <ResizablePanelGroup
      id={`console-${name}`}
      orientation="vertical"
      {...saved}
    >
      {column.rows.flatMap((row, position) => [
        position > 0 && <PanelHandle key={`${row.id}-handle`} />,
        <ConsolePanel
          key={row.id}
          panelId={row.id}
          id={row.id}
          size={row.size}
          panelProps={panelProps}
          direction="column"
        />,
      ])}
    </ResizablePanelGroup>
  );
}

const railSize = 44;

/** One view with its own scrolling. It folds to a labelled rail or bar. */
function ConsolePanel({
  panelId,
  id,
  size,
  panelProps,
  direction,
}: {
  panelId: string;
  id: PanelId;
  size: number;
  panelProps: RunPanelProps;
  direction: "row" | "column";
}) {
  const { title, View, Icon, tone } = panels[id];
  const panel = usePanelRef();
  const [folded, setFolded] = useState(false);
  const section = useRef<HTMLElement>(null);
  // Folding swaps the control that was pressed. Its replacement takes focus.
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    section.current
      ?.querySelector<HTMLElement>("[data-panel-toggle]")
      ?.focus({ preventScroll: true });
  }, [folded]);
  function toggle() {
    pressed.current = true;
    if (folded) panel.current?.expand();
    else panel.current?.collapse();
  }
  const rail = folded && direction === "row";
  const Fold =
    direction === "row"
      ? PanelLeftClose
      : folded
        ? PanelTopOpen
        : PanelTopClose;
  return (
    <ResizablePanel
      id={panelId}
      panelRef={panel}
      defaultSize={`${size}%`}
      minSize={direction === "row" ? 260 : 140}
      collapsible
      collapsedSize={railSize}
      onResize={({ inPixels }) => setFolded(inPixels <= railSize + 2)}
    >
      <section
        ref={section}
        aria-label={title}
        data-slot="console-panel"
        data-panel={id}
        data-folded={folded}
        className="glass-panel flex h-full min-w-0 flex-col overflow-hidden rounded-xl border transition-colors focus-within:border-ring/70"
      >
        {rail ? (
          <button
            type="button"
            className="flex h-full w-full flex-col items-center gap-4 pt-4 hover:bg-muted focus-visible:-outline-offset-2"
            data-panel-toggle
            aria-label={`Open ${title}`}
            onClick={toggle}
          >
            <PanelLeftOpen
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Icon className={cn("size-4", tone)} aria-hidden="true" />
            <span className="truncate text-sm font-medium [writing-mode:vertical-rl]">
              {title}
            </span>
          </button>
        ) : (
          <>
            <div
              className={cn(
                "flex shrink-0 items-center justify-between gap-2 bg-muted/30 pr-1.5 pl-3.5",
                folded ? "h-full" : "min-h-12 border-b py-1",
              )}
            >
              <Icon
                className={cn("size-4 shrink-0", tone)}
                aria-hidden="true"
              />
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="truncate text-[0.9375rem] font-semibold tracking-[-0.025em]">
                  {title}
                </h2>
                {!folded && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {panelCount(id, panelProps)}
                  </span>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-expanded={!folded}
                aria-label={`${folded ? "Open" : "Collapse"} ${title}`}
                title={`${folded ? "Open" : "Collapse"} ${title}`}
                data-panel-toggle
                onClick={toggle}
              >
                <Fold />
              </Button>
            </div>
            {!folded && (
              <PanelBody id={id}>
                <View key={panelProps.run.id} {...panelProps} />
              </PanelBody>
            )}
          </>
        )}
      </section>
    </ResizablePanel>
  );
}

function PanelBody({ id, children }: { id: PanelId; children: ReactNode }) {
  if (id === "office") return <div className="min-h-0 flex-1">{children}</div>;
  return (
    <ScrollRegion label={`${panels[id].title} details`} className="flex-1">
      {children}
    </ScrollRegion>
  );
}

function PanelTabs({
  ids,
  panelProps,
  fill = false,
}: {
  ids: PanelId[];
  panelProps: RunPanelProps;
  fill?: boolean;
}) {
  const [tab, setTab] = useState<string>(ids[0]);
  const tabs = useRef<HTMLDivElement>(null);
  const selected = panelProps.index.tasks.get(panelProps.taskId ?? "");
  const selectedTask =
    selected?.runId === panelProps.run.id ? selected : undefined;
  return (
    <Tabs
      ref={tabs}
      value={tab}
      onValueChange={setTab}
      className={cn(
        "glass-panel @container/views min-w-0 gap-0",
        fill && "h-full overflow-hidden rounded-xl border",
      )}
    >
      {selectedTask && (
        <div className="shrink-0 border-b bg-selected/70 px-4 py-2.5">
          <p className="text-xs text-muted-foreground">Selected assignment</p>
          <p
            className="mt-0.5 truncate text-sm font-medium"
            title={plainTitle(selectedTask.title)}
          >
            {plainTitle(selectedTask.title)}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="px-0 text-link"
            >
              <Link href={recordHref("task", selectedTask.id)}>
                Open assignment
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                tabs.current
                  ?.querySelector<HTMLElement>('[role="tab"][tabindex="0"]')
                  ?.focus({ preventScroll: true });
                panelProps.onTask(selectedTask.id);
              }}
            >
              Clear selection
            </Button>
          </div>
        </div>
      )}
      <div className="flex min-h-12 shrink-0 items-center border-b bg-muted/30 px-1 py-1.5">
        <TabsList
          aria-label="Run panels"
          className={cn(
            "w-full gap-0.5 bg-transparent group-data-horizontal/tabs:h-auto",
            ids.length > 4 &&
              "@max-[21rem]/views:grid @max-[21rem]/views:grid-cols-3",
          )}
        >
          {ids.map((id) => {
            const { title, short, Icon, tone } = panels[id];
            return (
              <TabsTrigger
                key={id}
                value={id}
                title={title}
                className="h-auto min-h-11 min-w-0 flex-1 flex-col gap-1 px-0.5 py-1 text-xs data-active:bg-selected data-active:text-foreground dark:data-active:bg-selected @min-[34rem]/views:flex-row @min-[34rem]/views:gap-2 @min-[34rem]/views:text-sm"
              >
                <Icon className={tone} aria-hidden="true" />
                <span>{short}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </div>
      {ids.map((id) => {
        const { View } = panels[id];
        const view = <View key={panelProps.run.id} {...panelProps} />;
        return (
          <TabsContent
            key={id}
            value={id}
            className={cn("min-w-0", fill && "min-h-0 flex-1")}
          >
            <h2 className="sr-only">{panels[id].title}</h2>
            {fill ? (
              <ScrollRegion
                label={`${panels[id].title} details`}
                className="h-full"
              >
                {view}
              </ScrollRegion>
            ) : id === "office" ? (
              <div className="h-[70dvh] min-h-96">{view}</div>
            ) : id === "progress" ? (
              <>
                <section
                  aria-label={panels.timeline.title}
                  className="border-b"
                >
                  <h3 className="px-4 pt-3 text-sm font-semibold">
                    {panels.timeline.title}
                  </h3>
                  <TimelinePanel key={panelProps.run.id} {...panelProps} />
                </section>
                {view}
              </>
            ) : (
              view
            )}
          </TabsContent>
        );
      })}
    </Tabs>
  );
}
