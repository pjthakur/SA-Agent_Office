"use client";
import { useState } from "react";
import Link from "next/link";
import { ChevronsUpDown } from "lucide-react";
import type { WorkflowRun } from "@/lib/contracts";
import { dateShort, plural, when } from "@/lib/format";
import {
  runOutcome,
  runStages,
  workNumber,
  workTitle,
  type RecordIndex,
} from "@/lib/run-archive";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/cn";
import { StatusBadge } from "../common/status";
import { DownloadFolder } from "../work/finish-work";
import { StageBar } from "../work/gauges";
import { WorkCover } from "../work/work-cover";
import type { RunPanelProps } from "./console-panels";

/** Newest first, with everything the founder finished kept apart. */
function shelves(index: RecordIndex) {
  const runs = index.data.runs.toSorted((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  return [
    { name: "Current work", runs: runs.filter((run) => !run.finishedAt) },
    {
      name: "Finished",
      runs: runs
        .filter((run) => run.finishedAt)
        .sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!)),
    },
  ];
}

export function RunCover({
  index,
  run,
  className,
}: {
  index: RecordIndex;
  run: WorkflowRun;
  className?: string;
}) {
  return (
    <WorkCover
      id={run.id}
      number={index.runNumbers.get(run.id) ?? 0}
      finished={!!run.finishedAt}
      className={className}
    />
  );
}

const shelfLimit = 12;

/** Every piece of work as its own item, always in the same order. */
export function LibraryPanel({ index, run: selected, onRun }: RunPanelProps) {
  return (
    <div className="@container/library pb-4">
      {shelves(index).map(({ name, runs }) => (
        <section key={name} aria-label={name}>
          <h3 className="flex items-baseline gap-2 px-4 pt-4 pb-1.5 text-xs font-medium text-muted-foreground">
            {name}
            <span className="tabular-nums">{runs.length}</span>
          </h3>
          {runs.length ? (
            <ul className="space-y-0.5 px-2 @min-[34rem]/library:grid @min-[34rem]/library:grid-cols-2 @min-[34rem]/library:gap-1 @min-[34rem]/library:space-y-0">
              {runs.slice(0, shelfLimit).map((run) => (
                <LibraryItem
                  key={run.id}
                  index={index}
                  run={run}
                  selected={run.id === selected.id}
                  onRun={onRun}
                />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-1 text-sm leading-relaxed text-muted-foreground">
              {name === "Finished"
                ? "Work you mark as done is kept here, each in its own folder."
                : "Nothing is in progress."}
            </p>
          )}
          {runs.length > shelfLimit && (
            <p className="px-4 pt-2 text-sm">
              <Link
                href="/archive"
                className="text-link underline-offset-4 hover:underline"
              >
                See all {runs.length} in the work library
              </Link>
            </p>
          )}
        </section>
      ))}
    </div>
  );
}

export function LibraryItem({
  index,
  run,
  selected,
  onRun,
}: {
  index: RecordIndex;
  run: WorkflowRun;
  selected: boolean;
  onRun: (id: string) => void;
}) {
  const outcome = runOutcome(index, run);
  const files = index.artifactsByRun.get(run.id)?.length ?? 0;
  const title = workTitle(index, run);
  return (
    <li
      data-slot="library-item"
      className={cn(
        "relative flex items-start gap-3 rounded-xl p-2.5 transition-colors hover:bg-muted/70",
        selected &&
          "bg-selected ring-1 ring-ring/35 ring-inset hover:bg-selected",
      )}
    >
      <RunCover
        index={index}
        run={run}
        className="@min-[18rem]/library:size-13"
      />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          aria-pressed={selected}
          title={title}
          onClick={() => onRun(run.id)}
          className="line-clamp-2 text-left text-sm leading-5 font-medium wrap-anywhere after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
        >
          {title}
        </button>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
          <span className="font-medium text-foreground tabular-nums">
            {workNumber(index, run)}
          </span>{" "}
          {dateShort(run.finishedAt ?? run.createdAt)}
          {files > 0 && `, ${plural(files, "file")}`}
        </p>
        <div className="mt-1.5 flex items-center gap-2.5">
          <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
          {!run.finishedAt && (
            <StageBar
              statuses={runStages(index, run).map((stage) => stage.status)}
              className="min-w-10 max-w-28 flex-1"
            />
          )}
        </div>
      </div>
      {run.finishedAt && (
        <DownloadFolder
          id={run.id}
          name={title}
          compact
          variant="ghost"
          size="icon-sm"
          className="relative z-1 -mt-1 -mr-1 text-muted-foreground"
        />
      )}
    </li>
  );
}

/** The selected work's name, which also opens the same library as a list. */
export function WorkPicker({
  index,
  run,
  onSelect,
}: {
  index: RecordIndex;
  run?: WorkflowRun;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const title = run ? workTitle(index, run) : "Choose a piece of work";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          role="combobox"
          aria-expanded={open}
          aria-label={`Run: ${run ? title : "none selected"}`}
          title={title}
          className="-ml-2 h-auto max-w-full min-w-0 justify-start gap-1.5 px-2 py-0.5 text-left text-xl leading-8 font-semibold tracking-[-0.03em] max-lg:min-h-11 max-sm:text-lg 4xl:text-2xl"
        >
          <span className="min-w-0 truncate">{title}</span>
          <ChevronsUpDown className="size-4 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(32rem,calc(100vw-1.5rem))] p-0"
      >
        <Command label="Find a piece of work" vimBindings={false}>
          <CommandInput placeholder="Find by name, number or project" />
          <CommandList
            label="Work library"
            className="max-h-[min(28rem,60dvh)]"
          >
            <CommandEmpty>Nothing matches.</CommandEmpty>
            {shelves(index)
              .filter((shelf) => shelf.runs.length)
              .map((shelf) => (
                <CommandGroup key={shelf.name} heading={shelf.name}>
                  {shelf.runs.map((item) => {
                    const outcome = runOutcome(index, item);
                    const name = workTitle(index, item);
                    return (
                      <CommandItem
                        key={item.id}
                        value={`${workNumber(index, item)} ${name} ${item.name} ${item.id}`}
                        data-checked={item.id === run?.id}
                        onSelect={() => {
                          setOpen(false);
                          onSelect(item.id);
                        }}
                      >
                        <RunCover index={index} run={item} className="size-9" />
                        <span className="min-w-0 flex-1 py-1 pl-1">
                          <span className="line-clamp-2 font-medium wrap-anywhere">
                            {name}
                          </span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {workNumber(index, item)}, {when(item.createdAt)}
                            {item.simulated && ", simulation"}
                          </span>
                        </span>
                        <StatusBadge tone={outcome.tone}>
                          {outcome.label}
                        </StatusBadge>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
