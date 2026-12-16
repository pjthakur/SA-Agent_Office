import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveStoragePaths } from "../src/lib/storage-paths.mjs";
import { readLocalAccessCode } from "../src/lib/access-code.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const { dataDir, workspaceDir } = resolveStoragePaths(process.env, root);
const pidFile = path.join(dataDir, "launcher.json");
const port = Number(process.env.SA_PORT || 3000);
const production = process.argv.includes("--production");
const children = [];
let stopping = false;
let ownsPidFile = false;

function started(pid) {
  const r = spawnSync("/bin/ps", ["-p", String(pid), "-o", "lstart="], {
    encoding: "utf8",
  });
  return r.status === 0 ? r.stdout.trim() : null;
}
function alive(pid, stamp) {
  return (
    Number.isSafeInteger(pid) &&
    pid > 1 &&
    typeof stamp === "string" &&
    stamp.length > 0 &&
    started(pid) === stamp
  );
}
function signalGroup(pid, signal) {
  try {
    process.kill(process.platform === "win32" ? pid : -pid, signal);
  } catch (error) {
    if (error.code !== "ESRCH")
      console.error(`Could not signal process ${pid}: ${error.message}`);
  }
}
function removePidFile() {
  if (!ownsPidFile) return;
  try {
    const record = JSON.parse(readFileSync(pidFile, "utf8"));
    if (record.launcherPid === process.pid) unlinkSync(pidFile);
  } catch {}
}
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) signalGroup(child.pid, "SIGTERM");
  const timer = setTimeout(() => {
    for (const child of children)
      if (child.exitCode === null && child.signalCode === null)
        signalGroup(child.pid, "SIGKILL");
  }, 6000);
  await Promise.all(
    children.map((child) =>
      child.exitCode !== null || child.signalCode !== null
        ? Promise.resolve()
        : new Promise((resolve) => child.once("exit", resolve)),
    ),
  );
  clearTimeout(timer);
  removePidFile();
  process.exitCode = code;
}
async function checkPort() {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });
}

try {
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error("SA_PORT must be an integer from 1024 to 65535.");
  for (const required of [
    "node_modules/next/dist/bin/next",
    "node_modules/tsx/dist/loader.mjs",
    "worker/main.ts",
  ])
    if (!existsSync(path.join(root, required)))
      throw new Error(
        `Missing ${required}. Install dependencies and complete the application before starting.`,
      );
  if (production && !existsSync(path.join(root, ".next/BUILD_ID")))
    throw new Error("Run npm run build before npm start.");
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  if (existsSync(pidFile)) {
    let previous;
    try {
      previous = JSON.parse(readFileSync(pidFile, "utf8"));
    } catch {
      throw new Error(
        "The launcher record is unreadable. Inspect it locally before restarting.",
      );
    }
    if (previous.root !== root)
      throw new Error(
        "This data directory belongs to a different project launcher.",
      );
    if (alive(previous.launcherPid, previous.launcherStarted))
      throw new Error(
        "scalableAnnotations is already running. Use npm run stop first.",
      );
    if (previous.children?.some((child) => alive(child.pid, child.started)))
      throw new Error(
        "A tracked application process is still running. Use npm run stop before restarting.",
      );
    unlinkSync(pidFile);
  }
  await checkPort();
  const founderAccessCode = readLocalAccessCode(dataDir);
  const record = {
    version: 1,
    root,
    launcherPid: process.pid,
    launcherStarted: started(process.pid),
    port,
    children: [],
  };
  writeFileSync(pidFile, JSON.stringify(record, null, 2), {
    mode: 0o600,
    flag: "wx",
  });
  ownsPidFile = true;
  const childEnv = {
    ...process.env,
    SA_PORT: String(port),
    SA_DATA_DIR: dataDir,
    SA_WORKSPACE_DIR: workspaceDir,
  };
  const definitions = [
    {
      kind: "worker",
      args: ["--import", "tsx", path.join(root, "worker/main.ts")],
    },
    {
      kind: "web",
      args: [
        path.join(root, "node_modules/next/dist/bin/next"),
        production ? "start" : "dev",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
    },
  ];
  for (const definition of definitions) {
    const child = spawn(process.execPath, definition.args, {
      cwd: root,
      env: childEnv,
      stdio: "inherit",
      detached: process.platform !== "win32",
      shell: false,
    });
    if (!child.pid) throw new Error(`Could not launch ${definition.kind}.`);
    children.push(child);
    record.children.push({
      kind: definition.kind,
      pid: child.pid,
      started: started(child.pid),
    });
    writeFileSync(pidFile, JSON.stringify(record, null, 2), { mode: 0o600 });
    child.once("error", (error) => {
      console.error(`${definition.kind}: ${error.message}`);
      void shutdown(1);
    });
    child.once("exit", (code, signal) => {
      if (!stopping) {
        console.error(
          `${definition.kind} stopped (${signal || code}). Stopping the application.`,
        );
        void shutdown(code === 0 ? 0 : 1);
      }
    });
  }
  console.log(`\nscalableAnnotations · http://127.0.0.1:${port}`);
  if (process.stdout.isTTY)
    console.log(`Local founder access code: ${founderAccessCode}`);
  else
    console.log(
      "Founder access code is available in the private data/local-access-code file. Read it locally; keep it out of shared logs.",
    );
  console.log(
    "Press Ctrl+C to stop the web application and execution worker.\n",
  );
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
  process.once("SIGHUP", () => void shutdown());
} catch (error) {
  console.error(`Startup failed: ${error.message}`);
  await shutdown(1);
}
