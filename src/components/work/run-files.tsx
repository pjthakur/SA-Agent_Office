import Link from "next/link";
import { Check, FileText } from "lucide-react";
import type { WorkflowRun } from "@/lib/contracts";
import { artifactPreviewHref } from "@/lib/artifact-url";
import {
  employeeName,
  fileVersions,
  plainTitle,
  type RecordIndex,
} from "@/lib/run-archive";
import { cn } from "@/lib/cn";
import { VersionLink } from "../archive/run-stages";
import { RecordStatus, SimulatedBadge } from "../common/status";

const sources = {
  original: "original",
  correction: "corrected",
  retry: "retried",
  edit: "edited",
};

/** Every file this work produced, with each saved version. */
export function RunFiles({
  index,
  run,
  taskId,
  className,
}: {
  index: RecordIndex;
  run: WorkflowRun;
  taskId?: string;
  className?: string;
}) {
  const files = (index.artifactsByRun.get(run.id) ?? []).slice().reverse();
  if (!files.length)
    return (
      <p className="px-4 py-3 text-sm leading-relaxed text-muted-foreground">
        This run has not saved any files yet.
      </p>
    );
  return (
    <ul className={cn("divide-y", className)} aria-label="Files from this run">
      {files.map((file) => (
        <li
          key={file.id}
          data-slot="console-file"
          className={cn(
            "space-y-1 px-4 py-3",
            file.taskId === taskId &&
              "bg-selected ring-1 ring-ring/35 ring-inset",
          )}
        >
          {file.taskId === taskId && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-link">
              <Check className="size-3.5" aria-hidden="true" />
              From selected assignment
            </p>
          )}
          <div className="flex items-start justify-between gap-3">
            <Link
              className="flex min-w-0 items-start gap-2 text-sm leading-5 font-medium wrap-anywhere hover:underline touch:min-h-11"
              href={artifactPreviewHref(file)}
            >
              <FileText
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-chart-3"
              />
              {plainTitle(file.title)}
            </Link>
            <RecordStatus status={file.status} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-6 text-xs text-muted-foreground">
            <span>
              {file.employeeId === "system"
                ? "System workflow"
                : employeeName(index, file.employeeId)}
            </span>
            {fileVersions(index, file).map((version) => (
              <VersionLink key={version.version} file={file} version={version}>
                Version {version.version}, {sources[version.source]}
              </VersionLink>
            ))}
            {file.simulated && <SimulatedBadge />}
          </div>
        </li>
      ))}
    </ul>
  );
}
