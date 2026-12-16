import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as storage from "../src/lib/storage-paths.mjs";
import { readLocalAccessCode } from "../src/lib/access-code.mjs";
import * as auth from "../src/lib/auth";

const directories: string[] = [];
const originalData = process.env.SA_DATA_DIR,
  originalWorkspaces = process.env.SA_WORKSPACE_DIR;
function fixture() {
  const directory = mkdtempSync(path.join(tmpdir(), "sa-auth-files-"));
  directories.push(directory);
  return directory;
}
afterEach(() => {
  vi.restoreAllMocks();
  if (originalData === undefined) delete process.env.SA_DATA_DIR;
  else process.env.SA_DATA_DIR = originalData;
  if (originalWorkspaces === undefined) delete process.env.SA_WORKSPACE_DIR;
  else process.env.SA_WORKSPACE_DIR = originalWorkspaces;
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});

describe("efficient live access-code verification", () => {
  it("does not mutate already-private directories or secret files on repeated reads", () => {
    const data = path.join(fixture(), "data");
    const value = readLocalAccessCode(data);
    const file = path.join(data, "local-access-code");
    const initialDirectory = statSync(data, { bigint: true }),
      initialFile = statSync(file, { bigint: true });
    for (let count = 0; count < 5; count++)
      expect(readLocalAccessCode(data)).toBe(value);
    expect(statSync(data, { bigint: true }).ctimeNs).toBe(
      initialDirectory.ctimeNs,
    );
    expect(statSync(file, { bigint: true }).ctimeNs).toBe(initialFile.ctimeNs);
    expect(readdirSync(data)).toEqual(["local-access-code"]);
  });

  it("validates a configuration once, revalidates changed configuration, and reads key rotations immediately", () => {
    const directory = fixture();
    process.env.SA_DATA_DIR = path.join(directory, "data");
    process.env.SA_WORKSPACE_DIR = path.join(directory, "workspaces");
    const resolve = vi.spyOn(storage, "resolveStoragePaths");
    const cookie = auth.createSessionCookie().split(";")[0];
    const request = new Request("http://localhost", { headers: { cookie } });
    expect(auth.isAuthenticated(request)).toBe(true);
    auth.createSessionCookie();
    auth.createSessionCookie();
    expect(resolve).toHaveBeenCalledTimes(1);
    writeFileSync(
      path.join(process.env.SA_DATA_DIR, "local-access-code"),
      "c".repeat(48),
      { mode: 0o600 },
    );
    expect(auth.isAuthenticated(request)).toBe(false);
    expect(auth.authenticateCode("c".repeat(48))).toBe(true);
    expect(resolve).toHaveBeenCalledTimes(1);
    process.env.SA_WORKSPACE_DIR = path.join(directory, "changed-workspaces");
    expect(auth.authenticateCode("c".repeat(48))).toBe(true);
    expect(resolve).toHaveBeenCalledTimes(2);
  });

  it("rechecks changed live ancestors even after a directory was previously accepted", () => {
    const root = fixture(),
      parent = path.join(root, "private");
    const data = path.join(parent, "data");
    readLocalAccessCode(data);
    const preserved = path.join(root, "preserved");
    renameSync(parent, preserved);
    const alternate = path.join(root, "alternate");
    mkdirSync(alternate);
    symlinkSync(alternate, parent);
    expect(() => readLocalAccessCode(data)).toThrow(/symbolic-link/);
    expect(readdirSync(alternate)).toEqual([]);
  });

  it("publishes one complete winning secret for simultaneous process initializers", async () => {
    const data = path.join(fixture(), "data");
    const module = pathToFileURL(path.resolve("src/lib/access-code.mjs")).href;
    const script = `import {createHash} from 'node:crypto'; import {readLocalAccessCode} from ${JSON.stringify(module)}; const value=readLocalAccessCode(${JSON.stringify(data)}); console.log(createHash('sha256').update(value).digest('hex'));`;
    const hashes = await Promise.all(
      Array.from(
        { length: 4 },
        () =>
          new Promise<string>((resolve, reject) => {
            const child = spawn(
              process.execPath,
              ["--input-type=module", "-e", script],
              { shell: false, stdio: ["ignore", "pipe", "pipe"] },
            );
            let output = "",
              error = "";
            child.stdout.on("data", (chunk) => {
              output += String(chunk);
            });
            child.stderr.on("data", (chunk) => {
              error += String(chunk);
            });
            child.on("error", reject);
            child.on("close", (code) =>
              code === 0
                ? resolve(output.trim())
                : reject(
                    new Error(error || "Access-code fixture process failed"),
                  ),
            );
          }),
      ),
    );
    expect(hashes.every((hash) => /^[a-f0-9]{64}$/.test(hash))).toBe(true);
    expect(new Set(hashes).size).toBe(1);
    expect(readdirSync(data)).toEqual(["local-access-code"]);
    expect(readLocalAccessCode(data)).toMatch(/^[a-f0-9]{48}$/);
  });
});
