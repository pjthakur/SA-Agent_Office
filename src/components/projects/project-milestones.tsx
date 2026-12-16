"use client";

import { plainTitle } from "@/lib/run-archive";
import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ChevronRight, Pencil, Plus, Unlink } from "lucide-react";
import { action } from "@/lib/client";
import type { Milestone, Task } from "@/lib/contracts";
import { recordHref } from "@/lib/workspace-search";
import { dateLong } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import { FormField, SelectField } from "../common/form";
import { FormActions, FormDialog } from "../common/form-dialog";
import { Panel } from "../common/layout";
import { RecordStatus, SimulatedBadge, StatusBadge } from "../common/status";

const statusLabels: Record<Milestone["status"], string> = {
  open: "Open",
  reached: "Reached",
  missed: "Missed",
  cancelled: "Cancelled",
};

// Compare calendar dates at local noon so a timezone offset never shifts a deadline.
function Deadline({ milestone }: { milestone: Milestone }) {
  if (!milestone.dueDate) return <span>No due date</span>;
  const due = new Date(milestone.dueDate + "T12:00:00");
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const late = milestone.status === "open" && due < today;
  const dueToday = milestone.status === "open" && Number(due) === Number(today);
  return (
    <time
      dateTime={milestone.dueDate}
      className={cn(late && "font-medium text-destructive")}
    >
      {late ? "Overdue" : dueToday ? "Due today" : "Due"},{" "}
      {dateLong(milestone.dueDate + "T12:00:00")}
    </time>
  );
}

export default function ProjectMilestones({
  projectId,
  milestones,
  tasks,
}: {
  projectId: string;
  milestones: Milestone[];
  tasks: Task[];
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editor, setEditor] = useState<Milestone | "new" | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  function openEditor(value: Milestone | "new", trigger: HTMLButtonElement) {
    opener.current = trigger;
    setEditor(value);
  }
  function closeEditor() {
    setEditor(null);
    requestAnimationFrame(() =>
      (opener.current?.isConnected ? opener.current : addButton.current)?.focus(
        { preventScroll: true },
      ),
    );
  }
  const ordered = [...milestones].sort(
    (a, b) =>
      Number(b.status === "open") - Number(a.status === "open") ||
      (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31") ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id),
  );
  return (
    <Panel
      id="project-milestones"
      role="region"
      aria-label="Milestones"
      title="Milestones"
      actions={
        <Button
          ref={addButton}
          type="button"
          size="sm"
          variant="outline"
          onClick={(event) => openEditor("new", event.currentTarget)}
        >
          <Plus aria-hidden /> Add milestone
        </Button>
      }
    >
      {!ordered.length ? (
        <p className="p-4 text-muted-foreground">
          Add a milestone to group assignments around a delivery date.
        </p>
      ) : (
        <ul className="divide-y">
          {ordered.map((milestone) => {
            const linked = tasks.filter(
              (task) => task.milestoneId === milestone.id,
            );
            const complete = linked.filter(
              (task) => task.status === "completed",
            ).length;
            const simulated = linked.filter((task) => task.simulated).length;
            const open = expanded === milestone.id;
            return (
              <li
                id={`milestone-${milestone.id}`}
                key={milestone.id}
                className="scroll-mt-20"
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-4 gap-y-2 px-4 py-2.5 md:grid-cols-[minmax(0,1fr)_6rem_14rem_auto]">
                  <button
                    type="button"
                    className="flex min-w-0 items-center gap-2 rounded-md text-left touch:min-h-11"
                    aria-expanded={open}
                    aria-controls={`assignments-${milestone.id}`}
                    aria-label={`Assignments for ${milestone.title}`}
                    onClick={() => setExpanded(open ? null : milestone.id)}
                  >
                    <ChevronRight
                      aria-hidden
                      className={cn("size-4 shrink-0", open && "rotate-90")}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {milestone.title}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        <Deadline milestone={milestone} />
                      </span>
                    </span>
                  </button>
                  <StatusBadge
                    tone={
                      milestone.status === "reached"
                        ? "good"
                        : milestone.status === "missed"
                          ? "bad"
                          : "neutral"
                    }
                  >
                    {statusLabels[milestone.status]}
                  </StatusBadge>
                  <div className="text-sm max-md:col-span-3 max-md:row-start-2 max-md:pl-6">
                    {linked.length ? (
                      <>
                        <div className="flex flex-wrap justify-between gap-x-3">
                          <Link
                            href={{
                              pathname: "/tasks",
                              query: { projectId, milestoneId: milestone.id },
                            }}
                            aria-label={`View assignments for ${milestone.title}, ${complete} of ${linked.length} complete`}
                            className="text-link hover:underline"
                          >
                            {complete} of {linked.length} complete
                          </Link>
                          {simulated > 0 && (
                            <span className="text-muted-foreground">
                              {simulated} simulated
                            </span>
                          )}
                        </div>
                        <Progress
                          className="mt-1.5"
                          value={(complete / linked.length) * 100}
                          aria-label={`Completion for ${milestone.title}`}
                        />
                      </>
                    ) : (
                      <span className="text-muted-foreground">
                        No assignments
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="max-md:col-start-3 max-md:row-start-1"
                    aria-label={`Edit ${milestone.title}`}
                    title="Edit milestone"
                    onClick={(event) =>
                      openEditor(milestone, event.currentTarget)
                    }
                  >
                    <Pencil aria-hidden />
                  </Button>
                </div>
                <div id={`assignments-${milestone.id}`} hidden={!open}>
                  {open && (
                    <Assignments
                      milestone={milestone}
                      milestones={milestones}
                      tasks={tasks}
                      linked={linked}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editor && (
        <MilestoneEditor
          projectId={projectId}
          milestone={editor === "new" ? undefined : editor}
          onClose={closeEditor}
        />
      )}
    </Panel>
  );
}

function Assignments({
  milestone,
  milestones,
  tasks,
  linked,
}: {
  milestone: Milestone;
  milestones: Milestone[];
  tasks: Task[];
  linked: Task[];
}) {
  const [selectedId, setSelectedId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const candidates = tasks.filter((task) => task.milestoneId !== milestone.id);
  const selected = candidates.find((task) => task.id === selectedId);
  async function assign(taskId: string, milestoneId: string | null) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await action("task.milestone", { id: taskId, milestoneId });
      setSelectedId("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The assignment could not be updated.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div
      className="space-y-3 border-t bg-muted/40 px-4 py-3 md:pl-10"
      aria-busy={busy || undefined}
    >
      {milestone.description && (
        <p className="max-w-[75ch] wrap-anywhere">{milestone.description}</p>
      )}
      {linked.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card">
          {linked.map((task) => (
            <li key={task.id} className="flex items-center gap-3 py-1.5 pl-3">
              <Link
                href={recordHref("task", task.id)}
                className="min-w-0 flex-1 truncate hover:underline"
              >
                {plainTitle(task.title)}
              </Link>
              {task.simulated && <SimulatedBadge />}
              <RecordStatus status={task.status} />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={busy}
                title="Remove from milestone"
                aria-label={`Remove ${task.title} from this milestone`}
                onClick={() => void assign(task.id, null)}
              >
                <Unlink aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {candidates.length > 0 ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (selected) void assign(selected.id, milestone.id);
          }}
        >
          <FormField label="Project assignment" className="w-full sm:w-96">
            <SelectField
              value={selected?.id ?? ""}
              onChange={(event) => setSelectedId(event.target.value)}
              disabled={busy}
            >
              <option value="">Choose an assignment</option>
              {candidates.map((task) => {
                const prior =
                  task.milestoneId &&
                  milestones.find((item) => item.id === task.milestoneId);
                return (
                  <option key={task.id} value={task.id}>
                    {plainTitle(task.title)}
                    {prior ? ` (in ${prior.title})` : ""}
                  </option>
                );
              })}
            </SelectField>
          </FormField>
          <Button type="submit" variant="outline" disabled={busy || !selected}>
            {selected?.milestoneId ? "Move here" : "Link assignment"}
          </Button>
        </form>
      ) : (
        !tasks.length && (
          <p className="text-muted-foreground">
            Create a project assignment to link it to this milestone.
          </p>
        )
      )}
      {error && (
        <p className="text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function MilestoneEditor({
  projectId,
  milestone,
  onClose,
}: {
  projectId: string;
  milestone?: Milestone;
  onClose: () => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const fields = new FormData(event.currentTarget);
    const title = String(fields.get("title") ?? "").trim();
    if (!confirmDelete && !title) {
      setError("Enter a milestone name.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (confirmDelete && milestone) {
        await action("milestone.delete", { id: milestone.id, projectId });
      } else {
        const values = {
          title,
          description: String(fields.get("description") ?? "").trim(),
          dueDate: String(fields.get("dueDate") ?? "") || null,
          status: String(fields.get("status") ?? "open"),
        };
        if (milestone) {
          // An independent change to another field survives this edit.
          const changed = Object.fromEntries(
            Object.entries(values).filter(
              ([key, value]) => value !== milestone[key as keyof typeof values],
            ),
          );
          if (Object.keys(changed).length) {
            await action("milestone.update", {
              projectId,
              id: milestone.id,
              ...changed,
            });
          }
        } else {
          await action("milestone.create", { projectId, ...values });
        }
      }
      onClose();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The milestone could not be saved.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <FormDialog
      open
      onOpenChange={(open) => {
        if (!open && !lock.current) onClose();
      }}
      title={
        confirmDelete
          ? "Delete milestone?"
          : milestone
            ? "Edit milestone"
            : "Add milestone"
      }
      description={
        confirmDelete
          ? `Removing “${milestone?.title}” keeps its assignments in this project.`
          : "Set a delivery date and track the assignments that contribute to it."
      }
    >
      <form onSubmit={submit} aria-busy={busy || undefined}>
        <fieldset
          disabled={busy || confirmDelete}
          hidden={confirmDelete}
          className="space-y-4"
        >
          <FormField label="Milestone name">
            <Input
              name="title"
              defaultValue={milestone?.title}
              required
              maxLength={200}
              autoFocus
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Due date">
              <Input
                type="date"
                name="dueDate"
                defaultValue={milestone?.dueDate ?? ""}
              />
            </FormField>
            <FormField label="Status">
              <SelectField
                name="status"
                defaultValue={milestone?.status ?? "open"}
                options={Object.entries(statusLabels).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
            </FormField>
          </div>
          <FormField label="Description">
            <Textarea
              name="description"
              rows={3}
              maxLength={5000}
              defaultValue={milestone?.description}
            />
          </FormField>
        </fieldset>
        <FormActions
          error={error}
          note={
            milestone && !confirmDelete ? (
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setConfirmDelete(true);
                }}
              >
                Delete…
              </Button>
            ) : undefined
          }
        >
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (confirmDelete) {
                setConfirmDelete(false);
                setError("");
              } else onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={confirmDelete ? "destructive" : "default"}
            disabled={busy}
          >
            {busy
              ? "Saving…"
              : confirmDelete
                ? "Delete milestone"
                : milestone
                  ? "Save changes"
                  : "Add milestone"}
          </Button>
        </FormActions>
      </form>
    </FormDialog>
  );
}
