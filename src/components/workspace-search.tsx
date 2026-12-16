"use client";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  FolderKanban,
  LayoutGrid,
  ListTodo,
  SearchX,
  UserRound,
  X,
} from "lucide-react";
import type { Snapshot } from "@/lib/contracts";
import {
  searchPalette,
  type PaletteFilter,
  type SearchPage,
  type WorkspaceForm,
} from "@/lib/workspace-search";
import { plural } from "@/lib/format";
import { plainTitle } from "@/lib/run-archive";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/cn";
import { RecordStatus, SimulatedBadge } from "./common/status";
import { quickCreateActions } from "./shell/quick-create-actions";

const filters: { value: PaletteFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "action", label: "Actions" },
  { value: "task", label: "Tasks" },
  { value: "project", label: "Projects" },
  { value: "person", label: "People" },
  { value: "deliverable", label: "Deliverables" },
  { value: "page", label: "Pages" },
];
const groupLabels = {
  action: "Quick actions",
  deliverable: "Deliverables",
  task: "Tasks",
  project: "Projects",
  person: "People",
  page: "Pages",
};
const recordIcons = {
  task: ListTodo,
  project: FolderKanban,
  person: UserRound,
  deliverable: FileText,
  page: LayoutGrid,
};

function keepButtonKeysLocal(event: KeyboardEvent<HTMLButtonElement>) {
  // cmdk handles these keys from every descendant. Native buttons must retain
  // their own Enter activation; Escape and Tab still reach the dialog scope.
  if (
    ["Enter", "Home", "End", "ArrowUp", "ArrowDown"].includes(event.key) ||
    (event.ctrlKey && ["n", "j", "p"].includes(event.key))
  )
    event.stopPropagation();
}

export default function WorkspaceSearch({
  open,
  onOpenChange,
  onCreate,
  data,
  pages,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (kind: WorkspaceForm) => void;
  data: Snapshot;
  pages: readonly SearchPage[];
}) {
  const [query, setQuery] = useState("");
  const id = useId();
  const [filter, setFilter] = useState<PaletteFilter>("all");
  const router = useRouter();
  const path = usePathname();
  const previousPath = useRef(path);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const pendingResult = useRef<ReturnType<typeof searchPalette>[number] | null>(
    null,
  );
  const [selected, setSelected] = useState("");
  // Heartbeat/settings renders do not rebuild the record index, and a closed
  // palette performs no search work at all.
  // It keeps its last results while the dialog closes.
  const held = useRef<ReturnType<typeof searchPalette>>([]);
  const results = useMemo(
    () => (open ? searchPalette(data, pages, query, filter) : held.current),
    [
      open,
      data.employees,
      data.departments,
      data.projects,
      data.tasks,
      data.artifacts,
      pages,
      query,
      filter,
    ],
  );
  useEffect(() => {
    held.current = results;
  }, [results]);
  const groups = new Map<keyof typeof groupLabels, typeof results>();
  for (const result of results)
    groups.set(result.kind, [...(groups.get(result.kind) ?? []), result]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setFilter("all");
    }
  }, [open]);
  useEffect(() => {
    if (path !== previousPath.current) onOpenChange(false);
    previousPath.current = path;
  }, [path, onOpenChange]);

  // A new query starts at the best match. Streaming record changes retain a
  // still-present selection instead of moving it underneath the keyboard user.
  const first = results[0]?.key ?? "";
  useEffect(() => {
    setSelected(first);
    listRef.current?.scrollTo({ top: 0 });
    // Results are intentionally excluded: only a changed query resets position.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, filter]);
  useEffect(() => {
    setSelected((current) =>
      results.some((item) => item.key === current) ? current : first,
    );
  }, [results, first]);

  function choose(value: PaletteFilter) {
    setFilter(value);
    inputRef.current?.focus();
  }
  function openResult(result: (typeof results)[number]) {
    pendingResult.current = result;
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="top-[min(8dvh,3rem)] max-h-[calc(100dvh-2rem)] max-w-[calc(100%-1rem)] translate-y-0 gap-0 overflow-hidden rounded-xl! p-0 sm:max-w-2xl [@media(max-height:32rem)]:top-2 [@media(max-height:32rem)]:max-h-[calc(100dvh-1rem)]"
        showCloseButton={false}
        onOpenAutoFocus={(event) => {
          opener.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
          event.preventDefault();
          inputRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const result = pendingResult.current;
          pendingResult.current = null;
          if (result) {
            // Open the destination after the palette's focus scope has closed.
            requestAnimationFrame(() => {
              if (result.kind === "action") {
                if (opener.current?.isConnected) opener.current.focus();
                onCreate(result.form);
              } else {
                document
                  .getElementById("workspace-content")
                  ?.focus({ preventScroll: true });
                router.push(result.href);
              }
            });
          } else if (opener.current?.isConnected) opener.current.focus();
        }}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Search workspace</DialogTitle>
          <DialogDescription>
            Find a record, open a page or start an action.
          </DialogDescription>
        </DialogHeader>
        <Command
          label="Search workspace records"
          shouldFilter={false}
          vimBindings={false}
          loop
          value={selected}
          onValueChange={setSelected}
          className="max-h-[calc(100dvh-4rem)] min-h-0 [@media(max-height:32rem)]:max-h-[calc(100dvh-1rem)]"
        >
          <div className="flex shrink-0 items-center gap-1 p-1 [&>[data-slot=command-input-wrapper]]:min-w-0 [&>[data-slot=command-input-wrapper]]:flex-1 [&>[data-slot=command-input-wrapper]]:p-0">
            <CommandInput
              ref={inputRef}
              placeholder="Search records, pages or actions"
              value={query}
              onValueChange={setQuery}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="max-lg:size-11"
              aria-label="Close search"
              onKeyDown={keepButtonKeysLocal}
              onClick={() => onOpenChange(false)}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <div
            className="flex shrink-0 flex-wrap gap-1 border-b px-2 py-2 [@media(max-height:32rem)]:flex-nowrap [@media(max-height:32rem)]:overflow-x-auto"
            role="group"
            aria-label="Filter search results"
          >
            {filters.map((item) => (
              <Button
                key={item.value}
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={filter === item.value}
                onKeyDown={keepButtonKeysLocal}
                className={cn(
                  "max-lg:min-h-11 text-muted-foreground",
                  filter === item.value &&
                    "bg-selected text-link hover:bg-selected hover:text-link",
                )}
                onClick={() => choose(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          <CommandList
            ref={listRef}
            label="Workspace matches"
            className="min-h-0 max-h-[min(28rem,55dvh)] flex-1 overscroll-contain"
          >
            <CommandEmpty className="px-4 py-8">
              <SearchX
                aria-hidden="true"
                className="mx-auto mb-3 size-5 text-muted-foreground"
              />
              <span className="font-medium text-foreground">
                {query.trim()
                  ? "No matches"
                  : `No ${filters.find((item) => item.value === filter)?.label.toLowerCase()} yet`}
              </span>
              <span className="mt-1 mb-3 block text-muted-foreground">
                {query.trim()
                  ? "Try a shorter title, a colleague’s name or a status such as blocked."
                  : "New company records will appear here as you create them."}
              </span>
              <Button
                variant="outline"
                size="sm"
                onKeyDown={keepButtonKeysLocal}
                onClick={() => {
                  setQuery("");
                  choose("all");
                }}
              >
                Show all categories
              </Button>
            </CommandEmpty>
            {Array.from(groups, ([kind, items]) => (
              <CommandGroup key={kind} heading={groupLabels[kind]}>
                {items.map((result) => {
                  const action =
                    result.kind === "action"
                      ? quickCreateActions.find(
                          (item) => item.form === result.form,
                        )
                      : undefined;
                  const Icon =
                    result.kind === "action"
                      ? (action?.icon ?? ListTodo)
                      : recordIcons[result.kind];
                  const label =
                    result.kind === "task" || result.kind === "deliverable"
                      ? plainTitle(result.label)
                      : result.label;
                  const descriptionId = `${id}-${encodeURIComponent(result.key)}`;
                  return (
                    <CommandItem
                      key={result.key}
                      value={result.key}
                      aria-label={label}
                      aria-describedby={descriptionId}
                      className="min-h-12 items-start gap-3 px-2.5 py-2.5 data-selected:bg-selected data-selected:text-foreground [&>svg:last-child]:hidden"
                      onSelect={() => openResult(result)}
                    >
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground group-data-selected/command-item:text-link">
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium leading-5">
                          {label}
                        </span>
                        {result.kind === "action" ? (
                          <span
                            id={descriptionId}
                            className="mt-0.5 block text-xs leading-4 text-muted-foreground"
                          >
                            {action?.description}
                          </span>
                        ) : (
                          <span id={descriptionId} className="block">
                            <span className="mt-0.5 block truncate text-xs leading-4 text-muted-foreground">
                              {result.description}
                            </span>
                            {(result.simulated || result.status) && (
                              <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {result.simulated && <SimulatedBadge />}
                                {result.status && (
                                  <RecordStatus status={result.status} />
                                )}
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-3 py-2.5 text-xs text-muted-foreground [@media(max-height:20rem)]:hidden">
            <p aria-live="polite">
              {results.length
                ? `${plural(results.length, "match", "matches")}, up to ${filter === "all" ? "6 per category" : "24 shown"}`
                : "No matches"}
            </p>
            <span className="flex items-center gap-1.5 [@media(max-height:32rem)]:hidden">
              <Kbd aria-label="Up and down arrow keys">↑ ↓</Kbd>
              <span>navigate</span>
              <Kbd>Enter</Kbd>
              <span>open</span>
              <Kbd>Esc</Kbd>
              <span>close</span>
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
