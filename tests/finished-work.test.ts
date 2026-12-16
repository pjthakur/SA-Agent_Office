// The founder decides when work is done. Marking it done files it away: it
// never approves, releases or deletes anything, and it can be reopened.
import { strFromU8, unzipSync } from "fflate";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { workflowFixture } from "./support/workflow-fixture";

const fixture = await workflowFixture();
const { store, engine, snapshot, drain } = fixture;
const archive = await import("../src/lib/run-archive");
const { currentWork, openWork } = await import("../src/lib/finished-work");
const { workFolder, workFolderZip } = await import("../src/lib/work-folder");

const run = () => store.readState().runs[0];
const start = () =>
  fixture.start({
    people: {
      produce: ["alex", "james"],
      review: ["sarah", "daniel"],
      audit: ["oliver"],
    },
  });
const approve = () => {
  const [approval] = store.readState().approvals;
  engine.resolveApproval(approval.id, true, "Good.");
  drain();
};

beforeEach(() => fixture.reset());
afterAll(() => fixture.close());

describe("marking work as done", () => {
  it("files a completed run away and keeps its status, files and approval", () => {
    start();
    drain();
    approve();
    const before = store.readState();
    expect(before.runs[0].status).toBe("completed");
    engine.finishWork({ id: run().id, name: "Refund policy, December" });
    const after = store.readState();
    expect(after.runs[0]).toMatchObject({
      status: "completed",
      name: "Refund policy, December",
    });
    expect(after.runs[0].finishedAt).toBeTruthy();
    // The workflow it came from keeps its own name.
    expect(after.runs[0].snapshot.name).toBe(before.runs[0].snapshot.name);
    expect(after.artifacts).toEqual(before.artifacts);
    expect(after.approvals).toEqual(before.approvals);
    expect(after.reviews).toEqual(before.reviews);
    expect(after.tasks).toEqual(before.tasks);
  });

  it("refuses while a founder decision is still waiting", () => {
    start();
    drain();
    expect(run().status).toBe("awaiting_approval");
    expect(openWork(store.readState(), run())).toMatchObject({ approvals: 1 });
    expect(() => engine.finishWork({ id: run().id })).toThrow(/still open/);
    expect(run().finishedAt).toBeUndefined();
  });

  it("cancels what is left only when asked, and never approves it", () => {
    start();
    drain();
    engine.finishWork({ id: run().id, cancelOpenWork: true });
    const state = store.readState();
    expect(state.runs[0].status).toBe("cancelled");
    expect(state.approvals[0].status).toBe("invalidated");
    expect(state.artifacts.some((file) => file.status === "approved")).toBe(
      false,
    );
    expect(state.runs[0].finishedAt).toBeTruthy();
  });

  it("keeps a failed run recorded as failed", () => {
    start();
    drain((task, employee) => task.stage === "audit" && employee === "alex");
    expect(run().status).toBe("failed");
    engine.finishWork({ id: run().id, cancelOpenWork: true });
    expect(run().status).toBe("failed");
  });

  it("can be reopened, and refuses unknown work", () => {
    start();
    drain();
    approve();
    engine.finishWork({ id: run().id });
    engine.reopenWork(run().id);
    expect(run().finishedAt).toBeUndefined();
    expect(() => engine.finishWork({ id: "nope" })).toThrow(/not found/i);
    expect(() => engine.reopenWork("nope")).toThrow(/not found/i);
  });

  it("gives a run the name it was started with", () => {
    start();
    const workflow = run().snapshot;
    const named = engine.startWorkflow(workflow.id, {
      simulated: true,
      name: "  January refund pages ",
    });
    expect(named.name).toBe("January refund pages");
    const unnamed = engine.startWorkflow(workflow.id, {
      simulated: true,
      name: " ",
    });
    expect(unnamed.name).toBe(workflow.name);
  });
});

describe("what the working screens show", () => {
  it("returns the same records until something is marked as done", () => {
    start();
    drain();
    const data = snapshot();
    expect(currentWork(data)).toBe(data);
  });

  it("leaves out finished work and keeps the next run", () => {
    start();
    drain();
    approve();
    const first = run().id;
    engine.finishWork({ id: first });
    start();
    const data = snapshot();
    const now = currentWork(data);
    expect(now.runs.map((item) => item.id)).not.toContain(first);
    expect(now.runs).toHaveLength(1);
    for (const list of [now.tasks, now.artifacts, now.approvals])
      expect(list.some((item) => item.runId === first)).toBe(false);
    const gone = new Set(
      data.tasks.filter((t) => t.runId === first).map((t) => t.id),
    );
    expect(now.reviews.some((review) => gone.has(review.taskId))).toBe(false);
    // The full record is untouched.
    expect(data.runs).toHaveLength(2);
    expect(archive.defaultRun(archive.indexRecords(now))?.id).not.toBe(first);
  });
});

describe("the folder you can download", () => {
  it("holds every file version, the reviews and a summary", () => {
    start();
    // Alex is corrected once, so there is an earlier version to keep.
    drain();
    approve();
    engine.finishWork({ id: run().id, name: "Refund policy: A/B?" });
    const state = store.readState();
    const { filename, data } = workFolderZip(state, run().id)!;
    expect(filename).toMatch(/^Refund policy A B \d{4}-\d{2}-\d{2}\.zip$/);
    const files = unzipSync(data);
    const names = Object.keys(files);
    const root = filename.replace(/\.zip$/, "");
    expect(names.every((name) => name.startsWith(`${root}/`))).toBe(true);
    const saved = state.artifacts.filter((file) => file.runId === run().id);
    for (const artifact of saved)
      expect(
        names.some(
          (name) =>
            name.startsWith(`${root}/Files/`) &&
            strFromU8(files[name]) === artifact.content,
        ),
      ).toBe(true);
    expect(names.some((name) => name.includes("/Earlier versions/"))).toBe(
      saved.some((file) => file.version > 1),
    );
    const readme = strFromU8(files[`${root}/Read me.md`]);
    expect(readme).toContain("Refund policy: A/B?");
    expect(strFromU8(files[`${root}/Reviews.md`])).toContain("Sarah");
  });

  it("never lets a title choose a path outside the folder", () => {
    start();
    drain();
    const state = store.readState();
    state.runs[0].name = "../../etc/passwd";
    for (const file of state.artifacts) file.title = "../..\\secret/\u0000x";
    const folder = workFolder(state, run().id, () => Buffer.from("text"))!;
    for (const path of Object.keys(folder.files)) {
      expect(path).not.toMatch(/\.\.|\\|\u0000|^\//);
      expect(path.split("/").length).toBeLessThanOrEqual(3);
    }
  });

  it("says which file could not be read instead of hiding it", () => {
    start();
    drain();
    const state = store.readState();
    const folder = workFolder(state, run().id, () => {
      throw new Error("Deliverable checksum no longer matches.");
    })!;
    expect(Object.keys(folder.files).some((p) => p.includes("/Files/"))).toBe(
      false,
    );
    expect(strFromU8(folder.files[`${folder.name}/Read me.md`])).toContain(
      "Deliverable checksum no longer matches.",
    );
  });

  it("uses the project's name until the run has its own, as the screens do", () => {
    start();
    drain();
    const state = structuredClone(store.readState());
    state.projects.push({
      ...state.projects[0],
      id: "project-refunds",
      name: "Refund pilot · March",
    });
    state.runs[0].projectId = "project-refunds";
    const name = () =>
      workFolder(state, state.runs[0].id, () => Buffer.from(""))!.name;
    expect(name()).toMatch(/^Refund pilot, March \d{4}-\d{2}-\d{2}$/);
    state.runs[0].name = "Refund pack";
    expect(name()).toMatch(/^Refund pack \d{4}-\d{2}-\d{2}$/);
  });

  it("returns nothing for unknown work or a task inside a run", () => {
    start();
    drain();
    const state = store.readState();
    expect(workFolder(state, "nope", () => Buffer.from(""))).toBeUndefined();
    expect(
      workFolder(state, state.tasks[0].id, () => Buffer.from("")),
    ).toBeUndefined();
  });
});
