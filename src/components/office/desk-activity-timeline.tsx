"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { recordHref } from "../../lib/workspace-search";
import type { Task } from "../../lib/contracts";
import {
  attemptDuration,
  deskTimeline,
  type DeskRecords,
} from "./desk-timeline";
import { Button } from "@/components/ui/button";
import { SelectField } from "../common/form";
import { plainTitle } from "@/lib/run-archive";

const pageSize = 4;
const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function DeskActivityTimeline({
  employeeId,
  currentTask,
  data,
}: {
  employeeId: string;
  currentTask?: Task;
  data: DeskRecords;
}) {
  const [scope, setScope] = useState<string | null>(null);
  const [limit, setLimit] = useState(pageSize);
  const entries = useMemo(
    () => deskTimeline(employeeId, data),
    [employeeId, data],
  );
  const assignments = useMemo(
    () =>
      data.tasks
        .filter((task) => task.employeeId === employeeId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [employeeId, data.tasks],
  );
  const selected =
    scope === null
      ? currentTask
      : assignments.find((task) => task.id === scope);
  const visible = selected
    ? entries.filter((entry) => entry.task?.id === selected.id)
    : entries;

  const linkClass = "block w-fit text-link wrap-anywhere hover:underline";
  return (
    <section className="space-y-2" aria-label="Activity timeline">
      <h4 className="text-xs font-medium text-muted-foreground">
        Activity timeline
      </h4>
      {assignments.length > 0 && (
        <>
          <SelectField
            aria-label="Timeline assignment"
            value={selected?.id ?? ""}
            onChange={(event) => {
              setScope(
                event.target.value === currentTask?.id
                  ? null
                  : event.target.value,
              );
              setLimit(pageSize);
            }}
          >
            <option value="">All activity</option>
            {assignments.map((task) => (
              <option key={task.id} value={task.id}>
                {task.id === currentTask?.id ? "Current: " : ""}
                {plainTitle(task.title)}
              </option>
            ))}
          </SelectField>
          {selected && selected.id !== currentTask?.id && (
            <Link className={linkClass} href={recordHref("task", selected.id)}>
              Open assignment
            </Link>
          )}
        </>
      )}
      {visible.length > 0 ? (
        <>
          <ol
            aria-label="Recorded activity, newest first"
            className="divide-y rounded-lg border"
          >
            {visible.slice(0, limit).map((entry) => (
              <li
                key={entry.id}
                data-tone={entry.tone}
                className="space-y-0.5 px-3 py-2"
              >
                <p className="text-xs text-muted-foreground">
                  <time dateTime={new Date(entry.time).toISOString()}>
                    {date.format(entry.time)}
                  </time>
                  {entry.simulated && ", simulation"}
                </p>
                <p className="font-medium">{plainTitle(entry.title)}</p>
                <p className="wrap-anywhere text-muted-foreground">
                  {entry.message}
                </p>
                {entry.duration !== undefined && (
                  <p className="text-xs text-muted-foreground">
                    Time in attempt: {attemptDuration(entry.duration)}
                  </p>
                )}
                {!selected && entry.task && (
                  <Link
                    className={linkClass}
                    href={recordHref("task", entry.task.id)}
                  >
                    {plainTitle(entry.task.title)}
                  </Link>
                )}
                {entry.file && (
                  <Link className={linkClass} href={entry.file.href}>
                    {plainTitle(entry.file.title)}
                  </Link>
                )}
              </li>
            ))}
          </ol>
          {visible.length > limit && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLimit((count) => count + pageSize)}
            >
              Show earlier activity
            </Button>
          )}
        </>
      ) : (
        <p className="text-muted-foreground">
          No dated activity recorded for{" "}
          {selected ? "this assignment" : "this colleague"}.
        </p>
      )}
    </section>
  );
}
