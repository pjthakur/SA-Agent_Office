import {
  Check,
  CheckCheck,
  FileCheck2,
  GitBranch,
  LockKeyhole,
  Play,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { Workflow } from "@/lib/contracts";
import { plural } from "@/lib/format";

export const stageIcons = {
  start: Play,
  assignment: Users,
  review: ShieldCheck,
  audit: FileCheck2,
  validation: CheckCheck,
  approval: LockKeyhole,
  merge: GitBranch,
  end: Check,
};

function shortLabel(node: Workflow["nodes"][number]) {
  if (node.type === "assignment") return `${node.config.count} create`;
  if (node.type === "review") return `${node.config.count} review`;
  if (node.type === "audit") return `${node.config.count} audit`;
  return {
    start: "Brief",
    validation: "Validate",
    approval: "Approve",
    merge: "Merge",
    end: "Done",
  }[node.type];
}

function previewLayout(w: Workflow) {
  if (w.nodes.length > 10) return null;
  const ranks = new Map(w.nodes.map((node) => [node.id, 0]));
  const incoming = new Map(
    w.nodes.map((node) => [
      node.id,
      w.edges.filter((edge) => edge.target === node.id).length,
    ]),
  );
  const queue = w.nodes
    .filter((node) => incoming.get(node.id) === 0)
    .map((node) => node.id);
  let visited = 0;
  while (queue.length) {
    const current = queue.shift()!;
    visited++;
    for (const edge of w.edges.filter((edge) => edge.source === current)) {
      if (!ranks.has(edge.target)) continue;
      ranks.set(
        edge.target,
        Math.max(ranks.get(edge.target)!, ranks.get(current)! + 1),
      );
      const remaining = incoming.get(edge.target)! - 1;
      incoming.set(edge.target, remaining);
      if (remaining === 0) queue.push(edge.target);
    }
  }
  if (visited !== w.nodes.length) return null;
  const layers = new Map<number, string[]>();
  for (const node of w.nodes) {
    const rank = ranks.get(node.id)!;
    layers.set(rank, [...(layers.get(rank) || []), node.id]);
  }
  const rows = Math.max(
    1,
    ...[...layers.values()].map((layer) => layer.length),
  );
  const columns = Math.max(0, ...ranks.values()) + 1;
  const height = rows * 62 + 12;
  const positions = new Map(
    w.nodes.map((node) => {
      const layer = layers.get(ranks.get(node.id)!)!;
      return [
        node.id,
        {
          x: 28 + ranks.get(node.id)! * 66,
          y: 24 + layer.indexOf(node.id) * 62 + (rows - layer.length) * 31,
        },
      ];
    }),
  );
  return { positions, width: Math.max(120, (columns - 1) * 66 + 56), height };
}

/** The shape of a workflow at a glance. Large graphs fall back to a count. */
export function WorkflowPreview({ workflow }: { workflow: Workflow }) {
  const layout = previewLayout(workflow);
  if (!layout)
    return (
      <p className="text-sm text-muted-foreground">
        {plural(workflow.nodes.length, "stage")},{" "}
        {plural(workflow.edges.length, "connection")}. Open the studio to
        explore this graph.
      </p>
    );
  const markerId = `workflow-preview-${workflow.id}`;
  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      aria-hidden="true"
      focusable="false"
      className="max-h-36 w-full"
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 7 7"
          refX="6"
          refY="3.5"
          markerWidth="5"
          markerHeight="5"
          orient="auto"
        >
          <path
            d="M 1 1 L 6 3.5 L 1 6"
            className="fill-none stroke-muted-foreground"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
      </defs>
      {workflow.edges.map((edge) => {
        const source = layout.positions.get(edge.source);
        const target = layout.positions.get(edge.target);
        if (!source || !target) return null;
        const middle = (source.x + target.x) / 2;
        return (
          <path
            key={edge.id}
            className="fill-none stroke-muted-foreground"
            d={`M ${source.x + 14} ${source.y} C ${middle} ${source.y}, ${middle} ${target.y}, ${target.x - 17} ${target.y}`}
            markerEnd={`url(#${markerId})`}
          />
        );
      })}
      {workflow.nodes.map((node) => {
        const position = layout.positions.get(node.id)!;
        const Icon = stageIcons[node.type];
        return (
          <g key={node.id} className="text-foreground">
            <rect
              x={position.x - 13}
              y={position.y - 13}
              width="26"
              height="26"
              rx="6"
              className="fill-muted stroke-input"
            />
            <Icon
              x={position.x - 7}
              y={position.y - 7}
              width={14}
              height={14}
              strokeWidth={1.7}
            />
            <text
              x={position.x}
              y={position.y + 29}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {shortLabel(node)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
