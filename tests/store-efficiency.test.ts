import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, describe, expect, it } from "vitest";

const root = mkdtempSync(join(tmpdir(), "sa-change-token-"));
process.env.SA_DATA_DIR = join(root, "data");
process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
const store = await import("../src/lib/store");
afterAll(() => {
  store.closeStore();
  rmSync(root, { recursive: true, force: true });
});

describe("scalar company change observation", () => {
  it("stays stable across idle reads and no-op transactions", () => {
    store.readState();
    const token = store.readStateChangeToken();
    expect(store.readStateChangeToken()).toBe(token);
    store.mutateState(() => undefined);
    expect(store.readStateChangeToken()).toBe(token);
  });

  it("detects committed changes made on the same SQLite connection", () => {
    const token = store.readStateChangeToken();
    store.mutateState((state) => {
      state.settings.paused = !state.settings.paused;
    });
    expect(store.readStateChangeToken()).not.toBe(token);
    expect(store.readStateStamp().revision).toBe(store.readState().revision);
  });

  it("detects changes from another process connection without loading the JS document", () => {
    const token = store.readStateChangeToken();
    const external = new DatabaseSync(join(store.dataDir, "company.sqlite"));
    try {
      external
        .prepare(
          "UPDATE company_state SET document=json_set(document,'$.revision',json_extract(document,'$.revision')+1,'$.settings.workerHeartbeat',?) WHERE id=1",
        )
        .run("2026-12-09T08:00:00.000Z");
    } finally {
      external.close();
    }
    expect(store.readStateChangeToken()).not.toBe(token);
    expect(store.readStateStamp()).toMatchObject({
      workerHeartbeat: "2026-12-09T08:00:00.000Z",
    });
  });

  it("updates the owning worker timestamp without increasing the business revision", () => {
    store.mutateState((state) => {
      state.settings.workerId = "worker-fixture";
    });
    const before = store.readStateStamp();
    const token = store.readStateChangeToken();
    expect(
      store.writeWorkerHeartbeat("worker-fixture", "2026-12-09T08:01:00.000Z"),
    ).toBe(true);
    expect(store.readStateStamp()).toEqual({
      revision: before.revision,
      workerHeartbeat: "2026-12-09T08:01:00.000Z",
    });
    expect(store.readStateChangeToken()).not.toBe(token);
    const after = store.readStateChangeToken();
    expect(
      store.writeWorkerHeartbeat("worker-obsolete", "2026-12-09T08:02:00.000Z"),
    ).toBe(false);
    expect(store.readStateChangeToken()).toBe(after);
    store.mutateState((state) => {
      state.settings.paused = !state.settings.paused;
    });
    expect(store.readStateStamp().revision).toBe(before.revision + 1);
  });
});
