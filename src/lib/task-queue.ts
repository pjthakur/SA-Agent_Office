import { z } from "zod";
import { appendEvent, mutateState } from "./store";

const priority = z.number().int().min(0).max(10);
const change = z
  .strictObject({
    id: z.string().min(1).max(120),
    mode: z.enum(["hold", "queue"]).optional(),
    priority: priority.optional(),
    expectedPriority: priority.optional(),
  })
  .refine(
    (request) => request.mode !== undefined || request.priority !== undefined,
    {
      message: "Choose a queue change.",
    },
  );

export function changeTaskQueue(input: unknown) {
  const request = change.parse(input);
  return mutateState((state) => {
    const task = state.tasks.find((item) => item.id === request.id);
    if (!task) throw new Error("Assignment not found.");
    if (task.status !== "queued" && task.status !== "held")
      throw new Error(
        "Only queued or held assignments can change queue settings.",
      );
    if (task.runId) {
      const run = state.runs.find((item) => item.id === task.runId);
      if (!run || ["completed", "cancelled", "failed"].includes(run.status))
        throw new Error("The workflow has ended.");
    }
    const identity = {
      taskId: task.id,
      employeeId: task.employeeId,
      runId: task.runId,
    };
    if (request.priority !== undefined && request.priority !== task.priority) {
      if (
        request.expectedPriority !== undefined &&
        request.expectedPriority !== task.priority
      )
        throw new Error(
          "The priority changed in another session. Check the current priority before saving.",
        );
      const previous = task.priority;
      task.priority = request.priority;
      appendEvent(
        state,
        "task.priority_changed",
        `Queue priority changed from ${previous} to ${task.priority}.`,
        identity,
      );
    }
    if (request.mode === "queue" && task.status === "held") {
      const employee = state.employees.find(
        (item) => item.id === task.employeeId,
      );
      if (!employee || employee.status !== "ready")
        throw new Error(
          "The assigned employee must be ready before this work can be queued.",
        );
      if (
        task.context.permissions.some(
          (permission) => !employee.permissions.includes(permission),
        )
      )
        throw new Error(
          "Assignment permissions have changed. Create a revised assignment.",
        );
      task.status = "queued";
      appendEvent(
        state,
        "task.queued",
        "Founder released the held assignment to the queue.",
        identity,
      );
    } else if (request.mode === "hold" && task.status === "queued") {
      task.status = "held";
      appendEvent(
        state,
        "task.held",
        "Founder put this assignment on hold before its next attempt.",
        identity,
      );
    }
    return task;
  });
}
