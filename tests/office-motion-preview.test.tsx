import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Employee, Task } from "../src/lib/contracts";

const canvas = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock("next/dynamic", () => ({
  default:
    () =>
    (props: {
      employees: Employee[];
      tasks: Task[];
      simulationPreview: boolean;
      animationPaused: boolean;
    }) => {
      canvas.render(props);
      return (
        <div
          data-preview-canvas="true"
          data-simulation={String(props.simulationPreview)}
          data-paused={String(props.animationPaused)}
        />
      );
    },
}));
vi.mock("../src/components/common/form-dialog", () => ({
  FormDialog: ({
    open,
    children,
  }: {
    open: boolean;
    children: React.ReactNode;
  }) => (open ? <div role="dialog">{children}</div> : null),
}));
import OfficeMotionPreview, {
  OfficePreviewPlayer,
  PREVIEW_STEPS,
  previewFrame,
  schedulePreviewStep,
} from "../src/components/office/office-motion-preview";
import { officeActivities } from "../src/components/office/office-activity";

afterEach(() => {
  vi.useRealTimers();
  canvas.render.mockClear();
});

describe("strictly opt-in illustrative office activity", () => {
  it("renders only a trigger until explicitly opened, without a second canvas", () => {
    const html = renderToStaticMarkup(<OfficeMotionPreview />);
    expect(html).toContain("Preview activity");
    expect(html).not.toContain("data-preview-canvas");
    expect(canvas.render).not.toHaveBeenCalled();
  });

  it("uses only fictional first names, local identifiers and simulated task fixtures", () => {
    const frame = previewFrame(1);
    expect(frame.employees.map((employee) => employee.name)).toEqual([
      "Leena",
      "Ethan",
      "Nora",
      "Theo",
    ]);
    expect(
      frame.employees.every(
        (employee) =>
          employee.id.startsWith("preview-") &&
          employee.memory.length === 0 &&
          employee.permissions.join(",") === "text_output",
      ),
    ).toBe(true);
    expect(
      frame.tasks.every(
        (task) =>
          task.simulated === true &&
          task.attempts === 0 &&
          task.id.startsWith("preview-") &&
          !task.artifactId &&
          !task.runId,
      ),
    ).toBe(true);
    expect(
      frame.tasks.filter((task) => task.status === "working"),
    ).toHaveLength(2);
  });

  it("represents a finite production, independent review and audit sequence", () => {
    expect(
      previewFrame(0).tasks.every((task) => task.status === "queued"),
    ).toBe(true);
    expect(
      previewFrame(2)
        .tasks.filter((task) => task.status === "working")
        .map((task) => [task.employeeId, task.stage]),
    ).toEqual([["preview-nora", "review"]]);
    expect(
      previewFrame(3)
        .tasks.filter((task) => task.status === "working")
        .map((task) => [task.employeeId, task.stage]),
    ).toEqual([["preview-theo", "audit"]]);
    expect(
      previewFrame(4).tasks.every((task) => task.status === "completed"),
    ).toBe(true);
    expect(previewFrame(999).tasks).toEqual(previewFrame(4).tasks);
    const first = previewFrame(0);
    previewFrame(3);
    expect(first.tasks.every((task) => task.status === "queued")).toBe(true);
  });

  it("drives the shared renderer activity model only through its explicit simulation opt-in", () => {
    for (const [step, expected] of [
      [1, "writing"],
      [2, "reviewing"],
      [3, "auditing"],
    ] as const) {
      const frame = previewFrame(step);
      const preview = [
        ...officeActivities(frame.employees, frame.tasks, {
          simulationPreview: true,
        }).values(),
      ];
      expect(
        preview.some(
          (activity) =>
            activity.animate &&
            activity.kind === expected &&
            activity.simulated,
        ),
      ).toBe(true);
      expect(
        preview.every((activity) => activity.genuineWorking === false),
      ).toBe(true);
      const ordinary = [
        ...officeActivities(frame.employees, frame.tasks, {
          workerOnline: false,
        }).values(),
      ];
      expect(ordinary.every((activity) => activity.animate === false)).toBe(
        true,
      );
    }
  });

  it("labels the illustration and sends the opt-in flag to the same canvas renderer", () => {
    const html = renderToStaticMarkup(<OfficePreviewPlayer />);
    expect(html).toContain("Simulated preview");
    expect(html).toContain(
      "Fictional people. Local animation only. No assignments or AI requests.",
    );
    expect(html).toContain("Reduced motion");
    expect(html).toContain("Next step");
    expect(canvas.render).toHaveBeenCalledOnce();
    expect(canvas.render.mock.calls[0][0]).toMatchObject({
      simulationPreview: true,
      animationPaused: true,
      floor: { id: "preview", name: "Sample studio", kind: "studio" },
    });
  });

  it("stops automatically at the final step instead of looping forever", async () => {
    vi.useFakeTimers();
    let step = 0;
    const arm = () =>
      schedulePreviewStep(step, true, () => {
        step++;
        arm();
      });
    arm();
    await vi.advanceTimersByTimeAsync(
      PREVIEW_STEPS.reduce((sum, item) => sum + item.duration, 0) + 60000,
    );
    expect(step).toBe(PREVIEW_STEPS.length - 1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels its transition on pause, tab hiding or player unmount", async () => {
    vi.useFakeTimers();
    const advance = vi.fn();
    const cleanup = schedulePreviewStep(1, true, advance);
    await vi.advanceTimersByTimeAsync(1000);
    cleanup();
    await vi.advanceTimersByTimeAsync(60000);
    expect(advance).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    schedulePreviewStep(1, false, advance);
    expect(vi.getTimerCount()).toBe(0);
  });
});
