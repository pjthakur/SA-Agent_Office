import type { SnapshotArtifact } from "./contracts";

/** Bind preview and download requests to the exact content advertised by the UI. */
export function artifactVersionUrl(
  artifact: Pick<SnapshotArtifact, "id" | "version" | "hash">,
): string {
  const query = new URLSearchParams({
    version: String(artifact.version),
    hash: artifact.hash,
  });
  return `/api/artifacts/${encodeURIComponent(artifact.id)}?${query}`;
}

type FileIdentity = Pick<SnapshotArtifact, "id" | "version" | "hash">;

export function artifactPreviewHref(artifact: FileIdentity): string {
  const query = new URLSearchParams({
    version: String(artifact.version),
    hash: artifact.hash,
  });
  return `/deliverables/${encodeURIComponent(artifact.id)}?${query}`;
}

/** Opt in to a recorded historical version. Current-only links keep their stale-file check. */
export function savedRevisionUrl(artifact: FileIdentity): string {
  return `/api/artifacts/${encodeURIComponent(artifact.id)}/versions/${artifact.version}?hash=${encodeURIComponent(artifact.hash)}`;
}
