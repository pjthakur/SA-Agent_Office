"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Application, Container, Graphics } from "pixi.js";
import {
  ISO,
  project,
  unproject,
  renderArchitecture,
  desk,
  deskHitArea,
  character,
  deskActivity,
  applyDeskMotion,
  applyCharacterMotion,
  type OfficeSceneFloor,
} from "./office-scene";
import {
  officeDepth,
  officeRooms,
  positions,
  type OfficeRoom,
} from "./office-rooms";
import { officeActivities } from "./office-activity";
import { useOfficeLeaseClock } from "./use-office-lease-clock";
import type { OfficeTaskSignals } from "./office-task-signals";
import {
  Expand,
  Focus,
  Minus,
  Moon,
  Plus,
  Sun,
  Move,
  Hand,
  UserRound,
  ChevronDown,
  Shrink,
  GitBranch,
  ShieldCheck,
} from "lucide-react";
import type { Employee, Task } from "@/lib/contracts";
import { ActiveDesk } from "./active-desk";
import { readOfficePalette } from "./office-materials";
import styles from "./office.styles";
import { createOfficeLifecycle } from "./office-lifecycle";

const noop = () => {};

// The office is an isometric view of the floor plan below. Project the camera's
// corners back into plan space, leaving the SVG viewport to clip the edges.
const planWidth = 102;
const planHeight = 68;
const planX = (x: number) => (x * planWidth) / 1180;
const planY = (y: number, depth: number) => (y * planHeight) / depth;

function cameraFootprint(view: {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  worldHeight: number;
}) {
  const { width, height, offsetX, offsetY, scale, worldHeight } = view;
  return [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ]
    .map(([x, y]) => {
      const point = unproject((x - offsetX) / scale, (y - offsetY) / scale);
      return (
        planX(point.x).toFixed(2) + "," + planY(point.y, worldHeight).toFixed(2)
      );
    })
    .join(" ");
}

type OfficeProps = {
  employees: Employee[];
  tasks: Task[];
  onSelect: (id: string) => void;
  onFocus?: (id: string) => void;
  onInspectDesk?: (id: string) => void;
  deskSignals?: ReadonlyMap<string, OfficeTaskSignals>;
  focusRequest?: { id: string; sequence: number } | null;
  selectedId?: string | null;
  roomFocus?: OfficeRoom;
  onUnavailable?: () => void;
  editing?: boolean;
  onMove?: (id: string, x: number, y: number) => void;
  compact?: boolean;
  floor?: OfficeSceneFloor;
  workerOnline?: boolean;
  runtimeEnabled?: boolean;
  billingConfirmed?: boolean;
  simulationPreview?: boolean;
  animationPaused?: boolean;
  now?: number;
};

export default function OfficeCanvas(props: OfficeProps) {
  const { employees, tasks, editing = false, compact = false } = props;
  const cameraHelp = useId();
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLDivElement>(null);
  const cameraOutline = useRef<SVGPolygonElement>(null);
  const app = useRef<Application | null>(null);
  const world = useRef<Container | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const nightRef = useRef(false);
  const fitRef = useRef<() => void>(noop);
  const drawRef = useRef<() => void>(noop);
  const generation = useRef(0);
  const dragResetFrame = useRef<number | null>(null);
  const [night, setNight] = useState(false);
  useEffect(() => {
    try {
      setNight(localStorage.getItem("sa-office-lighting") === "evening");
    } catch {
      /* Lighting still works for the current visit. */
    }
  }, []);
  function toggleLighting() {
    const evening = !night;
    setNight(evening);
    if (props.simulationPreview) return;
    try {
      localStorage.setItem(
        "sa-office-lighting",
        evening ? "evening" : "daylight",
      );
    } catch {
      /* Private browsing can restrict preference storage. */
    }
  }
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(100);
  const [fullscreen, setFullscreen] = useState(false);
  const [notice, setNotice] = useState("");
  const leaseClock = useOfficeLeaseClock(
    tasks,
    !props.simulationPreview && props.workerOnline === true,
    props.now,
  );
  const condensed = compact && !fullscreen;
  const floorPlan = useMemo(() => {
    if (condensed) return null;
    const desks = positions(employees);
    const depth = officeDepth(desks);
    const rooms = officeRooms(props.floor?.kind ?? "executive", depth);
    return { desks, depth, rooms };
  }, [condensed, employees, props.floor?.kind]);
  const markedDesks = useMemo(() => {
    const byEmployee = props.deskSignals;
    if (!byEmployee?.size || editing || props.simulationPreview) return [];
    return positions(employees).flatMap(({ employee, x, y }) => {
      const signals = byEmployee.get(employee.id);
      if (!signals || (!signals.waiting.length && !signals.approvals.length))
        return [];
      const records = [...signals.waiting, ...signals.approvals];
      const simulated = records.filter(({ task }) => task.simulated).length;
      const description = [
        signals.waiting.length &&
          `${signals.waiting.length} waiting on prerequisites`,
        signals.approvals.length &&
          `${signals.approvals.length} needing your approval`,
        simulated && `${simulated} simulated`,
      ]
        .filter(Boolean)
        .join(", ");
      return [
        {
          employee,
          signals,
          simulationLabel:
            simulated === records.length ? "Sim" : simulated ? "Mixed" : "",
          label: `Desk of ${employee.name}: ${description}`,
          anchor: project(x - 12, y - 17, 102),
        },
      ];
    });
  }, [employees, props.deskSignals, editing, props.simulationPreview]);
  const waitingDesks = markedDesks.filter(
    ({ signals }) => signals.waiting.length,
  ).length;
  const approvalDesks = markedDesks.filter(
    ({ signals }) => signals.approvals.length,
  ).length;
  const activities = useMemo(
    () =>
      officeActivities(employees, tasks, {
        workerOnline: props.workerOnline,
        runtimeEnabled: props.runtimeEnabled,
        billingConfirmed: props.billingConfirmed,
        simulationPreview: props.simulationPreview,
        now: leaseClock,
      }),
    [
      employees,
      tasks,
      props.workerOnline,
      props.runtimeEnabled,
      props.billingConfirmed,
      props.simulationPreview,
      leaseClock,
    ],
  );
  const activeIds = useMemo(
    () =>
      new Set(
        [...activities]
          .filter(([, activity]) => activity.genuineWorking)
          .map(([id]) => id),
      ),
    [activities],
  );
  const workingDesks = useMemo(
    () =>
      editing
        ? []
        : positions(employees)
            .filter(({ employee }) => activeIds.has(employee.id))
            .map(({ employee, x, y }) => ({
              id: employee.id,
              anchor: project(x, y, 40),
            })),
    [employees, activeIds, editing],
  );
  const simulatedCount = [...activities.values()].filter(
    (activity) =>
      activity.simulated &&
      ["writing", "revising", "reviewing", "auditing"].includes(activity.kind),
  ).length;
  const markerCaptions = useMemo(() => {
    const covered = new Set<string>();
    for (const { employee, signals } of markedDesks) {
      const activity = activities.get(employee.id);
      if (
        (activity?.kind === "queued" &&
          signals.waiting.some(({ task }) => task.id === activity.taskId)) ||
        (activity?.kind === "awaiting_approval" &&
          signals.approvals.some(({ task }) => task.id === activity.taskId))
      )
        covered.add(employee.id);
    }
    return covered;
  }, [activities, markedDesks]);
  const activityRef = useRef({ activities, markerCaptions });
  activityRef.current = { activities, markerCaptions };
  const activityRevision = useMemo(
    () => JSON.stringify([[...activities], [...markerCaptions]]),
    [activities, markerCaptions],
  );
  const peopleRevision = useMemo(
    () =>
      JSON.stringify(
        employees.map((e) => [
          e.id,
          e.name,
          e.kind,
          e.status,
          e.appearance,
          e.workstation,
        ]),
      ),
    [employees],
  );
  const floorRevision = JSON.stringify([
    props.floor?.id,
    props.floor?.kind,
    props.floor?.number,
    props.floor?.name,
  ]);
  const freelyPositioned = useRef(false);
  const view = useRef({
    width: 1000,
    height: 650,
    scale: 1,
    fittedScale: 1,
    offsetX: 0,
    offsetY: 0,
    worldHeight: 760,
    topInset: 90,
    bottomInset: 64,
  });
  const actors = useRef<ReturnType<typeof character>[]>([]);
  const deskCues = useRef<ReturnType<typeof deskActivity>[]>([]);
  const pinch = useRef(new Map<number, { x: number; y: number }>());
  const hadPinch = useRef(false);
  const drag = useRef<{
    pointerId: number;
    x: number;
    y: number;
    sx: number;
    sy: number;
    moved: boolean;
    employeeId?: string;
    deskStart?: { x: number; y: number };
    actorStart?: { x: number; y: number };
  } | null>(null);

  const render = useCallback(() => {
    if (app.current?.renderer) app.current.render();
  }, []);

  const applyCamera = useCallback(() => {
    if (!world.current || world.current.destroyed || !app.current?.renderer)
      return;
    const v = view.current;
    world.current.scale.set(v.scale);
    world.current.position.set(v.offsetX, v.offsetY);
    const style = root.current?.style;
    style?.setProperty("--office-camera-x", `${v.offsetX}px`);
    style?.setProperty("--office-camera-y", `${v.offsetY}px`);
    style?.setProperty("--office-camera-scale", String(v.scale));
    cameraOutline.current?.setAttribute("points", cameraFootprint(v));
    setZoom(Math.round((v.scale / v.fittedScale) * 100));
    render();
  }, [render]);

  const pickDesk = useCallback(async (id: string) => {
    const current = propsRef.current;
    const inspect =
      !current.editing && current.deskSignals?.has(id)
        ? current.onInspectDesk
        : undefined;
    const action = inspect ?? current.onFocus ?? current.onSelect;
    if (
      !current.editing &&
      !current.simulationPreview &&
      root.current &&
      document.fullscreenElement === root.current
    ) {
      await document.exitFullscreen().catch(() => {});
    }
    action(id);
  }, []);

  const zoomBy = useCallback(
    (
      factor: number,
      anchor?: { x: number; y: number },
      previousAnchor = anchor,
    ) => {
      const v = view.current;
      freelyPositioned.current = true;
      const previous = v.scale;
      v.scale = Math.min(
        v.fittedScale * (v.width < 600 ? 6 : 3),
        Math.max(v.fittedScale * 0.55, v.scale * factor),
      );
      const ratio = v.scale / previous;
      const center = {
        x: v.width / 2,
        y: (v.height + v.topInset - v.bottomInset) / 2,
      };
      const from = previousAnchor ?? center;
      const to = anchor ?? center;
      v.offsetX = to.x - (from.x - v.offsetX) * ratio;
      v.offsetY = to.y - (from.y - v.offsetY) * ratio;
      applyCamera();
    },
    [applyCamera],
  );

  useEffect(() => {
    const update = () =>
      setFullscreen(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  useEffect(() => {
    if (!host.current) return;
    const element = host.current;
    const ticket = ++generation.current;
    setReady(false);
    setError("");
    fitRef.current = noop;
    drawRef.current = noop;
    actors.current = [];
    deskCues.current = [];
    drag.current = null;
    let disposed = false;
    let initialized = false;
    let scene: Container | undefined;
    let fit: (preserveCamera?: boolean) => void = noop;
    let draw = noop;
    let tickerCallback: (() => void) | undefined;
    let observer: ResizeObserver | undefined;
    let paletteObserver: MutationObserver | undefined;
    let visibility: (() => void) | undefined;
    let motion: MediaQueryList | undefined;
    const instance = new Application();
    const clearOwnedRefs = () => {
      if (fitRef.current === fit) fitRef.current = noop;
      if (drawRef.current === draw) drawRef.current = noop;
      if (app.current === instance) {
        app.current = null;
        world.current = null;
        actors.current = [];
        deskCues.current = [];
        drag.current = null;
      }
    };
    const disconnect = () => {
      observer?.disconnect();
      paletteObserver?.disconnect();
      element.removeEventListener("wheel", wheel);
      if (visibility)
        document.removeEventListener("visibilitychange", visibility);
      if (visibility) motion?.removeEventListener("change", visibility);
      if (tickerCallback) instance.ticker?.remove(tickerCallback);
    };
    const lifecycle = createOfficeLifecycle(
      () => {
        disconnect();
        clearOwnedRefs();
        if (initialized) {
          instance.destroy(true, { children: true });
        } else {
          // A rejected init may have a stage or partial renderer, but not all
          // Application plugins. Do not call plugin teardown before init settles.
          instance.ticker?.destroy();
          instance.renderer?.destroy(true);
          if (instance.stage && !instance.stage.destroyed)
            instance.stage.destroy({ children: true });
        }
      },
      () => generation.current === ticket,
    );
    const isActive = () =>
      lifecycle.isActive() &&
      app.current === instance &&
      Boolean(instance.renderer) &&
      Boolean(scene && !scene.destroyed);
    const wheel = (event: WheelEvent) => {
      if (!isActive() || (!event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      const bounds = element.getBoundingClientRect();
      zoomBy(Math.exp(-Math.max(-150, Math.min(150, event.deltaY)) * 0.009), {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
      });
    };
    element.addEventListener("wheel", wheel, { passive: false });
    const initialize = async () => {
      try {
        await instance.init({
          // WebGL composites premultiplied pixels over the CSS room backdrop.
          background: "#000000",
          backgroundAlpha: 0,
          antialias: true,
          resolution: Math.min(window.devicePixelRatio || 1, 2),
          autoDensity: true,
          autoStart: false,
          preference: "webgl",
          powerPreference: "low-power",
        });
        initialized = true;
        if (!lifecycle.activate()) return;
        instance.canvas.setAttribute(
          "aria-label",
          "Interactive scalableAnnotations virtual office. Use the employee directory for keyboard navigation.",
        );
        instance.canvas.setAttribute("role", "img");
        instance.canvas.style.display = "block";
        element.appendChild(instance.canvas);
        app.current = instance;
        scene = new Container();
        world.current = scene;
        instance.stage.addChild(scene);
        fit = (preserveCamera = false) => {
          if (!isActive()) return;
          const v = view.current;
          const keepPosition = preserveCamera && freelyPositioned.current;
          const previousZoom = v.scale / v.fittedScale;
          const centerX = (v.width / 2 - v.offsetX) / v.scale;
          const centerY =
            ((v.height + v.topInset - v.bottomInset) / 2 - v.offsetY) / v.scale;
          const width = 1180,
            depth = v.worldHeight;
          const worldW = (width + depth) * ISO;
          const wallHeight = 183;
          const floorBase = (width + depth) * 0.5 + 32;
          const worldH = floorBase + wallHeight;
          const bounds = element.getBoundingClientRect();
          if (bounds.width < 1 || bounds.height < 1) return;
          v.width = bounds.width;
          v.height = bounds.height;
          if (
            instance.screen.width !== v.width ||
            instance.screen.height !== v.height
          ) {
            instance.renderer.resize(v.width, v.height);
          }
          const headerBounds = header.current?.getBoundingClientRect();
          const footerBounds = footer.current?.getBoundingClientRect();
          v.topInset = headerBounds
            ? headerBounds.bottom - bounds.top + 12
            : 90;
          v.bottomInset = footerBounds
            ? bounds.bottom - footerBounds.top + 12
            : 64;
          root.current?.style.setProperty(
            "--office-footer-height",
            `${footerBounds?.height ?? 42}px`,
          );
          // The room is a diamond. Its top and bottom tips can sit between
          // corner controls without sacrificing an entire row of drawing space.
          const compactView = root.current?.dataset.compact === "true";
          const topPadding = compactView
            ? 16
            : Math.min(v.topInset, v.width < 520 ? 85 : 52);
          const bottomPadding = compactView
            ? Math.min(40, v.bottomInset)
            : Math.min(v.bottomInset, v.width < 520 ? 68 : 34);
          const availableHeight = Math.max(
            80,
            v.height - topPadding - bottomPadding,
          );
          v.fittedScale = Math.max(
            0.02,
            Math.min(
              Math.max(80, v.width - (compactView ? 20 : 30)) / worldW,
              availableHeight / worldH,
            ),
          );
          v.scale = v.fittedScale;
          v.offsetX = v.width / 2 - (((width - depth) * ISO) / 2) * v.scale;
          v.offsetY =
            topPadding +
            availableHeight / 2 -
            ((floorBase - wallHeight) / 2) * v.scale;
          if (keepPosition) {
            v.scale =
              v.fittedScale * Math.min(v.width < 600 ? 6 : 3, previousZoom);
            v.offsetX = v.width / 2 - centerX * v.scale;
            v.offsetY =
              (v.height + v.topInset - v.bottomInset) / 2 - centerY * v.scale;
          } else {
            freelyPositioned.current = false;
          }
          applyCamera();
        };
        fitRef.current = fit;
        const architectureLayer = new Container();
        architectureLayer.eventMode = "none";
        const actorLayer = new Container();
        const deskTargets = new Container();
        const activityLayer = new Container();
        activityLayer.eventMode = "none";
        scene.addChild(
          architectureLayer,
          activityLayer,
          deskTargets,
          actorLayer,
        );
        const rootElement = document.documentElement;
        let paletteId = rootElement.dataset.palette;
        let palette = readOfficePalette(getComputedStyle(rootElement));
        let architectureRevision = "";
        let previousFloorId = "";
        draw = () => {
          if (!isActive() || !scene) return;
          if (document.hidden) {
            instance.stop();
            return;
          }
          actorLayer
            .removeChildren()
            .forEach((child) => child.destroy({ children: true }));
          actors.current = [];
          deskTargets.removeChildren().forEach((child) => child.destroy());
          activityLayer
            .removeChildren()
            .forEach((child) => child.destroy({ children: true }));
          deskCues.current = [];
          const current = propsRef.current;
          const locations = positions(current.employees);
          const height = officeDepth(locations);
          const heightChanged = view.current.worldHeight !== height;
          view.current.worldHeight = height;
          const evening = nightRef.current;
          const floorChanged =
            previousFloorId !== (current.floor?.id ?? "executive");
          previousFloorId = current.floor?.id ?? "executive";
          if (floorChanged) {
            freelyPositioned.current = false;
            drag.current = null;
            pinch.current.clear();
          }
          instance.renderer.background.alpha = 0;
          const sorted = [...locations].sort((a, b) => a.x + a.y - b.x - b.y);
          const revision = JSON.stringify([
            palette,
            evening,
            height,
            current.floor?.id,
            current.floor?.kind,
            current.floor?.number,
            current.floor?.name,
            sorted.map((point) => [
              point.employee.id,
              point.employee.kind,
              point.x,
              point.y,
            ]),
          ]);
          if (architectureRevision !== revision) {
            architectureLayer.cacheAsTexture(false);
            architectureLayer
              .removeChildren()
              .forEach((child) => child.destroy({ children: true }));
            renderArchitecture(
              architectureLayer,
              height,
              evening,
              current.floor,
              palette,
            );
            for (const point of sorted)
              desk(
                architectureLayer,
                point.x,
                point.y,
                point.employee.kind !== "claude",
                current.floor?.kind,
                evening,
              );
            // Flatten only bounded static geometry. People, labels and observable
            // status remain a separate live layer; no continuous idle redraw.
            if (height <= 1600)
              architectureLayer.cacheAsTexture({
                resolution: height <= 900 ? 2 : 1,
              });
            architectureRevision = revision;
          }
          const selectedRoom = current.roomFocus;
          if (selectedRoom) {
            const { x, y, width, depth } = selectedRoom;
            const corners = [
              project(x, y),
              project(x + width, y),
              project(x + width, y + depth),
              project(x, y + depth),
            ];
            const outline = new Graphics();
            outline
              .poly(corners.flatMap((point) => [point.x, point.y]))
              .fill({ color: palette.mist, alpha: 0.1 })
              .stroke({ color: palette.depth, width: 6 })
              .stroke({ color: palette.mist, width: 2 });
            // Short white corner ticks remain visible on both pale tile and dark carpet.
            for (let i = 0; i < corners.length; i++) {
              const corner = corners[i];
              const neighbors = [corners[(i + 1) % 4], corners[(i + 3) % 4]];
              for (const adjacent of neighbors) {
                const dx = adjacent.x - corner.x,
                  dy = adjacent.y - corner.y;
                const fraction = 20 / Math.hypot(dx, dy);
                outline
                  .moveTo(corner.x + dx * fraction, corner.y + dy * fraction)
                  .lineTo(corner.x, corner.y)
                  .stroke({ color: 0xffffff, width: 5 });
              }
            }
            activityLayer.addChild(outline);
          }
          const { activities: currentActivities, markerCaptions: covered } =
            activityRef.current;
          const genuine = [...currentActivities.values()].filter(
            (activity) => activity.genuineWorking,
          ).length;
          const illustrated = [...currentActivities.values()].filter(
            (activity) => activity.simulated && activity.kind !== "idle",
          ).length;
          instance.canvas.setAttribute(
            "aria-label",
            `Interactive scalableAnnotations ${current.floor?.name ?? "Executive"}, floor ${current.floor?.number ?? 1}. ${genuine} colleagues with live work. ${illustrated} simulated records.${current.simulationPreview ? " Simulated preview; no genuine execution." : ""}`,
          );
          const selectedId = current.selectedId;
          for (const point of sorted) {
            const activity = currentActivities.get(point.employee.id)!;
            const showActivityCaption = !covered.has(point.employee.id);
            const pick = () => {
              if (isActive() && !hadPinch.current && !drag.current?.moved) {
                void pickDesk(point.employee.id);
              }
            };
            if (!current.editing) {
              const target = new Container();
              target.hitArea = deskHitArea(
                point.x,
                point.y,
                point.employee.kind !== "claude",
              );
              target.eventMode = "static";
              target.cursor = "pointer";
              target.on("pointertap", pick);
              deskTargets.addChild(target);
            }
            deskCues.current.push(
              deskActivity(
                activityLayer,
                point.x,
                point.y,
                activity,
                point.employee.id,
                showActivityCaption,
              ),
            );
            const actor = character(
              actorLayer,
              point.employee,
              point.x + 8,
              point.y + 45,
              activity.genuineWorking,
              pick,
              Boolean(current.editing && point.employee.kind === "claude"),
              selectedId === point.employee.id,
              evening,
              activity,
              showActivityCaption,
              palette,
            );
            actor.container.on("pointerdown", (event) => {
              if (
                !isActive() ||
                hadPinch.current ||
                event.button !== 0 ||
                !propsRef.current.editing ||
                point.employee.kind !== "claude"
              )
                return;
              event.stopPropagation();
              drag.current = {
                pointerId: event.pointerId,
                deskStart: { x: point.x, y: point.y },
                actorStart: { x: actor.container.x, y: actor.container.y },
                x: event.clientX,
                y: event.clientY,
                sx: view.current.offsetX,
                sy: view.current.offsetY,
                moved: false,
                employeeId: point.employee.id,
              };
            });
            actors.current.push(actor);
          }
          const reduced = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;
          const paused = propsRef.current.animationPaused === true;
          for (const actor of actors.current)
            applyCharacterMotion(actor, 0, reduced || paused);
          for (const cue of deskCues.current)
            applyDeskMotion(cue, 0, reduced || paused);
          if (heightChanged || floorChanged) fit(!floorChanged);
          else instance.render();
          const animate = [...currentActivities.values()].some(
            (activity) => activity.animate,
          );
          if (animate && !paused && !reduced && !document.hidden)
            instance.start();
          else instance.stop();
        };
        drawRef.current = draw;
        // CSS colors change only when Appearance changes. Repaint the cached
        // surfaces once, preserving camera state and the existing renderer.
        paletteObserver = new MutationObserver(() => {
          if (!isActive() || paletteId === rootElement.dataset.palette) return;
          paletteId = rootElement.dataset.palette;
          palette = readOfficePalette(getComputedStyle(rootElement));
          draw();
        });
        paletteObserver.observe(rootElement, {
          attributes: true,
          attributeFilter: ["data-palette"],
        });
        // Changes to the selected-person controls also trigger this observer.
        // Preserve the inspected world position until the user explicitly chooses Fit.
        observer = new ResizeObserver(() => fit(true));
        observer.observe(element);
        if (header.current) observer.observe(header.current);
        if (footer.current) observer.observe(footer.current);
        let elapsed = 0;
        instance.ticker.maxFPS = 30;
        tickerCallback = () => {
          if (!isActive()) return;
          if (
            document.hidden ||
            motion?.matches ||
            propsRef.current.animationPaused
          ) {
            instance.stop();
            return;
          }
          elapsed += Math.min(instance.ticker.deltaMS, 100) / 1000;
          for (const actor of actors.current)
            if (actor.activity?.animate) applyCharacterMotion(actor, elapsed);
          for (const cue of deskCues.current)
            if (cue.activity.animate) applyDeskMotion(cue, elapsed);
        };
        instance.ticker.add(tickerCallback);
        visibility = () => {
          if (!isActive()) return;
          if (document.hidden) instance.stop();
          else draw();
        };
        document.addEventListener("visibilitychange", visibility);
        motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        motion.addEventListener("change", visibility);
        draw();
        fit();
        if (isActive()) setReady(true);
      } catch (err) {
        lifecycle.fail();
        if (!disposed && generation.current === ticket) {
          setReady(false);
          propsRef.current.onUnavailable?.();
          setError(
            err instanceof Error
              ? err.message
              : "The graphics renderer could not start.",
          );
        }
      }
    };
    void initialize();
    return () => {
      disposed = true;
      if (generation.current === ticket) {
        generation.current += 1;
        if (dragResetFrame.current !== null) {
          cancelAnimationFrame(dragResetFrame.current);
          dragResetFrame.current = null;
        }
      }
      disconnect();
      clearOwnedRefs();
      lifecycle.dispose();
    };
  }, [applyCamera, zoomBy, pickDesk]);

  useEffect(() => {
    nightRef.current = night;
    if (ready) drawRef.current();
  }, [
    peopleRevision,
    activityRevision,
    props.selectedId,
    props.roomFocus,
    night,
    editing,
    ready,
    floorRevision,
    leaseClock,
    props.animationPaused,
  ]);

  const focusEmployee = useCallback(
    (id: string) => {
      if (!app.current?.renderer) return;
      const spot = positions(propsRef.current.employees).find(
        (e) => e.employee.id === id,
      );
      if (!spot) return;
      freelyPositioned.current = true;
      const p = project(spot.x, spot.y, 30),
        v = view.current;
      v.scale = Math.max(
        v.fittedScale * 1.8,
        Math.min(0.85, v.fittedScale * (v.width < 600 ? 6 : 3)),
      );
      v.offsetX = v.width / 2 - p.x * v.scale;
      v.offsetY =
        v.topInset +
        (v.height - v.topInset - v.bottomInset) / 2 -
        p.y * v.scale;
      applyCamera();
    },
    [applyCamera],
  );
  useEffect(() => {
    if (ready && props.focusRequest) focusEmployee(props.focusRequest.id);
  }, [ready, props.focusRequest, focusEmployee]);

  useEffect(() => {
    const room = props.roomFocus;
    if (!ready || !room || !app.current?.renderer) return;
    const v = view.current;
    const span = room.width + room.depth;
    const usableHeight = Math.max(80, v.height - v.topInset - v.bottomInset);
    const scale = Math.min(
      (v.width - 44) / (span * ISO),
      usableHeight / (span / 2 + 80),
    );
    const center = project(
      room.x + room.width / 2,
      room.y + room.depth / 2,
      30,
    );
    freelyPositioned.current = true;
    v.scale = Math.max(
      v.fittedScale,
      Math.min(scale, v.fittedScale * (v.width < 600 ? 6 : 3)),
    );
    v.offsetX = v.width / 2 - center.x * v.scale;
    v.offsetY = v.topInset + usableHeight / 2 - center.y * v.scale;
    applyCamera();
  }, [ready, props.roomFocus, applyCamera]);

  const locateEmployee = (id: string) => {
    if (!id) return;
    if (props.onFocus) props.onFocus(id);
    else focusEmployee(id);
  };
  const selectedPerson = employees.find(
    (employee) => employee.id === props.selectedId,
  );
  const pointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const canvas = event.target;
    if (!(canvas instanceof HTMLCanvasElement) || event.button !== 0) return;
    pinch.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pinch.current.size > 1) {
      hadPinch.current = true;
      if (drag.current?.employeeId) drawRef.current();
      drag.current = null;
      return;
    }
    if (
      !drag.current?.employeeId ||
      drag.current.pointerId !== event.pointerId
    ) {
      drag.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        sx: view.current.offsetX,
        sy: view.current.offsetY,
        moved: false,
      };
    }
  };

  const pointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const previous = pinch.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    pinch.current.set(event.pointerId, next);
    if (pinch.current.size === 2) {
      const other = [...pinch.current.entries()].find(
        ([id]) => id !== event.pointerId,
      )![1];
      const distance = Math.hypot(previous.x - other.x, previous.y - other.y);
      const bounds = event.currentTarget.getBoundingClientRect();
      const midpoint = (p: { x: number; y: number }) => ({
        x: (p.x + other.x) / 2 - bounds.left,
        y: (p.y + other.y) / 2 - bounds.top,
      });
      if (distance > 0)
        zoomBy(
          Math.hypot(next.x - other.x, next.y - other.y) / distance,
          midpoint(next),
          midpoint(previous),
        );
      return;
    }
    const d = drag.current;
    if (hadPinch.current || !d || d.pointerId !== event.pointerId) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    if (!d.moved) return;
    if (d.employeeId && d.actorStart) {
      const actor = actors.current.find((a) => a.employeeId === d.employeeId);
      actor?.container.position.set(
        d.actorStart.x + dx / view.current.scale,
        d.actorStart.y + dy / view.current.scale,
      );
      render();
    } else {
      freelyPositioned.current = true;
      view.current.offsetX = d.sx + dx;
      view.current.offsetY = d.sy + dy;
      applyCamera();
    }
  };

  const pointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pinch.current.delete(event.pointerId);
    const d = drag.current;
    if (d?.pointerId !== event.pointerId) return;
    if (d.employeeId && d.deskStart && d.moved) {
      const delta = unproject(
        (event.clientX - d.x) / view.current.scale,
        (event.clientY - d.y) / view.current.scale,
      );
      // Render from the authoritative record until the updated workstation arrives.
      // A failed save or cancelled drag must never leave a floating character.
      drawRef.current();
      propsRef.current.onMove?.(
        d.employeeId,
        Math.round(Math.max(65, Math.min(1130, d.deskStart.x + delta.x))),
        Math.round(Math.max(65, Math.min(20000, d.deskStart.y + delta.y))),
      );
    }
    // Keep the movement flag through Pixi's pointertap dispatch.
    const ticket = generation.current;
    if (dragResetFrame.current !== null)
      cancelAnimationFrame(dragResetFrame.current);
    dragResetFrame.current = requestAnimationFrame(() => {
      if (generation.current === ticket) {
        drag.current = null;
        dragResetFrame.current = null;
      }
    });
  };

  const cancelPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pinch.current.delete(event.pointerId)) return;
    if (drag.current?.employeeId) drawRef.current();
    drag.current = null;
  };

  return (
    <div
      ref={root}
      className={styles.office}
      data-compact={condensed}
      data-night={night}
      data-focused={Boolean(props.roomFocus || props.selectedId)}
      data-show-marker-names={!condensed && zoom >= 160}
      data-office-floor-id={props.floor?.id ?? "executive"}
      data-office-floor-kind={props.floor?.kind ?? "executive"}
      data-simulation-preview={props.simulationPreview === true}
      data-office-live-count={activeIds.size}
      data-office-simulated-count={simulatedCount}
      data-office-motion-paused={props.animationPaused === true}
    >
      <div ref={header} className={styles.header}>
        <div className={styles.heading}>
          <div>
            <div className={styles.title}>
              {props.floor?.name ?? "Executive office"}
            </div>
            <div className={styles.lightLabel}>
              Floor {props.floor?.number ?? 1}, {night ? "evening" : "daylight"}
              {props.roomFocus && `, ${props.roomFocus.name}`}
            </div>
          </div>
        </div>
        <div className={styles.tools}>
          {!condensed && (
            <div className={styles.focusField}>
              <select
                data-custom-caret
                aria-label="Focus a colleague"
                defaultValue=""
                disabled={!ready}
                onChange={(event) => {
                  locateEmployee(event.target.value);
                  event.target.value = "";
                }}
              >
                <option value="">Focus colleague</option>
                {employees
                  .filter((e) => e.status !== "archived")
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </div>
          )}
          <button
            type="button"
            className={styles.tool}
            aria-label={night ? "Switch to daylight" : "Switch to evening"}
            aria-pressed={night}
            title={night ? "Daylight" : "Evening"}
            onClick={toggleLighting}
          >
            {night ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label={
              fullscreen ? "Exit fullscreen office" : "Enter fullscreen office"
            }
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            onClick={async () => {
              try {
                setNotice("");
                if (document.fullscreenElement === root.current) {
                  await document.exitFullscreen();
                } else if (root.current?.requestFullscreen) {
                  await root.current.requestFullscreen();
                } else {
                  setNotice("Fullscreen is unavailable in this browser.");
                }
              } catch {
                setNotice(
                  "The browser could not open fullscreen. You can keep exploring here.",
                );
              }
            }}
          >
            {fullscreen ? <Shrink size={16} /> : <Expand size={16} />}
          </button>
        </div>
        {notice && (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        )}
        <div className={styles.activitySummary} aria-live="polite">
          {props.simulationPreview ? (
            <span className={styles.simulationLabel}>Simulated preview</span>
          ) : (
            <span className={styles.liveLabel}>
              {props.workerOnline === false
                ? condensed
                  ? "Worker offline"
                  : "Worker offline, last recorded state"
                : `${activeIds.size} colleague${activeIds.size === 1 ? "" : "s"} working`}
            </span>
          )}
          {simulatedCount > 0 && (
            <span className={styles.simulationLabel}>
              {simulatedCount} simulated,{" "}
              {props.simulationPreview ? "preview motion" : "recorded only"}
            </span>
          )}
          {waitingDesks > 0 && (
            <span
              className={styles.liveLabel}
              title="Colleagues waiting on another task"
            >
              <GitBranch
                size={13}
                aria-hidden="true"
                className={styles.waitingIcon}
              />
              {waitingDesks} waiting
            </span>
          )}
          {approvalDesks > 0 && (
            <span className={styles.liveLabel}>
              <ShieldCheck
                size={13}
                aria-hidden="true"
                className={styles.approvalIcon}
              />
              {approvalDesks} {approvalDesks === 1 ? "needs" : "need"} approval
            </span>
          )}
        </div>
      </div>
      <div
        ref={host}
        className={styles.canvasHost}
        tabIndex={ready ? 0 : -1}
        role="group"
        aria-label="Floor camera"
        aria-describedby={cameraHelp}
        onKeyDown={(event) => {
          if (!ready || event.metaKey || event.ctrlKey || event.altKey) return;
          const v = view.current;
          const step = event.shiftKey ? 120 : 48;
          switch (event.key) {
            case "ArrowLeft":
              v.offsetX += step;
              break;
            case "ArrowRight":
              v.offsetX -= step;
              break;
            case "ArrowUp":
              v.offsetY += step;
              break;
            case "ArrowDown":
              v.offsetY -= step;
              break;
            case "+":
            case "=":
              event.preventDefault();
              zoomBy(1.18);
              return;
            case "-":
              event.preventDefault();
              zoomBy(1 / 1.18);
              return;
            case "Home":
              event.preventDefault();
              fitRef.current();
              return;
            default:
              return;
          }
          event.preventDefault();
          freelyPositioned.current = true;
          applyCamera();
        }}
        onPointerDownCapture={() => {
          if (pinch.current.size) return;
          hadPinch.current = false;
          drag.current = null;
          if (dragResetFrame.current !== null) {
            cancelAnimationFrame(dragResetFrame.current);
            dragResetFrame.current = null;
          }
        }}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={cancelPointer}
        style={{ cursor: editing ? "default" : "grab" }}
      />
      <span className={styles.cameraHelp} id={cameraHelp}>
        Drag or use arrow keys to pan. Pinch, Ctrl-scroll or use the plus and
        minus keys to zoom. Press Home to fit the floor.
      </span>
      {ready &&
        workingDesks.map(({ id, anchor }) => (
          <ActiveDesk key={id} x={anchor.x} y={anchor.y} />
        ))}
      {ready && markedDesks.length > 0 && (
        <div
          className={styles.deskMarkers}
          role="group"
          aria-label="Desk work status"
        >
          {markedDesks.map(
            ({ employee, anchor, label, signals, simulationLabel }) => (
              <button
                key={employee.id}
                type="button"
                className={styles.deskMarker}
                aria-label={label}
                title={label}
                data-selected={props.selectedId === employee.id}
                style={
                  {
                    "--desk-x": `${anchor.x}px`,
                    "--desk-y": `${anchor.y}px`,
                  } as CSSProperties
                }
                onFocus={(event) => {
                  if (!event.currentTarget.matches(":focus-visible")) return;
                  const pin = event.currentTarget.getBoundingClientRect();
                  const map = host.current?.getBoundingClientRect();
                  if (
                    map &&
                    (pin.left < map.left ||
                      pin.right > map.right ||
                      pin.top < map.top ||
                      pin.bottom > map.bottom)
                  )
                    focusEmployee(employee.id);
                }}
                onClick={() => void pickDesk(employee.id)}
              >
                {signals.waiting.length > 0 && (
                  <GitBranch
                    size={14}
                    className={styles.waitingIcon}
                    aria-hidden="true"
                  />
                )}
                {signals.approvals.length > 0 && (
                  <ShieldCheck
                    size={14}
                    className={styles.approvalIcon}
                    aria-hidden="true"
                  />
                )}
                <span className={styles.markerName}>
                  {employee.name.split(" ")[0]}
                </span>
                {simulationLabel && (
                  <span className={styles.markerSim}>{simulationLabel}</span>
                )}
              </button>
            ),
          )}
        </div>
      )}
      {!ready && !error && (
        <div className={styles.message} role="status">
          Opening the office…
        </div>
      )}
      {error && (
        <div className={styles.message} role="status">
          <p>Office graphics could not start.</p>
          <p className={styles.messageDetail}>{error}</p>
          <p className={styles.messageDetail}>
            Employee records remain available in the workforce directory.
          </p>
        </div>
      )}
      {floorPlan && ready && (
        <svg
          className={styles.minimap}
          aria-label="Office minimap"
          width="104"
          height="75"
          viewBox="0 0 122 88"
        >
          <rect
            x="10"
            y="10"
            width={planWidth}
            height={planHeight}
            fill="none"
            stroke="var(--office-map-line)"
            strokeWidth="1.5"
          />
          <svg
            x="10"
            y="10"
            width={planWidth}
            height={planHeight}
            overflow="hidden"
            aria-hidden="true"
          >
            {floorPlan.rooms.map((room) => (
              <rect
                key={room.id}
                x={planX(room.x)}
                y={planY(room.y, floorPlan.depth)}
                width={planX(room.width)}
                height={planY(room.depth, floorPlan.depth)}
                fill="var(--office-map-line)"
                fillOpacity={room.id === props.roomFocus?.id ? 0.42 : 0.12}
                stroke="var(--office-map-line)"
                strokeWidth="0.8"
              />
            ))}
            <polygon
              ref={cameraOutline}
              points={cameraFootprint(view.current)}
              fill="var(--office-accent)"
              fillOpacity="0.11"
              stroke="var(--office-accent)"
              strokeWidth="1.75"
            />
          </svg>
          {floorPlan.desks.map((point) => (
            <circle
              key={point.employee.id}
              cx={10 + planX(point.x)}
              cy={10 + planY(point.y, floorPlan.depth)}
              r={
                point.employee.id === props.selectedId
                  ? 4
                  : point.employee.kind === "claude"
                    ? 2.1
                    : 2.8
              }
              fill={
                point.employee.id === props.selectedId
                  ? "var(--office-text)"
                  : point.employee.kind === "dot"
                    ? "var(--office-copper)"
                    : "var(--office-accent)"
              }
              onClick={() => locateEmployee(point.employee.id)}
              style={{ cursor: "pointer" }}
            >
              <title>{point.employee.name}</title>
            </circle>
          ))}
        </svg>
      )}
      <div ref={footer} className={styles.footer}>
        {selectedPerson && !editing ? (
          <button
            type="button"
            className={styles.personLink}
            onClick={() => props.onSelect(selectedPerson.id)}
            aria-label={`Open ${selectedPerson.name}’s profile`}
          >
            <UserRound size={15} aria-hidden="true" />
            <span>{selectedPerson.name}</span>
          </button>
        ) : (
          <div className={styles.legend}>
            <span className={styles.employeeCount}>
              {editing ? <Move size={14} /> : <Hand size={14} />}
              {editing ? "Arrange mode" : "Drag to pan"}
            </span>
            <span className={styles.secondary}>
              {editing ? "Drag a colleague" : "Pinch or Ctrl-scroll to zoom"}
            </span>
          </div>
        )}
        <div
          className={styles.zoomControls}
          aria-label="Office camera controls"
        >
          <button
            type="button"
            className={styles.tool}
            aria-label="Zoom out"
            title="Zoom out (−)"
            disabled={!ready || zoom <= 55}
            onClick={() => zoomBy(0.85)}
          >
            <Minus size={16} />
          </button>
          <span
            className={styles.zoomValue}
            aria-label={`Office zoom ${zoom} percent`}
          >
            {zoom}%
          </span>
          <button
            type="button"
            className={styles.tool}
            aria-label="Zoom in"
            title="Zoom in (+)"
            disabled={!ready || zoom >= (view.current.width < 600 ? 600 : 300)}
            onClick={() => zoomBy(1.18)}
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label="Fit office in view"
            title="Fit office"
            disabled={!ready}
            onClick={() => fitRef.current()}
          >
            <Focus size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
