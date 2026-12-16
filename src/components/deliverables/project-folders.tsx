import { Folder, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SnapshotArtifact } from "@/lib/contracts";
import { plural } from "@/lib/format";
import { ScrollRegion } from "../common/layout";

/** Virtual folders use the project's identity and never change storage paths. */
export function folderKey(projectId?: string) {
  return projectId ? `project:${projectId}` : "unassigned";
}

type FolderCounts = {
  total: number;
  simulations: number;
  revisions: number;
};

export function ProjectFolders({
  files,
  projects,
  onOpen,
}: {
  files: SnapshotArtifact[];
  projects: ReadonlyMap<string, string>;
  onOpen: (key: string) => void;
}) {
  const folders = new Map<string, FolderCounts>();
  for (const file of files) {
    const key = folderKey(file.projectId);
    const folder = folders.get(key) ?? {
      total: 0,
      simulations: 0,
      revisions: 0,
    };
    folder.total++;
    if (file.simulated) folder.simulations++;
    if (file.version > 1) folder.revisions++;
    folders.set(key, folder);
  }
  return (
    <ScrollRegion
      label="Project folders"
      className="grid auto-rows-max grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-3 p-1"
    >
      {Array.from(folders, ([key, folder]) => (
        <Button
          key={key}
          variant="outline"
          className="group h-auto min-w-0 flex-col items-start justify-start gap-3 rounded-xl bg-card p-4 text-left whitespace-normal shadow-panel hover:border-ring/50 hover:bg-card dark:bg-card dark:hover:bg-card"
          onClick={() => onOpen(key)}
        >
          <span className="flex w-full items-center justify-between gap-3">
            <span
              aria-hidden="true"
              className="text-chart-4 *:size-10 *:fill-current *:stroke-[1.25]"
            >
              <Folder className="group-hover:hidden group-focus-visible:hidden" />
              <FolderOpen className="hidden group-hover:block group-focus-visible:block" />
            </span>
            <span className="text-xl font-semibold tracking-tight tabular-nums">
              {folder.total}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                {folder.total === 1 ? "file" : "files"}
              </span>
            </span>
          </span>
          <span className="w-full flex-1 text-base leading-5 font-semibold tracking-tight wrap-anywhere group-hover:text-link">
            {projects.get(key)}
          </span>
          <span className="flex w-full flex-wrap justify-between gap-x-3 gap-y-1 border-t pt-2.5 text-xs font-normal tabular-nums text-muted-foreground">
            <span>{folder.revisions} revised</span>
            {folder.simulations > 0 && (
              <span className="text-info">
                {plural(folder.simulations, "simulation")}
              </span>
            )}
          </span>
        </Button>
      ))}
    </ScrollRegion>
  );
}
