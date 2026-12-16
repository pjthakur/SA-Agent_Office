"use client";
import { create } from "zustand";
import type { Snapshot, RuntimeHealth } from "./contracts";

export interface RefreshOptions {
  revision?: number;
  force?: boolean;
}
type Client = {
  data: Snapshot | null;
  health: RuntimeHealth | null;
  error: string;
  authenticated: boolean | null;
  clearSession: () => void;
  refresh: (options?: RefreshOptions) => Promise<void>;
  acceptEvent: (event: {
    revision: number;
    workerOnline?: boolean;
    workerHeartbeat?: string;
  }) => Promise<void>;
  updateWorkerLiveness: () => void;
  checkHealth: () => Promise<void>;
};

/** One in-flight snapshot, with a follow-up when a mutation outdates that request. */
export function createCompanyStore(
  request: typeof fetch = (...args) => fetch(...args),
) {
  let pending: Promise<void> | undefined;
  let healthPending: Promise<void> | undefined;
  let wantedRevision: number | undefined;
  let forceAgain = false;
  let authEpoch = 0;
  return create<Client>((set, get) => ({
    data: null,
    health: null,
    error: "",
    authenticated: null,
    clearSession() {
      authEpoch++;
      wantedRevision = undefined;
      set({ data: null, health: null, authenticated: false, error: "" });
    },
    refresh(options = {}) {
      const expected = options.revision;
      if (
        !options.force &&
        expected !== undefined &&
        get().data &&
        get().data!.revision >= expected
      )
        return Promise.resolve();
      if (expected !== undefined && Number.isFinite(expected))
        wantedRevision = Math.max(wantedRevision ?? -1, expected);
      if (pending) {
        if (options.force) forceAgain = true;
        return pending;
      }
      pending = (async () => {
        let attempts = 0;
        do {
          forceAgain = false;
          const target = wantedRevision;
          wantedRevision = undefined;
          try {
            const requestEpoch = authEpoch;
            const response = await request("/api/state?view=workspace", {
              cache: "no-store",
            });
            if (response.status === 401) {
              if (requestEpoch === authEpoch) get().clearSession();
              if (forceAgain) continue;
              return;
            }
            const incoming = await response.json();
            if (!response.ok)
              throw new Error(incoming.error || "Connection interrupted");
            if (requestEpoch !== authEpoch) {
              if (forceAgain) continue;
              return;
            }
            if (
              !Number.isSafeInteger(incoming.revision) ||
              incoming.revision < 0
            )
              throw new Error("The workspace returned an invalid revision.");
            const current = get().data;
            if (!current || incoming.revision > current.revision) {
              if (
                current?.settings.workerId &&
                current.settings.workerId === incoming.settings.workerId &&
                Date.parse(current.settings.workerHeartbeat || "") >
                  Date.parse(incoming.settings.workerHeartbeat || "")
              ) {
                incoming.settings.workerHeartbeat =
                  current.settings.workerHeartbeat;
                incoming.workerOnline = current.workerOnline;
              }
              set({ data: incoming, authenticated: true, error: "" });
            } else {
              // A late response must never replace newer records or force a
              // rerender merely because the server serialized the same revision.
              const same = incoming.revision === current.revision;
              const oldHeartbeat = Date.parse(
                current.settings.workerHeartbeat || "",
              );
              const incomingHeartbeat = Date.parse(
                incoming.settings.workerHeartbeat || "",
              );
              const freshLiveness =
                !Number.isFinite(oldHeartbeat) ||
                incomingHeartbeat >= oldHeartbeat;
              const workerOnline =
                incoming.workerOnline === true &&
                (!Number.isFinite(incomingHeartbeat) ||
                  Date.now() - incomingHeartbeat < 15000);
              const livenessChanged =
                same && freshLiveness && workerOnline !== current.workerOnline;
              const heartbeatChanged =
                same &&
                freshLiveness &&
                Number.isFinite(incomingHeartbeat) &&
                incoming.settings.workerHeartbeat !==
                  current.settings.workerHeartbeat;
              if (
                livenessChanged ||
                heartbeatChanged ||
                get().authenticated !== true ||
                get().error
              )
                set({
                  ...(livenessChanged || heartbeatChanged
                    ? {
                        data: {
                          ...current,
                          workerOnline,
                          ...(heartbeatChanged
                            ? {
                                settings: {
                                  ...current.settings,
                                  workerHeartbeat:
                                    incoming.settings.workerHeartbeat,
                                },
                              }
                            : {}),
                        },
                      }
                    : {}),
                  authenticated: true,
                  error: "",
                });
            }
            const requested = Math.max(target ?? -1, wantedRevision ?? -1);
            if (requested > (get().data?.revision ?? -1))
              wantedRevision = requested;
          } catch (error) {
            set({
              error:
                error instanceof Error
                  ? error.message
                  : "Connection interrupted",
            });
            return;
          }
          attempts++;
        } while (
          attempts < 3 &&
          (forceAgain || (wantedRevision ?? -1) > (get().data?.revision ?? -1))
        );
      })().finally(() => {
        pending = undefined;
      });
      return pending;
    },
    async acceptEvent(event) {
      if (
        get().authenticated === false ||
        !event ||
        !Number.isSafeInteger(event.revision) ||
        event.revision < 0
      )
        return;
      const current = get().data;
      if (current && event.revision < current.revision) return;
      if (current) {
        const before = Date.parse(current.settings.workerHeartbeat || "");
        const incoming =
          typeof event.workerHeartbeat === "string"
            ? Date.parse(event.workerHeartbeat)
            : NaN;
        const validHeartbeat = Number.isFinite(incoming);
        const fresh =
          !validHeartbeat || !Number.isFinite(before) || incoming >= before;
        if (fresh) {
          const heartbeatChanged =
            validHeartbeat &&
            event.workerHeartbeat !== current.settings.workerHeartbeat;
          const heartbeat = validHeartbeat ? incoming : before;
          const workerOnline =
            typeof event.workerOnline === "boolean"
              ? event.workerOnline &&
                Number.isFinite(heartbeat) &&
                Date.now() - heartbeat < 15000
              : current.workerOnline;
          if (heartbeatChanged || workerOnline !== current.workerOnline)
            set({
              data: {
                ...current,
                workerOnline,
                ...(heartbeatChanged
                  ? {
                      settings: {
                        ...current.settings,
                        workerHeartbeat: event.workerHeartbeat,
                      },
                    }
                  : {}),
              },
            });
        }
      }
      await get().refresh({ revision: event.revision });
    },
    updateWorkerLiveness() {
      const current = get().data;
      if (!current?.workerOnline) return;
      const heartbeat = current.settings.workerHeartbeat
        ? Date.parse(current.settings.workerHeartbeat)
        : NaN;
      if (!Number.isFinite(heartbeat) || Date.now() - heartbeat >= 15000)
        set({ data: { ...current, workerOnline: false } });
    },
    checkHealth() {
      if (healthPending) return healthPending;
      healthPending = (async () => {
        try {
          const requestEpoch = authEpoch;
          const response = await request("/api/health", { cache: "no-store" });
          if (response.status === 401) {
            if (requestEpoch === authEpoch) get().clearSession();
            return;
          }
          if (response.ok) {
            const health = await response.json();
            if (requestEpoch === authEpoch) set({ health });
          }
        } catch {
          /* Snapshot errors, rather than a health probe, own the banner. */
        }
      })().finally(() => {
        healthPending = undefined;
      });
      return healthPending;
    },
  }));
}

/** Runs a company action and reports the outcome to the person. */
export type Perform = (type: string, payload?: unknown) => Promise<unknown>;

export const useCompany = createCompanyStore();
export async function action(type: string, payload?: unknown) {
  const response = await fetch("/api/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, payload }),
  });
  const result = await response.json();
  if (response.status === 401) useCompany.getState().clearSession();
  if (!response.ok) throw new Error(result.error || "Operation failed");
  await useCompany.getState().refresh({ force: true });
  return result.result;
}
