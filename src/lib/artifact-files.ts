import { createHash, randomUUID } from "node:crypto";
import { linkSync, lstatSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import type { Artifact } from "./contracts";
import {
  createPrivateFile,
  ensurePrivateDirectory,
  readRegularFile,
  requirePrivateDirectory,
  verifyContainedParent,
} from "./private-files";

const LIMIT = 2_000_000;
function validateIdentity(id: string, version: number, hash: string): void {
  if (
    !/^[a-zA-Z0-9_-]{1,120}$/.test(id) ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    !/^[a-f0-9]{64}$/.test(hash)
  )
    throw new Error("Invalid deliverable file identity.");
}
function digest(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

function versionFilename(version: number, hash: string): string {
  return `v${version}-${hash}.md`;
}

function legacyFilename(id: string, version: number): string {
  return `${id}.v${version}.md`;
}

/** Immutable content-addressed versions make an interrupted/rolled-back transaction retry idempotent. */
export function writeArtifactFile(
  dataRoot: string,
  id: string,
  version: number,
  content: string,
): { path: string; hash: string } {
  if (!content.trim() || Buffer.byteLength(content, "utf8") > LIMIT)
    throw new Error("Deliverable must be nonempty text under 2 MB.");
  const hash = digest(content);
  validateIdentity(id, version, hash);
  const dir = ensurePrivateDirectory(dataRoot, "artifacts", id);
  const path = join(dir, versionFilename(version, hash));
  const temporary = join(dir, `pending-${randomUUID()}.tmp`);
  createPrivateFile(temporary, content);
  try {
    try {
      linkSync(temporary, path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (digest(readRegularFile(path, LIMIT)) !== hash)
        throw new Error(
          "An existing immutable deliverable version does not match its recorded checksum.",
        );
    }
    verifyContainedParent(dataRoot, path);
    if (digest(readRegularFile(path, LIMIT)) !== hash)
      throw new Error(
        "Deliverable checksum verification failed after writing.",
      );
    return { path, hash };
  } finally {
    unlinkSync(temporary);
  }
}

/** Ignore historical absolute paths. Resolve only known IDs/versions inside the configured root.
 * The old flat layout remains readable after data is restored to a different directory. */
export function readArtifactFile(
  dataRoot: string,
  artifact: Pick<Artifact, "id" | "version" | "hash">,
): Buffer {
  validateIdentity(artifact.id, artifact.version, artifact.hash);
  const root = requirePrivateDirectory(dataRoot, "artifacts");
  const candidates = [
    join(root, artifact.id, versionFilename(artifact.version, artifact.hash)),
    join(root, legacyFilename(artifact.id, artifact.version)),
  ];
  for (let index = 0; index < candidates.length; index++) {
    const path = candidates[index];
    try {
      lstatSync(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw new Error("Deliverable file could not be inspected safely.");
    }
    if (index === 0) requirePrivateDirectory(root, artifact.id);
    verifyContainedParent(root, path);
    const content = readRegularFile(path, LIMIT);
    if (digest(content) !== artifact.hash)
      throw new Error(
        "Deliverable checksum no longer matches its recorded version.",
      );
    return content;
  }
  throw new Error(
    "The recorded deliverable file is missing from the configured artifact directory.",
  );
}

/** Produce display metadata without sending file contents or absolute host paths to the dashboard. */
export function summarizeArtifact(artifact: Artifact) {
  const { content: _content, path, ...metadata } = artifact;
  const canonical = `artifacts/${artifact.id}/${versionFilename(artifact.version, artifact.hash)}`;
  const legacy = `artifacts/${legacyFilename(artifact.id, artifact.version)}`;
  const recorded = typeof path === "string" ? path.replaceAll("\\", "/") : "";
  const storageLocation = [canonical, legacy].find(
    (candidate) => recorded === candidate || recorded.endsWith("/" + candidate),
  );
  return { ...metadata, storageLocation };
}
