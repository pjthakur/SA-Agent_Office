"use client";
import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import type { SnapshotArtifact, WorkflowRun } from "@/lib/contracts";
import { artifactPreviewHref } from "@/lib/artifact-url";
import { plural, when } from "@/lib/format";
import {
  archiveHref,
  employeeName,
  plainTitle,
  runFailure,
  runStages,
  shortId,
  taskOutcome,
  type Attempt,
  type FileVersion,
  type RecordIndex,
  type ReviewRound,
  type Stage,
  type TaskThread,
} from "@/lib/run-archive";
import { cn } from "@/lib/cn";
import { RecordStatus, StageStatus, StatusBadge } from "../common/status";
import { Findings, verdicts } from "../quality/review-record";

const linkClass =
  "inline-flex min-h-6 items-center text-link hover:underline touch:min-h-11";
// Title and status share the first line. The details sit under the title in a
// narrow column and move between the two once the column is wide enough.
const rowClass =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2 hover:bg-muted/60 touch:min-h-11 @xl:grid-cols-[minmax(0,1fr)_auto_auto]";
const rowDetail =
  "col-start-1 row-start-2 text-xs text-muted-foreground @xl:col-start-2 @xl:row-start-1";
const rowStatus = "col-start-2 row-start-1 justify-self-end @xl:col-start-3";

/** Your decision on these exact bytes, if there was one. */
function decisionOn(
  index: RecordIndex,
  file: SnapshotArtifact,
  version: FileVersion,
) {
  const approval = (index.approvalsByRun.get(file.runId ?? "") ?? []).findLast(
    (item) =>
      item.artifactIds.includes(file.id) &&
      item.artifactHashes[file.id] === version.hash,
  );
  switch (approval?.status) {
    case "approved":
      return { label: "Approved by you", tone: "good" as const };
    case "rejected":
      return { label: "Rejected by you", tone: "bad" as const };
    case "pending":
      return { label: "Waiting for your decision", tone: "warn" as const };
    default:
      return null;
  }
}

export function VersionLink({
  file,
  version,
  children,
}: {
  file: Pick<SnapshotArtifact, "id">;
  version: { version: number; hash: string };
  children?: ReactNode;
}) {
  return (
    <Link
      className={linkClass}
      href={artifactPreviewHref({
        id: file.id,
        version: version.version,
        hash: version.hash,
      })}
    >
      {children ?? `Version ${version.version}`}
    </Link>
  );
}

function AttemptList({ attempts }: { attempts: Attempt[] }) {
  if (!attempts.length)
    return <p className="text-muted-foreground">This task has not started.</p>;
  return (
    <ol className="divide-y rounded-lg border">
      {attempts.map((attempt) => (
        <li key={attempt.number} className="space-y-1 px-3 py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Attempt {attempt.number}</span>
            <StatusBadge tone={attempt.tone}>{attempt.label}</StatusBadge>
            {attempt.startedAt && (
              <span className="text-xs text-muted-foreground">
                {when(attempt.startedAt)}
                {attempt.endedAt && ` to ${when(attempt.endedAt)}`}
              </span>
            )}
          </div>
          {attempt.message && (
            <p className="wrap-anywhere text-muted-foreground">
              {attempt.message}
            </p>
          )}
          {attempt.rules.length > 0 && <RuleList rules={attempt.rules} />}
        </li>
      ))}
    </ol>
  );
}

function RuleList({ rules }: { rules: string[] }) {
  return (
    <ul className="list-disc space-y-0.5 pl-4 wrap-anywhere">
      {rules.map((rule) => (
        <li key={rule}>{rule}</li>
      ))}
    </ul>
  );
}

const sources = {
  original: "Original",
  correction: "Correction",
  retry: "Retry",
  edit: "Edited",
};

function VersionList({
  index,
  file,
  versions,
}: {
  index: RecordIndex;
  file: SnapshotArtifact;
  versions: FileVersion[];
}) {
  return (
    <ul className="divide-y rounded-lg border">
      {versions.map((version) => {
        const decision = decisionOn(index, file, version);
        const defects = version.reviews.flatMap((review) => review.defects);
        return (
          <li key={version.version} className="space-y-1.5 px-3 py-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <VersionLink file={file} version={version} />
              <span>
                {sources[version.source]}
                {version.task &&
                  ` by ${employeeName(index, version.task.employeeId)}`}
              </span>
              <span className="text-xs text-muted-foreground">
                {version.at && `${when(version.at)}, `}
                <code className="font-mono">{version.hash.slice(0, 8)}</code>
              </span>
              <span className="ml-auto">
                {decision ? (
                  <StatusBadge tone={decision.tone}>
                    {decision.label}
                  </StatusBadge>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Not approved
                  </span>
                )}
              </span>
            </div>
            {version.reviews.length > 0 && (
              <details>
                <summary className="w-fit text-muted-foreground hover:text-foreground touch:py-3">
                  {version.reviews
                    .map(
                      (review) =>
                        `${verdicts[review.verdict].label} by ${employeeName(index, review.reviewerId)}`,
                    )
                    .join(", ")}
                  {defects.length > 0 &&
                    `, ${plural(defects.length, "finding")}`}
                </summary>
                <ul className="mt-2 space-y-3">
                  {version.reviews.map((review) => (
                    <li key={review.id} className="wrap-anywhere">
                      <p>
                        <span className="font-medium">
                          {employeeName(index, review.reviewerId)}
                        </span>
                        : {review.summary}
                      </p>
                      {review.defects.length > 0 && (
                        <Findings defects={review.defects} />
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="mb-1.5 text-xs font-medium text-muted-foreground">
        {title}
      </h4>
      {children}
    </section>
  );
}

/** An assignment, its retries and every correction to the same file. */
export function ThreadDetail({
  index,
  thread,
}: {
  index: RecordIndex;
  thread: TaskThread;
}) {
  const { task, file, versions, attempts, corrections } = thread;
  return (
    <div className="space-y-4 px-3 pt-2 pb-4 sm:pl-8">
      {task.error && (
        <p className="wrap-anywhere text-destructive">{task.error}</p>
      )}
      <Part title="Attempts">
        <AttemptList attempts={attempts} />
      </Part>
      {file && (
        <Part title={`File versions of ${plainTitle(file.title)}`}>
          <VersionList index={index} file={file} versions={versions} />
        </Part>
      )}
      {corrections.length > 0 && (
        <Part title="Corrections to this task">
          <ul className="divide-y rounded-lg border">
            {corrections.map((correction) => {
              const outcome = taskOutcome(index, correction.task);
              const extra = correction.attempts.length > 1;
              return (
                <li
                  key={correction.task.id}
                  id={`task-${correction.task.id}`}
                  className="scroll-mt-16 space-y-1.5 px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1 basis-48">
                      {correction.from
                        ? `Version ${correction.from}${correction.to ? ` to ${correction.to}` : ""}`
                        : "Correction"}
                      {correction.requestedBy &&
                        `, requested at ${correction.requestedBy.label}`}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {employeeName(index, correction.task.employeeId)},{" "}
                      {shortId(correction.task.id)}
                    </span>
                    <StatusBadge tone={outcome.tone}>
                      {outcome.label}
                    </StatusBadge>
                  </div>
                  {(extra || correction.task.status !== "completed") && (
                    <AttemptList attempts={correction.attempts} />
                  )}
                </li>
              );
            })}
          </ul>
        </Part>
      )}
      <p>
        <Link
          className={linkClass}
          href={`/tasks/${encodeURIComponent(task.id)}`}
        >
          Open the full assignment
        </Link>
      </p>
    </div>
  );
}

function ThreadRow({
  index,
  thread,
  open,
}: {
  index: RecordIndex;
  thread: TaskThread;
  open: boolean;
}) {
  const { task, versions, corrections, attempts } = thread;
  const outcome = taskOutcome(index, task);
  return (
    <details
      id={`task-${task.id}`}
      data-slot="archive-task"
      open={open}
      className="scroll-mt-16"
    >
      <summary
        className={cn(rowClass, open && "bg-selected hover:bg-selected")}
      >
        <span className="min-w-0 font-medium text-balance wrap-anywhere">
          {plainTitle(task.title)}
        </span>
        <span className={rowDetail}>
          {[
            employeeName(index, task.employeeId),
            shortId(task.id),
            attempts.length > 1 && plural(attempts.length, "attempt"),
            versions.length > 1 && plural(versions.length, "version"),
            corrections.length > 0 && plural(corrections.length, "correction"),
          ]
            .filter(Boolean)
            .join(", ")}
        </span>
        <span className={rowStatus}>
          <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
        </span>
      </summary>
      <ThreadDetail index={index} thread={thread} />
    </details>
  );
}

function RoundRow({
  index,
  round,
  open,
  only,
}: {
  index: RecordIndex;
  round: ReviewRound;
  open: boolean;
  only: boolean;
}) {
  const reviews = round.reviews.flatMap((item) => item.verdicts);
  const refused = reviews.filter((review) => review.verdict !== "pass").length;
  return (
    <details
      id={`round-${round.reviews[0].task.id}`}
      data-slot="archive-round"
      open={open}
    >
      <summary
        className={cn(rowClass, open && "bg-selected hover:bg-selected")}
      >
        <span className="min-w-0 font-medium">
          {only ? "Review" : `Round ${round.number}`} by{" "}
          {round.reviews
            .map(({ task }) => employeeName(index, task.employeeId))
            .join(", ")}
        </span>
        <span className={rowDetail}>
          {plural(reviews.length, "file check")}
        </span>
        <span className={rowStatus}>
          <StatusBadge tone={refused ? "bad" : "neutral"}>
            {refused
              ? `${refused} rejected`
              : reviews.length
                ? "All passed"
                : "No verdict"}
          </StatusBadge>
        </span>
      </summary>
      <div className="space-y-4 px-3 pt-2 pb-4 sm:pl-8">
        {round.reviews.map(({ task, attempts, verdicts: given }) => {
          const outcome = taskOutcome(index, task);
          return (
            <section
              key={task.id}
              id={`task-${task.id}`}
              className="scroll-mt-16 space-y-1.5"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h4 className="font-medium">
                  {employeeName(index, task.employeeId)}
                </h4>
                <span className="text-xs text-muted-foreground">
                  {shortId(task.id)}
                </span>
                <StatusBadge tone={outcome.tone}>{outcome.label}</StatusBadge>
              </div>
              {(attempts.length > 1 || !given.length) && (
                <AttemptList attempts={attempts} />
              )}
              {given.length > 0 && (
                <ul className="divide-y rounded-lg border">
                  {given.map((review) => {
                    const file = index.artifacts.get(review.artifactId);
                    const verdict = verdicts[review.verdict];
                    return (
                      <li key={review.id} className="space-y-1 px-3 py-2">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="min-w-0 flex-1 basis-52 wrap-anywhere">
                            {file ? plainTitle(file.title) : review.artifactId}
                          </span>
                          <VersionLink
                            file={{ id: review.artifactId }}
                            version={{
                              version: review.artifactVersion,
                              hash: review.artifactHash,
                            }}
                          />
                          <StatusBadge tone={verdict.tone}>
                            {verdict.label}
                          </StatusBadge>
                        </div>
                        {review.defects.length > 0 && (
                          <details>
                            <summary className="w-fit text-muted-foreground hover:text-foreground touch:py-3">
                              {plural(review.defects.length, "finding")}
                            </summary>
                            <Findings defects={review.defects} />
                          </details>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </details>
  );
}

const inThread = (thread: TaskThread, id?: string) =>
  !!id &&
  (thread.task.id === id ||
    thread.corrections.some((item) => item.task.id === id));
const inRound = (round: ReviewRound, id?: string) =>
  !!id && round.reviews.some((item) => item.task.id === id);

function stageNote(stage: Stage) {
  if (stage.node.type === "start") return "The brief was accepted.";
  if (stage.node.type === "end") return "The run finished here.";
  if (stage.node.type === "validation")
    return stage.status === "completed"
      ? "The automatic checks passed."
      : "The automatic checks have not passed.";
  return "No tasks were recorded for this stage.";
}

/** Stage, then task, then its attempts, versions, corrections and findings. */
export function RunStages({
  index,
  run,
  taskId,
  stages,
}: {
  index: RecordIndex;
  run: WorkflowRun;
  taskId?: string;
  /** The console can narrow the same evidence to one chosen stage. */
  stages?: readonly Stage[];
}) {
  const root = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (taskId)
      root.current
        ?.querySelector(`#task-${CSS.escape(taskId)}`)
        ?.scrollIntoView({ block: "start" });
  }, [run.id, taskId]);
  return (
    <ol
      ref={root}
      className="@container space-y-4"
      aria-label="Workflow stages"
    >
      {(stages ?? runStages(index, run)).map((stage) => {
        const empty =
          !stage.threads.length &&
          !stage.rounds.length &&
          !stage.files.length &&
          !stage.approvals.length;
        return (
          <li key={stage.node.id} data-slot="archive-stage">
            <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="font-semibold">{plainTitle(stage.node.label)}</h3>
              <StageStatus status={stage.status} />
            </div>
            {stage.error && (
              <p className="mb-1.5 wrap-anywhere text-destructive">
                {plainTitle(stage.error)}
              </p>
            )}
            {empty ? (
              stage.status !== "pending" && (
                <p className="text-muted-foreground">{stageNote(stage)}</p>
              )
            ) : (
              <div className="divide-y overflow-hidden rounded-lg border">
                {stage.threads.map((thread) => (
                  <ThreadRow
                    key={thread.task.id}
                    index={index}
                    thread={thread}
                    open={inThread(thread, taskId)}
                  />
                ))}
                {stage.rounds.map((round) => (
                  <RoundRow
                    key={round.number}
                    index={index}
                    round={round}
                    only={stage.rounds.length === 1}
                    open={inRound(round, taskId)}
                  />
                ))}
                {stage.files.map((file) => (
                  <div key={file.id} className={rowClass}>
                    <span className="min-w-0 text-balance wrap-anywhere">
                      {plainTitle(file.title)}
                    </span>
                    <span className={cn(rowDetail, "text-sm")}>
                      <VersionLink file={file} version={file} />
                    </span>
                    <span className={rowStatus}>
                      <RecordStatus status={file.status} />
                    </span>
                  </div>
                ))}
                {stage.approvals.map((approval) => (
                  <div key={approval.id} className="space-y-1.5 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="min-w-0 flex-1 basis-52">
                        Requested {when(approval.createdAt)}
                        {approval.resolvedAt &&
                          `, decided ${when(approval.resolvedAt)}`}
                      </span>
                      <RecordStatus status={approval.status} />
                    </div>
                    {approval.reason && (
                      <p className="wrap-anywhere text-muted-foreground">
                        {approval.reason}
                      </p>
                    )}
                    <ul className="space-y-0.5">
                      {approval.artifactIds.map((id) => {
                        const file = index.artifacts.get(id);
                        const version =
                          approval.artifactVersions?.[id] ?? file?.version;
                        return (
                          <li key={id} className="flex flex-wrap gap-x-3">
                            <span className="wrap-anywhere">
                              {file ? plainTitle(file.title) : id}
                            </span>
                            {version && (
                              <VersionLink
                                file={{ id }}
                                version={{
                                  version,
                                  hash: approval.artifactHashes[id],
                                }}
                              />
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {approval.status === "pending" && (
                      <Link
                        className={linkClass}
                        href={`/approvals#approval-${approval.id}`}
                      >
                        Review and decide
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Which check stopped the run, who owns each file, and the rule it broke. */
export function RunFailureNotice({
  index,
  run,
  className,
}: {
  index: RecordIndex;
  run: WorkflowRun;
  className?: string;
}) {
  const failure = runFailure(index, run);
  if (!failure) return null;
  return (
    <section
      data-slot="run-failure"
      aria-label="Why this run stopped"
      className={cn("rounded-lg border border-destructive/40 p-3", className)}
    >
      <h3 className="font-semibold text-destructive">
        Stopped at {plainTitle(failure.node?.label ?? "this stage")}
      </h3>
      <p className="mt-0.5 wrap-anywhere">{failure.message}</p>
      {failure.files.length > 0 && (
        <ul className="mt-3 divide-y border-t">
          {failure.files.map((item) => {
            const thread = item.file && index.tasks.get(item.file.taskId);
            const versions = item.file
              ? (index.reviewsByArtifact.get(item.file.id) ?? [])
              : [];
            const original = versions.find(
              (review) => review.artifactVersion === 1,
            );
            return (
              <li
                key={`${item.title}-${item.version}`}
                className="space-y-2 py-3 last:pb-0"
              >
                <p className="font-medium wrap-anywhere">
                  {plainTitle(item.title)}
                </p>
                <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1">
                  <dt className="text-muted-foreground">Owner</dt>
                  <dd>{employeeName(index, item.ownerId)}</dd>
                  <dt className="text-muted-foreground">Refused version</dt>
                  <dd className="flex flex-wrap gap-x-4">
                    {item.file ? (
                      <VersionLink
                        file={item.file}
                        version={{
                          version: item.version,
                          hash:
                            item.version === item.file.version
                              ? item.file.hash
                              : (versions.find(
                                  (review) =>
                                    review.artifactVersion === item.version,
                                )?.artifactHash ?? item.file.hash),
                        }}
                      />
                    ) : (
                      `Version ${item.version}`
                    )}
                    {item.file && original && item.version > 1 && (
                      <VersionLink
                        file={item.file}
                        version={{ version: 1, hash: original.artifactHash }}
                      >
                        Original, version 1
                      </VersionLink>
                    )}
                    {thread && (
                      <Link
                        className={linkClass}
                        href={archiveHref(run.id, { task: thread.id })}
                      >
                        All attempts
                      </Link>
                    )}
                  </dd>
                </dl>
                {item.rules.length > 0 && <RuleList rules={item.rules} />}
                {item.reviews.map((review) => (
                  <div key={review.id}>
                    <p className="wrap-anywhere text-muted-foreground">
                      {employeeName(index, review.reviewerId)}: {review.summary}
                    </p>
                    <Findings
                      defects={review.defects.filter(
                        (defect) => defect.severity !== "minor",
                      )}
                    />
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
