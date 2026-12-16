import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  observeWorkspaceUpdates,
  type UpdateEnvironment,
} from "../src/lib/client-observer";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T08:00:00Z"));
});
afterEach(() => vi.useRealTimers());

function fixture(initiallyHidden = false) {
  let hidden = initiallyHidden;
  let visibility = () => {};
  const sources: {
    onopen: ((event: Event) => unknown) | null;
    onmessage: ((event: MessageEvent) => unknown) | null;
    onerror: ((event: Event) => unknown) | null;
    close: ReturnType<typeof vi.fn>;
  }[] = [];
  const client = {
    refresh: vi.fn(async () => {}),
    acceptEvent: vi.fn(async () => {}),
    updateWorkerLiveness: vi.fn(),
  };
  const environment: UpdateEnvironment = {
    hidden: () => hidden,
    now: Date.now,
    listenVisibility(callback) {
      visibility = callback;
      return () => {
        visibility = () => {};
      };
    },
    openEvents() {
      const source = {
        onopen: null,
        onmessage: null,
        onerror: null,
        close: vi.fn(),
      };
      sources.push(source);
      return source;
    },
  };
  return {
    client,
    environment,
    sources,
    show(value: boolean) {
      hidden = !value;
      visibility();
    },
  };
}

describe("visible workspace subscriptions", () => {
  it("opens no stream or timer for an initially hidden tab", async () => {
    const item = fixture(true);
    const stop = observeWorkspaceUpdates(item.client, item.environment);
    await vi.advanceTimersByTimeAsync(60000);
    expect(item.sources).toHaveLength(0);
    expect(item.client.refresh).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });

  it("suspends hidden tabs and refreshes once when the user returns", async () => {
    const item = fixture();
    const stop = observeWorkspaceUpdates(item.client, item.environment);
    item.sources[0].onopen?.(new Event("open"));
    item.show(false);
    await vi.advanceTimersByTimeAsync(60000);
    expect(item.sources[0].close).toHaveBeenCalledOnce();
    expect(item.client.refresh).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    item.show(true);
    expect(item.sources).toHaveLength(2);
    expect(item.client.refresh).toHaveBeenCalledOnce();
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses stream revisions without redundant polling while connected", async () => {
    const item = fixture();
    const stop = observeWorkspaceUpdates(item.client, item.environment);
    item.sources[0].onopen?.(new Event("open"));
    item.sources[0].onmessage?.(
      new MessageEvent("message", {
        data: '{"revision":9,"workerOnline":false}',
      }),
    );
    await vi.advanceTimersByTimeAsync(60000);
    expect(item.client.acceptEvent).toHaveBeenCalledWith({
      revision: 9,
      workerOnline: false,
    });
    expect(item.client.refresh).not.toHaveBeenCalled();
    expect(item.client.updateWorkerLiveness).toHaveBeenCalled();
    stop();
  });

  it("retains a bounded fallback when the stream disconnects", async () => {
    const item = fixture();
    const stop = observeWorkspaceUpdates(item.client, item.environment);
    item.sources[0].onerror?.(new Event("error"));
    await vi.advanceTimersByTimeAsync(29000);
    expect(item.client.refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(item.client.refresh).toHaveBeenCalledOnce();
    stop();
  });
});
