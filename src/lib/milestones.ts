import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Milestone, State } from "./contracts";
import { appendEvent, mutateState } from "./store";

const identifier = z.string().trim().min(1).max(120);
const milestoneFields = z.strictObject({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000),
  dueDate: z.iso.date().nullable(),
  status: z.enum(["open", "reached", "missed", "cancelled"]),
});
const scope = z.strictObject({ projectId: identifier, id: identifier });
const create = milestoneFields
  .partial({ description: true, dueDate: true, status: true })
  .extend({ projectId: identifier });
const update = milestoneFields.partial().extend(scope.shape);
const assignment = z.strictObject({
  id: identifier,
  milestoneId: identifier.nullable(),
});

export function requireProjectMilestone(
  state: State,
  projectId: string | undefined,
  id: string,
) {
  const milestone = state.milestones.find((item) => item.id === id);
  if (!milestone) throw new Error("Milestone not found.");
  if (milestone.projectId !== projectId)
    throw new Error("The milestone belongs to a different project.");
  return milestone;
}

export function createMilestone(input: unknown): Milestone {
  const fields = create.parse(input);
  return mutateState((state) => {
    if (!state.projects.some((project) => project.id === fields.projectId))
      throw new Error("Project not found.");
    const milestone: Milestone = {
      ...fields,
      id: `milestone-${randomUUID()}`,
      description: fields.description ?? "",
      dueDate: fields.dueDate ?? null,
      status: fields.status ?? "open",
      createdAt: new Date().toISOString(),
    };
    state.milestones.push(milestone);
    appendEvent(
      state,
      "milestone.created",
      `Created milestone ${milestone.title}.`,
      {
        metadata: { projectId: fields.projectId, milestoneId: milestone.id },
      },
    );
    return milestone;
  });
}

export function updateMilestone(input: unknown): Milestone {
  const { projectId, id, ...changes } = update.parse(input);
  return mutateState((state) => {
    const milestone = requireProjectMilestone(state, projectId, id);
    const changed = (Object.keys(changes) as (keyof typeof changes)[]).filter(
      (key) => changes[key] !== undefined && changes[key] !== milestone[key],
    );
    if (!changed.length) return milestone;
    Object.assign(
      milestone,
      Object.fromEntries(changed.map((key) => [key, changes[key]])),
    );
    appendEvent(
      state,
      "milestone.updated",
      `Updated milestone ${milestone.title}.`,
      {
        metadata: { projectId, milestoneId: id, fields: changed },
      },
    );
    return milestone;
  });
}

export function deleteMilestone(input: unknown) {
  const { projectId, id } = scope.parse(input);
  return mutateState((state) => {
    const milestone = requireProjectMilestone(state, projectId, id);
    state.milestones = state.milestones.filter((item) => item.id !== id);
    const linked = state.tasks.filter((task) => task.milestoneId === id);
    for (const task of linked) delete task.milestoneId;
    appendEvent(
      state,
      "milestone.deleted",
      `Removed milestone ${milestone.title}.`,
      {
        metadata: { projectId, milestoneId: id, tasksReleased: linked.length },
      },
    );
    return { deleted: true, tasksReleased: linked.length };
  });
}

export function setTaskMilestone(input: unknown) {
  const { id, milestoneId } = assignment.parse(input);
  return mutateState((state) => {
    const task = state.tasks.find((record) => record.id === id);
    if (!task) throw new Error("Assignment not found.");
    const milestone = milestoneId
      ? requireProjectMilestone(state, task.projectId, milestoneId)
      : undefined;
    if (task.milestoneId === milestone?.id) return task;
    if (milestone) task.milestoneId = milestone.id;
    else delete task.milestoneId;
    appendEvent(
      state,
      "task.milestone_changed",
      milestone
        ? `Moved ${task.title} to milestone ${milestone.title}.`
        : `Removed ${task.title} from its milestone.`,
      {
        taskId: id,
        employeeId: task.employeeId,
        runId: task.runId,
        metadata: {
          projectId: task.projectId,
          milestoneId,
          simulated: task.simulated,
        },
      },
    );
    return task;
  });
}
