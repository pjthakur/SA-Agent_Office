import { existsSync, lstatSync, realpathSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

function rejectStorageSymlinks(value, base) {
  const absolute = path.resolve(base, value);
  const root = path.parse(absolute).root;
  let segmentPath = root;
  for (const segment of absolute
    .slice(root.length)
    .split(path.sep)
    .filter(Boolean)) {
    segmentPath = path.join(segmentPath, segment);
    let info;
    try {
      info = lstatSync(segmentPath);
    } catch (error) {
      if (error.code === "ENOENT") break;
      throw error;
    }
    if (!info.isSymbolicLink()) continue;
    const standardAlias =
      process.platform === "darwin" &&
      ((segmentPath === "/tmp" &&
        realpathSync(segmentPath) === "/private/tmp") ||
        (segmentPath === "/var" &&
          realpathSync(segmentPath) === "/private/var"));
    if (!standardAlias)
      throw new Error(
        "Storage roots must not contain a symbolic-link directory or leaf. Use the real private directory path.",
      );
  }
}

/** Revalidate just the live path being accessed after full configuration validation.
 * @param {string} directory
 */
export function assertStorageAncestry(directory) {
  rejectStorageSymlinks(directory, process.cwd());
}

/** Resolve through the nearest existing ancestor without creating directories. */
function canonicalPath(value, base, allowLeafFile = false) {
  const absolute = path.resolve(base, value);
  const suffix = [];
  let ancestor = absolute;
  while (!existsSync(ancestor)) {
    const parent = path.dirname(ancestor);
    if (parent === ancestor)
      throw new Error("A storage root could not be resolved.");
    suffix.unshift(path.basename(ancestor));
    ancestor = parent;
  }
  if (!statSync(ancestor).isDirectory() && (!allowLeafFile || suffix.length))
    throw new Error(
      "Storage roots and their existing ancestors must be directories.",
    );
  return path.resolve(realpathSync(ancestor), ...suffix);
}

function contains(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
}

function overlap(left, right) {
  return contains(left, right) || contains(right, left);
}

/**
 * This validates locations only; private-file helpers enforce file-level access.
 * No data is created, moved, deleted or migrated here.
 * Entrypoints normalize cwd or pass projectRoot explicitly. Never derive the
 * source root from this module's path: Next.js can place it in server chunks.
 * @param {{ projectRoot?: string, dataDir?: string, workspaceDir?: string, backupDir?: string }} [options]
 */
export function validateStoragePaths(options = {}) {
  const base = path.resolve(process.cwd());
  const projectRoot = canonicalPath(options.projectRoot || base, base);
  for (const location of [
    options.dataDir || "data",
    options.workspaceDir || "workspaces",
    options.backupDir || "backups",
  ])
    rejectStorageSymlinks(location, projectRoot);
  const dataDir = canonicalPath(options.dataDir || "data", projectRoot);
  const workspaceDir = canonicalPath(
    options.workspaceDir || "workspaces",
    projectRoot,
  );
  const backupDir = canonicalPath(options.backupDir || "backups", projectRoot);
  const roots = [
    { label: "SA_DATA_DIR", value: dataDir },
    { label: "SA_WORKSPACE_DIR", value: workspaceDir },
    { label: "backup directory", value: backupDir },
  ];
  const protectedDirectories = [
    "src",
    "worker",
    "scripts",
    "tests",
    "docs",
    "public",
    "assets",
    "agents",
    "apps",
    "packages",
    "node_modules",
    ".next",
    ".git",
    ".agents",
    ".codex",
    ".cursor",
  ].map((directory) => canonicalPath(directory, projectRoot, true));
  const temporaryRoot = canonicalPath(tmpdir(), projectRoot);
  for (const root of roots) {
    if (contains(root.value, projectRoot))
      throw new Error(
        `${root.label} must not contain or replace the project source directory.`,
      );
    if (contains(root.value, temporaryRoot))
      throw new Error(
        `${root.label} must not contain the system temporary directory used for backup staging.`,
      );
    if (
      protectedDirectories.some((directory) => overlap(root.value, directory))
    )
      throw new Error(
        `${root.label} must remain separate from source, documentation, dependencies and build directories.`,
      );
  }
  for (let left = 0; left < roots.length; left++) {
    for (let right = left + 1; right < roots.length; right++) {
      if (overlap(roots[left].value, roots[right].value))
        throw new Error(
          `Storage roots must be separate: ${roots[left].label} overlaps ${roots[right].label}.`,
        );
    }
  }
  return { projectRoot, dataDir, workspaceDir, backupDir };
}

/** @param {Record<string, string | undefined>} [environment] @param {string} [projectRoot] */
export function resolveStoragePaths(
  environment = process.env,
  projectRoot = process.cwd(),
) {
  return validateStoragePaths({
    projectRoot,
    dataDir: environment.SA_DATA_DIR || "data",
    workspaceDir: environment.SA_WORKSPACE_DIR || "workspaces",
    backupDir: "backups",
  });
}
