"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  CheckCheck,
  CheckCircle2,
  Download,
  Flag,
  GripVertical,
  Link2,
  LockKeyhole,
  Merge,
  Play,
  Plus,
  Redo2,
  Save,
  ShieldCheck,
  Trash2,
  Undo2,
  Upload,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Model, NodeKind, Workflow, WorkflowNode } from "@/lib/contracts";
import { action, useCompany } from "@/lib/client";
import { liveRunBlocker } from "@/lib/live-readiness";
import { briefWorkerBlocker, planAssignments } from "@/lib/project-brief";
import { workflowSettingsSchema } from "@/lib/workflow-settings";
import {
  WorkflowDefaults,
  workflowExecutionSummary,
} from "./workflow-run-settings";
import { AssignmentMap } from "./projects/assignment-map";
import { plural } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import {
  CheckField,
  FilterSelect,
  FormField,
  ModelSelect,
  SelectField,
} from "./common/form";

/** A round port with a larger hit area than its dot. */
const portClass =
  "absolute top-1/2 z-3 grid size-(--port-hit) -translate-1/2 cursor-crosshair touch-none place-items-center rounded-full after:size-2.5 after:rounded-full after:border-2 after:border-muted-foreground after:bg-card hover:after:border-link";

const NODE_WIDTH = 224;
const NODE_HEIGHT = 112;
const KINDS: {
  kind: NodeKind;
  title: string;
  description: string;
  icon: typeof Flag;
}[] = [
  {
    kind: "start",
    title: "Project brief",
    description: "The objective and starting point",
    icon: Flag,
  },
  {
    kind: "assignment",
    title: "Assignment",
    description: "Work by one or more employees",
    icon: Users,
  },
  {
    kind: "review",
    title: "Independent review",
    description: "Evidence, verdicts and corrections",
    icon: ShieldCheck,
  },
  {
    kind: "audit",
    title: "Final audit",
    description: "An independent final inspection",
    icon: CheckCheck,
  },
  {
    kind: "validation",
    title: "Validation gate",
    description: "Check the work against criteria",
    icon: CheckCircle2,
  },
  {
    kind: "approval",
    title: "Founder approval",
    description: "A human decision before release",
    icon: LockKeyhole,
  },
  {
    kind: "merge",
    title: "Merge branches",
    description: "Wait for all incoming branches",
    icon: Merge,
  },
  {
    kind: "end",
    title: "Deliverables",
    description: "Finish the approved workflow",
    icon: Flag,
  },
];
const kindInfo = (type: NodeKind) => KINDS.find((item) => item.kind === type)!;
const copy = <T,>(value: T): T => structuredClone(value);
const isWorker = (type: NodeKind) =>
  ["assignment", "review", "audit"].includes(type);
const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 10)}`;
const lineList = (value: string) =>
  value
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

function validateGraph(workflow: Workflow): string[] {
  const errors: string[] = [];
  const nodes = workflow.nodes;
  if (!workflow.name.trim()) errors.push("Give the workflow a name.");
  if (!nodes.length)
    return [...errors, "Add a project brief and at least one assignment."];
  if (nodes.length > 100)
    errors.push(
      "A workflow can contain up to 100 nodes. Split larger plans into separate workflows.",
    );
  const ids = new Set(nodes.map((node) => node.id));
  if (ids.size !== nodes.length)
    errors.push("Every node must have a unique ID.");
  const starts = nodes.filter((node) => node.type === "start");
  const ends = nodes.filter((node) => node.type === "end");
  if (starts.length !== 1)
    errors.push("Use exactly one project brief as the starting point.");
  if (ends.length !== 1)
    errors.push("Use exactly one deliverables node to finish the workflow.");
  if (!nodes.some((node) => node.type === "assignment"))
    errors.push("Add an assignment so the workflow produces work.");
  const adjacency = new Map(nodes.map((node) => [node.id, [] as string[]]));
  const reverse = new Map(nodes.map((node) => [node.id, [] as string[]]));
  const pairs = new Set<string>();
  for (const edge of workflow.edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) {
      errors.push("A connection points to a missing node.");
      continue;
    }
    if (edge.source === edge.target)
      errors.push("A node cannot connect to itself.");
    const pair = `${edge.source}:${edge.target}`;
    if (pairs.has(pair)) errors.push("Remove duplicate connections.");
    pairs.add(pair);
    adjacency.get(edge.source)!.push(edge.target);
    reverse.get(edge.target)!.push(edge.source);
  }
  const colors = new Map<string, number>();
  const hasCycle = (nodeId: string): boolean => {
    if (colors.get(nodeId) === 1) return true;
    if (colors.get(nodeId) === 2) return false;
    colors.set(nodeId, 1);
    for (const next of adjacency.get(nodeId) || [])
      if (hasCycle(next)) return true;
    colors.set(nodeId, 2);
    return false;
  };
  if (nodes.some((node) => hasCycle(node.id)))
    errors.push(
      "Remove circular connections. Correction rounds are configured on review nodes.",
    );
  const walk = (from: string[], links: Map<string, string[]>) => {
    const visited = new Set<string>();
    const queue = [...from];
    while (queue.length) {
      const next = queue.shift()!;
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(...(links.get(next) || []));
      }
    }
    return visited;
  };
  if (starts.length === 1) {
    const reachable = walk([starts[0].id], adjacency);
    const detached = nodes.filter((node) => !reachable.has(node.id));
    if (detached.length)
      errors.push(
        `Connect every node to the project brief (${detached.length} disconnected).`,
      );
    if (reverse.get(starts[0].id)?.length)
      errors.push("The project brief cannot have incoming connections.");
  }
  if (ends.length) {
    const canFinish = walk(
      ends.map((node) => node.id),
      reverse,
    );
    if (nodes.some((node) => !canFinish.has(node.id)))
      errors.push("Every branch must lead to a deliverables node.");
    if (ends.some((node) => adjacency.get(node.id)?.length))
      errors.push("Deliverables nodes cannot have outgoing connections.");
  }
  for (const node of nodes) {
    if (!node.label.trim()) errors.push("Every node needs a label.");
    if (!Number.isFinite(node.position.x) || !Number.isFinite(node.position.y))
      errors.push("A node has an invalid position.");
    if (isWorker(node.type)) {
      if (
        !Number.isInteger(node.config.count) ||
        node.config.count < 1 ||
        node.config.count > 50
      )
        errors.push(`${node.label}: select between 1 and 50 employees.`);
      if (!node.config.instructions.trim())
        errors.push(`${node.label}: add instructions for the employees.`);
      if (!node.config.acceptanceCriteria.trim())
        errors.push(`${node.label}: define acceptance criteria.`);
      if (
        node.config.employeeIds.length &&
        node.config.employeeIds.length !== node.config.count
      )
        errors.push(
          `${node.label}: the selected employees must match the stage count.`,
        );
    }
  }
  const creators = new Set(
    nodes
      .filter((node) => node.type === "assignment")
      .flatMap((node) => node.config.employeeIds),
  );
  const reviewers = new Set(
    nodes
      .filter((node) => node.type === "review")
      .flatMap((node) => node.config.employeeIds),
  );
  for (const node of nodes.filter(
    (node) => node.type === "review" || node.type === "audit",
  )) {
    if (node.config.employeeIds.some((employeeId) => creators.has(employeeId)))
      errors.push(
        `${node.label}: creators cannot review or audit their own workflow.`,
      );
    if (
      node.type === "audit" &&
      node.config.employeeIds.some((employeeId) => reviewers.has(employeeId))
    )
      errors.push(
        `${node.label}: auditors must be independent of the reviewers.`,
      );
  }
  return [...new Set(errors)];
}

function importWorkflow(raw: unknown, current: Workflow): Workflow {
  if (!raw || typeof raw !== "object")
    throw new Error("Choose a workflow JSON object.");
  const source = raw as Record<string, unknown>;
  if (
    !Array.isArray(source.nodes) ||
    !Array.isArray(source.edges) ||
    source.nodes.length > 100 ||
    source.edges.length > 400
  )
    throw new Error(
      "The file must contain nodes and edges within the 100-node / 400-connection limit.",
    );
  const text = (value: unknown, fallback = "") =>
    typeof value === "string" ? value : fallback;
  const textArray = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string").slice(0, 100)
      : [];
  const number = (value: unknown, fallback: number) =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const nodes = source.nodes.map(
    (value: unknown, index: number): WorkflowNode => {
      if (!value || typeof value !== "object")
        throw new Error(`Node ${index + 1} is invalid.`);
      const item = value as Record<string, unknown>;
      if (!KINDS.some((kind) => kind.kind === item.type))
        throw new Error(`Node ${index + 1} has an unsupported type.`);
      const config = (
        item.config && typeof item.config === "object" ? item.config : {}
      ) as Record<string, unknown>;
      const position = (
        item.position && typeof item.position === "object" ? item.position : {}
      ) as Record<string, unknown>;
      return {
        id: text(item.id, id("node")),
        type: item.type as NodeKind,
        label: text(item.label, kindInfo(item.type as NodeKind).title),
        position: {
          x: Math.max(20, Math.min(5000, number(position.x, 60 + index * 260))),
          y: Math.max(20, Math.min(3000, number(position.y, 180))),
        },
        config: {
          count: number(config.count, 1),
          employeeIds: textArray(config.employeeIds),
          requiredSkills: textArray(config.requiredSkills),
          instructions: text(config.instructions),
          acceptanceCriteria: text(config.acceptanceCriteria),
          model: ["auto", "haiku", "sonnet", "opus"].includes(
            String(config.model),
          )
            ? (config.model as Model)
            : "auto",
          approvalPolicy:
            config.approvalPolicy === "majority" ? "majority" : "unanimous",
          maxCorrections: Math.max(
            0,
            Math.min(5, number(config.maxCorrections, 1)),
          ),
        },
      };
    },
  );
  const edges = source.edges.map((value: unknown, index: number) => {
    if (!value || typeof value !== "object")
      throw new Error(`Connection ${index + 1} is invalid.`);
    const edge = value as Record<string, unknown>;
    return {
      id: text(edge.id, id("edge")),
      source: text(edge.source),
      target: text(edge.target),
    };
  });
  const settings = workflowSettingsSchema.optional().safeParse(source.settings);
  if (!settings.success)
    throw new Error(
      "Workflow settings accept an assignment priority from 0 to 10 and a parallel assignment limit of 1 or 2. Use whole numbers or omit the setting.",
    );
  // Import replaces the open draft; file data cannot overwrite a different stored workflow ID.
  return {
    ...current,
    name: text(source.name, current.name).slice(0, 160),
    description: text(source.description).slice(0, 5000),
    settings: settings.data ?? {},
    nodes,
    edges,
  };
}

export interface GraphPoint {
  x: number;
  y: number;
}
export interface GraphBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
export interface GraphCamera {
  x: number;
  y: number;
  zoom: number;
}
export interface ConnectionGeometry {
  path: string;
  points: GraphPoint[];
  start: GraphPoint;
  end: GraphPoint;
  obstructed: boolean;
}
export { NODE_WIDTH as GRAPH_NODE_WIDTH, NODE_HEIGHT as GRAPH_NODE_HEIGHT };
export const PORT_CLEARANCE = 7;
const ROUTE_MARGIN = 28;
const FIT_MIN_ZOOM = 0.8;
const GRAPH_PADDING = 28;

function simplifyPoints(points: GraphPoint[]): GraphPoint[] {
  const result: GraphPoint[] = [];
  for (const point of points) {
    const last = result.at(-1);
    if (last?.x === point.x && last.y === point.y) continue;
    const before = result.at(-2);
    if (
      before &&
      last &&
      ((before.x === last.x && last.x === point.x) ||
        (before.y === last.y && last.y === point.y))
    )
      result.pop();
    result.push(point);
  }
  return result;
}

function roundedPath(raw: GraphPoint[]): string {
  const points = simplifyPoints(raw);
  if (!points.length) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1],
      corner = points[index],
      next = points[index + 1];
    const firstLength = Math.hypot(
      corner.x - previous.x,
      corner.y - previous.y,
    );
    const secondLength = Math.hypot(next.x - corner.x, next.y - corner.y);
    const radius = Math.min(10, firstLength / 2, secondLength / 2);
    const before = {
      x: corner.x - ((corner.x - previous.x) / firstLength) * radius,
      y: corner.y - ((corner.y - previous.y) / firstLength) * radius,
    };
    const after = {
      x: corner.x + ((next.x - corner.x) / secondLength) * radius,
      y: corner.y + ((next.y - corner.y) / secondLength) * radius,
    };
    path += ` L ${before.x} ${before.y} Q ${corner.x} ${corner.y} ${after.x} ${after.y}`;
  }
  const last = points.at(-1)!;
  return `${path} L ${last.x} ${last.y}`;
}

/** Shared geometry keeps ports, arrow tips, drag positions and fit bounds aligned. */
export function getConnectionGeometry(
  source: WorkflowNode,
  target: WorkflowNode,
  nodes: WorkflowNode[] = [source, target],
  lane = 0,
): ConnectionGeometry {
  const start = {
    x: source.position.x + NODE_WIDTH + PORT_CLEARANCE,
    y: source.position.y + NODE_HEIGHT / 2,
  };
  const end = {
    x: target.position.x - PORT_CLEARANCE,
    y: target.position.y + NODE_HEIGHT / 2,
  };
  const departure = {
    x: source.position.x + NODE_WIDTH + ROUTE_MARGIN,
    y: start.y,
  };
  const arrival = { x: target.position.x - ROUTE_MARGIN, y: end.y };
  const obstacles = nodes.map((node) => ({
    left: node.position.x - 12,
    right: node.position.x + NODE_WIDTH + 12,
    top: node.position.y - 12,
    bottom: node.position.y + NODE_HEIGHT + 12,
  }));
  const blocked = (a: GraphPoint, b: GraphPoint, rectangles = obstacles) =>
    rectangles.some((rect) =>
      a.y === b.y
        ? a.y > rect.top &&
          a.y < rect.bottom &&
          Math.max(a.x, b.x) > rect.left &&
          Math.min(a.x, b.x) < rect.right
        : a.x > rect.left &&
          a.x < rect.right &&
          Math.max(a.y, b.y) > rect.top &&
          Math.min(a.y, b.y) < rect.bottom,
    );
  const clear = (points: GraphPoint[]) =>
    points.slice(1).every((point, index) => !blocked(points[index], point));
  const finish = (
    route: GraphPoint[],
    obstructed = false,
  ): ConnectionGeometry => {
    const points = simplifyPoints([start, ...route, end]);
    return { start, end, points, path: roundedPath(points), obstructed };
  };
  // Forward gaps use bounded elbows; short gaps cannot overshoot as cubic controls did.
  if (end.x >= start.x) {
    const middle = (start.x + end.x) / 2;
    const direct = [
      start,
      { x: middle, y: start.y },
      { x: middle, y: end.y },
      end,
    ];
    const endpointAware = nodes.map((node, index) =>
      node.id === source.id || node.id === target.id
        ? {
            left: node.position.x,
            right: node.position.x + NODE_WIDTH,
            top: node.position.y,
            bottom: node.position.y + NODE_HEIGHT,
          }
        : obstacles[index],
    );
    if (
      direct
        .slice(1)
        .every((point, index) => !blocked(direct[index], point, endpointAware))
    )
      return finish(direct);
  }
  // Backward/vertical links travel outside stage bounds, never through their centers.
  const top =
    Math.min(...nodes.map((node) => node.position.y)) -
    ROUTE_MARGIN -
    (lane % 5) * 12;
  const bottom =
    Math.max(...nodes.map((node) => node.position.y + NODE_HEIGHT)) +
    ROUTE_MARGIN +
    (lane % 5) * 12;
  const candidates = [top, bottom].sort(
    (a, b) =>
      Math.abs(start.y - a) +
      Math.abs(end.y - a) -
      Math.abs(start.y - b) -
      Math.abs(end.y - b),
  );
  for (const y of candidates) {
    const route = [
      departure,
      { x: departure.x, y },
      { x: arrival.x, y },
      arrival,
    ];
    if (clear(route)) return finish(route);
  }
  // An orthogonal visibility grid handles intervening stages and branched layouts.
  const xs = [
    ...new Set([
      departure.x,
      arrival.x,
      ...nodes.flatMap((node) => [
        node.position.x - ROUTE_MARGIN,
        node.position.x + NODE_WIDTH + ROUTE_MARGIN,
      ]),
    ]),
  ].sort((a, b) => a - b);
  const ys = [
    ...new Set([
      departure.y,
      arrival.y,
      top,
      bottom,
      ...nodes.flatMap((node) => [
        node.position.y - ROUTE_MARGIN,
        node.position.y + NODE_HEIGHT + ROUTE_MARGIN,
      ]),
    ]),
  ].sort((a, b) => a - b);
  interface Step {
    ix: number;
    iy: number;
    direction: number;
    cost: number;
    score: number;
    key: string;
  }
  const heap: Step[] = [];
  const push = (step: Step) => {
    heap.push(step);
    let index = heap.length - 1;
    while (index) {
      const parent = (index - 1) >> 1;
      if (heap[parent].score <= heap[index].score) break;
      [heap[parent], heap[index]] = [heap[index], heap[parent]];
      index = parent;
    }
  };
  const pop = () => {
    const head = heap[0],
      tail = heap.pop()!;
    if (heap.length) {
      heap[0] = tail;
      let index = 0;
      while (true) {
        const left = index * 2 + 1,
          right = left + 1;
        let next = index;
        if (left < heap.length && heap[left].score < heap[next].score)
          next = left;
        if (right < heap.length && heap[right].score < heap[next].score)
          next = right;
        if (next === index) break;
        [heap[index], heap[next]] = [heap[next], heap[index]];
        index = next;
      }
    }
    return head;
  };
  const distances = new Map<string, number>(),
    previous = new Map<string, { key: string; point: GraphPoint }>();
  const ix = xs.indexOf(departure.x),
    iy = ys.indexOf(departure.y),
    firstKey = `${ix}:${iy}:0`;
  push({ ix, iy, direction: 0, cost: 0, score: 0, key: firstKey });
  distances.set(firstKey, 0);
  let visits = 0;
  while (heap.length && visits++ < 30000) {
    const current = pop();
    if (current.cost !== distances.get(current.key)) continue;
    const point = { x: xs[current.ix], y: ys[current.iy] };
    if (point.x === arrival.x && point.y === arrival.y) {
      const route = [point];
      let key = current.key;
      while (previous.has(key)) {
        const prior = previous.get(key)!;
        route.unshift(prior.point);
        key = prior.key;
      }
      return finish(route);
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = current.ix + dx,
        ny = current.iy + dy;
      if (nx < 0 || ny < 0 || nx >= xs.length || ny >= ys.length) continue;
      const nextPoint = { x: xs[nx], y: ys[ny] };
      if (blocked(point, nextPoint)) continue;
      const direction = dx ? 0 : 1,
        cost =
          current.cost +
          Math.abs(nextPoint.x - point.x) +
          Math.abs(nextPoint.y - point.y) +
          (direction === current.direction ? 0 : 18);
      const key = `${nx}:${ny}:${direction}`;
      if (cost >= (distances.get(key) ?? Infinity)) continue;
      distances.set(key, cost);
      previous.set(key, { key: current.key, point });
      push({
        ix: nx,
        iy: ny,
        direction,
        cost,
        score:
          cost +
          Math.abs(nextPoint.x - arrival.x) +
          Math.abs(nextPoint.y - arrival.y),
        key,
      });
    }
  }
  // Overlapping stages can obstruct a port. Keep the link visible and report the layout issue.
  return finish(
    [departure, { x: departure.x, y: top }, { x: arrival.x, y: top }, arrival],
    true,
  );
}

export function getGraphBounds(
  nodes: WorkflowNode[],
  connections: Pick<ConnectionGeometry, "points">[] = [],
): GraphBounds {
  const points = [
    ...nodes.flatMap((node) => [
      { x: node.position.x - 16, y: node.position.y - 16 },
      {
        x: node.position.x + NODE_WIDTH + 16,
        y: node.position.y + NODE_HEIGHT + 16,
      },
    ]),
    ...connections.flatMap((connection) => connection.points),
  ];
  if (!points.length)
    return { minX: 0, minY: 0, maxX: NODE_WIDTH, maxY: NODE_HEIGHT };
  return {
    minX: Math.min(...points.map((point) => point.x)),
    minY: Math.min(...points.map((point) => point.y)),
    maxX: Math.max(...points.map((point) => point.x)),
    maxY: Math.max(...points.map((point) => point.y)),
  };
}

export function fitGraphCamera(
  bounds: GraphBounds,
  viewport: { width: number; height: number },
  overview = false,
): GraphCamera {
  const width = Math.max(1, bounds.maxX - bounds.minX),
    height = Math.max(1, bounds.maxY - bounds.minY);
  const rawZoom = Math.min(
    1,
    Math.max(1, viewport.width - GRAPH_PADDING * 2) / width,
    Math.max(1, viewport.height - GRAPH_PADDING * 2) / height,
  );
  const zoom = overview ? rawZoom : Math.max(FIT_MIN_ZOOM, rawZoom);
  return {
    zoom,
    x:
      (width * zoom <= viewport.width - GRAPH_PADDING * 2
        ? (viewport.width - width * zoom) / 2
        : GRAPH_PADDING) -
      bounds.minX * zoom,
    y:
      (height * zoom <= viewport.height - GRAPH_PADDING * 2
        ? (viewport.height - height * zoom) / 2
        : GRAPH_PADDING) -
      bounds.minY * zoom,
  };
}

export default function WorkflowStudio({
  workflow,
  onClose,
}: {
  workflow: Workflow;
  onClose?: () => void;
}) {
  const data = useCompany((state) => state.data);
  const health = useCompany((state) => state.health);
  const [draft, setDraft] = useState<Workflow>(() => copy(workflow));
  const [undoStack, setUndoStack] = useState<Workflow[]>([]),
    [redoStack, setRedoStack] = useState<Workflow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(
    workflow.nodes.find((node) => node.type === "assignment")?.id || null,
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectionSource, setConnectionSource] = useState<string | null>(null);
  const [camera, setCamera] = useState<GraphCamera>({ x: 28, y: 28, zoom: 1 });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [projectId, setProjectId] = useState("");
  const [runName, setRunName] = useState("");
  const [simulation, setSimulation] = useState(true),
    [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const [showValidation, setShowValidation] = useState(false),
    [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState(""),
    [connectTarget, setConnectTarget] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false),
    [inspectorOpen, setInspectorOpen] = useState(true);
  const viewport = useRef<HTMLDivElement>(null),
    inspector = useRef<HTMLElement>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const dragging = useRef<{
    id: string;
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
    before: Workflow;
    moved: boolean;
  } | null>(null);
  const panning = useRef<{
    x: number;
    y: number;
    originX: number;
    originY: number;
  } | null>(null);
  const markerId = `workflow-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const selected = draft.nodes.find((node) => node.id === selectedId);
  const selectedEdge = draft.edges.find((edge) => edge.id === selectedEdgeId);
  const employees =
    data?.employees.filter(
      (employee) =>
        employee.kind === "claude" && employee.status !== "archived",
    ) || [];
  const validation = useMemo(() => validateGraph(draft), [draft]);
  const connections = useMemo(
    () =>
      draft.edges.flatMap((edge, index) => {
        const source = draft.nodes.find((node) => node.id === edge.source),
          target = draft.nodes.find((node) => node.id === edge.target);
        return source && target
          ? [
              {
                edge,
                geometry: getConnectionGeometry(
                  source,
                  target,
                  draft.nodes,
                  index,
                ),
              },
            ]
          : [];
      }),
    [draft.nodes, draft.edges],
  );
  const bounds = useMemo(
    () =>
      getGraphBounds(
        draft.nodes,
        connections.map((connection) => connection.geometry),
      ),
    [draft.nodes, connections],
  );
  const dirty = JSON.stringify(draft) !== JSON.stringify(workflow);
  const liveBlocker = data
    ? liveRunBlocker({
        settings: data.settings,
        subscriptionVerified: !!health?.subscriptionVerified,
        workerOnline: !!data.workerOnline,
      })
    : "Company records are still loading.";
  const briefed = data?.projects.find((p) => p.id === projectId && p.brief);
  const briefBlocked =
    !!briefed?.brief &&
    !!data &&
    (!!briefWorkerBlocker(data.settings) ||
      planAssignments(briefed.brief, draft, data.employees).issues.length > 0);
  const clipped =
    (bounds.maxX - bounds.minX) * camera.zoom >
      size.width - GRAPH_PADDING * 2 ||
    (bounds.maxY - bounds.minY) * camera.zoom > size.height - GRAPH_PADDING * 2;

  useEffect(() => {
    setProjectId("");
    setSimulation(true);
    setDraft(copy(workflow));
    setUndoStack([]);
    setRedoStack([]);
    setSelectedId(
      workflow.nodes.find((node) => node.type === "assignment")?.id || null,
    );
    setSelectedEdgeId(null);
    setConnectionSource(null);
    setNotice("");
    setError("");
  }, [workflow.id]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect?.width && rect.height)
        setSize({ width: rect.width, height: rect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (size.width && size.height) setCamera(fitGraphCamera(bounds, size));
  }, [size.width, size.height, draft.id]);

  function commit(next: Workflow) {
    setUndoStack((stack) => [...stack.slice(-39), copy(draft)]);
    setRedoStack([]);
    setDraft(next);
    setNotice("");
    setError("");
  }
  function patchNode(patch: Partial<WorkflowNode>) {
    if (selected)
      commit({
        ...draft,
        nodes: draft.nodes.map((node) =>
          node.id === selected.id ? { ...node, ...patch } : node,
        ),
      });
  }
  function patchConfig(patch: Partial<WorkflowNode["config"]>) {
    if (selected) patchNode({ config: { ...selected.config, ...patch } });
  }
  function fit(overview = false) {
    if (size.width && size.height)
      setCamera(fitGraphCamera(bounds, size, overview));
  }
  function zoomAt(
    factor: number,
    point = { x: size.width / 2, y: size.height / 2 },
  ) {
    setCamera((current) => {
      const zoom = Math.max(0.1, Math.min(2, current.zoom * factor)),
        ratio = zoom / current.zoom;
      return {
        zoom,
        x: point.x - (point.x - current.x) * ratio,
        y: point.y - (point.y - current.y) * ratio,
      };
    });
  }
  function focusNode(nodeId: string) {
    const node = draft.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    setSelectedId(nodeId);
    setSelectedEdgeId(null);
    setCamera((current) => {
      const zoom = Math.max(FIT_MIN_ZOOM, Math.min(1.2, current.zoom));
      return {
        zoom,
        x: size.width / 2 - (node.position.x + NODE_WIDTH / 2) * zoom,
        y: size.height / 2 - (node.position.y + NODE_HEIGHT / 2) * zoom,
      };
    });
  }
  function openProperties() {
    setInspectorOpen(true);
    requestAnimationFrame(() =>
      inspector.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      }),
    );
  }
  function addNode(type: NodeKind) {
    const info = kindInfo(type),
      nodeId = id(type);
    const x = Math.max(
      20,
      Math.min(
        5000,
        Math.round(
          ((size.width / 2 - camera.x) / camera.zoom - NODE_WIDTH / 2) / 10,
        ) * 10,
      ),
    );
    let y = Math.max(
      20,
      Math.min(
        3000,
        Math.round(
          ((size.height / 2 - camera.y) / camera.zoom - NODE_HEIGHT / 2) / 10,
        ) * 10,
      ),
    );
    while (
      draft.nodes.some(
        (node) =>
          Math.abs(node.position.x - x) < NODE_WIDTH &&
          Math.abs(node.position.y - y) < NODE_HEIGHT + 16,
      ) &&
      y < 3000
    )
      y += 150;
    commit({
      ...draft,
      nodes: [
        ...draft.nodes,
        {
          id: nodeId,
          type,
          label: info.title,
          position: { x, y },
          config: {
            count: 1,
            employeeIds: [],
            requiredSkills: [],
            instructions: isWorker(type)
              ? `Complete the ${info.title.toLowerCase()} stage against the project objective and supplied evidence. Disclose limitations.`
              : "",
            acceptanceCriteria:
              "Satisfy the original objective and provide complete, verifiable work.",
            model: "auto",
            approvalPolicy: "unanimous",
            maxCorrections: 1,
          },
        },
      ],
    });
    setSelectedId(nodeId);
    setInspectorOpen(true);
    setPaletteOpen(false);
    setCamera((current) => ({
      ...current,
      x: size.width / 2 - (x + NODE_WIDTH / 2) * current.zoom,
      y: size.height / 2 - (y + NODE_HEIGHT / 2) * current.zoom,
    }));
  }
  function connect(source: string, target: string) {
    if (source === target) {
      setError("Choose a different node for the connection.");
      return;
    }
    if (
      draft.edges.some(
        (edge) => edge.source === source && edge.target === target,
      )
    ) {
      setError("Those nodes are already connected.");
      return;
    }
    if (
      draft.nodes.find((node) => node.id === source)?.type === "end" ||
      draft.nodes.find((node) => node.id === target)?.type === "start"
    ) {
      setError("Connect outward from the brief and toward deliverables.");
      return;
    }
    const next = {
      ...draft,
      edges: [...draft.edges, { id: id("edge"), source, target }],
    };
    if (
      validateGraph(next).some((message) =>
        message.startsWith("Remove circular"),
      )
    ) {
      setError(
        "That connection would create a cycle. Use the correction setting on a review stage.",
      );
      return;
    }
    commit(next);
    setConnectionSource(null);
    setConnectTarget("");
  }
  function removeEdge(edgeId: string) {
    commit({
      ...draft,
      edges: draft.edges.filter((edge) => edge.id !== edgeId),
    });
    setSelectedEdgeId(null);
  }
  function beginDrag(
    event: ReactPointerEvent<HTMLDivElement>,
    node: WorkflowNode,
  ) {
    if (
      event.button !== 0 ||
      (event.target as Element).closest("button,input,select,textarea")
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedId(node.id);
    setSelectedEdgeId(null);
    dragging.current = {
      id: node.id,
      pointerX: event.clientX,
      pointerY: event.clientY,
      originX: node.position.x,
      originY: node.position.y,
      before: copy(draft),
      moved: false,
    };
  }
  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragging.current;
    if (!drag) return;
    const x = Math.max(
      20,
      Math.min(
        5000,
        Math.round(
          (drag.originX +
            (event.clientX - drag.pointerX) / cameraRef.current.zoom) /
            10,
        ) * 10,
      ),
    );
    const y = Math.max(
      20,
      Math.min(
        3000,
        Math.round(
          (drag.originY +
            (event.clientY - drag.pointerY) / cameraRef.current.zoom) /
            10,
        ) * 10,
      ),
    );
    drag.moved ||= x !== drag.originX || y !== drag.originY;
    setDraft((current) => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === drag.id ? { ...node, position: { x, y } } : node,
      ),
    }));
  }
  function endDrag() {
    const drag = dragging.current;
    if (drag?.moved) {
      setUndoStack((stack) => [...stack.slice(-39), drag.before]);
      setRedoStack([]);
    }
    dragging.current = null;
  }
  function undo() {
    const previous = undoStack.at(-1);
    if (previous) {
      setRedoStack((stack) => [...stack, copy(draft)]);
      setUndoStack((stack) => stack.slice(0, -1));
      setDraft({ ...previous, version: draft.version });
    }
  }
  function redo() {
    const next = redoStack.at(-1);
    if (next) {
      setUndoStack((stack) => [...stack, copy(draft)]);
      setRedoStack((stack) => stack.slice(0, -1));
      setDraft({ ...next, version: draft.version });
    }
  }
  function arrange() {
    const vertical = size.width < 650;
    const next = {
      ...draft,
      nodes: draft.nodes.map((node, index) => ({
        ...node,
        position: {
          x: vertical ? 60 : 50 + index * 300,
          y: vertical ? 40 + index * 180 : 150,
        },
      })),
    };
    commit(next);
    const geometry = next.edges.flatMap((edge) => {
      const source = next.nodes.find((node) => node.id === edge.source),
        target = next.nodes.find((node) => node.id === edge.target);
      return source && target
        ? [getConnectionGeometry(source, target, next.nodes)]
        : [];
    });
    setCamera(fitGraphCamera(getGraphBounds(next.nodes, geometry), size));
  }
  async function save() {
    setShowValidation(true);
    if (validation.length) {
      setError("Resolve the graph checks before saving.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = (await action("workflow.save", {
        ...draft,
        settings: draft.settings ?? {},
      })) as Workflow;
      setDraft(copy(saved));
      setNotice(
        "Workflow saved. The backend validated this configuration. Existing runs keep their own snapshots.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The workflow could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function run() {
    setShowValidation(true);
    if (validation.length) {
      setError("Resolve the graph checks before starting a run.");
      return;
    }
    if (!simulation && liveBlocker) {
      setError(liveBlocker);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = dirty
        ? ((await action("workflow.save", {
            ...draft,
            settings: draft.settings ?? {},
          })) as Workflow)
        : draft;
      if (dirty) setDraft(copy(saved));
      const result = (await action("workflow.start", {
        id: saved.id,
        expectedVersion: saved.version,
        simulated: simulation,
        projectId: projectId || undefined,
        name: runName.trim() || undefined,
        expectedBriefVersion: briefed?.brief?.version,
      })) as { id?: string } | undefined;
      setRunName("");
      setNotice(
        `${simulation ? "Simulation" : "Claude execution"} queued${result?.id ? ` as run ${result.id}` : ""}. Follow its progress in the operations console.`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The run could not be started.",
      );
    } finally {
      setBusy(false);
    }
  }
  function exportJson() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${draft.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "workflow"}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  function applyImport(raw: string) {
    try {
      const imported = importWorkflow(JSON.parse(raw), draft);
      commit(imported);
      setSelectedId(null);
      setSelectedEdgeId(null);
      setImportOpen(false);
      setImportText("");
      setShowValidation(true);
      setCamera(fitGraphCamera(getGraphBounds(imported.nodes), size));
      setNotice(
        "JSON imported into the draft. Review checks and save to apply it.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "That file is not valid workflow JSON.",
      );
    }
  }
  const countFor = (type: NodeKind) =>
    draft.nodes
      .filter((node) => node.type === type)
      .reduce((sum, node) => sum + node.config.count, 0);
  const nodeName = (nodeId: string) =>
    draft.nodes.find((node) => node.id === nodeId)?.label || "Missing stage";

  return (
    <section
      className="@container/workflow min-w-0 overflow-clip rounded-2xl border glass-panel"
      aria-label="Workflow Studio"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
        <div className="min-w-0 flex-1 basis-64">
          <Input
            className="h-9 border-transparent bg-transparent px-2 text-base font-semibold hover:border-input dark:bg-transparent"
            aria-label="Workflow name"
            value={draft.name}
            maxLength={160}
            onChange={(event) => commit({ ...draft, name: event.target.value })}
          />
          <p className="px-2 text-xs text-muted-foreground">
            Version {draft.version},{" "}
            {draft.version !== workflow.version
              ? `version ${workflow.version} available in the library`
              : dirty
                ? "draft changes not saved"
                : "saved"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            title="Undo"
            aria-label="Undo workflow change"
            onClick={undo}
            disabled={!undoStack.length}
          >
            <Undo2 />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Redo"
            aria-label="Redo workflow change"
            onClick={redo}
            disabled={!redoStack.length}
          >
            <Redo2 />
          </Button>
          <Button
            variant="outline"
            onClick={() => setImportOpen((value) => !value)}
            aria-expanded={importOpen}
          >
            <Upload /> Import
          </Button>
          <Button variant="outline" onClick={exportJson}>
            <Download /> Export
          </Button>
          <Button onClick={save} disabled={busy}>
            <Save /> Save workflow
          </Button>
          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close workflow editor"
              onClick={onClose}
            >
              <X />
            </Button>
          )}
        </div>
      </header>
      <WorkflowDefaults
        settings={draft.settings}
        onChange={(settings) => commit({ ...draft, settings })}
        disabled={busy}
      />
      {importOpen && (
        <div className="space-y-3 border-b bg-muted/40 p-4">
          <FormField
            label="Import workflow JSON"
            help="Import replaces this draft. Existing runs keep their own snapshots."
          >
            <Textarea
              className="font-mono text-xs"
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder="Paste the exported workflow JSON…"
              rows={5}
            />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => applyImport(importText)}>
              Import draft
            </Button>
            <Button
              variant="outline"
              onClick={() => fileInput.current?.click()}
            >
              Choose JSON file
            </Button>
            <Button variant="ghost" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (event) => {
              const element = event.currentTarget,
                file = element.files?.[0];
              if (file) {
                try {
                  if (file.size > 1_000_000)
                    throw new Error(
                      "Choose a workflow file smaller than 1 MB.",
                    );
                  applyImport(await file.text());
                } catch (cause) {
                  setError(
                    cause instanceof Error
                      ? cause.message
                      : "The file could not be read.",
                  );
                }
              }
              element.value = "";
            }}
          />
        </div>
      )}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
          <Button
            variant="outline"
            onClick={() => setPaletteOpen((value) => !value)}
            aria-expanded={paletteOpen}
            aria-controls={`${markerId}-palette`}
          >
            <Plus /> Add stage
          </Button>
          <FilterSelect
            label="Focus a workflow stage"
            value=""
            onChange={(event) => focusNode(event.target.value)}
          >
            <option value="">Focus a stage…</option>
            {draft.nodes.map((node) => (
              <option key={node.id} value={node.id}>
                {node.label}
              </option>
            ))}
          </FilterSelect>
          <p className="text-xs text-muted-foreground">
            Connect outputs to inputs. Reviewers and auditors stay independent.
          </p>
        </div>
        {paletteOpen && (
          <div
            id={`${markerId}-palette`}
            className="grid grid-cols-2 gap-2 border-b bg-muted/40 px-4 py-3 @min-[600px]/workflow:grid-cols-4 @min-[1200px]/workflow:grid-cols-8"
            role="group"
            aria-label="Workflow node library"
          >
            {KINDS.map((info) => (
              <Button
                variant="outline"
                className="h-auto min-h-9 justify-start py-2 text-left whitespace-normal"
                key={info.kind}
                onClick={() => addNode(info.kind)}
              >
                <info.icon />
                {info.title}
              </Button>
            ))}
          </div>
        )}
        <div className="grid min-w-0 grid-cols-1 @min-[980px]/workflow:grid-cols-[minmax(0,1fr)_20rem] @min-[1800px]/workflow:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex min-w-0 flex-col">
            {connectionSource && (
              <div
                role="status"
                className="flex items-center gap-2 border-b bg-selected px-4 py-1.5"
              >
                <Link2 aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 wrap-anywhere">
                  Choose an input for {nodeName(connectionSource)}.
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setConnectionSource(null)}
                  aria-label="Cancel connection"
                >
                  <X />
                </Button>
              </div>
            )}
            <div
              ref={viewport}
              className="relative isolate h-95 w-full min-w-0 shrink-0 grow cursor-grab touch-none overflow-hidden bg-background bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[22px_22px] -outline-offset-2 active:cursor-grabbing @min-[600px]/workflow:h-[clamp(24rem,calc(100dvh-24rem),60rem)]"
              data-testid="workflow-viewport"
              tabIndex={0}
              role="region"
              aria-label="Workflow canvas"
              aria-describedby={`${markerId}-canvas-help`}
              onPointerDown={(event) => {
                if (
                  event.button !== 0 ||
                  (event.target as Element).closest("[data-graph-interactive]")
                )
                  return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                panning.current = {
                  x: event.clientX,
                  y: event.clientY,
                  originX: camera.x,
                  originY: camera.y,
                };
              }}
              onPointerMove={(event) => {
                const pan = panning.current;
                if (pan)
                  setCamera((current) => ({
                    ...current,
                    x: pan.originX + event.clientX - pan.x,
                    y: pan.originY + event.clientY - pan.y,
                  }));
              }}
              onPointerUp={() => {
                panning.current = null;
              }}
              onPointerCancel={() => {
                panning.current = null;
              }}
              onLostPointerCapture={() => {
                panning.current = null;
              }}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === "Escape") {
                  setConnectionSource(null);
                  setSelectedEdgeId(null);
                } else if (
                  ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                    event.key,
                  )
                ) {
                  event.preventDefault();
                  setCamera((current) => ({
                    ...current,
                    x:
                      current.x +
                      (event.key === "ArrowLeft"
                        ? 50
                        : event.key === "ArrowRight"
                          ? -50
                          : 0),
                    y:
                      current.y +
                      (event.key === "ArrowUp"
                        ? 50
                        : event.key === "ArrowDown"
                          ? -50
                          : 0),
                  }));
                } else if (event.key === "+" || event.key === "=") {
                  event.preventDefault();
                  zoomAt(1.2);
                } else if (event.key === "-") {
                  event.preventDefault();
                  zoomAt(1 / 1.2);
                } else if (event.key === "0") {
                  event.preventDefault();
                  fit();
                }
              }}
            >
              <div
                className="absolute top-0 left-0 size-px origin-top-left"
                data-testid="workflow-world"
                style={{
                  transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`,
                }}
              >
                <svg
                  className="pointer-events-none absolute overflow-visible"
                  width={Math.max(1, bounds.maxX + 50)}
                  height={Math.max(1, bounds.maxY + 50)}
                  aria-label="Workflow connections"
                >
                  <defs>
                    <marker
                      id={markerId}
                      markerUnits="userSpaceOnUse"
                      markerWidth="10"
                      markerHeight="10"
                      viewBox="0 -5 10 10"
                      refX="10"
                      refY="0"
                      orient="auto"
                    >
                      <path
                        d="M 0 -4 L 10 0 L 0 4 Z"
                        className="fill-muted-foreground"
                      />
                    </marker>
                  </defs>
                  {connections.map(({ edge, geometry }) => (
                    <g key={edge.id}>
                      <path
                        data-source={edge.source}
                        data-target={edge.target}
                        data-testid={`workflow-edge-${edge.id}`}
                        d={geometry.path}
                        markerEnd={`url(#${markerId})`}
                        className={cn(
                          "fill-none stroke-muted-foreground stroke-[1.5]",
                          selectedEdgeId === edge.id &&
                            "stroke-link stroke-[2.5]",
                        )}
                        vectorEffect="non-scaling-stroke"
                      />
                      <path
                        data-graph-interactive="true"
                        className="cursor-pointer fill-none stroke-transparent stroke-[18] outline-none [pointer-events:stroke] focus-visible:stroke-ring/30"
                        d={geometry.path}
                        vectorEffect="non-scaling-stroke"
                        role="button"
                        tabIndex={0}
                        aria-label={`Select connection from ${nodeName(edge.source)} to ${nodeName(edge.target)}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedEdgeId(edge.id);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            event.stopPropagation();
                            setSelectedEdgeId(edge.id);
                          }
                        }}
                      >
                        <title>Select this connection to remove it</title>
                      </path>
                    </g>
                  ))}
                </svg>
                {draft.nodes.map((node) => {
                  const info = kindInfo(node.type),
                    Icon = info.icon;
                  return (
                    <div
                      key={node.id}
                      data-testid={`workflow-node-${node.id}`}
                      data-graph-interactive="true"
                      className={cn(
                        "absolute cursor-grab touch-none rounded-lg border border-input bg-card shadow-xs select-none focus-visible:outline-offset-4",
                        selectedId === node.id &&
                          "border-ring bg-selected ring-1 ring-ring",
                      )}
                      role="group"
                      tabIndex={0}
                      aria-label={`Stage: ${node.label}`}
                      title={node.label}
                      style={
                        {
                          left: node.position.x,
                          top: node.position.y,
                          width: NODE_WIDTH,
                          height: NODE_HEIGHT,
                          "--port-hit": `${Math.max(32, 28 / camera.zoom)}px`,
                        } as CSSProperties
                      }
                      onPointerDown={(event) => beginDrag(event, node)}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      onLostPointerCapture={endDrag}
                      onClick={() => {
                        setSelectedId(node.id);
                        setSelectedEdgeId(null);
                      }}
                      onDoubleClick={openProperties}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedId(node.id);
                          setSelectedEdgeId(null);
                          setInspectorOpen(true);
                        } else if (
                          [
                            "ArrowLeft",
                            "ArrowRight",
                            "ArrowUp",
                            "ArrowDown",
                          ].includes(event.key)
                        ) {
                          event.preventDefault();
                          event.stopPropagation();
                          const step = event.shiftKey ? 40 : 10;
                          commit({
                            ...draft,
                            nodes: draft.nodes.map((item) =>
                              item.id === node.id
                                ? {
                                    ...item,
                                    position: {
                                      x: Math.max(
                                        20,
                                        Math.min(
                                          5000,
                                          item.position.x +
                                            (event.key === "ArrowLeft"
                                              ? -step
                                              : event.key === "ArrowRight"
                                                ? step
                                                : 0),
                                        ),
                                      ),
                                      y: Math.max(
                                        20,
                                        Math.min(
                                          3000,
                                          item.position.y +
                                            (event.key === "ArrowUp"
                                              ? -step
                                              : event.key === "ArrowDown"
                                                ? step
                                                : 0),
                                        ),
                                      ),
                                    },
                                  }
                                : item,
                            ),
                          });
                        }
                      }}
                    >
                      {node.type !== "start" && (
                        <button
                          className={cn(
                            portClass,
                            "left-0",
                            connectionSource && "after:bg-link",
                          )}
                          data-testid={`workflow-input-${node.id}`}
                          title={`Input: ${node.label}`}
                          aria-label={`Input: ${node.label}`}
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (connectionSource)
                              connect(connectionSource, node.id);
                            else {
                              setSelectedId(node.id);
                              setNotice(
                                "Choose an output first, then an input. The stage properties also provide a keyboard-accessible connection selector.",
                              );
                            }
                          }}
                        />
                      )}
                      <div className="flex items-center gap-2 px-3.5 pt-3 pb-2 text-xs text-muted-foreground">
                        <Icon aria-hidden="true" className="size-4 shrink-0" />
                        <span className="flex-1 capitalize">{node.type}</span>
                        <GripVertical aria-hidden="true" className="size-3.5" />
                      </div>
                      <div className="truncate px-3.5 font-semibold">
                        {node.label}
                      </div>
                      <div className="truncate px-3.5 pt-1 text-xs text-muted-foreground">
                        {isWorker(node.type)
                          ? `${node.config.count} ${node.config.employeeIds.length ? "selected" : "auto-assigned"}, ${node.config.model === "auto" ? "automatic model" : node.config.model}`
                          : node.type === "approval"
                            ? "Founder decision required"
                            : info.description}
                      </div>
                      {node.type !== "end" && (
                        <button
                          className={cn(
                            portClass,
                            "left-full after:bg-muted-foreground",
                            connectionSource === node.id && "after:bg-link",
                          )}
                          data-testid={`workflow-output-${node.id}`}
                          aria-label={`Output: ${node.label}`}
                          aria-pressed={connectionSource === node.id}
                          title={`Output: ${node.label}`}
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            setConnectionSource(
                              connectionSource === node.id ? null : node.id,
                            );
                            setError("");
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              {!draft.nodes.length && (
                <div className="absolute top-12 left-10 max-w-72">
                  <h3 className="font-medium">This workflow has no stages</h3>
                  <p className="text-muted-foreground">
                    Add a project brief first, then connect your team and
                    quality gates.
                  </p>
                </div>
              )}
            </div>
            {selectedEdge && (
              <div className="flex flex-wrap items-center gap-2 border-t bg-selected px-4 py-1.5">
                <span className="min-w-0 flex-1 wrap-anywhere">
                  From {nodeName(selectedEdge.source)} to{" "}
                  {nodeName(selectedEdge.target)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => removeEdge(selectedEdge.id)}
                >
                  <Trash2 /> Remove connection
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Deselect connection"
                  onClick={() => setSelectedEdgeId(null)}
                >
                  <X />
                </Button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t px-4 py-2">
              <div className="flex items-center">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Zoom out"
                  onClick={() => zoomAt(1 / 1.2)}
                >
                  <ZoomOut />
                </Button>
                <span className="min-w-11 text-center text-xs tabular-nums">
                  {Math.round(camera.zoom * 100)}%
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Zoom in"
                  onClick={() => zoomAt(1.2)}
                >
                  <ZoomIn />
                </Button>
              </div>
              <Button
                variant="outline"
                size="sm"
                title="Frame the graph at a readable zoom"
                onClick={() => fit()}
              >
                Fit
              </Button>
              <Button
                variant="outline"
                size="sm"
                title="See the entire graph; stage text may be small"
                onClick={() => fit(true)}
              >
                Overview
              </Button>
              <Button
                variant="outline"
                size="sm"
                title={
                  size.width < 650
                    ? "Arrange stages vertically"
                    : "Arrange stages horizontally"
                }
                onClick={arrange}
              >
                Arrange
              </Button>
              <Button variant="outline" size="sm" onClick={openProperties}>
                Edit stage
              </Button>
              <p
                id={`${markerId}-canvas-help`}
                className="text-xs text-muted-foreground"
              >
                {camera.zoom < FIT_MIN_ZOOM
                  ? "Overview scale. Focus a stage or use Fit to return to readable detail."
                  : clipped
                    ? "Drag to see the rest of the graph, or focus a stage above."
                    : "Drag the canvas to pan. Arrow keys move a focused stage."}
              </p>
            </div>
            {connections.some(
              (connection) => connection.geometry.obstructed,
            ) && (
              <p className="px-4 pb-3 text-destructive">
                Some stages overlap a connection. Move them apart or choose
                Arrange for clear routing.
              </p>
            )}
          </div>
          <aside
            ref={inspector}
            // Beside the canvas, long properties scroll instead of stretching the row.
            className="min-w-0 scroll-mt-20 border-t px-4 py-3 @min-[980px]/workflow:h-0 @min-[980px]/workflow:min-h-full @min-[980px]/workflow:overflow-y-auto @min-[980px]/workflow:border-t-0 @min-[980px]/workflow:border-l"
            aria-label="Stage properties"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Stage properties</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setInspectorOpen((value) => !value)}
                aria-expanded={inspectorOpen}
                aria-controls={`${markerId}-properties`}
              >
                {inspectorOpen ? "Collapse" : "Expand"}
              </Button>
            </div>
            {inspectorOpen && (
              <div id={`${markerId}-properties`}>
                {selected ? (
                  <div className="grid min-w-0 gap-4 @min-[600px]/workflow:max-[980px]:grid-cols-2 [&>*]:min-w-0">
                    <div className="col-span-full flex items-center justify-between gap-2">
                      <Badge variant="outline">
                        {kindInfo(selected.type).title}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Remove selected stage"
                        onClick={() => {
                          commit({
                            ...draft,
                            nodes: draft.nodes.filter(
                              (node) => node.id !== selected.id,
                            ),
                            edges: draft.edges.filter(
                              (edge) =>
                                edge.source !== selected.id &&
                                edge.target !== selected.id,
                            ),
                          });
                          setSelectedId(null);
                          setSelectedEdgeId(null);
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                    <FormField label="Stage name" className="col-span-full">
                      <Input
                        value={selected.label}
                        maxLength={100}
                        onChange={(event) =>
                          patchNode({ label: event.target.value })
                        }
                      />
                    </FormField>
                    {isWorker(selected.type) && (
                      <>
                        <FormField label="Employees required">
                          <Input
                            type="number"
                            min={1}
                            max={50}
                            value={selected.config.count}
                            onChange={(event) =>
                              patchConfig({
                                count: Math.max(
                                  1,
                                  Math.min(50, Number(event.target.value) || 1),
                                ),
                              })
                            }
                          />
                        </FormField>
                        <FormField label="Assignment">
                          <SelectField
                            value={
                              selected.config.employeeIds.length
                                ? "manual"
                                : "auto"
                            }
                            onChange={(event) => {
                              if (event.target.value === "auto")
                                patchConfig({ employeeIds: [] });
                              else if (employees[0])
                                patchConfig({
                                  employeeIds: [employees[0].id],
                                  count: 1,
                                });
                            }}
                            options={[
                              {
                                value: "auto",
                                label: "Automatic skill matching",
                              },
                              { value: "manual", label: "Choose employees" },
                            ]}
                          />
                        </FormField>
                        {!!selected.config.employeeIds.length && (
                          <fieldset className="col-span-full">
                            <legend className="mb-1.5 text-sm font-medium">
                              Selected employees
                            </legend>
                            <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-lg border p-3">
                              {employees.map((employee) => (
                                <CheckField
                                  key={employee.id}
                                  label={employee.name}
                                  help={employee.designation}
                                  checked={selected.config.employeeIds.includes(
                                    employee.id,
                                  )}
                                  onCheckedChange={(checked) => {
                                    const ids =
                                      checked === true
                                        ? [
                                            ...selected.config.employeeIds,
                                            employee.id,
                                          ]
                                        : selected.config.employeeIds.filter(
                                            (employeeId) =>
                                              employeeId !== employee.id,
                                          );
                                    patchConfig({
                                      employeeIds: ids,
                                      count: ids.length || 1,
                                    });
                                  }}
                                />
                              ))}
                            </div>
                            <p className="mt-1.5 text-xs text-muted-foreground">
                              Unselect everyone to use automatic assignment.
                            </p>
                          </fieldset>
                        )}
                        <FormField
                          label="Required skills"
                          help="Separate skills with commas. The server checks eligibility and capacity."
                          className="col-span-full"
                        >
                          <Input
                            key={`${selected.id}-${selected.config.requiredSkills.join("|")}`}
                            placeholder="e.g. evaluation, data quality"
                            defaultValue={selected.config.requiredSkills.join(
                              ", ",
                            )}
                            onBlur={(event) => {
                              const requiredSkills = lineList(
                                event.target.value,
                              );
                              if (
                                requiredSkills.join("|") !==
                                selected.config.requiredSkills.join("|")
                              )
                                patchConfig({ requiredSkills });
                            }}
                          />
                        </FormField>
                        <FormField
                          label="Instructions"
                          className="col-span-full"
                        >
                          <Textarea
                            rows={5}
                            value={selected.config.instructions}
                            onChange={(event) =>
                              patchConfig({ instructions: event.target.value })
                            }
                          />
                        </FormField>
                        <FormField
                          label="Acceptance criteria"
                          className="col-span-full"
                        >
                          <Textarea
                            rows={3}
                            value={selected.config.acceptanceCriteria}
                            onChange={(event) =>
                              patchConfig({
                                acceptanceCriteria: event.target.value,
                              })
                            }
                          />
                        </FormField>
                        <FormField label="Model policy">
                          <ModelSelect
                            value={selected.config.model}
                            onChange={(event) =>
                              patchConfig({
                                model: event.target.value as Model,
                              })
                            }
                          />
                        </FormField>
                        {(selected.type === "review" ||
                          selected.type === "audit") && (
                          <>
                            <FormField label="Verdict policy">
                              <SelectField
                                value={selected.config.approvalPolicy}
                                onChange={(event) =>
                                  patchConfig({
                                    approvalPolicy: event.target.value as
                                      "majority" | "unanimous",
                                  })
                                }
                                options={[
                                  { value: "unanimous", label: "Unanimous" },
                                  { value: "majority", label: "Majority" },
                                ]}
                              />
                            </FormField>
                            <FormField label="Maximum correction rounds">
                              <Input
                                type="number"
                                min={0}
                                max={5}
                                value={selected.config.maxCorrections}
                                onChange={(event) =>
                                  patchConfig({
                                    maxCorrections: Math.max(
                                      0,
                                      Math.min(
                                        5,
                                        Number(event.target.value) || 0,
                                      ),
                                    ),
                                  })
                                }
                              />
                            </FormField>
                          </>
                        )}
                      </>
                    )}
                    {!isWorker(selected.type) && (
                      <>
                        <FormField
                          label="Stage instructions"
                          className="col-span-full"
                        >
                          <Textarea
                            value={selected.config.instructions}
                            rows={4}
                            onChange={(event) =>
                              patchConfig({ instructions: event.target.value })
                            }
                          />
                        </FormField>
                        {selected.type === "validation" && (
                          <FormField
                            label="Validation criteria"
                            className="col-span-full"
                          >
                            <Textarea
                              rows={4}
                              value={selected.config.acceptanceCriteria}
                              onChange={(event) =>
                                patchConfig({
                                  acceptanceCriteria: event.target.value,
                                })
                              }
                            />
                          </FormField>
                        )}
                        <p className="col-span-full text-xs text-muted-foreground">
                          {selected.type === "approval"
                            ? "The workflow pauses until the founder approves or rejects the exact artifact versions."
                            : selected.type === "merge"
                              ? "All connected incoming branches must finish. This stage does not run an AI employee."
                              : selected.type === "validation"
                                ? "The backend evaluates supported checks. Natural-language criteria alone do not prove a successful test."
                                : kindInfo(selected.type).description}
                        </p>
                      </>
                    )}
                    <div className="col-span-full space-y-2 border-t pt-4">
                      <h4 className="text-sm font-semibold">Connections</h4>
                      <ul>
                        {draft.edges
                          .filter(
                            (edge) =>
                              edge.source === selected.id ||
                              edge.target === selected.id,
                          )
                          .map((edge) => (
                            <li
                              key={edge.id}
                              className="flex items-center gap-2"
                            >
                              <span className="min-w-0 flex-1 wrap-anywhere">
                                {edge.source === selected.id ? "To " : "From "}
                                {nodeName(
                                  edge.source === selected.id
                                    ? edge.target
                                    : edge.source,
                                )}
                              </span>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove connection from ${nodeName(edge.source)} to ${nodeName(edge.target)}`}
                                onClick={() => removeEdge(edge.id)}
                              >
                                <X />
                              </Button>
                            </li>
                          ))}
                      </ul>
                      {selected.type !== "end" && (
                        <>
                          <FormField label="Connect to next stage">
                            <SelectField
                              value={connectTarget}
                              onChange={(event) =>
                                setConnectTarget(event.target.value)
                              }
                            >
                              <option value="">Select a stage…</option>
                              {draft.nodes
                                .filter(
                                  (node) =>
                                    node.id !== selected.id &&
                                    node.type !== "start",
                                )
                                .map((node) => (
                                  <option key={node.id} value={node.id}>
                                    {node.label}
                                  </option>
                                ))}
                            </SelectField>
                          </FormField>
                          <Button
                            variant="outline"
                            disabled={!connectTarget}
                            onClick={() => connect(selected.id, connectTarget)}
                          >
                            <Link2 /> Connect stages
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="py-3 text-muted-foreground">
                    Select a stage on the canvas or use “Focus a stage” to
                    configure its team and instructions.
                  </p>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
      <footer className="space-y-3 border-t p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground">
            {[
              plural(countFor("assignment"), "creator"),
              plural(countFor("review"), "reviewer"),
              plural(countFor("audit"), "auditor"),
            ].join(", ")}
            {draft.nodes.some((node) => node.type === "approval")
              ? ", then your approval."
              : ". No founder approval step."}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowValidation((value) => !value)}
            aria-expanded={showValidation}
          >
            {validation.length
              ? `${validation.length} graph ${validation.length === 1 ? "check" : "checks"}`
              : "Graph checks passed"}
          </Button>
        </div>
        {showValidation && (
          <div
            className={cn(
              "rounded-lg bg-muted px-3 py-2.5 wrap-anywhere",
              validation.length && "bg-warning-muted text-warning",
            )}
          >
            {validation.length ? (
              <ul className="list-disc pl-4">
                {validation.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            ) : (
              <p>
                Local graph checks passed. The backend validates eligibility,
                independence and permissions again.
              </p>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t pt-4">
          <div className="min-w-0 flex-1 basis-72">
            <p className="font-medium">
              {simulation ? "Simulation mode" : "Genuine Claude execution"}
            </p>
            <p className="text-muted-foreground">
              {simulation
                ? "Explicitly simulated outputs. Does not consume your Claude subscription."
                : liveBlocker ||
                  "Uses the verified local Claude subscription worker. Included plan limits apply."}
            </p>
            <p className="text-xs text-muted-foreground">
              {dirty
                ? "Saves this draft before starting"
                : `Saved version ${draft.version}`}
              . {workflowExecutionSummary(draft.settings)}.
            </p>
          </div>
          <FormField
            label="Name this work (optional)"
            className="w-full @min-[600px]/workflow:w-56"
          >
            <Input
              value={runName}
              maxLength={120}
              disabled={busy}
              placeholder={draft.name}
              onChange={(event) => setRunName(event.target.value)}
            />
          </FormField>
          <FormField
            label="Project for this run"
            className="w-full @min-[600px]/workflow:w-56"
          >
            <SelectField
              value={projectId}
              disabled={busy}
              onChange={(event) => setProjectId(event.target.value)}
            >
              <option value="">Standalone run</option>
              {(data?.projects ?? []).map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </SelectField>
          </FormField>
          <CheckField
            label="Simulated execution"
            checked={simulation}
            onCheckedChange={(checked) => setSimulation(checked === true)}
          />
          <Button
            className="max-sm:w-full"
            disabled={busy || briefBlocked || (!simulation && !!liveBlocker)}
            onClick={run}
          >
            {busy ? <Spinner /> : <Play />}
            {busy
              ? "Working…"
              : simulation
                ? "Run simulation"
                : "Start Claude run"}
          </Button>
        </div>
        {briefed && data && (
          <AssignmentMap
            project={briefed}
            workflow={draft}
            employees={data.employees}
            blocker={briefWorkerBlocker(data.settings)}
          />
        )}
        {error && (
          <p role="alert" className="wrap-anywhere text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="wrap-anywhere text-muted-foreground">
            {notice}
          </p>
        )}
      </footer>
    </section>
  );
}
