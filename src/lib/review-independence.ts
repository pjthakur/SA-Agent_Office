import type { Artifact, State, TaskStage } from "./contracts";

/** Everyone whose work is inside an artifact. Merged files are saved under the
 * system identity, so their real creators come from the recorded run. */
export function artifactContributors(
  s: Pick<State, "artifacts" | "runs">,
  artifact: Artifact,
): Set<string> {
  const people = new Set<string>();
  const seen = new Set<string>();
  const todo = [artifact];
  while (todo.length) {
    const current = todo.pop()!;
    if (seen.has(current.id)) continue;
    seen.add(current.id);
    people.add(current.employeeId);
    const prefix = `merge-${current.runId}-`;
    if (!current.runId || !current.taskId.startsWith(prefix)) continue;
    const run = s.runs.find((item) => item.id === current.runId);
    const mergeNode = current.taskId.slice(prefix.length);
    for (const edge of run?.snapshot.edges ?? []) {
      if (edge.target !== mergeNode) continue;
      for (const id of run!.nodes[edge.source]?.artifactIds ?? []) {
        const source = s.artifacts.find((item) => item.id === id);
        if (source) todo.push(source);
      }
    }
  }
  return people;
}

/** People who cannot independently judge these files at this stage. */
export function conflictedReviewers(
  s: Pick<State, "artifacts" | "runs" | "reviews" | "tasks">,
  inputs: readonly Artifact[],
  stage: TaskStage,
): Set<string> {
  const people = new Set(
    inputs.flatMap((artifact) => [...artifactContributors(s, artifact)]),
  );
  if (stage === "audit") {
    const ids = new Set(inputs.map((artifact) => artifact.id));
    const reviewTasks = new Set(
      s.tasks.filter((task) => task.stage === "review").map((task) => task.id),
    );
    for (const review of s.reviews)
      if (ids.has(review.artifactId) && reviewTasks.has(review.taskId))
        people.add(review.reviewerId);
  }
  return people;
}
