// Runs written by the real engine in a temporary folder. The Claude process is
// replaced, so nothing is sent anywhere and no company record is read.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Snapshot, Task, Workflow } from "../../src/lib/contracts";

/** Return true to make a reviewer or auditor turn a file down. */
export type Refuse = (task: Task, ownerId: string, version: number) => boolean;

export async function workflowFixture() {
  const root = mkdtempSync(join(tmpdir(), "sa-fixture-"));
  process.env.SA_DATA_DIR = join(root, "data");
  process.env.SA_WORKSPACE_DIR = join(root, "workspaces");
  const store = await import("../../src/lib/store");
  const engine = await import("../../src/lib/engine");
  const { makeSeed } = await import("../../src/lib/seed");

  const reset = () =>
    store.mutateState((state) => {
      Object.assign(state, makeSeed());
      Object.assign(state.settings, {
        billingConfirmed: true,
        runtimeEnabled: true,
        workerHeartbeat: new Date().toISOString(),
      });
    });

  /** Start the seeded workflow, with smaller teams when `people` names them. */
  function start(
    options: {
      name?: string;
      people?: Record<string, string[]>;
      maxCorrections?: number;
    } = {},
  ) {
    const base = structuredClone(makeSeed().workflows[0]);
    for (const node of base.nodes) {
      const team = options.people?.[node.id];
      if (team)
        Object.assign(node.config, { count: team.length, employeeIds: team });
      if (["produce", "review", "audit"].includes(node.id))
        node.config.maxCorrections = options.maxCorrections ?? 1;
    }
    const workflow = engine.saveWorkflow({
      ...base,
      ...(options.name ? { name: options.name } : {}),
      id: `fixture-${store.readState().workflows.length}`,
    } as Workflow);
    engine.startWorkflow(workflow.id, {
      simulated: false,
      subscriptionVerified: true,
    });
    return store.readState().runs.at(-1)!.id;
  }

  /** Finish every assignment that can be claimed. */
  function drain(refuse: Refuse = () => false) {
    for (let step = 0; step < 40; step++) {
      engine.scheduleWork();
      let task: Task | undefined;
      while ((task = engine.claimTask("fixture-worker"))) {
        const current = task;
        const files = store
          .readState()
          .artifacts.filter((file) =>
            current.inputArtifactIds.includes(file.id),
          );
        const output = ["review", "audit"].includes(current.stage)
          ? JSON.stringify({
              reviews: files.map((file) => {
                const no = refuse(current, file.employeeId, file.version);
                return {
                  artifactId: file.id,
                  artifactVersion: file.version,
                  artifactHash: file.hash,
                  verdict: no ? "fail" : "pass",
                  score: no ? 40 : 92,
                  summary: no ? "The unit is missing." : "Meets the criteria.",
                  defects: no
                    ? [
                        {
                          severity: "major",
                          description: "Field unit missing",
                          evidence: "Row 4 has no unit.",
                          correction: "State the unit.",
                        },
                      ]
                    : [],
                };
              }),
            })
          : `Fixture output ${current.id} attempt ${current.attempts}`;
        engine.completeTask(current.id, output);
      }
    }
  }

  return {
    store,
    engine,
    reset,
    start,
    drain,
    snapshot: (patch: Partial<Snapshot> = {}): Snapshot =>
      structuredClone({ ...store.readState(), workerOnline: true, ...patch }),
    close() {
      store.closeStore();
      rmSync(root, { recursive: true, force: true });
    },
  };
}
