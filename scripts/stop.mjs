import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveStoragePaths } from "../src/lib/storage-paths.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { dataDir } = resolveStoragePaths(process.env, root);
const pidFile = path.join(dataDir, "launcher.json");
function identity(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return null;
  const r = spawnSync("/bin/ps", ["-p", String(pid), "-o", "lstart="], {
    encoding: "utf8",
  });
  return r.status === 0 ? r.stdout.trim() : null;
}
function matches(item) {
  return Boolean(item.started) && identity(item.pid) === item.started;
}
function signal(pid, value, group = false) {
  try {
    process.kill(group && process.platform !== "win32" ? -pid : pid, value);
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}
try {
  if (!existsSync(pidFile)) {
    console.log("No application launcher is recorded.");
    process.exitCode = 0;
  } else {
    const record = JSON.parse(readFileSync(pidFile, "utf8"));
    if (
      record.version !== 1 ||
      record.root !== root ||
      !Array.isArray(record.children)
    )
      throw new Error(
        "Launcher ownership could not be verified. No processes were stopped.",
      );
    const launcher = {
      pid: record.launcherPid,
      started: record.launcherStarted,
    };
    if (matches(launcher)) signal(launcher.pid, "SIGTERM");
    else
      for (const child of record.children)
        if (matches(child)) signal(child.pid, "SIGTERM", true);
    for (let attempt = 0; attempt < 80; attempt++) {
      if (!matches(launcher) && !record.children.some(matches)) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const remaining = record.children.filter(matches);
    for (const child of remaining) signal(child.pid, "SIGKILL", true);
    if (matches(launcher))
      throw new Error(
        "Launcher did not exit. Inspect it locally before retrying; it was not force-killed.",
      );
    if (existsSync(pidFile)) unlinkSync(pidFile);
    console.log(
      "Stopped the tracked scalableAnnotations application processes.",
    );
  }
} catch (error) {
  console.error(`Shutdown failed: ${error.message}`);
  process.exitCode = 1;
}
