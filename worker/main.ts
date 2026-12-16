import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, stat, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { State, Task } from "../src/lib/contracts";
import { MAX_WORKER_CONCURRENCY } from "../src/lib/workflow-settings";
import {
  claimTask,
  completeTask,
  failTask,
  recordUsage,
  scheduleWork,
  simulateTask,
} from "../src/lib/engine";
import {
  AssignmentRejectedError,
  failureSummary,
} from "../src/lib/assignment-rejection";
import {
  RuntimeError,
  runClaude,
  saveAttemptDiagnostic,
} from "../src/lib/runtime";
import {
  appendEvent,
  closeStore,
  dataDir,
  mutateState,
  readState,
  readStateChangeToken,
  writeWorkerHeartbeat,
} from "../src/lib/store";

interface WorkerLock {
  pid: number;
  workerId: string;
  startedAt: string;
}
interface ActiveExecution {
  task: Task;
  controller: AbortController;
  promise: Promise<void>;
  stopReason?: RuntimeError;
}
const REJECTED_OUTPUT_LIMIT = 64_000;
const lockPath = resolve(dataDir, "worker.lock");
const workerId = `worker-${randomUUID()}`;
const active = new Map<string, ActiveExecution>();
let stopping = false;
let ticking = false;
let lastHeartbeat = 0;
let observedStateToken: string | undefined;
let nextLeaseDeadline = Number.POSITIVE_INFINITY;

async function acquireLock(): Promise<void> {
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const file = await open(lockPath, "wx", 0o600);
      try {
        await file.writeFile(
          JSON.stringify({
            pid: process.pid,
            workerId,
            startedAt: new Date().toISOString(),
          } satisfies WorkerLock),
        );
      } finally {
        await file.close();
      }
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      let existing: WorkerLock | undefined;
      try {
        existing = JSON.parse(await readFile(lockPath, "utf8")) as WorkerLock;
      } catch {
        /* A just-created lock may still be being written. */
      }
      if (existing && Number.isInteger(existing.pid) && existing.pid > 0) {
        let alive = true;
        try {
          process.kill(existing.pid, 0);
        } catch (probe) {
          alive = (probe as NodeJS.ErrnoException).code !== "ESRCH";
        }
        if (alive)
          throw new Error(
            "A local execution worker already holds the company lock. Stop it before launching another worker.",
          );
      } else {
        const info = await stat(lockPath).catch(() => undefined);
        if (info && Date.now() - info.mtimeMs < 30_000)
          throw new Error(
            "A worker lock is being initialized. Retry after the other launch finishes.",
          );
      }
      await unlink(lockPath).catch((error) => {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      });
    }
  }
  throw new Error("Could not acquire the local worker lock.");
}

async function releaseLock(): Promise<void> {
  try {
    const existing = JSON.parse(await readFile(lockPath, "utf8")) as WorkerLock;
    if (existing.workerId === workerId && existing.pid === process.pid)
      await unlink(lockPath);
  } catch {
    /* Never remove another process's lock. */
  }
}

function stillOwns(taskId: string): boolean {
  const task = readState().tasks.find((t) => t.id === taskId);
  return !!task && task.status === "working" && task.leaseOwner === workerId;
}

function stop(execution: ActiveExecution, reason: RuntimeError): void {
  if (execution.controller.signal.aborted) return;
  execution.stopReason = reason;
  execution.controller.abort();
}

function monitorExecutions(state: State): void {
  for (const execution of active.values()) {
    const task = state.tasks.find((t) => t.id === execution.task.id);
    const employee = state.employees.find(
      (e) => e.id === execution.task.employeeId,
    );
    if (state.settings.emergencyStop || !task || task.status === "cancelled") {
      stop(
        execution,
        new RuntimeError(
          "cancelled",
          "Founder stopped the assignment. Its existing work and history were preserved.",
        ),
      );
    } else if (task.status !== "working" || task.leaseOwner !== workerId) {
      stop(
        execution,
        new RuntimeError(
          "permission",
          "The execution lease is no longer valid. The worker stopped the process.",
        ),
      );
    } else if (
      !employee ||
      employee.kind !== "claude" ||
      ["suspended", "archived"].includes(employee.status) ||
      execution.task.context.permissions.some(
        (p) => !employee.permissions.includes(p),
      )
    ) {
      stop(
        execution,
        new RuntimeError(
          "permission",
          "Employee access was revoked or suspended. The worker stopped the process; explicit reconfiguration is required.",
        ),
      );
    } else if (
      !task.simulated &&
      (!state.settings.runtimeEnabled || !state.settings.billingConfirmed)
    ) {
      stop(
        execution,
        new RuntimeError(
          "permission",
          "Claude runtime or subscription spending confirmation was disabled. The worker stopped the process.",
        ),
      );
    }
    // An ordinary pause drains existing work. Emergency Stop is the immediate stop control.
  }
}

function startTask(task: Task): void {
  const execution: ActiveExecution = {
    task,
    controller: new AbortController(),
    promise: Promise.resolve(),
  };
  active.set(task.id, execution);
  execution.promise = (async () => {
    let output: string | undefined;
    try {
      output = task.simulated
        ? simulateTask(task)
        : await runClaude(task, execution.controller.signal, (usage) => {
            try {
              recordUsage(task.id, task.attempts, usage);
            } catch {
              // A missing meter reading must never cost the finished work.
            }
          });
      if (execution.controller.signal.aborted)
        throw (
          execution.stopReason ??
          new RuntimeError("cancelled", "Execution stopped.")
        );
      // Do not allow a late subprocess result to overwrite a cancelled or reassigned task.
      if (stillOwns(task.id)) completeTask(task.id, output);
    } catch (error) {
      const failure =
        execution.stopReason ??
        (error instanceof RuntimeError
          ? error
          : new RuntimeError("runtime", failureSummary(error)));
      let message = failure.message;
      // The answer was already redacted by the runtime adapter.
      if (
        output !== undefined &&
        !task.simulated &&
        error instanceof AssignmentRejectedError &&
        stillOwns(task.id) &&
        (await saveAttemptDiagnostic(
          task,
          "rejected-output.txt",
          `# Rejected output, not an accepted deliverable\n# ${error.message}\n\n${output.slice(0, REJECTED_OUTPUT_LIMIT)}${output.length > REJECTED_OUTPUT_LIMIT ? "\n[Cut off here]" : ""}`,
        ))
      )
        message += " A redacted copy is in this attempt's private folder.";
      if (stillOwns(task.id))
        failTask(task.id, { kind: failure.kind, message });
    }
  })()
    .catch(() => {
      // Leave the lease for explicit recovery if database/file persistence failed.
      console.error(
        "An assignment could not be persisted. Its lease will block automatic duplicate execution.",
      );
    })
    .finally(() => {
      active.delete(task.id);
    });
}

export async function tick(): Promise<void> {
  if (stopping || ticking) return;
  ticking = true;
  try {
    const now = Date.now();
    const token = readStateChangeToken();
    const heartbeatDue = now - lastHeartbeat >= 5000;
    // Poll one scalar token. Changes still wake revocation checks within 500ms;
    // leases and the periodic safety sweep also wake without a database commit.
    if (
      token === observedStateToken &&
      !heartbeatDue &&
      now < nextLeaseDeadline
    )
      return;
    monitorExecutions(readState());
    if (heartbeatDue) {
      writeWorkerHeartbeat(workerId, new Date(now).toISOString());
      lastHeartbeat = now;
    }
    scheduleWork();
    const state = readState();
    nextLeaseDeadline = Math.min(
      Number.POSITIVE_INFINITY,
      ...state.tasks
        .filter((task) => task.status === "working" && task.leaseExpiresAt)
        .map((task) => Date.parse(task.leaseExpiresAt!) + 1)
        .filter(Number.isFinite),
    );
    // Capture before claiming: synchronous simulated completion or any later
    // subprocess result must wake the next tick and advance dependent stages.
    const settledToken = readStateChangeToken();
    observedStateToken =
      settledToken.split(":")[0] === token.split(":")[0]
        ? settledToken
        : undefined;
    const capacity = Math.max(
      1,
      Math.min(MAX_WORKER_CONCURRENCY, state.settings.concurrency),
    );
    while (!stopping && active.size < capacity) {
      const task = claimTask(workerId, [...active.keys()]);
      if (!task) break;
      startTask(task);
    }
  } catch {
    console.error(
      "The worker could not update company state. Existing executions remain bounded; scheduling will retry.",
    );
  } finally {
    ticking = false;
  }
}

export async function main(): Promise<void> {
  await acquireLock();
  try {
    mutateState((state) => {
      state.settings.workerId = workerId;
      state.settings.briefWorkerId = workerId;
      state.settings.workerHeartbeat = new Date().toISOString();
      appendEvent(
        state,
        "worker.started",
        "Persistent local worker started with at most two concurrent assignments.",
      );
    });
    const interval = setInterval(() => {
      void tick();
    }, 500);
    let shutdownPromise: Promise<void> | undefined;
    const shutdown = () => {
      if (shutdownPromise) return shutdownPromise;
      stopping = true;
      clearInterval(interval);
      shutdownPromise = (async () => {
        for (const execution of active.values())
          stop(
            execution,
            new RuntimeError(
              "network",
              "The local worker stopped before completion. The assignment is preserved and requires an explicit retry.",
            ),
          );
        await Promise.allSettled([...active.values()].map((e) => e.promise));
        try {
          mutateState((state) => {
            if (state.settings.workerId === workerId) {
              state.settings.workerHeartbeat = undefined;
              state.settings.workerId = undefined;
            }
            appendEvent(
              state,
              "worker.stopped",
              "Local worker stopped; pending assignments and completed deliverables were preserved.",
            );
          });
        } finally {
          await releaseLock();
          closeStore();
        }
      })();
      return shutdownPromise;
    };
    process.once("SIGINT", () => {
      void shutdown().then(() => process.exit(0));
    });
    process.once("SIGTERM", () => {
      void shutdown().then(() => process.exit(0));
    });
    console.log(
      "scalableAnnotations worker ready. Claude requests require explicit runtime and spending-setting confirmation.",
    );
    await tick();
  } catch (error) {
    await releaseLock();
    closeStore();
    throw error;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main().catch(() => {
    console.error(
      "The local worker could not start. Check whether another worker already holds the company lock.",
    );
    process.exitCode = 1;
  });
}
