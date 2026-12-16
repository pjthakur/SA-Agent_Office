import type { RefreshOptions } from "./client";

interface ClientUpdates {
  refresh: (options?: RefreshOptions) => Promise<void>;
  acceptEvent: (event: {
    revision: number;
    workerOnline?: boolean;
    workerHeartbeat?: string;
  }) => Promise<void>;
  updateWorkerLiveness: () => void;
}
export interface UpdateEnvironment {
  hidden: () => boolean;
  listenVisibility: (callback: () => void) => () => void;
  openEvents: () => Pick<
    EventSource,
    "onopen" | "onmessage" | "onerror" | "close"
  >;
  now: () => number;
}

/** No open stream or polling timer remains attached to a hidden workspace. */
export function observeWorkspaceUpdates(
  client: ClientUpdates,
  overrides?: UpdateEnvironment,
): () => void {
  const environment = overrides || {
    hidden: () => document.visibilityState === "hidden",
    listenVisibility(callback: () => void) {
      document.addEventListener("visibilitychange", callback);
      return () => document.removeEventListener("visibilitychange", callback);
    },
    openEvents: () => new EventSource("/api/events"),
    now: Date.now,
  };
  let stream: ReturnType<UpdateEnvironment["openEvents"]> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let connected = false;
  let fallbackAt = 0;
  const disconnect = () => {
    if (stream) {
      stream.onopen = null;
      stream.onmessage = null;
      stream.onerror = null;
      stream.close();
    }
    stream = undefined;
    connected = false;
    if (timer) clearInterval(timer);
    timer = undefined;
  };
  const connect = (refresh = true) => {
    disconnect();
    if (environment.hidden()) return;
    client.updateWorkerLiveness();
    if (refresh) void client.refresh();
    fallbackAt = environment.now();
    stream = environment.openEvents();
    stream.onopen = () => {
      connected = true;
    };
    stream.onmessage = (event) => {
      try {
        void client.acceptEvent(JSON.parse(event.data));
      } catch {
        /* A malformed notification does not replace company records. */
      }
    };
    stream.onerror = () => {
      connected = false;
    };
    timer = setInterval(() => {
      client.updateWorkerLiveness();
      if (!connected && environment.now() - fallbackAt >= 30000) {
        fallbackAt = environment.now();
        void client.refresh();
      }
    }, 5000);
  };
  const unlisten = environment.listenVisibility(() =>
    environment.hidden() ? disconnect() : connect(),
  );
  connect(false); // Initial authentication already loaded the current snapshot.
  return () => {
    unlisten();
    disconnect();
  };
}
