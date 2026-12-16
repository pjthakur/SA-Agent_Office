import type { Graphics } from "pixi.js";
import {
  floor,
  line,
  polygon,
  project,
  slab,
  worldOval,
} from "./office-geometry";

// Open bases allow the daylight and the room's flooring to remain visible below the worktop.
export function trestle(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  top: number,
  trim: number,
) {
  floor(g, x + 9, y + 8, w, d, 0x10292a, 0.18);
  for (const leg of [x + 15, x + w - 20]) {
    slab(g, leg, y + 12, 7, d - 24, 2, 5, trim, 0x3e444b, 0x50555b);
    slab(g, leg, y + d / 2 - 5, 7, 10, 6, h - 11, trim, 0x3e444b, 0x50555b);
  }
  slab(g, x, y, w, d, h - 5, 5, top, trim, trim);
}

export function reviewEasel(g: Graphics, x: number, y: number) {
  const p = (u: number, z: number) => project(x + u, y + (110 - z) * 0.18, z);
  line(g, project(x - 28, y + 24), p(0, 112), 0x815b47, 6);
  line(g, project(x + 32, y + 24), p(0, 112), 0xae7e58, 6);
  line(g, project(x + 5, y - 20), p(0, 96), 0x75544a, 5);
  polygon(g, [p(-35, 42), p(35, 42), p(35, 105), p(-35, 105)], 0x745047);
  polygon(g, [p(-32, 45), p(32, 45), p(32, 102), p(-32, 102)], 0xf2ddb6);
  polygon(
    g,
    [p(-30, 46), p(-30, 64), p(-3, 91), p(29, 68), p(29, 46)],
    0xf78a42,
  );
  polygon(g, [p(-30, 46), p(0, 66), p(29, 57), p(29, 46)], 0x216862);
  line(g, p(-38, 41), p(38, 41), 0xa87553, 5);
}

export function modelArm(g: Graphics, x: number, y: number, z: number) {
  const base = project(x, y, z + 8),
    shoulder = project(x, y, z + 41),
    elbow = project(x - 39, y - 4, z + 79),
    wrist = project(x - 78, y + 2, z + 61);
  worldOval(g, x, y, 28, 24, z + 1, 0x354b5a);
  worldOval(g, x, y, 24, 20, z + 7, 0x6d8690);
  line(g, base, shoulder, 0x425763, 17);
  for (const [a, b] of [
    [shoulder, elbow],
    [elbow, wrist],
  ]) {
    line(g, a, b, 0x514b4a, 16);
    line(g, a, b, 0xd4a654, 11);
    line(
      g,
      { x: a.x - 1, y: a.y - 3 },
      { x: b.x - 1, y: b.y - 3 },
      0xf1cd7d,
      2,
    );
  }
  for (const [p, r] of [
    [shoulder, 9],
    [elbow, 9],
    [wrist, 6],
  ] as const) {
    g.circle(p.x, p.y, r).fill(0x314958);
    g.circle(p.x, p.y, r * 0.45).fill(0x92bcc0);
  }
  line(g, wrist, { x: wrist.x - 2, y: wrist.y + 15 }, 0x344b5a, 5);
  for (const side of [-1, 1])
    line(
      g,
      { x: wrist.x - 2, y: wrist.y + 13 },
      { x: wrist.x - 2 + side * 5, y: wrist.y + 20 },
      0x344b5a,
      3,
    );
}

// Display case with a freestanding geometric specimen, lit from its plinth.
export function specimenCase(
  g: Graphics,
  x: number,
  y: number,
  night: boolean,
) {
  const z = 32,
    h = 93,
    w = 76,
    d = 48;
  slab(g, x - 3, y - 3, w + 6, d + 6, 0, z, 0xc9cbad, 0x436861, 0x608179);
  const front = y + d,
    right = x + w;
  const frame = night ? 0xc3d9bf : 0x96b7aa;
  for (const dx of [0, w])
    line(g, project(x + dx, y, z), project(x + dx, y, z + h), frame, 2);
  const cx = x + w / 2,
    cy = y + d / 2;
  const facets = [
    project(cx - 21, cy, z + 18),
    project(cx - 12, cy - 5, z + 45),
    project(cx - 1, cy, z + 78),
    project(cx + 18, cy + 2, z + 56),
    project(cx + 22, cy + 4, z + 26),
    project(cx + 6, cy + 4, z + 13),
  ];
  polygon(g, facets, 0x7c9f86);
  polygon(g, [facets[0], facets[2], facets[5]], 0xb1c89a);
  polygon(g, [facets[2], facets[3], facets[5]], 0xe1d89c);
  polygon(
    g,
    [
      project(x, front, z),
      project(right, front, z),
      project(right, front, z + h),
      project(x, front, z + h),
    ],
    0xc5e6d9,
    0.17,
  );
  polygon(
    g,
    [
      project(right, y, z),
      project(right, front, z),
      project(right, front, z + h),
      project(right, y, z + h),
    ],
    0xb6d1c9,
    0.13,
  );
  for (const dx of [0, w])
    line(g, project(x + dx, front, z), project(x + dx, front, z + h), frame, 2);
  for (const yy of [y, front])
    line(g, project(x, yy, z + h), project(right, yy, z + h), frame, 2.5);
  for (const xx of [x, right])
    line(g, project(xx, y, z + h), project(xx, front, z + h), frame, 2.5);
  line(
    g,
    project(x + 8, front, z + 8),
    project(right - 8, front, z + 8),
    0xf4e4a9,
    2,
  );
}
