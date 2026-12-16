"use client";
import { useState } from "react";
import { FolderCheck, FolderDown, RotateCcw } from "lucide-react";
import type { Perform } from "@/lib/client";
import type { Task, WorkflowRun } from "@/lib/contracts";
import { openWork } from "@/lib/finished-work";
import { plural } from "@/lib/format";
import {
  plainTitle,
  runRelease,
  workTitle,
  type RecordIndex,
} from "@/lib/run-archive";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormActions, FormDialog } from "../common/form-dialog";
import { CheckField, FormField } from "../common/form";

export const folderHref = (id: string) =>
  `/api/work/${encodeURIComponent(id)}/folder.zip`;

/** Saves every file version, the reviews and a summary as one zip. */
export function DownloadFolder({
  id,
  name,
  compact = false,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "asChild" | "children"> & {
  id: string;
  name: string;
  compact?: boolean;
}) {
  return (
    <Button asChild variant="outline" {...props}>
      <a
        href={folderHref(id)}
        download
        aria-label={`Download the folder for ${name}`}
        title="Download this folder"
      >
        <FolderDown aria-hidden="true" />
        {!compact && "Download folder"}
      </a>
    </Button>
  );
}

/**
 * "Done" belongs to the founder. The agents stopping is not the same thing, so
 * nothing here happens by itself.
 */
export function FinishWork({
  index,
  run,
  task,
  perform,
  onFinished,
  className,
  size,
  variant,
}: {
  index: RecordIndex;
  perform: Perform;
  onFinished?: () => void;
  className?: string;
  size?: React.ComponentProps<typeof Button>["size"];
  variant?: React.ComponentProps<typeof Button>["variant"];
} & (
  { run: WorkflowRun; task?: undefined } | { task: Task; run?: undefined }
)) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const work = run ?? task;
  if (work.finishedAt)
    return (
      <Button
        variant="outline"
        size={size}
        className={className}
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void perform("work.reopen", { id: work.id })
            .catch(() => {})
            .finally(() => setBusy(false));
        }}
      >
        <RotateCcw aria-hidden="true" />
        Reopen
      </Button>
    );
  return (
    <>
      <Button
        size={size}
        variant={variant}
        className={className}
        onClick={() => setOpen(true)}
      >
        <FolderCheck aria-hidden="true" />
        Mark as done
      </Button>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Mark this work as done"
        description="It moves to the finished part of your library, in a folder of its own. Nothing is deleted, and you can reopen it at any time."
      >
        {open && (
          <FinishForm
            index={index}
            run={run}
            task={task}
            perform={perform}
            onClose={() => setOpen(false)}
            onFinished={onFinished}
          />
        )}
      </FormDialog>
    </>
  );
}

function FinishForm({
  index,
  run,
  task,
  perform,
  onClose,
  onFinished,
}: {
  index: RecordIndex;
  run?: WorkflowRun;
  task?: Task;
  perform: Perform;
  onClose: () => void;
  onFinished?: () => void;
}) {
  const [name, setName] = useState(run ? workTitle(index, run) : "");
  const [cancel, setCancel] = useState(false);
  const [download, setDownload] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const id = (run ?? task)!.id;
  const open = run && openWork(index.data, run);
  const files = run
    ? (index.artifactsByRun.get(run.id)?.length ?? 0)
    : index.data.artifacts.filter((file) => file.taskId === id).length;
  const left =
    open &&
    [
      open.assignments > 0 && plural(open.assignments, "assignment"),
      open.approvals > 0 &&
        plural(
          open.approvals,
          "approval waiting for you",
          "approvals waiting for you",
        ),
    ]
      .filter(Boolean)
      .join(" and ");
  const released = run && runRelease(index, run).available;

  async function finish(event: React.FormEvent) {
    event.preventDefault();
    if (open && !cancel)
      return setError("Confirm that the open work can be cancelled first.");
    setSaving(true);
    setError("");
    try {
      await perform("work.finish", {
        id,
        ...(run && name.trim() && { name: name.trim() }),
        ...(open && { cancelOpenWork: true }),
      });
      if (download) {
        const link = document.createElement("a");
        link.href = folderHref(id);
        link.download = "";
        link.click();
      }
      onClose();
      onFinished?.();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "This was not saved.",
      );
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void finish(event)} className="space-y-5">
      {run ? (
        <FormField
          label="Folder name"
          help="Used in your library and for the downloaded folder."
        >
          <Input
            value={name}
            maxLength={120}
            required
            onChange={(event) => setName(event.target.value)}
          />
        </FormField>
      ) : (
        <p className="font-medium wrap-anywhere">{plainTitle(task!.title)}</p>
      )}
      <p className="text-sm text-muted-foreground">
        {files
          ? `The folder holds ${plural(files, "file")}, every earlier version and the review notes.`
          : "No files were saved, so the folder only holds a summary."}{" "}
        {run &&
          !released &&
          "Marking it as done does not approve the files. They stay unreleased."}
      </p>
      {open && (
        <div className="rounded-lg bg-warning-muted p-3 text-sm text-warning">
          <p className="font-medium">
            {left
              ? `Still open: ${left}.`
              : "This run never reached its last stage."}
          </p>
          <CheckField
            className="mt-2"
            checked={cancel}
            onCheckedChange={(value) => {
              setCancel(value === true);
              setError("");
            }}
            label={
              left
                ? "Cancel what is still open and finish"
                : "Close the run where it is"
            }
          />
        </div>
      )}
      <CheckField
        checked={download}
        onCheckedChange={(value) => setDownload(value === true)}
        label="Download the folder to this computer"
      />
      <FormActions error={error}>
        <Button type="button" variant="ghost" onClick={onClose}>
          Keep working on it
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving" : "Mark as done"}
        </Button>
      </FormActions>
    </form>
  );
}
