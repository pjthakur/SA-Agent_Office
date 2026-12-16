import type { StateStamp } from "./store";

export interface StateEventSource {
  token: () => string;
  stamp: () => StateStamp;
  authorized: () => boolean;
  now?: () => number;
}

/** Keep idle connections cheap while still announcing a crashed worker. */
export function stateEventStream(
  signal: AbortSignal,
  source: StateEventSource,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const now = source.now || Date.now;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopped = false;
  let stop: () => void = () => {};
  return new ReadableStream<Uint8Array>({
    start(controller) {
      let token: string | undefined;
      let stamp: StateStamp | undefined;
      let sent = "";
      let keepaliveAt = now();
      stop = () => {
        if (stopped) return;
        stopped = true;
        if (timer) clearInterval(timer);
        signal.removeEventListener("abort", stop);
        try {
          controller.close();
        } catch {
          /* Cancellation may have closed it. */
        }
      };
      const send = () => {
        if (stopped) return;
        try {
          if (!source.authorized() || signal.aborted) {
            stop();
            return;
          }
          const next = source.token();
          if (!stamp || token !== next) {
            stamp = source.stamp();
            token = next;
          }
          const heartbeat = stamp.workerHeartbeat
            ? Date.parse(stamp.workerHeartbeat)
            : NaN;
          const workerOnline =
            Number.isFinite(heartbeat) && now() - heartbeat < 15000;
          const key = `${stamp.revision}:${workerOnline}:${stamp.workerHeartbeat || ""}`;
          if (key !== sent) {
            sent = key;
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ revision: stamp.revision, workerOnline, workerHeartbeat: stamp.workerHeartbeat })}\n\n`,
              ),
            );
            keepaliveAt = now();
          } else if (now() - keepaliveAt >= 15000) {
            controller.enqueue(encoder.encode(": heartbeat\n\n"));
            keepaliveAt = now();
          }
        } catch {
          stop();
        }
      };
      signal.addEventListener("abort", stop, { once: true });
      send();
      if (!stopped) timer = setInterval(send, 2000);
    },
    cancel() {
      stop();
    },
  });
}
