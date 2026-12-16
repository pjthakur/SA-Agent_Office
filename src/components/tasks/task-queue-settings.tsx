"use client";

import { useRef, useState } from "react";
import type { Task } from "../../lib/contracts";
import { action, useCompany } from "../../lib/client";
import {
  taskPriorityLabel,
  taskPriorityOptions,
} from "../../lib/task-priority";
import { Button } from "@/components/ui/button";
import { FormField, SelectField } from "../common/form";

export default function TaskQueueSettings({
  task,
  ended,
}: {
  task: Task;
  ended: boolean;
}) {
  const [draft, setDraft] = useState<{
    value: number;
    previous: number;
  } | null>(null);
  const priority = draft?.value ?? task.priority;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  if (ended || (task.status !== "queued" && task.status !== "held"))
    return (
      <>
        <p className="text-muted-foreground">
          Queue priority:{" "}
          <span className="text-foreground">
            {taskPriorityLabel(task.priority)}
          </span>
        </p>
        {error && (
          <p className="text-destructive" role="alert">
            {error}
          </p>
        )}
      </>
    );

  const changed = draft !== null && priority !== task.priority;
  async function save(mode?: "queue" | "hold") {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await action("task.queue", {
        id: task.id,
        mode,
        ...(changed ? { priority, expectedPriority: draft?.previous } : {}),
      });
      setDraft(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not update queue settings.",
      );
      setDraft(null);
      await useCompany.getState().refresh({ force: true });
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  return (
    <section
      className="flex flex-wrap items-end gap-2 rounded-lg bg-muted p-3"
      aria-label="Queue settings"
    >
      <FormField label="Queue priority" className="w-44">
        <SelectField
          value={priority}
          onChange={(event) =>
            setDraft({
              value: Number(event.target.value),
              previous: draft?.previous ?? task.priority,
            })
          }
          disabled={busy}
          options={taskPriorityOptions}
        />
      </FormField>
      {changed && (
        <Button type="button" disabled={busy} onClick={() => void save()}>
          Save priority
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => void save(task.status === "held" ? "queue" : "hold")}
      >
        {task.status === "held" ? "Queue now" : "Hold assignment"}
      </Button>
      {error && (
        <p className="w-full text-destructive" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
