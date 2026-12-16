"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Pause, Play, RotateCcw } from "lucide-react";
import type {
  Employee,
  EmployeeConfig,
  Task,
  TaskStatus,
} from "@/lib/contracts";
import { Button } from "@/components/ui/button";
import { FormDialog } from "../common/form-dialog";
import { SimulatedBadge } from "../common/status";
import { OfficeLoading } from "./office-loading";

const OfficeCanvas = dynamic(() => import("./office-canvas"), {
  ssr: false,
  loading: OfficeLoading,
});

const FIXTURE_TIME = "2000-01-01T00:00:00.000Z";
const PREVIEW_FLOOR = {
  id: "preview",
  name: "Sample studio",
  number: 1,
  kind: "studio" as const,
};
export const PREVIEW_STEPS = [
  {
    label: "Queued",
    description: "Four fictional sample assignments are waiting.",
    duration: 1800,
    statuses: ["queued", "queued", "queued", "queued"],
  },
  {
    label: "Production",
    description: "Leena and Ethan illustrate two independent production desks.",
    duration: 5500,
    statuses: ["working", "working", "queued", "queued"],
  },
  {
    label: "Independent review",
    description: "Nora illustrates a review after production finishes.",
    duration: 5000,
    statuses: ["completed", "completed", "working", "queued"],
  },
  {
    label: "Final check",
    description: "Theo illustrates a separate final audit.",
    duration: 4500,
    statuses: ["completed", "completed", "completed", "working"],
  },
  {
    label: "Complete",
    description:
      "The illustration has finished. Nothing was submitted or saved.",
    duration: 0,
    statuses: ["completed", "completed", "completed", "completed"],
  },
] as const;

const samplePeople = [
  {
    name: "Leena",
    role: "Sample researcher",
    departmentId: "research",
    shirt: "#6f91ad",
    skin: "#d5a17e",
    hair: "#302a2a",
    x: 320,
    y: 350,
  },
  {
    name: "Ethan",
    role: "Sample producer",
    departmentId: "data",
    shirt: "#a690be",
    skin: "#ecc6a6",
    hair: "#6b4d3a",
    x: 530,
    y: 350,
  },
  {
    name: "Nora",
    role: "Sample reviewer",
    departmentId: "quality",
    shirt: "#5b9c92",
    skin: "#b57f5c",
    hair: "#29282c",
    x: 320,
    y: 525,
  },
  {
    name: "Theo",
    role: "Sample auditor",
    departmentId: "quality",
    shirt: "#b78e69",
    skin: "#e4b899",
    hair: "#574039",
    x: 530,
    y: 525,
  },
];

/** Isolated illustrative data. These identities never enter the company store. */
export function previewFrame(index: number): {
  employees: Employee[];
  tasks: Task[];
} {
  const step = Math.max(
    0,
    Math.min(PREVIEW_STEPS.length - 1, Math.floor(index) || 0),
  );
  const employees = samplePeople.map((person, personIndex): Employee => {
    const config: EmployeeConfig = {
      designation: person.role,
      departmentId: person.departmentId,
      managerId: "",
      responsibilities: ["Fictional office motion illustration only."],
      skills: [],
      personality: "Illustrative sample identity.",
      instructions:
        "This is a local drawing fixture, not a registered or executable employee.",
      permissions: ["text_output"],
      model: "auto",
      effort: "low",
      maxConcurrent: 1,
    };
    return {
      ...config,
      id: `preview-${person.name.toLowerCase()}`,
      name: person.name,
      kind: "claude",
      status: "ready",
      employmentType: "temporary",
      version: 1,
      history: [],
      appearance: {
        skin: person.skin,
        hair: person.hair,
        shirt: person.shirt,
        glasses: personIndex === 2,
        style: personIndex,
      },
      workstation: { x: person.x, y: person.y },
      memory: [],
      temporaryRoles: [],
      createdAt: FIXTURE_TIME,
      readiness: ["Fictional preview only; no registered execution access."],
    };
  });
  const titles = [
    "Illustrative research",
    "Illustrative drafting",
    "Illustrative review",
    "Illustrative final check",
  ];
  const tasks = employees.map((employee, personIndex): Task => ({
    id: `preview-task-${personIndex}`,
    title: titles[personIndex],
    employeeId: employee.id,
    instructions:
      "SIMULATED PREVIEW: local display fixture only. No assignment has been created, run or saved.",
    acceptanceCriteria:
      "Illustrate a finite office activity sequence without making model requests or changing company records.",
    requiredSkills: [],
    stage:
      personIndex === 2 ? "review" : personIndex === 3 ? "audit" : "production",
    status: PREVIEW_STEPS[step].statuses[personIndex] as TaskStatus,
    priority: 5,
    createdAt: FIXTURE_TIME,
    attempts: 0,
    maxAttempts: 1,
    timeoutSeconds: 30,
    inputArtifactIds: [],
    model: "auto",
    simulated: true,
    context: {
      employeeVersion: 1,
      prompt: "Fictional display fixture. No registered execution access.",
      references: [],
      permissions: ["text_output"],
      capturedAt: FIXTURE_TIME,
    },
  }));
  return { employees, tasks };
}

/** A single cancellable transition; closing/hiding/manual mode leaves no timer. */
export function schedulePreviewStep(
  step: number,
  enabled: boolean,
  advance: () => void,
): () => void {
  const duration = PREVIEW_STEPS[step]?.duration || 0;
  if (!enabled || duration === 0) return () => {};
  const timer = setTimeout(advance, duration);
  return () => clearTimeout(timer);
}

export function OfficePreviewPlayer() {
  const [step, setStep] = useState(0);
  const [replay, setReplay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [focusRequest, setFocusRequest] = useState({
    id: "preview-ethan",
    sequence: 1,
  });
  const frame = useMemo(() => previewFrame(step), [step]);
  const complete = step === PREVIEW_STEPS.length - 1;
  const running = playing && visible && !reducedMotion && !complete;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const visibility = () => setVisible(!document.hidden);
    const motion = () => {
      setReducedMotion(preference.matches);
      if (preference.matches) setPlaying(false);
    };
    visibility();
    motion();
    setPlaying(!preference.matches);
    document.addEventListener("visibilitychange", visibility);
    preference.addEventListener("change", motion);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      preference.removeEventListener("change", motion);
    };
  }, []);
  useEffect(
    () =>
      schedulePreviewStep(step, running, () => {
        if (
          document.hidden ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          return;
        setStep((current) => Math.min(PREVIEW_STEPS.length - 1, current + 1));
      }),
    [step, running, replay],
  );
  useEffect(() => {
    const id =
      step < 2 ? "preview-ethan" : step === 2 ? "preview-nora" : "preview-theo";
    setFocusRequest((previous) =>
      previous.id === id ? previous : { id, sequence: previous.sequence + 1 },
    );
  }, [step]);

  const select = (id: string) =>
    setFocusRequest((previous) => ({ id, sequence: previous.sequence + 1 }));
  const restart = () => {
    setStep(0);
    setReplay((current) => current + 1);
    setPlaying(!reducedMotion);
    setFocusRequest((previous) => ({
      id: "preview-ethan",
      sequence: previous.sequence + 1,
    }));
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <SimulatedBadge>Simulated preview</SimulatedBadge>
        <p className="text-muted-foreground">
          Fictional people. Local animation only. No assignments or AI requests.
        </p>
      </div>
      <div className="relative h-[clamp(17rem,46dvh,28rem)] overflow-hidden rounded-lg border">
        <OfficeCanvas
          floor={PREVIEW_FLOOR}
          employees={frame.employees}
          tasks={frame.tasks}
          compact
          simulationPreview
          animationPaused={!running}
          onSelect={select}
          onFocus={select}
          selectedId={focusRequest.id}
          focusRequest={focusRequest}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="min-w-0 flex-1 basis-60"
          aria-live="polite"
          aria-atomic="true"
        >
          <p className="font-medium">{PREVIEW_STEPS[step].label}</p>
          <p className="text-muted-foreground">
            {PREVIEW_STEPS[step].description}
          </p>
        </div>
        <div className="flex gap-2">
          {reducedMotion ? (
            <Button
              variant="outline"
              disabled={complete}
              onClick={() =>
                setStep((current) =>
                  Math.min(PREVIEW_STEPS.length - 1, current + 1),
                )
              }
            >
              Next step
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={complete}
              onClick={() => setPlaying((current) => !current)}
              aria-label={
                playing && !complete ? "Pause preview" : "Play preview"
              }
            >
              {playing && !complete ? <Pause /> : <Play />}
              {playing && !complete ? "Pause" : "Play"}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={restart}
            aria-label="Restart preview"
          >
            <RotateCcw /> Replay
          </Button>
        </div>
      </div>
      <ol
        className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground"
        aria-label="Illustrative activity stages"
      >
        {PREVIEW_STEPS.map((item, index) => (
          <li
            key={item.label}
            data-state={
              index < step ? "done" : index === step ? "current" : "waiting"
            }
            aria-current={index === step ? "step" : undefined}
            className="flex items-center gap-1.5 aria-[current=step]:font-medium aria-[current=step]:text-foreground"
          >
            {index < step && <Check aria-hidden="true" className="size-3.5" />}
            {item.label}
          </li>
        ))}
      </ol>
      <div
        className="grid gap-2 sm:grid-cols-2"
        role="group"
        aria-label="Fictional preview desks"
      >
        {frame.employees.map((employee, index) => (
          <button
            type="button"
            key={employee.id}
            onClick={() => select(employee.id)}
            aria-pressed={focusRequest.id === employee.id}
            className="flex items-center gap-3 rounded-lg border px-3 py-2 text-left hover:bg-muted/60 aria-pressed:border-ring aria-pressed:bg-selected touch:min-h-11"
          >
            <span
              className="size-4 shrink-0 rounded-sm"
              style={{ background: employee.appearance.shirt }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">
                {employee.name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {employee.designation}
              </span>
            </span>
            <span className="text-xs text-muted-foreground">
              {frame.tasks[index].status === "working"
                ? frame.tasks[index].stage === "production"
                  ? "Producing"
                  : frame.tasks[index].stage === "review"
                    ? "Reviewing"
                    : "Auditing"
                : frame.tasks[index].status === "completed"
                  ? "Complete"
                  : "Queued"}
            </span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {reducedMotion
          ? "Reduced motion is enabled. Use Next step to explore the illustration manually."
          : "This short sequence ends automatically. Pause or replay whenever you like."}{" "}
        Closing the preview removes its local canvas and state.
      </p>
    </div>
  );
}

export default function OfficeMotionPreview({
  className = "",
}: {
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const focusFrame = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    },
    [],
  );
  const changeOpen = (value: boolean) => {
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    setOpen(value);
    if (!value)
      focusFrame.current = requestAnimationFrame(() => {
        trigger.current?.focus({ preventScroll: true });
        focusFrame.current = null;
      });
  };
  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => changeOpen(true)}
      >
        Preview activity
      </Button>
      <FormDialog
        open={open}
        onOpenChange={changeOpen}
        title="Office activity preview"
        description="A separate, fictional illustration of how office activity can look. Your company records stay unchanged."
        wide
      >
        {open && <OfficePreviewPlayer />}
      </FormDialog>
    </>
  );
}
