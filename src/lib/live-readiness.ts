import type { Settings } from "./contracts";

/**
 * The first reason a genuine Claude run cannot start, or undefined when it can.
 * Billing rests on the founder's recorded attestation; the CLI cannot verify it.
 */
export function liveRunBlocker({
  settings,
  subscriptionVerified,
  workerOnline,
}: {
  settings: Pick<
    Settings,
    "billingConfirmed" | "runtimeEnabled" | "paused" | "emergencyStop"
  >;
  subscriptionVerified: boolean;
  workerOnline: boolean;
}): string | undefined {
  if (settings.emergencyStop)
    return "Reset emergency stop before starting work.";
  if (!settings.billingConfirmed)
    return "Confirm in Settings that usage credits and auto-reload are disabled before starting a Claude run.";
  if (!settings.runtimeEnabled)
    return "Claude execution is off. Enable it in Settings before starting a Claude run.";
  if (settings.paused)
    return "The company queue is paused. Resume it in Settings before starting a Claude run.";
  if (!subscriptionVerified)
    return "A Claude subscription login could not be verified. Check the connection in Settings.";
  if (!workerOnline)
    return "The local worker is offline. Start it before starting a Claude run.";
}
