import { strToU8, zipSync } from "fflate";
import { readArtifactFile } from "./artifact-files";
import { recordedArtifactVersions } from "./artifact-versions";
import type { Artifact, State } from "./contracts";
import {
  employeeName,
  indexRecords,
  plainTitle,
  runOutcome,
  runRelease,
  taskOutcome,
  workTitle,
} from "./run-archive";
import { dataDir } from "./store";

type ReadFile = (file: Pick<Artifact, "id" | "version" | "hash">) => Buffer;

/** Titles come from agents, so they never choose a path. */
function safeName(value: string): string {
  const cleaned = value
    .normalize("NFC")
    .replace(/[^\p{L}\p{N} ,()&'_-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();
  return cleaned || "Untitled";
}

const day = (at: string) => {
  const date = new Date(at);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const time = (at: string) =>
  new Date(at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const line = (value: string) => value.replace(/\s+/g, " ").trim();

/** One run, or one task outside a run, as files for the founder's computer. */
export function workFolder(
  state: State,
  id: string,
  read: ReadFile = (file) => readArtifactFile(dataDir, file),
): { name: string; files: Record<string, Uint8Array> } | undefined {
  const run = state.runs.find((item) => item.id === id);
  const oneOff = run
    ? undefined
    : state.tasks.find((item) => item.id === id && !item.runId);
  const work = run ?? oneOff;
  if (!work) return;
  const index = indexRecords(state);
  const title = run ? workTitle(index, run) : plainTitle(oneOff!.title);
  const name = `${safeName(title)} ${day(work.createdAt)}`;
  const tasks = new Set(
    state.tasks
      .filter((task) => (run ? task.runId === run.id : task === oneOff))
      .map((task) => task.id),
  );
  const artifacts = state.artifacts.filter((file) =>
    run ? file.runId === run.id : tasks.has(file.taskId),
  );
  const files: Record<string, Uint8Array> = {};
  const listed: string[] = [];
  const missing: string[] = [];

  artifacts.forEach((artifact, position) => {
    const label = `${String(position + 1).padStart(2, "0")} ${safeName(plainTitle(artifact.title))}`;
    for (const revision of recordedArtifactVersions(
      artifact,
      state.events,
      state.reviews,
    )) {
      const latest = revision.version === artifact.version;
      const path = latest
        ? `Files/${label}.md`
        : `Earlier versions/${label}, version ${revision.version}.md`;
      try {
        files[`${name}/${path}`] = new Uint8Array(
          read({ id: artifact.id, ...revision }),
        );
      } catch (error) {
        missing.push(
          `- ${path}: ${line(error instanceof Error ? error.message : "The file could not be read.")}`,
        );
        continue;
      }
      if (latest)
        listed.push(
          `- ${label}, version ${revision.version}, by ${employeeName(index, artifact.employeeId)}, ${artifact.status.replaceAll("_", " ")}\n  SHA-256 ${revision.hash}`,
        );
    }
  });

  const reviews = state.reviews.filter((review) => tasks.has(review.taskId));
  const project = index.projects.get(work.projectId ?? "");
  const outcome = run ? runOutcome(index, run) : taskOutcome(index, oneOff!);
  files[`${name}/Read me.md`] = strToU8(
    [
      `# ${line(title)}`,
      ...(work.simulated
        ? [
            "This was a simulation. These files are placeholders, not business output.",
          ]
        : []),
      [
        `- Result: ${outcome.label}`,
        ...(run ? [`- Release: ${line(runRelease(index, run).reason)}`] : []),
        ...(project ? [`- Project: ${line(plainTitle(project.name))}`] : []),
        ...(run
          ? [
              `- Workflow: ${line(plainTitle(run.snapshot.name))}, version ${run.workflowVersion}`,
            ]
          : [`- Assigned to: ${employeeName(index, oneOff!.employeeId)}`]),
        `- Started: ${time(work.createdAt)}`,
        ...(work.finishedAt
          ? [`- Marked as done: ${time(work.finishedAt)}`]
          : ["- Not marked as done yet"]),
      ].join("\n"),
      "## Files",
      listed.join("\n") || "No files were saved.",
      ...(missing.length
        ? ["## Files that could not be included", missing.join("\n")]
        : []),
    ].join("\n\n") + "\n",
  );
  if (reviews.length)
    files[`${name}/Reviews.md`] = strToU8(
      [
        "# Reviews",
        ...reviews.map((review) =>
          [
            `## ${line(plainTitle(index.artifacts.get(review.artifactId)?.title ?? review.artifactId))}, version ${review.artifactVersion}`,
            `${employeeName(index, review.reviewerId)}, ${time(review.createdAt)}: ${{ pass: "passed", fail: "rejected", blocked: "blocked" }[review.verdict]}, score ${review.score}`,
            line(review.summary),
            ...(review.defects.length
              ? [
                  review.defects
                    .map(
                      (defect) =>
                        `- ${defect.severity}: ${line(defect.description)}\n  Evidence: ${line(defect.evidence)}\n  Correction: ${line(defect.correction)}`,
                    )
                    .join("\n"),
                ]
              : []),
          ].join("\n\n"),
        ),
      ].join("\n\n") + "\n",
    );
  return { name, files };
}

export function workFolderZip(
  state: State,
  id: string,
): { filename: string; data: Uint8Array } | undefined {
  const folder = workFolder(state, id);
  return (
    folder && { filename: `${folder.name}.zip`, data: zipSync(folder.files) }
  );
}
