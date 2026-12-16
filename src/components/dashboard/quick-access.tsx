"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BriefcaseBusiness,
  FileText,
  ListTodo,
  PencilLine,
  Plus,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { recordHref, searchWorkspace } from "@/lib/workspace-search";
import { plainTitle, type RecordIndex } from "@/lib/run-archive";
import { searchPages } from "../shell/navigation";
import { Panel } from "../common/layout";

const storageKey = "sa-overview-shortcuts";
const defaultKeys = [
  "page:/workflows",
  "page:/reviews",
  "page:/deliverables",
  "page:/archive",
];
const pages = searchPages.filter((page) => page.href !== "/");
const limit = 6;

// Only identifiers are stored. Resolve each target against the current session
// so renamed, deleted or otherwise inaccessible records cannot yield stale links.
function shortcut(index: RecordIndex, key: string) {
  const separator = key.indexOf(":");
  if (separator < 1 || separator === key.length - 1) return;
  const kind = key.slice(0, separator);
  const id = key.slice(separator + 1);
  switch (kind) {
    case "page": {
      const page = pages.find((page) => page.href === id);
      return page && { ...page, key, simulated: false };
    }
    case "person": {
      const person = index.employees.get(id);
      return (
        person && {
          key,
          label: person.name,
          href: recordHref(kind, id),
          icon: UserRound,
          simulated: false,
        }
      );
    }
    case "project": {
      const project = index.projects.get(id);
      return (
        project && {
          key,
          label: plainTitle(project.name),
          href: recordHref(kind, id),
          icon: BriefcaseBusiness,
          simulated: false,
        }
      );
    }
    case "task":
    case "deliverable": {
      const item =
        kind === "task" ? index.tasks.get(id) : index.artifacts.get(id);
      return (
        item && {
          key,
          label: plainTitle(item.title),
          href: recordHref(kind, id),
          icon: kind === "task" ? ListTodo : FileText,
          simulated: item.simulated,
        }
      );
    }
  }
}

export function resolveShortcuts(index: RecordIndex, saved: unknown) {
  const keys = Array.isArray(saved) ? [...new Set(saved)] : defaultKeys;
  const links = [];
  for (const key of keys) {
    if (typeof key !== "string") continue;
    const link = shortcut(index, key);
    if (link) links.push(link);
    if (links.length === limit) break;
  }
  return links;
}

function savedKeys() {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(storageKey) ?? "null",
    );
    if (Array.isArray(parsed))
      return parsed.filter((key): key is string => typeof key === "string");
  } catch {
    // The default shortcuts cover missing or unreadable storage.
  }
  return defaultKeys;
}

export default function QuickAccess({ index }: { index: RecordIndex }) {
  const [saved, setSaved] = useState<string[]>(savedKeys);
  const [open, setOpen] = useState(false);
  // The dialog keeps its contents while it closes.
  const [draft, setDraft] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) setSaved(savedKeys());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const links = resolveShortcuts(index, saved);
  const selected = resolveShortcuts(index, draft);
  const selectedKeys = selected.map((item) => item.key);
  const canAdd = selected.length < limit;
  const matches = useMemo(() => {
    if (!open || !canAdd) return [];
    const choices = query.trim()
      ? searchWorkspace(index.data, pages, query)
      : pages.map((page) => ({
          key: "page:" + page.href,
          label: page.label,
          description: "Workspace page",
          simulated: false,
        }));
    return choices.filter((option) => !draft.includes(option.key));
  }, [index.data, query, open, canAdd, draft]);
  function edit() {
    setQuery("");
    setDraft(links.map((link) => link.key));
    setOpen(true);
  }
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(selectedKeys));
    } catch {
      toast.error(
        "Browser storage is unavailable. Shortcuts will last until you leave the overview.",
      );
    }
    setSaved(selectedKeys);
    setOpen(false);
  }
  return (
    <Panel
      title="Quick access"
      className="-order-1"
      actions={
        <Dialog
          open={open}
          onOpenChange={(next) => {
            if (next) edit();
            else setOpen(false);
          }}
        >
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Edit shortcuts"
              className="text-muted-foreground"
            >
              <PencilLine /> Edit
            </Button>
          </DialogTrigger>
          <DialogContent
            className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-lg"
            onOpenAutoFocus={(event) => {
              if (!searchInput.current) return;
              event.preventDefault();
              searchInput.current.focus({ preventScroll: true });
            }}
          >
            <DialogHeader className="pr-7">
              <DialogTitle>Edit shortcuts</DialogTitle>
              <DialogDescription>
                Choose up to six pages, projects, people, tasks or files for
                this browser.
              </DialogDescription>
            </DialogHeader>
            <div
              role="group"
              aria-label="Selected shortcuts"
              className="flex flex-wrap gap-1.5"
            >
              {selected.map(({ key, label, simulated }) => (
                <Button
                  key={key}
                  size="sm"
                  variant="secondary"
                  aria-label={`Remove ${label} from shortcuts`}
                  onClick={(event) => {
                    setDraft(selectedKeys.filter((item) => item !== key));
                    if (event.detail === 0)
                      requestAnimationFrame(() => searchInput.current?.focus());
                  }}
                >
                  <span className="truncate">{label}</span>
                  {simulated && <span className="text-xs">Simulation</span>}
                  <X />
                </Button>
              ))}
            </div>
            {canAdd ? (
              <Command
                shouldFilter={false}
                vimBindings={false}
                label="Available shortcuts"
                loop
                className="h-auto min-w-0 border"
              >
                <CommandInput
                  ref={searchInput}
                  placeholder="Find a page, project, person, task or file"
                  value={query}
                  onValueChange={setQuery}
                />
                <CommandList className="max-h-[min(34dvh,17rem)]">
                  <CommandEmpty>No matching shortcuts</CommandEmpty>
                  <CommandGroup
                    heading={query.trim() ? "Search results" : "Pages"}
                  >
                    {matches.map((match) => (
                      <CommandItem
                        value={match.key}
                        key={match.key}
                        onSelect={() => {
                          // At the limit the search field leaves the dialog.
                          if (selectedKeys.length + 1 === limit)
                            saveButton.current?.focus();
                          setDraft([...selectedKeys, match.key]);
                          setQuery("");
                        }}
                        className="cursor-pointer touch:min-h-11"
                      >
                        <Plus className="text-link" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">
                            {plainTitle(match.label)}
                          </span>
                          {query.trim() && (
                            <span className="block truncate text-xs text-muted-foreground">
                              {match.description}
                            </span>
                          )}
                        </span>
                        {match.simulated && (
                          <span className="text-xs">Simulation</span>
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                Remove a shortcut to add another.
              </p>
            )}
            <DialogFooter className="flex-row flex-wrap items-center">
              <Button
                variant="ghost"
                className="mr-auto"
                onClick={() => {
                  setDraft(defaultKeys);
                  setQuery("");
                }}
              >
                Reset
              </Button>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button ref={saveButton} onClick={save}>
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      }
    >
      <nav aria-label="Quick access" className="@container">
        {links.length ? (
          <div className="grid grid-cols-1 gap-2 p-3 @min-[19rem]:grid-cols-2">
            {links.map(({ href, label, icon: Icon, key, simulated }) => (
              <Link
                href={href}
                key={key}
                aria-label={`Shortcut to ${label}${simulated ? ", simulation" : ""}`}
                title={label}
                className="group flex min-h-12 min-w-0 items-center gap-2.5 rounded-lg border bg-linear-to-br from-card to-muted/80 px-3 py-2 text-[0.84rem] font-medium shadow-xs transition-colors hover:border-link/50 hover:to-selected"
              >
                <Icon
                  aria-hidden="true"
                  className="size-[1.1rem] shrink-0 text-sky transition-colors group-hover:text-link"
                />
                <span className="min-w-0">
                  <span className="line-clamp-2 wrap-anywhere">{label}</span>
                  {simulated && (
                    <span className="block text-xs text-muted-foreground">
                      Simulation
                    </span>
                  )}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <Button className="m-3" variant="outline" onClick={edit}>
            <Plus />
            Add shortcuts
          </Button>
        )}
      </nav>
    </Panel>
  );
}
