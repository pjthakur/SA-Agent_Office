// Prints three fixture runs as JSON for the browser tests: one stopped at
// audit, one approved after a correction, and one with an assignment running.
import { workflowFixture } from "./workflow-fixture";

async function main() {
  const fixture = await workflowFixture();
  const { store, engine } = fixture;
  fixture.reset();
  const failedRun = fixture.start({ name: "Fixture stopped at audit" });
  fixture.drain((task, owner) => task.stage === "audit" && owner === "sofia");
  const approvedRun = fixture.start({
    name: "Fixture approved by the founder",
  });
  fixture.drain(
    (task, owner, version) =>
      task.stage === "audit" && owner === "neha" && version === 1,
  );
  engine.resolveApproval(store.readState().approvals.at(-1)!.id, true);
  engine.scheduleWork();
  const activeRun = fixture.start({ name: "Fixture in progress" });
  engine.scheduleWork();
  engine.claimTask("fixture-worker");
  store.mutateState((state) => {
    state.settings.workerId = "fixture-worker";
  });
  const base = fixture.snapshot();
  const lease = new Date(Date.now() + 3_600_000).toISOString();
  for (const task of base.tasks)
    if (task.status === "working") task.leaseExpiresAt = lease;
  fixture.close();
  process.stdout.write(
    JSON.stringify({ base, failedRun, approvedRun, activeRun }),
  );
}

void main();
