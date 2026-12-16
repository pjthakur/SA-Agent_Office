import type { Artifact, ArtifactRevision, Event, Review } from "./contracts";

/** Only versions committed to the company record are eligible for preview. */
export function recordedArtifactVersions(
  artifact: Pick<Artifact, "id" | "version" | "hash" | "priorVersions">,
  events: readonly Event[],
  reviews: readonly Review[],
): ArtifactRevision[] {
  const versions = new Map<number, string>([[artifact.version, artifact.hash]]);
  function add(version: unknown, hash: unknown) {
    if (
      typeof version === "number" &&
      Number.isSafeInteger(version) &&
      version > 0 &&
      version < artifact.version &&
      !versions.has(version) &&
      typeof hash === "string" &&
      /^[a-f0-9]{64}$/.test(hash)
    ) {
      versions.set(version, hash);
    }
  }
  for (const prior of artifact.priorVersions ?? [])
    add(prior.version, prior.hash);
  // Workspaces created before the history index recorded revisions in events and reviews.
  if (versions.size < artifact.version) {
    for (const event of events) {
      if (
        event.type !== "artifact.revised" ||
        event.metadata?.artifactId !== artifact.id
      )
        continue;
      const previous = event.metadata.previous;
      if (
        previous &&
        typeof previous === "object" &&
        "version" in previous &&
        "hash" in previous
      ) {
        add(previous.version, previous.hash);
      }
    }
    for (const review of reviews) {
      if (review.artifactId === artifact.id)
        add(review.artifactVersion, review.artifactHash);
    }
  }
  return [...versions]
    .sort(([a], [b]) => b - a)
    .map(([version, hash]) => ({ version, hash }));
}
