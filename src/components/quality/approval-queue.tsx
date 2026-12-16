"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowDownToLine,
  Check,
  Clock3,
  FileCheck2,
  FileText,
  History,
  X,
} from "lucide-react";
import type {
  Approval,
  ArtifactRevision,
  Snapshot,
  SnapshotArtifact,
} from "@/lib/contracts";
import { action, useCompany } from "@/lib/client";
import {
  artifactPreviewHref,
  artifactVersionUrl,
  savedRevisionUrl,
} from "@/lib/artifact-url";
import { archiveHref, plainTitle } from "@/lib/run-archive";
import { recordHref } from "@/lib/workspace-search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import { FormField } from "../common/form";
import { EmptyState, Panel } from "../common/layout";
import { Segmented } from "../common/segmented";
import { StatusBadge } from "../common/status";

function approvalSources(data: Snapshot) {
  return {
    files: new Map(data.artifacts.map((file) => [file.id, file])),
    tasks: new Map(data.tasks.map((task) => [task.id, task])),
    runs: new Map(data.runs.map((run) => [run.id, run])),
  };
}

const timestamp = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
function ApprovalTime({ value }: { value: string }) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : (
    <time dateTime={value}>{timestamp.format(date)}</time>
  );
}

function approvalFileVersion(
  approval: Approval,
  file: SnapshotArtifact,
  versions: readonly ArtifactRevision[],
) {
  const hash = approval.artifactHashes?.[file.id];
  if (!hash) return;
  const version = approval.artifactVersions?.[file.id];
  if (approval.artifactVersions && version === undefined) return;
  if (approval.status === "pending") {
    if (
      file.hash === hash &&
      (version === undefined || file.version === version)
    ) {
      return { id: file.id, version: file.version, hash };
    }
    return;
  }
  // Older approvals stored only a hash. Two revisions can contain identical bytes.
  if (version === undefined && versions.length !== file.version) return;
  const matches = versions.filter(
    (revision) =>
      revision.hash === hash &&
      (version === undefined || revision.version === version),
  );
  if (matches.length === 1) return { id: file.id, ...matches[0] };
}

export default function ApprovalQueue({
  data,
  versionsByFile,
  className,
  runId,
}: {
  data: Snapshot;
  versionsByFile: ReadonlyMap<string, readonly ArtifactRevision[]>;
  className?: string;
  /** Show every decision on one run instead of the company queue. */
  runId?: string;
}) {
  const params = useSearchParams();
  const view = params.get("view") === "history" ? "history" : "pending";
  function setView(next: "pending" | "history") {
    if (view === next) return;
    const url = new URL(window.location.href);
    if (next === "pending") url.searchParams.delete("view");
    else url.searchParams.set("view", "history");
    window.history.pushState(null, "", url);
  }
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const inFlight = useRef(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const sources = useMemo(() => approvalSources(data), [data]);
  const { pending, history } = useMemo(() => {
    const relevant = runId
      ? data.approvals.filter((record) => record.runId === runId)
      : data.approvals;
    const pending = relevant.filter((record) => record.status === "pending");
    const history = relevant
      .filter((record) => record.status !== "pending")
      .sort((a, b) =>
        (b.invalidatedAt || b.resolvedAt || b.createdAt).localeCompare(
          a.invalidatedAt || a.resolvedAt || a.createdAt,
        ),
      );
    return { pending, history };
  }, [data.approvals, runId]);
  const records = runId
    ? [...pending, ...history]
    : view === "pending"
      ? pending
      : history;

  async function decide(approval: Approval, approved: boolean) {
    if (inFlight.current || approval.status !== "pending") return;
    inFlight.current = true;
    setBusyId(approval.id);
    setFeedback(null);
    try {
      const result: Approval = await action("approval.resolve", {
        id: approval.id,
        approved,
        reason: (notes[approval.id] ?? "").trim(),
      });
      if (result.status === "invalidated") {
        setFeedback({
          message:
            result.reason ||
            "The approval was invalidated. Check its history for details.",
          error: true,
        });
      } else {
        setFeedback({
          message: `${approval.title} was ${result.status}.`,
          error: false,
        });
      }
      setNotes((current) => {
        const updated = { ...current };
        delete updated[approval.id];
        return updated;
      });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error
            ? error.message
            : "The decision could not be saved.",
        error: true,
      });
      void useCompany.getState().refresh({ force: true });
    } finally {
      inFlight.current = false;
      setBusyId(null);
    }
  }

  const list = (
    <>
      {feedback && (
        <div
          className={cn(
            "border-b px-4 py-2.5",
            feedback.error
              ? "bg-destructive-muted text-destructive"
              : "bg-success-muted text-success",
          )}
          role={feedback.error ? "alert" : "status"}
        >
          {feedback.message}
        </div>
      )}
      <div className="divide-y">
        {records.map((approval) => (
          <ApprovalRecord
            key={approval.id}
            approval={approval}
            sources={sources}
            versionsByFile={versionsByFile}
            note={notes[approval.id] ?? ""}
            onNote={(text) =>
              setNotes((current) => ({ ...current, [approval.id]: text }))
            }
            busy={busyId === approval.id}
            locked={busyId !== null}
            onDecide={(approved) => void decide(approval, approved)}
          />
        ))}
      </div>
    </>
  );
  if (runId)
    return records.length ? (
      <div className={className}>{list}</div>
    ) : (
      <p className={cn("px-4 py-3 text-muted-foreground", className)}>
        No founder approval has been requested for this run.
      </p>
    );
  return (
    <Panel
      id="founder-approvals"
      aria-label="Founder approval queue"
      title="Founder approvals"
      className={className}
      bodyClassName="overflow-y-auto"
      actions={
        <Segmented
          label="Approval view"
          className="max-w-full flex-wrap"
          value={view}
          onChange={setView}
          options={[
            { value: "pending", label: "Pending", count: pending.length },
            { value: "history", label: "History", count: history.length },
          ]}
        />
      }
    >
      {list}
      {records.length === 0 && (
        <EmptyState
          className="bg-linear-to-b from-chart-1/5 to-transparent **:data-[slot=empty-icon]:bg-chart-1/15 **:data-[slot=empty-icon]:text-warning"
          icon={view === "pending" ? FileCheck2 : History}
          title={
            view === "pending"
              ? "Nothing waiting on your decision"
              : "No approval history yet"
          }
          description={
            view === "pending"
              ? "Assignments and workflow gates that require your approval will appear here."
              : "Approved, rejected and invalidated requests appear here."
          }
        >
          {view === "pending" && history.length > 0 && (
            <Button
              variant="outline"
              onClick={(event) => {
                event.currentTarget
                  .closest("section")
                  ?.querySelector<HTMLElement>("[aria-pressed=false]")
                  ?.focus();
                setView("history");
              }}
            >
              <History aria-hidden="true" /> View past decisions
            </Button>
          )}
        </EmptyState>
      )}
    </Panel>
  );
}

function ApprovalRecord({
  approval,
  sources,
  versionsByFile,
  note,
  onNote,
  busy,
  locked,
  onDecide,
}: {
  approval: Approval;
  sources: ReturnType<typeof approvalSources>;
  versionsByFile: ReadonlyMap<string, readonly ArtifactRevision[]>;
  note: string;
  onNote: (text: string) => void;
  busy: boolean;
  locked: boolean;
  onDecide: (approved: boolean) => void;
}) {
  const files = approval.artifactIds.map((id) => {
    const file = sources.files.get(id);
    const identity =
      file && approvalFileVersion(approval, file, versionsByFile.get(id) ?? []);
    return { id, file, identity };
  });
  const assignment = approval.taskId
    ? sources.tasks.get(approval.taskId)
    : undefined;
  const run = approval.runId ? sources.runs.get(approval.runId) : undefined;
  const simulated =
    assignment?.simulated ||
    run?.simulated ||
    files.some(({ file }) => file?.simulated);
  const isPending = approval.status === "pending";
  return (
    <article
      data-slot="approval"
      id={`approval-${approval.id}`}
      aria-label={approval.title}
      className="scroll-mt-20 space-y-3 p-4 target:bg-selected"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="font-semibold tracking-tight wrap-anywhere">
            {plainTitle(approval.title)}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            Requested <ApprovalTime value={approval.createdAt} />
          </p>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 empty:hidden">
            {assignment && (
              <Link
                className="text-link hover:underline"
                href={recordHref("task", assignment.id)}
              >
                Open assignment
              </Link>
            )}
            {run && (
              <Link
                className="text-link hover:underline"
                href={archiveHref(run.id)}
              >
                Open run
              </Link>
            )}
          </p>
        </div>
        {isPending ? (
          <StatusBadge tone="warn">
            <Clock3 aria-hidden="true" />
            Pending
          </StatusBadge>
        ) : (
          <StatusBadge
            tone={approval.status === "approved" ? "good" : "bad"}
            className="capitalize"
          >
            {approval.status}
          </StatusBadge>
        )}
      </div>
      {simulated && (
        <Badge variant="outline" className="h-auto whitespace-normal">
          {approval.taskId
            ? "Simulated assignment"
            : "Simulated workflow, not genuine business output"}
        </Badge>
      )}
      <ul className="divide-y rounded-lg border bg-muted/30 empty:hidden">
        {files.map(({ id, file, identity }) => (
          <li key={id} className="flex min-h-9 items-center gap-2 pl-3">
            {file && identity ? (
              <>
                <FileText
                  aria-hidden="true"
                  className="size-4 shrink-0 text-link"
                />
                <Link
                  className="min-w-0 flex-1 py-2.5 text-[0.8125rem] font-medium wrap-anywhere hover:text-link hover:underline"
                  href={artifactPreviewHref(identity)}
                >
                  {plainTitle(file.title)}, version {identity.version}
                </Link>
                <Button asChild variant="ghost" size="icon">
                  <a
                    href={
                      identity.version === file.version
                        ? artifactVersionUrl(identity)
                        : savedRevisionUrl(identity)
                    }
                    aria-label={`Download ${file.title}, version ${identity.version}`}
                    title={`Download version ${identity.version}`}
                  >
                    <ArrowDownToLine />
                  </a>
                </Button>
              </>
            ) : (
              <span className="py-2 pr-3 wrap-anywhere text-warning">
                {file ? plainTitle(file.title) : id}: Recorded version
                unavailable
              </span>
            )}
          </li>
        ))}
      </ul>
      {isPending ? (
        <div className="flex flex-wrap items-center gap-2">
          <details className="min-w-0 flex-1 basis-40 open:basis-full">
            <summary className="w-fit text-[0.8125rem] font-medium text-muted-foreground hover:text-foreground touch:py-3">
              Add a decision note
            </summary>
            <FormField label="Decision note (optional)" className="mt-2">
              <Textarea
                rows={2}
                maxLength={5000}
                value={note}
                disabled={busy}
                onChange={(event) => onNote(event.target.value)}
              />
            </FormField>
          </details>
          <div className="ml-auto flex flex-wrap gap-2" aria-busy={busy}>
            <Button
              variant="outline"
              type="button"
              disabled={locked}
              onClick={() => onDecide(false)}
            >
              <X aria-hidden="true" /> Reject
            </Button>
            <Button
              type="button"
              disabled={locked}
              onClick={() => onDecide(true)}
            >
              <Check aria-hidden="true" /> Approve
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-1 text-muted-foreground">
          {approval.invalidatedAt ? (
            <p>
              Invalidated <ApprovalTime value={approval.invalidatedAt} />
            </p>
          ) : approval.resolvedAt && approval.status !== "invalidated" ? (
            <p>
              Resolved <ApprovalTime value={approval.resolvedAt} />
            </p>
          ) : null}
          {approval.reason && (
            <p className="whitespace-pre-wrap wrap-anywhere text-foreground">
              {approval.reason}
            </p>
          )}
          {approval.priorDecision && (
            <div className="mt-2 rounded-lg bg-muted px-3 py-2">
              <p className="font-medium text-foreground">
                Previously {approval.priorDecision.status}
              </p>
              {approval.priorDecision.resolvedAt && (
                <p className="text-xs">
                  <ApprovalTime value={approval.priorDecision.resolvedAt} />
                </p>
              )}
              {approval.priorDecision.reason && (
                <p className="mt-1 whitespace-pre-wrap wrap-anywhere">
                  {approval.priorDecision.reason}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
