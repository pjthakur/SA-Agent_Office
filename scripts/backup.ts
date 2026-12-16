import { DatabaseSync, backup } from "node:sqlite";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  closeSync,
  constants,
  existsSync,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  openSync,
  readSync,
  realpathSync,
  writeSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import {
  ensurePrivateDirectory,
  readRegularFile,
  requirePrivateDirectory,
} from "../src/lib/private-files";
import { validateStoragePaths } from "../src/lib/storage-paths.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.resolve(root, process.env.SA_DATA_DIR || "data");
const workspaceDir = path.resolve(
  root,
  process.env.SA_WORKSPACE_DIR || "workspaces",
);
const backupDir = path.join(root, "backups");
function processIsAlive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 1)
    throw new Error(
      "A process record is invalid. Inspect it locally before backing up.",
    );
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}
interface CopyStats {
  symbolicLinks: number;
  specialFiles: number;
}
function copyRegularFile(source: string, destination: string): void {
  const sourceFd = openSync(
    source,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  let destinationFd: number | undefined;
  try {
    const initial = fstatSync(sourceFd);
    if (!initial.isFile() || initial.nlink !== 1)
      throw new Error(
        "Backup inputs must be regular files with a single hard link. Inspect the linked file before retrying.",
      );
    destinationFd = openSync(
      destination,
      constants.O_WRONLY |
        constants.O_CREAT |
        constants.O_EXCL |
        constants.O_NOFOLLOW,
      0o600,
    );
    const buffer = Buffer.alloc(65536);
    let copied = 0;
    while (copied < initial.size) {
      const length = readSync(
        sourceFd,
        buffer,
        0,
        Math.min(buffer.length, initial.size - copied),
        null,
      );
      if (!length)
        throw new Error(
          "A backup input changed while copying. Stop all writers before retrying.",
        );
      for (let offset = 0; offset < length;) {
        const written = writeSync(
          destinationFd,
          buffer,
          offset,
          length - offset,
        );
        if (!written)
          throw new Error("A backup output could not be written completely.");
        offset += written;
      }
      copied += length;
    }
    const final = fstatSync(sourceFd);
    if (
      readSync(sourceFd, buffer, 0, 1, null) ||
      final.size !== initial.size ||
      final.mtimeMs !== initial.mtimeMs
    )
      throw new Error(
        "A backup input changed while copying. Stop all writers before retrying.",
      );
    fsyncSync(destinationFd);
  } finally {
    closeSync(sourceFd);
    if (destinationFd !== undefined) closeSync(destinationFd);
  }
}
function copyTree(
  source: string,
  destination: string,
  stats: CopyStats,
  approvedRoot: string,
): void {
  const initial = lstatSync(source);
  if (!initial.isDirectory() || initial.isSymbolicLink())
    throw new Error("Backup source directories must not be symbolic links.");
  const canonical = realpathSync(source);
  if (
    canonical !== approvedRoot &&
    !canonical.startsWith(approvedRoot + path.sep)
  )
    throw new Error("Backup input escaped its configured source directory.");
  mkdirSync(destination, { recursive: true, mode: 0o700 });
  for (const name of readdirSync(source)) {
    const from = path.join(source, name),
      to = path.join(destination, name),
      stat = lstatSync(from);
    if (stat.isSymbolicLink()) {
      stats.symbolicLinks++;
      continue;
    }
    if (stat.isDirectory()) copyTree(from, to, stats, approvedRoot);
    else if (stat.isFile()) {
      copyRegularFile(from, to);
    } else stats.specialFiles++;
  }
}
export async function createBackup(
  options = { dataDir, workspaceDir, backupDir },
) {
  const locations = validateStoragePaths({ projectRoot: root, ...options });
  const sourceDataDir = requirePrivateDirectory(locations.dataDir);
  const sourceWorkspaceDir = existsSync(locations.workspaceDir)
    ? requirePrivateDirectory(locations.workspaceDir)
    : undefined;
  const targetBackupDir = ensurePrivateDirectory(locations.backupDir);
  const pidFile = path.join(sourceDataDir, "launcher.json");
  if (existsSync(pidFile)) {
    const record = JSON.parse(
      readRegularFile(pidFile, 64_000).toString("utf8"),
    ) as {
      launcherPid: number;
      children: { pid: number }[];
    };
    if (
      processIsAlive(record.launcherPid) ||
      record.children?.some((c) => processIsAlive(c.pid))
    )
      throw new Error(
        "Stop the application with npm run stop before backing up.",
      );
  }
  const workerFile = path.join(sourceDataDir, "worker.lock");
  if (existsSync(workerFile)) {
    const record = JSON.parse(
      readRegularFile(workerFile, 64_000).toString("utf8"),
    ) as { pid: number };
    if (processIsAlive(record.pid))
      throw new Error("Stop the separately launched worker before backing up.");
  }
  const databaseFile = path.join(sourceDataDir, "company.sqlite");
  if (!existsSync(databaseFile))
    throw new Error(
      "No company database exists yet. Start the application once before backing up.",
    );
  for (const file of [
    databaseFile,
    databaseFile + "-wal",
    databaseFile + "-shm",
  ]) {
    const info = lstatSync(file, { throwIfNoEntry: false });
    if (info && (!info.isFile() || info.nlink !== 1))
      throw new Error(
        "The database and its SQLite sidecars must be regular files with a single hard link.",
      );
  }
  const staging = mkdtempSync(path.join(tmpdir(), "sa-hq-backup-"));
  chmodSync(staging, 0o700);
  let database: DatabaseSync | undefined;
  try {
    database = new DatabaseSync(databaseFile, { readOnly: true });
    const row = database
      .prepare("SELECT document FROM company_state WHERE id=1")
      .get() as { document: string } | undefined;
    if (!row) throw new Error("Company records were not found.");
    let state = JSON.parse(row.document) as {
      revision: number;
      settings: { workerHeartbeat?: string };
    };
    if (
      state.settings.workerHeartbeat &&
      Date.now() - Date.parse(state.settings.workerHeartbeat) < 20_000
    )
      throw new Error(
        "The worker recently reported activity. Stop separately launched workers and retry after 20 seconds.",
      );
    mkdirSync(path.join(staging, "data"), { mode: 0o700 });
    const snapshotFile = path.join(staging, "data/company.sqlite");
    await backup(database, snapshotFile);
    chmodSync(snapshotFile, 0o600);
    // Manifest metadata must describe the copied SQLite snapshot, not an earlier
    // source read that could precede another connection's last transaction.
    const snapshot = new DatabaseSync(snapshotFile, { readOnly: true });
    try {
      const copied = snapshot
        .prepare("SELECT document FROM company_state WHERE id=1")
        .get() as { document: string } | undefined;
      if (!copied)
        throw new Error("The backup snapshot did not contain company records.");
      state = JSON.parse(copied.document) as typeof state;
    } finally {
      snapshot.close();
    }
    if (
      state.settings.workerHeartbeat &&
      Date.now() - Date.parse(state.settings.workerHeartbeat) < 20_000
    )
      throw new Error(
        "The worker became active during backup. Stop all writers before retrying.",
      );
    const stats: CopyStats = { symbolicLinks: 0, specialFiles: 0 };
    for (const name of readdirSync(sourceDataDir)) {
      if (
        [
          "company.sqlite",
          "company.sqlite-wal",
          "company.sqlite-shm",
          "launcher.json",
          "worker.lock",
        ].includes(name)
      )
        continue;
      const source = path.join(sourceDataDir, name),
        destination = path.join(staging, "data", name),
        stat = lstatSync(source);
      if (stat.isSymbolicLink()) {
        stats.symbolicLinks++;
        continue;
      }
      if (stat.isDirectory())
        copyTree(source, destination, stats, sourceDataDir);
      else if (stat.isFile()) {
        copyRegularFile(source, destination);
      } else stats.specialFiles++;
    }
    mkdirSync(path.join(staging, "workspaces"), {
      recursive: true,
      mode: 0o700,
    });
    if (sourceWorkspaceDir)
      copyTree(
        sourceWorkspaceDir,
        path.join(staging, "workspaces"),
        stats,
        sourceWorkspaceDir,
      );
    writeFileSync(
      path.join(staging, "manifest.json"),
      JSON.stringify(
        {
          formatVersion: 1,
          createdAt: new Date().toISOString(),
          revision: state.revision,
          includes: ["data", "workspaces"],
          skippedSymbolicLinks: stats.symbolicLinks,
          skippedSpecialFiles: stats.specialFiles,
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    const output = path.join(
      targetBackupDir,
      `scalableAnnotations-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID()}.tar.gz`,
    );
    const result = spawnSync(
      "/usr/bin/tar",
      ["-czf", output, "-C", staging, "data", "workspaces", "manifest.json"],
      {
        encoding: "utf8",
        shell: false,
        env: {
          NODE_ENV: "production",
          PATH: "/usr/bin:/bin",
          HOME: process.env.HOME,
          LANG: "C",
          COPYFILE_DISABLE: "1",
        },
        maxBuffer: 1_000_000,
      },
    );
    if (result.status !== 0) {
      rmSync(output, { force: true });
      throw new Error(`Archive creation failed: ${result.stderr.trim()}`);
    }
    chmodSync(output, 0o600);
    return {
      output,
      revision: state.revision,
      skippedSymbolicLinks: stats.symbolicLinks,
      skippedSpecialFiles: stats.specialFiles,
    };
  } finally {
    database?.close();
    rmSync(staging, { recursive: true, force: true });
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
)
  createBackup()
    .then((receipt) => {
      console.log(`Backup created: ${receipt.output}`);
      console.log(
        "This private archive contains company data and the founder access code. Store it securely.",
      );
      if (receipt.skippedSymbolicLinks || receipt.skippedSpecialFiles)
        console.log(
          `Skipped ${receipt.skippedSymbolicLinks} symbolic links and ${receipt.skippedSpecialFiles} special files.`,
        );
    })
    .catch((error) => {
      console.error(
        `Backup failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      process.exitCode = 1;
    });
