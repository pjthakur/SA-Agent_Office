import { officeTaskIsRunning } from "../components/office/office-activity";
import { recordedArtifactVersions } from "./artifact-versions";
import type {
  Approval,
  Employee,
  Event,
  Project,
  Review,
  Snapshot,
  SnapshotArtifact,
  Task,
  WorkflowNode,
  WorkflowRun,
} from "./contracts";

/**
 * Read-only view over the company record. The archive, the console, workflow
 * history and the board's Closed summary all derive from these functions, so a
 * run or task cannot be described differently on two screens.
 */

export type Tone = "neutral" | "info" | "good" | "warn" | "bad";
export type OutcomeKey =
  | "running"
  | "held"
  | "paused"
  | "awaiting"
  | "approved"
  | "completed"
  | "failed"
  | "cancelled";
export interface Outcome {
  key: OutcomeKey;
  label: string;
  tone: Tone;
  detail?: string;
}

export interface RecordIndex {
  data: Snapshot;
  now: number;
  employees: Map<string, Employee>;
  projects: Map<string, Project>;
  tasks: Map<string, Task>;
  artifacts: Map<string, SnapshotArtifact>;
  tasksByRun: Map<string, Task[]>;
  artifactsByRun: Map<string, SnapshotArtifact[]>;
  reviewsByTask: Map<string, Review[]>;
  reviewsByArtifact: Map<string, Review[]>;
  approvalsByRun: Map<string, Approval[]>;
  eventsByTask: Map<string, Event[]>;
  latestByRun: Map<string, Event>;
  revisionTimes: Map<string, Map<number, string>>;
  /** Runs are never deleted, so each one keeps the number it started with. */
  runNumbers: Map<string, number>;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** One pass over each record list; every lookup afterwards is by id. */
export function indexRecords(data: Snapshot, now = Date.now()): RecordIndex {
  const index: RecordIndex = {
    data,
    now,
    employees: new Map(data.employees.map((item) => [item.id, item])),
    projects: new Map(data.projects.map((item) => [item.id, item])),
    tasks: new Map(data.tasks.map((item) => [item.id, item])),
    artifacts: new Map(data.artifacts.map((item) => [item.id, item])),
    tasksByRun: new Map(),
    artifactsByRun: new Map(),
    reviewsByTask: new Map(),
    reviewsByArtifact: new Map(),
    approvalsByRun: new Map(),
    eventsByTask: new Map(),
    latestByRun: new Map(),
    revisionTimes: new Map(),
    runNumbers: new Map(
      data.runs
        .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((run, position) => [run.id, position + 1]),
    ),
  };
  for (const task of data.tasks)
    if (task.runId) push(index.tasksByRun, task.runId, task);
  for (const file of data.artifacts)
    if (file.runId) push(index.artifactsByRun, file.runId, file);
  for (const review of data.reviews) {
    push(index.reviewsByTask, review.taskId, review);
    push(index.reviewsByArtifact, review.artifactId, review);
  }
  for (const approval of data.approvals)
    if (approval.runId) push(index.approvalsByRun, approval.runId, approval);
  for (const event of data.events) {
    if (event.taskId) push(index.eventsByTask, event.taskId, event);
    if (event.runId) index.latestByRun.set(event.runId, event);
    if (event.type !== "artifact.revised") continue;
    const { artifactId, previous } = event.metadata ?? {};
    const version = (previous as { version?: unknown } | undefined)?.version;
    if (typeof artifactId !== "string" || typeof version !== "number") continue;
    const times = index.revisionTimes.get(artifactId) ?? new Map();
    times.set(version + 1, event.timestamp);
    index.revisionTimes.set(artifactId, times);
  }
  return index;
}

/** Display form of generated titles such as "Production · 5 employees · 2/5". */
export function plainTitle(title: string): string {
  return (
    title
      .replace(/ · (\d+)\/(\d+)/g, " ($1 of $2)")
      // A bare head count after a stage name reads as part of the sentence.
      .replace(/ · \d+(?![\d/]| \w+ees?\b)/g, "")
      .replaceAll(" · ", ", ")
  );
}

/**
 * Several runs of one workflow share its name. Until a run has a name of its
 * own, the project says more about it.
 */
export function workTitle(index: RecordIndex, run: WorkflowRun): string {
  const project = index.projects.get(run.projectId ?? "");
  return plainTitle(
    project && run.name === run.snapshot.name ? project.name : run.name,
  );
}

export const workNumber = (index: RecordIndex, run: WorkflowRun) =>
  String(index.runNumbers.get(run.id) ?? 0).padStart(2, "0");

export function shortId(id: string): string {
  return `SA-${id.slice(-5).toUpperCase()}`;
}

export function employeeName(index: RecordIndex, id: string): string {
  return (
    index.employees.get(id)?.name ??
    (id === "system" ? "System workflow" : "Former employee")
  );
}

export function taskIsLive(index: RecordIndex, task: Task): boolean {
  const employee = index.employees.get(task.employeeId);
  const { settings, workerOnline } = index.data;
  return (
    !!employee &&
    officeTaskIsRunning(employee, task, {
      workerOnline,
      runtimeEnabled: settings.runtimeEnabled,
      billingConfirmed: settings.billingConfirmed,
      now: index.now,
    })
  );
}

const sentence = (value: string) =>
  value[0].toUpperCase() + value.slice(1).replaceAll("_", " ");

/** A lease the worker is not confirming is never called working. */
export function taskOutcome(
  index: RecordIndex,
  task: Task,
): { label: string; tone: Tone; detail?: string } {
  switch (task.status) {
    case "working":
      return taskIsLive(index, task)
        ? { label: "Working", tone: "info" }
        : {
            label: "Not confirmed",
            tone: "warn",
            detail:
              "Last recorded as working. The worker is not confirming it now.",
          };
    case "completed":
      return { label: "Completed", tone: "neutral" };
    case "awaiting_approval":
      return { label: "Awaiting approval", tone: "warn" };
    case "failed":
    case "blocked":
    case "quota_limited":
      return {
        label: task.failedCheck ? "Failed check" : sentence(task.status),
        tone: "bad",
      };
    default:
      return { label: sentence(task.status), tone: "neutral" };
  }
}

function failedNode(run: WorkflowRun): WorkflowNode | undefined {
  return run.snapshot.nodes.find((node) =>
    ["failed", "blocked"].includes(run.nodes[node.id]?.status),
  );
}

/** Why a run the record calls "running" is or is not moving right now. */
export function runOutcome(index: RecordIndex, run: WorkflowRun): Outcome {
  const { settings, workerOnline } = index.data;
  const node = failedNode(run);
  switch (run.status) {
    case "completed": {
      const approved = (index.approvalsByRun.get(run.id) ?? []).some(
        (item) => item.status === "approved",
      );
      return approved
        ? { key: "approved", label: "Approved", tone: "good" }
        : {
            key: "completed",
            label: "Completed, no approval",
            tone: "neutral",
            detail: "This workflow finished without a founder approval step.",
          };
    }
    case "awaiting_approval":
      return { key: "awaiting", label: "Awaiting your approval", tone: "warn" };
    case "failed":
      return {
        key: "failed",
        tone: "bad",
        label:
          node?.type === "audit"
            ? "Stopped at audit"
            : node?.type === "review"
              ? "Stopped at review"
              : node?.type === "approval"
                ? "Rejected by founder"
                : "Failed",
      };
    case "cancelled":
      return { key: "cancelled", label: "Cancelled", tone: "neutral" };
    case "paused":
      return {
        key: "paused",
        label: node ? "Paused, needs attention" : "Paused",
        tone: node ? "bad" : "warn",
      };
  }
  const tasks = index.tasksByRun.get(run.id) ?? [];
  if (tasks.some((task) => taskIsLive(index, task)))
    return { key: "running", label: "Running", tone: "info" };
  const held = (detail: string): Outcome => ({
    key: "held",
    label: "Not running",
    tone: "warn",
    detail,
  });
  if (settings.emergencyStop)
    return held("Emergency stop is active. No new assignment can start.");
  if (workerOnline !== true)
    return held("The worker is offline, so nothing in this run is moving.");
  if (settings.paused)
    return held("The company queue is paused. Waiting work stays in place.");
  if (tasks.some((task) => task.status === "working"))
    return held("The worker is not confirming the recorded assignment.");
  return {
    key: "running",
    label: "Waiting to start",
    tone: "info",
    detail: "The next assignment is in the queue.",
  };
}

export interface Release {
  available: boolean;
  label: string;
  reason: string;
  approval?: Approval;
}

/** Only an exact-version founder approval releases a run's files. */
export function runRelease(index: RecordIndex, run: WorkflowRun): Release {
  const approvals = index.approvalsByRun.get(run.id) ?? [];
  const latest = approvals.at(-1);
  const no = (reason: string): Release => ({
    available: false,
    label: "Unavailable",
    reason,
    approval: latest,
  });
  if (latest?.status === "approved" && run.status === "completed") {
    const exact = latest.artifactIds.every((id) => {
      const file = index.artifacts.get(id);
      return (
        file?.status === "approved" &&
        file.hash === latest.artifactHashes[id] &&
        (latest.artifactVersions?.[id] ?? file.version) === file.version
      );
    });
    if (!exact)
      return no(
        "An approved file changed afterwards and needs a new decision.",
      );
    const count = latest.artifactIds.length;
    return {
      available: !run.simulated,
      label: run.simulated ? "Simulation only" : "Available",
      reason: run.simulated
        ? "You approved placeholder files from a rehearsal. There is no business output to release."
        : `You approved ${count === 1 ? "1 exact file version" : `${count} exact file versions`}.`,
      approval: latest,
    };
  }
  if (latest?.status === "pending")
    return no("These files are waiting for your decision.");
  if (latest?.status === "rejected")
    return no(
      latest.reason
        ? `You rejected these files: ${latest.reason}`
        : "You rejected these files.",
    );
  if (latest?.status === "invalidated")
    return no(latest.reason || "The earlier decision no longer applies.");
  const node = failedNode(run);
  if (node)
    return no(
      `${plainTitle(node.label)} did not pass, so founder approval was never requested.`,
    );
  if (run.status === "cancelled")
    return no("The run was cancelled before founder approval.");
  if (run.status === "completed")
    return no("This workflow has no founder approval step.");
  return no("The run has not reached founder approval yet.");
}

export interface Attempt {
  number: number;
  startedAt?: string;
  endedAt?: string;
  label: string;
  tone: Tone;
  message?: string;
  /** Rules an automatic check recorded against this attempt's file. */
  rules: string[];
}

const attemptEnds: Record<string, { label: string; tone: Tone }> = {
  "task.completed": { label: "Completed", tone: "neutral" },
  "approval.requested": { label: "Sent for approval", tone: "warn" },
  "section.check_failed": { label: "Failed automatic check", tone: "bad" },
  "task.cancelled": { label: "Cancelled", tone: "neutral" },
  "task.lease_expired": { label: "Worker lost contact", tone: "bad" },
  "task.quota": { label: "Usage limit reached", tone: "bad" },
  "task.auth": { label: "Sign-in needed", tone: "bad" },
  "task.timeout": { label: "Timed out", tone: "bad" },
  "task.paused": { label: "Paused", tone: "warn" },
  "task.permission_revoked": { label: "Permission removed", tone: "bad" },
};
/** Bookkeeping events that can arrive while an attempt is still open. */
const notAnEnd = new Set([
  "task.created",
  "task.queued",
  "task.held",
  "task.retried",
  "task.requeued",
  "task.priority_changed",
  "task.milestone_changed",
]);

/** Attempt history comes from events; retries stay on the original assignment. */
export function taskAttempts(index: RecordIndex, task: Task): Attempt[] {
  const attempts: Attempt[] = [];
  for (const event of index.eventsByTask.get(task.id) ?? []) {
    if (event.type === "task.started") {
      attempts.push({
        number: 0,
        startedAt: event.timestamp,
        label: "Started",
        tone: "neutral",
        rules: [],
      });
      continue;
    }
    const current = attempts.at(-1);
    if (!current || current.endedAt || notAnEnd.has(event.type)) continue;
    const end =
      attemptEnds[event.type] ??
      (event.type.startsWith("task.")
        ? { label: "Failed", tone: "bad" as const }
        : undefined);
    if (!end) continue;
    const failures = event.metadata?.failures;
    current.endedAt = event.timestamp;
    current.label = end.label;
    current.tone = end.tone;
    current.message = end.tone === "bad" ? event.message : undefined;
    current.rules = Array.isArray(failures)
      ? failures.filter((item): item is string => typeof item === "string")
      : [];
  }
  const last = attempts.at(-1);
  if (last && !last.endedAt) {
    const { label, tone, detail } = taskOutcome(index, task);
    Object.assign(last, { label, tone, message: detail });
  }
  // The event log is capped. Say that an early attempt is gone, never guess it.
  const missing = Math.max(0, task.attempts - attempts.length);
  const gone = Array.from({ length: missing }, (): Attempt => ({
    number: 0,
    label: "Details no longer kept",
    tone: "neutral",
    rules: [],
  }));
  return [...gone, ...attempts].map((attempt, position) => ({
    ...attempt,
    number: position + 1,
  }));
}

export interface FileVersion {
  version: number;
  hash: string;
  at?: string;
  /** Who or what produced these exact bytes. */
  source: "original" | "correction" | "retry" | "edit";
  task?: Task;
  reviews: Review[];
}

const during = (at: string | undefined, attempt: Attempt) => {
  if (!at || !attempt.startedAt) return false;
  const time = Date.parse(at);
  return (
    time >= Date.parse(attempt.startedAt) &&
    time <= (attempt.endedAt ? Date.parse(attempt.endedAt) + 250 : Infinity)
  );
};

/** Saved versions, oldest first, each tied to the assignment that wrote it. */
export function fileVersions(
  index: RecordIndex,
  file: SnapshotArtifact,
): FileVersion[] {
  const times = index.revisionTimes.get(file.id);
  const original = index.tasks.get(file.taskId);
  const corrections = (index.tasksByRun.get(file.runId ?? "") ?? []).filter(
    (task) => task.stage === "correction" && task.artifactId === file.id,
  );
  return recordedArtifactVersions(
    file,
    index.data.events,
    index.reviewsByArtifact.get(file.id) ?? [],
  )
    .reverse()
    .map(({ version, hash }) => {
      const at = version === 1 ? file.createdAt : times?.get(version);
      const wrote = (task: Task) =>
        taskAttempts(index, task).some((attempt) => during(at, attempt));
      const correction =
        version > 1 ? corrections.find((task) => wrote(task)) : undefined;
      const retry = version > 1 && !correction && original && wrote(original);
      return {
        version,
        hash,
        at,
        source:
          version === 1
            ? ("original" as const)
            : correction
              ? ("correction" as const)
              : retry
                ? ("retry" as const)
                : ("edit" as const),
        task: version === 1 || retry ? original : correction,
        reviews: (index.reviewsByArtifact.get(file.id) ?? []).filter(
          (review) =>
            review.artifactVersion === version && review.artifactHash === hash,
        ),
      };
    });
}

export interface TaskThread {
  task: Task;
  attempts: Attempt[];
  file?: SnapshotArtifact;
  versions: FileVersion[];
  corrections: {
    task: Task;
    attempts: Attempt[];
    requestedBy?: WorkflowNode;
    from?: number;
    to?: number;
  }[];
}

/** An original assignment with everything that later happened to its file. */
export function taskThread(index: RecordIndex, task: Task): TaskThread {
  const file = task.artifactId
    ? index.artifacts.get(task.artifactId)
    : undefined;
  const versions = file ? fileVersions(index, file) : [];
  const run = index.data.runs.find((item) => item.id === task.runId);
  const corrections =
    file && task.stage === "production"
      ? (index.tasksByRun.get(task.runId ?? "") ?? []).filter(
          (item) =>
            item.stage === "correction" && item.inputArtifactIds[0] === file.id,
        )
      : [];
  return {
    task,
    attempts: taskAttempts(index, task),
    file,
    versions,
    corrections: corrections.map((correction) => {
      const reference = correction.context.references.find((item) =>
        item.startsWith(`artifact:${file!.id}:v`),
      );
      const from = reference && Number(/:v(\d+):/.exec(reference)?.[1]);
      return {
        task: correction,
        attempts: taskAttempts(index, correction),
        requestedBy: run?.snapshot.nodes.find(
          (node) => node.id === correction.nodeId,
        ),
        from: from || undefined,
        to: versions.find((item) => item.task?.id === correction.id)?.version,
      };
    }),
  };
}

export interface ReviewRound {
  number: number;
  reviews: { task: Task; attempts: Attempt[]; verdicts: Review[] }[];
}
export interface Stage {
  node: WorkflowNode;
  status: string;
  error?: string;
  threads: TaskThread[];
  rounds: ReviewRound[];
  /** Files assembled by the workflow itself, with no employee assignment. */
  files: SnapshotArtifact[];
  approvals: Approval[];
}

/** Every batch a gate queued at once is one round, not a new execution. */
function reviewRounds(index: RecordIndex, tasks: Task[]): ReviewRound[] {
  const rounds: ReviewRound[] = [];
  let seen = new Set<string>();
  for (const task of tasks) {
    if (!rounds.length || seen.has(task.employeeId)) {
      rounds.push({ number: rounds.length + 1, reviews: [] });
      seen = new Set();
    }
    seen.add(task.employeeId);
    rounds.at(-1)!.reviews.push({
      task,
      attempts: taskAttempts(index, task),
      verdicts: index.reviewsByTask.get(task.id) ?? [],
    });
  }
  return rounds;
}

export function runStages(index: RecordIndex, run: WorkflowRun): Stage[] {
  const tasks = index.tasksByRun.get(run.id) ?? [];
  const files = index.artifactsByRun.get(run.id) ?? [];
  // Parallel branches share a run, so each stage needs its own confirmed work.
  const live = new Set(
    tasks.filter((task) => taskIsLive(index, task)).map((task) => task.nodeId),
  );
  return run.snapshot.nodes.map((node) => {
    const record = run.nodes[node.id];
    const own = tasks.filter((task) => task.nodeId === node.id);
    return {
      node,
      status:
        record?.status === "running" && !live.has(node.id)
          ? "not_running"
          : (record?.status ?? "pending"),
      error: record?.error,
      threads: own
        .filter((task) => task.stage === "production")
        .map((task) => taskThread(index, task)),
      rounds: reviewRounds(
        index,
        own.filter((task) => task.stage === "review" || task.stage === "audit"),
      ),
      files: files.filter(
        (file) => file.taskId === `merge-${run.id}-${node.id}`,
      ),
      approvals: (index.approvalsByRun.get(run.id) ?? []).filter(
        (approval) => approval.nodeId === node.id,
      ),
    };
  });
}

export interface FailedFile {
  file?: SnapshotArtifact;
  title: string;
  ownerId: string;
  version: number;
  rules: string[];
  reviews: Review[];
}
export interface RunFailure {
  node?: WorkflowNode;
  message: string;
  files: FailedFile[];
}

const blocking = (review: Review) =>
  review.verdict !== "pass" ||
  review.defects.some((defect) => defect.severity !== "minor");

/** What stopped a run: the gate, each file it refused, and the stated rule. */
export function runFailure(
  index: RecordIndex,
  run: WorkflowRun,
): RunFailure | undefined {
  const node = failedNode(run);
  if (!node) return;
  const record = run.nodes[node.id];
  const tasks = index.tasksByRun.get(run.id) ?? [];
  const checked = tasks.flatMap((task): FailedFile[] => {
    const check = task.failedCheck;
    if (!check) return [];
    const file = index.artifacts.get(check.artifactId);
    return [
      {
        file,
        title: file?.title ?? task.title,
        ownerId: check.employeeId,
        version: check.artifactVersion,
        rules: check.failures,
        reviews: [],
      },
    ];
  });
  const gate = new Set(
    tasks.filter((task) => task.nodeId === node.id).map((task) => task.id),
  );
  const refused = record.artifactIds.flatMap((id): FailedFile[] => {
    const file = index.artifacts.get(id);
    if (!file) return [];
    const reviews = (index.reviewsByArtifact.get(id) ?? []).filter(
      (review) =>
        gate.has(review.taskId) &&
        review.artifactVersion === file.version &&
        review.artifactHash === file.hash &&
        blocking(review),
    );
    return reviews.length
      ? [
          {
            file,
            title: file.title,
            ownerId: file.employeeId,
            version: file.version,
            rules: [],
            reviews,
          },
        ]
      : [];
  });
  const decision = (index.approvalsByRun.get(run.id) ?? []).findLast(
    (approval) => approval.nodeId === node.id && approval.status === "rejected",
  );
  return {
    node,
    message: plainTitle(
      record.error ??
        (decision
          ? decision.reason || "You rejected this run's files."
          : "This stage did not pass."),
    ),
    files: [...checked, ...refused],
  };
}

export interface RunSummary {
  run: WorkflowRun;
  project?: Project;
  outcome: Outcome;
  release: Release;
  taskCount: number;
  corrections: number;
  retries: number;
  stagesDone: number;
  latestAt: string;
  latestMessage: string;
}

export function summarizeRun(index: RecordIndex, run: WorkflowRun): RunSummary {
  const tasks = index.tasksByRun.get(run.id) ?? [];
  const latest = index.latestByRun.get(run.id);
  return {
    run,
    project: index.projects.get(run.projectId ?? ""),
    outcome: runOutcome(index, run),
    release: runRelease(index, run),
    taskCount: tasks.length,
    corrections: tasks.filter((task) => task.stage === "correction").length,
    retries: tasks.reduce(
      (sum, task) => sum + Math.max(0, task.attempts - 1),
      0,
    ),
    stagesDone: run.snapshot.nodes.filter(
      (node) => run.nodes[node.id]?.status === "completed",
    ).length,
    latestAt: latest?.timestamp ?? run.completedAt ?? run.createdAt,
    latestMessage: latest ? plainTitle(latest.message) : "Run started.",
  };
}

export type ArchiveEntry =
  | { kind: "run"; id: string; at: string; summary: RunSummary }
  | { kind: "task"; id: string; at: string; task: Task };
export interface ArchiveGroup {
  id: string;
  name: string;
  project?: Project;
  entries: ArchiveEntry[];
}

export const STANDALONE = "standalone";

/** Project folders, newest activity first. Nothing is copied or moved. */
export function archiveGroups(index: RecordIndex): ArchiveGroup[] {
  const groups = new Map<string, ArchiveGroup>();
  const into = (projectId: string | undefined, entry: ArchiveEntry) => {
    const id = projectId ?? STANDALONE;
    const project = index.projects.get(id);
    const group = groups.get(id) ?? {
      id,
      project,
      name:
        project?.name ??
        (projectId ? "Project no longer listed" : "Standalone work"),
      entries: [],
    };
    group.entries.push(entry);
    groups.set(id, group);
  };
  for (const run of index.data.runs)
    into(run.projectId, {
      kind: "run",
      id: run.id,
      at: run.createdAt,
      summary: summarizeRun(index, run),
    });
  for (const task of index.data.tasks)
    if (!task.runId)
      into(task.projectId, {
        kind: "task",
        id: task.id,
        at: task.createdAt,
        task,
      });
  for (const group of groups.values())
    group.entries.sort((a, b) => b.at.localeCompare(a.at));
  return [...groups.values()].sort(
    (a, b) =>
      Number(a.id === STANDALONE) - Number(b.id === STANDALONE) ||
      b.entries[0].at.localeCompare(a.entries[0].at),
  );
}

export const archiveStatuses = [
  { value: "active", label: "In progress or paused" },
  { value: "awaiting", label: "Awaiting approval" },
  { value: "approved", label: "Approved" },
  { value: "completed", label: "Completed, no approval" },
  { value: "failed", label: "Failed or stopped" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export interface ArchiveFilter {
  query: string;
  status: string;
  from: string;
  to: string;
  /** "current", "finished", or anything else for both. */
  shelf?: string;
}

function entryStatus(index: RecordIndex, entry: ArchiveEntry): string {
  if (entry.kind === "run") {
    const { key } = entry.summary.outcome;
    return ["running", "held", "paused"].includes(key) ? "active" : key;
  }
  const { status, requiresApproval } = entry.task;
  if (status === "completed")
    return requiresApproval ? "approved" : "completed";
  if (status === "cancelled") return "cancelled";
  if (status === "awaiting_approval") return "awaiting";
  return ["failed", "blocked", "quota_limited"].includes(status)
    ? "failed"
    : "active";
}

const localDay = (at: string) => {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** A task inside this run that the query names by id, if any. */
export function matchingTask(
  index: RecordIndex,
  runId: string,
  query: string,
): Task | undefined {
  const wanted = query.trim().toLowerCase().replace(/^sa-/, "");
  if (!/^[a-f0-9-]{5,}$/.test(wanted)) return;
  return index.tasksByRun.get(runId)?.find((task) => task.id.includes(wanted));
}

export function filterArchive(
  index: RecordIndex,
  groups: ArchiveGroup[],
  filter: ArchiveFilter,
): ArchiveGroup[] {
  const query = filter.query.trim().toLowerCase();
  return groups.flatMap((group) => {
    const inProject = group.name.toLowerCase().includes(query);
    const entries = group.entries.filter((entry) => {
      const day = localDay(entry.at);
      const done = !!(entry.kind === "run" ? entry.summary.run : entry.task)
        .finishedAt;
      if (filter.shelf === "current" && done) return false;
      if (filter.shelf === "finished" && !done) return false;
      if (filter.from && day < filter.from) return false;
      if (filter.to && day > filter.to) return false;
      if (filter.status && entryStatus(index, entry) !== filter.status)
        return false;
      if (!query || inProject) return true;
      const name =
        entry.kind === "run" ? entry.summary.run.name : entry.task.title;
      return (
        name.toLowerCase().includes(query) ||
        plainTitle(name).toLowerCase().includes(query) ||
        entry.id.includes(query.replace(/^sa-/, "")) ||
        (entry.kind === "run" && !!matchingTask(index, entry.id, query))
      );
    });
    return entries.length ? [{ ...group, entries }] : [];
  });
}

/** The current run worth opening first: live, then waiting on the founder, then newest. */
export function defaultRun(index: RecordIndex): WorkflowRun | undefined {
  const runs = index.data.runs
    .filter((run) => !run.finishedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const key = (run: WorkflowRun) => runOutcome(index, run).key;
  return (
    runs.find((run) => key(run) === "running") ??
    runs.find((run) => key(run) === "awaiting") ??
    runs[0]
  );
}

export function archiveHref(
  id: string,
  options: { task?: string; filters?: string } = {},
): string {
  const query = new URLSearchParams(options.filters);
  query.delete("task");
  if (options.task) query.set("task", options.task);
  return `/archive/${encodeURIComponent(id)}${query.size ? `?${query}` : ""}`;
}
