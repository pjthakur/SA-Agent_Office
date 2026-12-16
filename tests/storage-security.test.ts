import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readArtifactFile, writeArtifactFile } from "../src/lib/artifact-files";

const directory = mkdtempSync(join(tmpdir(), "sa-storage-defensive-"));
const previousData = process.env.SA_DATA_DIR,
  previousWorkspaces = process.env.SA_WORKSPACE_DIR;
process.env.SA_DATA_DIR = join(directory, "data");
process.env.SA_WORKSPACE_DIR = join(directory, "workspaces");
const store = await import("../src/lib/store");
const domain = await import("../src/lib/domain");
const engine = await import("../src/lib/engine");
const auth = await import("../src/lib/auth");
const api = await import("../src/app/api/[...path]/route");
const { makeSeed } = await import("../src/lib/seed");
const { createBackup } = await import("../scripts/backup");

beforeEach(() => {
  store.mutateState((state) => Object.assign(state, makeSeed()));
  rmSync(join(store.dataDir, "artifacts"), { recursive: true, force: true });
  rmSync(join(store.dataDir, "local-access-code"), { force: true });
});
afterAll(() => {
  store.closeStore();
  if (previousData === undefined) delete process.env.SA_DATA_DIR;
  else process.env.SA_DATA_DIR = previousData;
  if (previousWorkspaces === undefined) delete process.env.SA_WORKSPACE_DIR;
  else process.env.SA_WORKSPACE_DIR = previousWorkspaces;
  rmSync(directory, { recursive: true, force: true });
});
function artifactFixture() {
  const task = domain.createTask({
    title: "SIMULATED storage fixture",
    instructions: "Return a fixture note.",
    employeeId: "alex",
    simulated: true,
  });
  expect(engine.claimTask("storage-test")?.id).toBe(task.id);
  engine.completeTask(
    task.id,
    "SIMULATED storage fixture — no genuine model request.",
  );
  return store
    .readState()
    .artifacts.find((artifact) => artifact.taskId === task.id)!;
}
async function download(id: string) {
  return api.GET(
    new Request(`http://127.0.0.1:3000/api/artifacts/${id}`, {
      headers: {
        host: "127.0.0.1:3000",
        cookie: auth.createSessionCookie().split(";")[0],
      },
    }),
    { params: Promise.resolve({ path: ["artifacts", id] }) },
  );
}

describe("defensive immutable artifact persistence", () => {
  it("categorizes new files by immutable identity with private directory/file permissions", () => {
    const artifact = artifactFixture();
    expect(artifact.path).toBe(
      join(store.dataDir, "artifacts", artifact.id, `v1-${artifact.hash}.md`),
    );
    expect(statSync(artifact.path).mode & 0o777).toBe(0o600);
    expect(
      statSync(join(store.dataDir, "artifacts", artifact.id)).mode & 0o777,
    ).toBe(0o700);
    expect(readArtifactFile(store.dataDir, artifact).toString("utf8")).toBe(
      artifact.content,
    );
  });

  it("lists workspace file metadata without sending the body, and previews only the selected version", async () => {
    const artifact = artifactFixture();
    const headers = {
      host: "127.0.0.1:3000",
      cookie: auth.createSessionCookie().split(";")[0],
    };
    const request = (path: string[], query: string) =>
      api.GET(
        new Request(`http://127.0.0.1:3000/api/${path.join("/")}?${query}`, {
          headers,
        }),
        { params: Promise.resolve({ path }) },
      );
    const summary = (await (await request(["state"], "view=workspace")).json())
      .artifacts[0];
    expect(summary.storageLocation).toBe(
      `artifacts/${artifact.id}/v1-${artifact.hash}.md`,
    );
    expect(summary).not.toHaveProperty("content");
    expect(summary).not.toHaveProperty("path");
    expect(
      (await (await request(["state"], "")).json()).artifacts[0].content,
    ).toBe(artifact.content);
    const exact = await request(
      ["artifacts", artifact.id],
      `version=1&hash=${artifact.hash}`,
    );
    expect(await exact.text()).toBe(artifact.content);
    expect(
      (await request(["artifacts", artifact.id], "version=2")).status,
    ).toBe(409);
    expect(
      (await request(["artifacts", artifact.id], "hash=changed")).status,
    ).toBe(409);
  });

  it("serves committed historical versions without making current-only or unrecorded downloads valid", async () => {
    const first = artifactFixture();
    const second = engine.reviseArtifact(
      first.id,
      "SIMULATED revised deliverable.",
    );
    expect(second.priorVersions).toEqual([{ version: 1, hash: first.hash }]);
    const headers = {
      host: "127.0.0.1:3000",
      cookie: auth.createSessionCookie().split(";")[0],
    };
    const get = (segments: string[], query: string) =>
      api.GET(
        new Request(
          `http://127.0.0.1:3000/api/${segments.join("/")}?${query}`,
          { headers },
        ),
        { params: Promise.resolve({ path: segments }) },
      );
    const saved = (version: number, hash: string) =>
      get(["artifacts", first.id, "versions", String(version)], `hash=${hash}`);
    expect(await (await saved(1, first.hash)).text()).toBe(first.content);
    expect(await (await saved(2, second.hash)).text()).toBe(second.content);
    expect(
      (await get(["artifacts", first.id], `version=1&hash=${first.hash}`))
        .status,
    ).toBe(409);
    const orphan = writeArtifactFile(
      store.dataDir,
      first.id,
      1,
      "SIMULATED uncommitted text.",
    );
    expect((await saved(1, orphan.hash)).status).toBe(404);
    // Older workspaces retain the proof in their original revision event.
    store.mutateState((state) => {
      delete state.artifacts[0].priorVersions;
    });
    expect(await (await saved(1, first.hash)).text()).toBe(first.content);
    engine.reviseArtifact(first.id, "SIMULATED third version.");
    store.mutateState((state) => {
      state.events = [];
    });
    expect(await (await saved(1, first.hash)).text()).toBe(first.content);
  });

  it("reuses an exact file after a transaction rollback and retains different content without overwrite", () => {
    expect(() =>
      store.mutateState(() => {
        writeArtifactFile(
          store.dataDir,
          "rollback-fixture",
          2,
          "SIMULATED first content",
        );
        throw new Error("SIMULATED transaction persistence failure");
      }),
    ).toThrow("SIMULATED transaction");
    const retried = writeArtifactFile(
      store.dataDir,
      "rollback-fixture",
      2,
      "SIMULATED first content",
    );
    const changed = writeArtifactFile(
      store.dataDir,
      "rollback-fixture",
      2,
      "SIMULATED revised content",
    );
    expect(retried.path).not.toBe(changed.path);
    expect(readFileSync(retried.path, "utf8")).toBe("SIMULATED first content");
    expect(readFileSync(changed.path, "utf8")).toBe(
      "SIMULATED revised content",
    );
  });

  it("reads legacy flat files under the current root while disregarding historical absolute paths", () => {
    const content = "SIMULATED relocated legacy artifact";
    const hash = createHash("sha256").update(content).digest("hex");
    mkdirSync(join(store.dataDir, "artifacts"), { mode: 0o700 });
    const legacy = join(store.dataDir, "artifacts", "legacy-fixture.v3.md");
    writeFileSync(legacy, content, { mode: 0o600 });
    const artifact = {
      id: "legacy-fixture",
      version: 3,
      hash,
      path: "/retired-machine/data/artifacts/legacy-fixture.v3.md",
    };
    expect(readArtifactFile(store.dataDir, artifact).toString("utf8")).toBe(
      content,
    );
    expect(existsSync(legacy)).toBe(true);
  });

  it("rejects application-owned symlink directories and linked leaves in harmless local fixtures", () => {
    const outside = join(directory, "fixture-outside");
    mkdirSync(outside, { recursive: true });
    symlinkSync(outside, join(store.dataDir, "artifacts"));
    expect(() =>
      writeArtifactFile(store.dataDir, "fixture", 1, "SIMULATED output"),
    ).toThrow(/symbolic link/);
    expect(existsSync(join(outside, "fixture"))).toBe(false);
    rmSync(join(store.dataDir, "artifacts"));
    const artifact = artifactFixture();
    const other = join(outside, "harmless-fixture.txt");
    writeFileSync(other, artifact.content);
    rmSync(artifact.path);
    symlinkSync(other, artifact.path);
    expect(() => readArtifactFile(store.dataDir, artifact)).toThrow(
      /private file/,
    );
  });

  it("downloads verified file bytes after relocation metadata and refuses changed files instead of serving stale cached content", async () => {
    const artifact = artifactFixture();
    store.mutateState((state) => {
      state.artifacts[0].path = "/retired-machine/old-output.md";
    });
    const response = await download(artifact.id);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(artifact.content);
    expect(response.headers.get("content-disposition")).toContain(
      `${artifact.id}.txt`,
    );
    writeFileSync(artifact.path, "SIMULATED changed file fixture");
    const invalid = await download(artifact.id);
    expect(invalid.status).toBe(400);
    expect(await invalid.text()).not.toContain(artifact.content);
  });
});

describe("private founder secret files", () => {
  it("tightens existing database and workspace permissions when a process reopens its store", () => {
    store.closeStore();
    chmodSync(store.dataDir, 0o755);
    chmodSync(store.workspaceDir, 0o755);
    chmodSync(join(store.dataDir, "company.sqlite"), 0o644);
    store.readState();
    expect(statSync(store.dataDir).mode & 0o777).toBe(0o700);
    expect(statSync(store.workspaceDir).mode & 0o777).toBe(0o700);
    expect(statSync(join(store.dataDir, "company.sqlite")).mode & 0o777).toBe(
      0o600,
    );
  });
  it("tightens an existing ordinary access-code file without changing its value", () => {
    const file = join(store.dataDir, "local-access-code");
    const fixture = "a".repeat(48);
    writeFileSync(file, fixture, { mode: 0o644 });
    expect(auth.authenticateCode(fixture)).toBe(true);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readFileSync(file, "utf8")).toBe(fixture);
  });
  it("refuses symbolic or multiply linked secret files without modifying the other fixture file", () => {
    const other = join(directory, "dummy-secret-fixture");
    writeFileSync(other, "b".repeat(48), { mode: 0o644 });
    const file = join(store.dataDir, "local-access-code");
    symlinkSync(other, file);
    expect(() => auth.authenticateCode("b".repeat(48))).toThrow(/private file/);
    rmSync(file);
    linkSync(other, file);
    expect(() => auth.authenticateCode("b".repeat(48))).toThrow(/private file/);
    expect(statSync(other).mode & 0o777).toBe(0o644);
  });
});

describe("private backup and relocated recovery", () => {
  it("refuses a multiply linked backup input before including it in an archive", async () => {
    store.closeStore();
    const outside = join(directory, "outside-fixture.txt");
    const inside = join(store.workspaceDir, "linked-fixture.txt");
    writeFileSync(outside, "SIMULATED unrelated file");
    linkSync(outside, inside);
    try {
      await expect(
        createBackup({
          dataDir: store.dataDir,
          workspaceDir: store.workspaceDir,
          backupDir: join(directory, "backups"),
        }),
      ).rejects.toThrow(/single hard link/);
    } finally {
      rmSync(inside);
    }
  });
  it("archives a consistent database and categorized files, excludes external links, and restores hash-bound reads", async () => {
    const artifact = artifactFixture();
    writeFileSync(
      join(store.workspaceDir, "proof.txt"),
      "SIMULATED workspace proof",
    );
    const outside = join(directory, "outside-backup-fixture.txt");
    writeFileSync(outside, "Harmless excluded fixture");
    symlinkSync(outside, join(store.workspaceDir, "external-link"));
    store.closeStore();
    const receipt = await createBackup({
      dataDir: store.dataDir,
      workspaceDir: store.workspaceDir,
      backupDir: join(directory, "backups"),
    });
    expect(statSync(receipt.output).mode & 0o777).toBe(0o600);
    expect(receipt.skippedSymbolicLinks).toBe(1);
    const listing = spawnSync("/usr/bin/tar", ["-tzf", receipt.output], {
      encoding: "utf8",
    });
    expect(listing.status).toBe(0);
    expect(listing.stdout).not.toContain("external-link");
    expect(listing.stdout).toContain(
      `data/artifacts/${artifact.id}/v1-${artifact.hash}.md`,
    );
    const restored = join(directory, "restored");
    mkdirSync(restored, { mode: 0o700 });
    expect(
      spawnSync("/usr/bin/tar", ["-xzf", receipt.output, "-C", restored])
        .status,
    ).toBe(0);
    const database = new DatabaseSync(join(restored, "data/company.sqlite"), {
      readOnly: true,
    });
    try {
      const record = database
        .prepare("SELECT document FROM company_state WHERE id=1")
        .get() as { document: string };
      const state = JSON.parse(record.document);
      const manifest = JSON.parse(
        readFileSync(join(restored, "manifest.json"), "utf8"),
      );
      expect(manifest.revision).toBe(state.revision);
      expect(statSync(join(restored, "data/company.sqlite")).mode & 0o777).toBe(
        0o600,
      );
      expect(
        readArtifactFile(join(restored, "data"), state.artifacts[0]).toString(
          "utf8",
        ),
      ).toBe(artifact.content);
      expect(readFileSync(join(restored, "workspaces/proof.txt"), "utf8")).toBe(
        "SIMULATED workspace proof",
      );
    } finally {
      database.close();
    }
  });
});
