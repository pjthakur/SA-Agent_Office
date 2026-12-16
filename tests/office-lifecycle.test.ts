import { describe, expect, it, vi } from "vitest";
import { createOfficeLifecycle } from "../src/components/office/office-lifecycle";

describe("asynchronous office renderer ownership", () => {
  it("waits for cancelled initialization, destroys its late result once, and preserves the replacement", async () => {
    let generation = 1;
    const destroyFirst = vi.fn(),
      destroyReplacement = vi.fn();
    const first = createOfficeLifecycle(destroyFirst, () => generation === 1);
    let finishInit!: () => void;
    const initialization = new Promise<void>((resolve) => {
      finishInit = resolve;
    });
    const lateResult = initialization.then(() => first.activate());

    first.dispose(); // React cleanup while Pixi init is awaiting a renderer.
    expect(destroyFirst).not.toHaveBeenCalled();
    generation = 2;
    const replacement = createOfficeLifecycle(
      destroyReplacement,
      () => generation === 2,
    );
    expect(replacement.activate()).toBe(true);
    finishInit();

    expect(await lateResult).toBe(false);
    expect(destroyFirst).toHaveBeenCalledTimes(1);
    first.dispose();
    expect(destroyFirst).toHaveBeenCalledTimes(1);
    expect(replacement.isActive()).toBe(true);
    expect(destroyReplacement).not.toHaveBeenCalled();
  });

  it("makes queued draw, resize and ticker callbacks inert before destroying the renderer", () => {
    let renderer: { background: { color: string } } | null = {
      background: { color: "day" },
    };
    let activeAtDestruction = true;
    const lifecycle = createOfficeLifecycle(
      () => {
        activeAtDestruction = lifecycle.isActive();
        renderer = null;
      },
      () => true,
    );
    expect(lifecycle.activate()).toBe(true);
    const queuedDraw = () => {
      if (!lifecycle.isActive()) return;
      renderer!.background.color = "evening";
    };
    queuedDraw();
    expect(renderer!.background.color).toBe("evening");
    lifecycle.dispose();
    expect(activeAtDestruction).toBe(false);
    expect(() => {
      queuedDraw();
      queuedDraw();
      queuedDraw();
    }).not.toThrow();
    expect(renderer).toBeNull();
  });

  it("rejects publication and callbacks when another initialization owns the component", () => {
    let current = true;
    const destroy = vi.fn();
    const lifecycle = createOfficeLifecycle(destroy, () => current);
    current = false;
    expect(lifecycle.activate()).toBe(false);
    expect(lifecycle.isActive()).toBe(false);
    expect(destroy).toHaveBeenCalledTimes(1);
    lifecycle.dispose();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("cleans up rejected initialization once and never reactivates a failed resource", () => {
    const destroy = vi.fn();
    const lifecycle = createOfficeLifecycle(destroy, () => true);
    lifecycle.fail();
    lifecycle.dispose();
    expect(lifecycle.activate()).toBe(false);
    expect(lifecycle.isActive()).toBe(false);
    expect(destroy).toHaveBeenCalledTimes(1);
  });
});
