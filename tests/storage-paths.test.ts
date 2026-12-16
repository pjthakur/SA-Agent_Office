import { afterEach, describe, expect, it } from "vitest";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  resolveStoragePaths,
  validateStoragePaths,
} from "../src/lib/storage-paths.mjs";

const temporaryDirectories: string[] = [];
function fixture() {
  const directory = mkdtempSync(path.join(tmpdir(), "sa-path-check-"));
  temporaryDirectories.push(directory);
  const projectRoot = path.join(directory, "project");
  mkdirSync(projectRoot);
  for (const child of ["src", "worker", "scripts", "tests", "docs"])
    mkdirSync(path.join(projectRoot, child));
  return { directory, projectRoot };
}
afterEach(() => {
  for (const directory of temporaryDirectories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

describe("separate storage roots", () => {
  it("resolves defaults and relative overrides against one project root", () => {
    const { projectRoot } = fixture();
    const roots = resolveStoragePaths({}, projectRoot);
    expect(roots.dataDir).toBe(path.join(roots.projectRoot, "data"));
    expect(roots.workspaceDir).toBe(path.join(roots.projectRoot, "workspaces"));
    expect(roots.backupDir).toBe(path.join(roots.projectRoot, "backups"));
    const custom = resolveStoragePaths(
      { SA_DATA_DIR: "private/company", SA_WORKSPACE_DIR: "private/employees" },
      projectRoot,
    );
    expect(custom.dataDir).toBe(
      path.join(roots.projectRoot, "private/company"),
    );
    expect(custom.workspaceDir).toBe(
      path.join(roots.projectRoot, "private/employees"),
    );
  });

  it("preserves existing sibling custom roots and isolated browser-test roots", () => {
    const { directory, projectRoot } = fixture();
    const dataDir = path.join(directory, "private-data");
    const workspaceDir = path.join(directory, "private-workspaces");
    mkdirSync(dataDir);
    mkdirSync(workspaceDir);
    writeFileSync(path.join(dataDir, "preserved.txt"), "unchanged");
    expect(
      resolveStoragePaths(
        { SA_DATA_DIR: dataDir, SA_WORKSPACE_DIR: workspaceDir },
        projectRoot,
      ).dataDir,
    ).toContain("private-data");
    const testRoots = resolveStoragePaths(
      {
        SA_DATA_DIR: ".test-runtime/data",
        SA_WORKSPACE_DIR: ".test-runtime/workspaces",
      },
      projectRoot,
    );
    expect(testRoots.dataDir).toContain(
      `${path.sep}.test-runtime${path.sep}data`,
    );
  });

  it.each([
    ["data", "data/workspaces"],
    ["private", "private"],
    ["workspaces/nested", "workspaces"],
  ])("rejects data/workspace overlap: %s and %s", (dataDir, workspaceDir) => {
    const { projectRoot } = fixture();
    expect(() =>
      validateStoragePaths({ projectRoot, dataDir, workspaceDir }),
    ).toThrow(/overlaps/);
  });

  it.each([
    ".",
    "..",
    "src",
    "src/generated",
    "worker/data",
    "scripts/data",
    "tests/data",
    "docs/data",
    "public/private",
    "node_modules/private",
    ".next/private",
    ".git/private",
  ])("rejects source and project collisions: %s", (dataDir) => {
    const { projectRoot } = fixture();
    expect(() => validateStoragePaths({ projectRoot, dataDir })).toThrow(
      /source|separate/,
    );
  });

  it("rejects backup overlap and the backup staging ancestor", () => {
    const { projectRoot } = fixture();
    expect(() =>
      validateStoragePaths({ projectRoot, dataDir: "backups/nested" }),
    ).toThrow(/overlaps/);
    expect(() =>
      validateStoragePaths({ projectRoot, backupDir: "data/archives" }),
    ).toThrow(/overlaps/);
    expect(() =>
      validateStoragePaths({ projectRoot, dataDir: tmpdir() }),
    ).toThrow(/source|temporary/);
  });

  it("rejects existing files and resolves symlink aliases before overlap checks", () => {
    const { directory, projectRoot } = fixture();
    writeFileSync(path.join(projectRoot, "existing-file"), "source");
    expect(() =>
      validateStoragePaths({ projectRoot, dataDir: "existing-file" }),
    ).toThrow(/directories/);
    const shared = path.join(directory, "shared");
    mkdirSync(shared);
    symlinkSync(shared, path.join(projectRoot, "alias"));
    expect(() =>
      validateStoragePaths({
        projectRoot,
        dataDir: "alias",
        workspaceDir: path.join(shared, "nested"),
      }),
    ).toThrow(/symbolic-link/);
    symlinkSync(
      path.join(projectRoot, "src"),
      path.join(projectRoot, "source-alias"),
    );
    expect(() =>
      validateStoragePaths({ projectRoot, dataDir: "source-alias/generated" }),
    ).toThrow(/symbolic-link/);
  });

  it("accepts a Git worktree whose .git metadata entry is a file", () => {
    const { projectRoot } = fixture();
    writeFileSync(
      path.join(projectRoot, ".git"),
      "gitdir: /not-read-by-this-validator",
    );
    expect(() => resolveStoragePaths({}, projectRoot)).not.toThrow();
  });

  it("rejects a symlinked external ancestor and a broken storage leaf", () => {
    const { directory, projectRoot } = fixture();
    const external = path.join(directory, "external");
    mkdirSync(external);
    const alias = path.join(directory, "external-alias");
    symlinkSync(external, alias);
    expect(() =>
      validateStoragePaths({
        projectRoot,
        dataDir: path.join(alias, "nested"),
      }),
    ).toThrow(/symbolic-link/);
    symlinkSync(
      path.join(directory, "missing"),
      path.join(projectRoot, "broken"),
    );
    expect(() =>
      validateStoragePaths({ projectRoot, workspaceDir: "broken" }),
    ).toThrow(/symbolic-link/);
  });

  it("resolves the project from cwd when the module is placed in a server chunk directory", () => {
    const { projectRoot } = fixture();
    const chunk = path.join(
      projectRoot,
      ".next/server/chunks/storage-paths.mjs",
    );
    mkdirSync(path.dirname(chunk), { recursive: true });
    writeFileSync(
      chunk,
      readFileSync(path.resolve("src/lib/storage-paths.mjs")),
    );
    const child = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `const {resolveStoragePaths}=await import(${JSON.stringify(pathToFileURL(chunk).href)});console.log(JSON.stringify(resolveStoragePaths({})));`,
      ],
      { cwd: projectRoot, encoding: "utf8" },
    );
    expect(child.status, child.stderr).toBe(0);
    const roots = JSON.parse(child.stdout) as {
      projectRoot: string;
      dataDir: string;
      workspaceDir: string;
    };
    expect(roots.projectRoot).not.toContain(".next");
    expect(roots.dataDir).toBe(path.join(roots.projectRoot, "data"));
    expect(roots.workspaceDir).toBe(path.join(roots.projectRoot, "workspaces"));
  });
});
