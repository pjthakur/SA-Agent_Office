import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Workflow, WorkflowNode } from "../src/lib/contracts";
import WorkflowStudio, {
  fitGraphCamera,
  getConnectionGeometry,
  getGraphBounds,
  GRAPH_NODE_HEIGHT,
  GRAPH_NODE_WIDTH,
  PORT_CLEARANCE,
  type GraphPoint,
} from "../src/components/workflow-studio";

// Geometry fixtures represent simulated layouts, not executed employee work.
function stage(id: string, x: number, y: number): WorkflowNode {
  return {
    id,
    type: "assignment",
    label: `Simulated ${id}`,
    position: { x, y },
    config: {
      count: 1,
      employeeIds: [],
      requiredSkills: [],
      instructions: "Simulated fixture instructions.",
      acceptanceCriteria: "Simulated fixture criteria.",
      model: "auto",
      approvalPolicy: "unanimous",
      maxCorrections: 1,
    },
  };
}

/** Sample the actual SVG line/quadratic path, including rounded corners. */
function samplePath(path: string): GraphPoint[] {
  const tokens = path.match(/[MLQ]|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi) || [];
  const points: GraphPoint[] = [];
  let index = 0,
    current = { x: 0, y: 0 };
  const point = () => ({
    x: Number(tokens[index++]),
    y: Number(tokens[index++]),
  });
  while (index < tokens.length) {
    const command = tokens[index++];
    if (command === "M") {
      current = point();
      points.push(current);
      continue;
    }
    const origin = current;
    if (command === "L") {
      const end = point(),
        steps = Math.max(
          1,
          Math.ceil(Math.hypot(end.x - origin.x, end.y - origin.y) / 3),
        );
      for (let step = 1; step <= steps; step++)
        points.push({
          x: origin.x + ((end.x - origin.x) * step) / steps,
          y: origin.y + ((end.y - origin.y) * step) / steps,
        });
      current = end;
    } else if (command === "Q") {
      const control = point(),
        end = point();
      for (let step = 1; step <= 20; step++) {
        const t = step / 20;
        points.push({
          x:
            (1 - t) ** 2 * origin.x +
            2 * (1 - t) * t * control.x +
            t ** 2 * end.x,
          y:
            (1 - t) ** 2 * origin.y +
            2 * (1 - t) * t * control.y +
            t ** 2 * end.y,
        });
      }
      current = end;
    } else throw new Error(`Unexpected SVG command ${command}`);
  }
  return points;
}

function expectOutsideStages(points: GraphPoint[], nodes: WorkflowNode[]) {
  for (const node of nodes) {
    const crossing = points.some(
      (point) =>
        point.x > node.position.x + 0.01 &&
        point.x < node.position.x + GRAPH_NODE_WIDTH - 0.01 &&
        point.y > node.position.y + 0.01 &&
        point.y < node.position.y + GRAPH_NODE_HEIGHT - 0.01,
    );
    expect(crossing, `Connection crosses the interior of ${node.id}`).toBe(
      false,
    );
  }
}

describe("Workflow graph connector geometry", () => {
  const layouts: [string, WorkflowNode, WorkflowNode, WorkflowNode[]][] = [
    [
      "short forward gap",
      stage("source", 0, 200),
      stage("target", 260, 200),
      [],
    ],
    [
      "minimum forward gap",
      stage("source", 100, 100),
      stage("target", 344, 100),
      [],
    ],
    [
      "diagonal forward gap",
      stage("source", 100, 100),
      stage("target", 360, 380),
      [],
    ],
    [
      "same-row backward link",
      stage("source", 700, 200),
      stage("target", 100, 200),
      [],
    ],
    [
      "diagonal backward link",
      stage("source", 700, 400),
      stage("target", 100, 100),
      [],
    ],
    [
      "vertically aligned stages",
      stage("source", 150, 80),
      stage("target", 150, 380),
      [],
    ],
    [
      "intervening stage",
      stage("source", 100, 200),
      stage("target", 900, 200),
      [stage("obstacle", 450, 200)],
    ],
    [
      "blocked outer lanes",
      stage("source", 100, 300),
      stage("target", 900, 300),
      [
        stage("obstacle", 470, 260),
        stage("upper-blocker", 250, 40),
        stage("lower-blocker", 250, 580),
      ],
    ],
  ];
  it.each(layouts)(
    "routes %s without crossing a stage",
    (_, source, target, obstacles) => {
      const nodes = [source, target, ...obstacles];
      const connection = getConnectionGeometry(source, target, nodes);
      expect(connection.obstructed).toBe(false);
      expect(connection.start).toEqual({
        x: source.position.x + GRAPH_NODE_WIDTH + PORT_CLEARANCE,
        y: source.position.y + GRAPH_NODE_HEIGHT / 2,
      });
      expect(connection.end).toEqual({
        x: target.position.x - PORT_CLEARANCE,
        y: target.position.y + GRAPH_NODE_HEIGHT / 2,
      });
      expectOutsideStages(samplePath(connection.path), nodes);
      expect(samplePath(connection.path).at(-1)).toEqual(connection.end);
    },
  );

  it("keeps a short straight connection inside its available gap", () => {
    const source = stage("source", 0, 200),
      target = stage("target", 260, 200);
    const connection = getConnectionGeometry(source, target);
    expect(connection.points).toEqual([connection.start, connection.end]);
    expect(connection.path).not.toContain("Q");
  });

  it("includes negative routing lanes when fitting backward links", () => {
    const source = stage("source", 700, 0),
      target = stage("target", 0, 0);
    const connection = getConnectionGeometry(source, target);
    const bounds = getGraphBounds([source, target], [connection]);
    expect(bounds.minY).toBeLessThan(0);
    expect(bounds.minX).toBeLessThan(0);
    for (const point of samplePath(connection.path)) {
      expect(point.x).toBeGreaterThanOrEqual(bounds.minX);
      expect(point.x).toBeLessThanOrEqual(bounds.maxX);
      expect(point.y).toBeGreaterThanOrEqual(bounds.minY);
      expect(point.y).toBeLessThanOrEqual(bounds.maxY);
    }
  });

  it.each([320, 390, 768, 1440, 3440])(
    "preserves readable detail at a %ipx fit",
    (width) => {
      const nodes = Array.from({ length: 6 }, (_, index) =>
        stage(`node-${index}`, index * 300, 150),
      );
      const camera = fitGraphCamera(getGraphBounds(nodes), {
        width,
        height: 430,
      });
      expect(camera.zoom).toBeGreaterThanOrEqual(0.8);
      expect(camera.zoom).toBeLessThanOrEqual(1);
      expect(Number.isFinite(camera.x) && Number.isFinite(camera.y)).toBe(true);
    },
  );

  it("explicit overview frames even a long graph, rather than claiming tiny text is readable", () => {
    const nodes = Array.from({ length: 100 }, (_, index) =>
      stage(`node-${index}`, index * 300, 150),
    );
    const bounds = getGraphBounds(nodes),
      viewport = { width: 320, height: 380 };
    const camera = fitGraphCamera(bounds, viewport, true);
    expect(camera.zoom).toBeLessThan(0.1);
    expect(bounds.minX * camera.zoom + camera.x).toBeGreaterThanOrEqual(0);
    expect(bounds.maxX * camera.zoom + camera.x).toBeLessThanOrEqual(
      viewport.width,
    );
    expect(bounds.minY * camera.zoom + camera.y).toBeGreaterThanOrEqual(0);
    expect(bounds.maxY * camera.zoom + camera.y).toBeLessThanOrEqual(
      viewport.height,
    );
  });

  it("keeps seven-world-pixel port clearance through zoom and pan transforms", () => {
    const source = stage("source", 60, 150),
      target = stage("target", 360, 150);
    const connection = getConnectionGeometry(source, target);
    for (const zoom of [0.1, 0.35, 0.8, 1, 2]) {
      const transform = (x: number) => x * zoom - 213;
      expect(
        transform(connection.start.x) -
          transform(source.position.x + GRAPH_NODE_WIDTH),
      ).toBeCloseTo(PORT_CLEARANCE * zoom);
      expect(
        transform(target.position.x) - transform(connection.end.x),
      ).toBeCloseTo(PORT_CLEARANCE * zoom);
    }
  });

  it("gives duplicate workflow instances unique, correctly anchored marker references", () => {
    const source = stage("source", 40, 150),
      target = stage("target", 340, 150);
    const workflow: Workflow = {
      id: "simulated-shared-id",
      name: "Simulated graph fixture",
      description: "",
      version: 1,
      nodes: [source, target],
      edges: [{ id: "edge", source: source.id, target: target.id }],
      createdAt: "2026-12-09T00:00:00.000Z",
    };
    const html = renderToStaticMarkup(
      <>
        <WorkflowStudio workflow={workflow} />
        <WorkflowStudio workflow={workflow} />
      </>,
    );
    const markers = [...html.matchAll(/<marker id="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(markers).toHaveLength(2);
    expect(new Set(markers).size).toBe(2);
    for (const marker of markers)
      expect(html).toContain(`marker-end="url(#${marker})"`);
    expect(html.match(/markerUnits="userSpaceOnUse"/g)).toHaveLength(2);
    expect(html.match(/refX="10" refY="0"/g)).toHaveLength(2);
    expect(html).toContain("Overview");
    expect(html).toContain('data-testid="workflow-viewport"');
  });
});
