import type { Snapshot, Task } from "../../lib/contracts";
import { artifactPreviewHref } from "../../lib/artifact-url";
import { recordedArtifactVersions } from "../../lib/artifact-versions";

export type DeskRecords = Pick<
  Snapshot,
  "events" | "tasks" | "employees" | "artifacts" | "reviews"
>;
type Tone = "neutral" | "attention" | "success";

export interface DeskEvent {
  id: string;
  time: number;
  title: string;
  message: string;
  tone: Tone;
  task?: Task;
  simulated: boolean;
  duration?: number;
  file?: { title: string; href: string };
}

const eventTitles: Record<string, string> = {
  "task.created": "Assignment created",
  "task.queued": "Assignment queued",
  "task.held": "Assignment held",
  "task.priority_changed": "Queue priority changed",
  "task.started": "Attempt started",
  "task.retried": "Retry requested",
  "task.requeued": "Assignment requeued",
  "task.completed": "Assignment completed",
  "approval.requested": "Submitted for approval",
  "approval.approved": "Founder approved output",
  "approval.rejected": "Founder requested changes",
  "approval.invalidated": "Approval invalidated",
  "task.permission_revoked": "Permission revoked",
  "task.permission": "Permission blocked",
  "task.auth": "Sign-in required",
  "task.quota": "Subscription limit reached",
  "task.network": "Connection interrupted",
  "task.context": "Context limit reached",
  "task.runtime": "Execution failed",
  "task.cancelled": "Assignment cancelled",
  "task.timeout": "Attempt timed out",
  "task.lease_expired": "Worker lease expired",
  "task.paused": "Assignment paused",
  "artifact.created": "Output saved",
  "artifact.revised": "Output revised",
  "review.submitted": "Review submitted",
};
const interruptions = new Set([
  "approval.rejected",
  "approval.invalidated",
  "task.permission_revoked",
  "task.permission",
  "task.auth",
  "task.quota",
  "task.blocked",
  "task.network",
  "task.context",
  "task.runtime",
  "task.failed",
  "task.cancelled",
  "task.timeout",
  "task.lease_expired",
  "task.paused",
]);

/** A shared workflow alone does not establish that an event happened to this colleague. */
export function deskTimeline(
  employeeId: string,
  data: DeskRecords,
): DeskEvent[] {
  const tasks = new Map(
    data.tasks
      .filter((task) => task.employeeId === employeeId)
      .map((task) => [task.id, task]),
  );
  const files = new Map(data.artifacts.map((file) => [file.id, file]));
  const names = new Map(
    data.employees.map((employee) => [employee.id, employee.name]),
  );
  const reviewTasks = new Set<string>();
  const entries: DeskEvent[] = [];
  const versions = new Map<
    string,
    ReturnType<typeof recordedArtifactVersions>
  >();

  for (const review of data.reviews) {
    const file = files.get(review.artifactId);
    const reviewing = review.reviewerId === employeeId;
    if (!reviewing && file?.employeeId !== employeeId) continue;
    const time = Date.parse(review.createdAt);
    if (!Number.isFinite(time)) continue;
    const task = tasks.get(reviewing ? review.taskId : file!.taskId);
    if (reviewing) reviewTasks.add(review.taskId);
    let link: DeskEvent["file"];
    if (file) {
      const revisions =
        versions.get(file.id) ??
        recordedArtifactVersions(file, data.events, data.reviews);
      versions.set(file.id, revisions);
      if (
        revisions.some(
          (revision) =>
            revision.version === review.artifactVersion &&
            revision.hash === review.artifactHash,
        )
      ) {
        link = {
          title: `${file.title}, v${review.artifactVersion}`,
          href: artifactPreviewHref({
            id: file.id,
            version: review.artifactVersion,
            hash: review.artifactHash,
          }),
        };
      }
    }
    entries.push({
      id: `review-${review.id}`,
      time,
      title:
        review.verdict === "pass"
          ? "Review passed"
          : review.verdict === "blocked"
            ? "Review blocked"
            : "Review failed",
      message: `${names.get(review.reviewerId) ?? review.reviewerId}, ${review.score}/100. ${review.summary}`,
      tone: review.verdict === "pass" ? "success" : "attention",
      simulated: review.simulated,
      task,
      file: link,
    });
  }

  const events = data.events
    .filter((event) =>
      event.employeeId
        ? event.employeeId === employeeId
        : !!event.taskId && tasks.has(event.taskId),
    )
    .map((event) => ({ event, time: Date.parse(event.timestamp) }))
    .filter(({ time }) => Number.isFinite(time))
    .sort((a, b) => a.time - b.time);
  const starts = new Map<string, number>();
  const assigned = new Set<string>();
  for (const { event, time } of events) {
    const task = event.taskId ? tasks.get(event.taskId) : undefined;
    if (
      event.type === "review.submitted" &&
      event.taskId &&
      reviewTasks.has(event.taskId)
    )
      continue;
    const interrupted = interruptions.has(event.type);
    const completed = event.type === "task.completed";
    let duration: number | undefined;
    if (task) {
      if (event.type === "task.created" || event.type === "task.queued")
        assigned.add(task.id);
      if (event.type === "task.retried") starts.delete(task.id);
      if (event.type === "task.started") starts.set(task.id, time);
      if (completed || interrupted || event.type === "approval.requested") {
        const start = starts.get(task.id);
        if (start !== undefined) duration = time - start;
        starts.delete(task.id);
      }
    }
    const title = event.type.replace(/[._]/g, " ");
    entries.push({
      id: `event-${event.id}`,
      time,
      title:
        eventTitles[event.type] ??
        title.charAt(0).toUpperCase() + title.slice(1),
      message: event.message,
      tone: interrupted
        ? "attention"
        : completed || event.type === "approval.approved"
          ? "success"
          : "neutral",
      task,
      simulated: task?.simulated === true || event.metadata?.simulated === true,
      duration,
    });
  }

  // The task record retains its actual creation time when the bounded company event log rolls over.
  for (const task of tasks.values()) {
    if (assigned.has(task.id)) continue;
    const time = Date.parse(task.createdAt);
    if (!Number.isFinite(time)) continue;
    entries.push({
      id: `created-${task.id}`,
      time,
      title: "Assignment created",
      message: task.title,
      tone: "neutral",
      task,
      simulated: task.simulated,
    });
  }
  // Later appends win ties within the event log, including transitions in one transaction.
  return entries.reverse().sort((a, b) => b.time - a.time);
}

export function attemptDuration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  if (seconds < 1) return "Under 1s";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
