import type { Graphics } from "pixi.js";

export type Point = { x: number; y: number };

export const ISO = 0.8660254;
export const project = (x: number, y: number, z = 0): Point => ({
  x: (x - y) * ISO,
  y: (x + y) * 0.5 - z,
});
export const unproject = (x: number, y: number): Point => ({
  x: (x / ISO + y * 2) / 2,
  y: (y * 2 - x / ISO) / 2,
});

export function polygon(
  g: Graphics,
  coordinates: Point[],
  fill: number,
  alpha = 1,
  stroke?: number,
) {
  g.poly(coordinates.flatMap((p) => [p.x, p.y])).fill({ color: fill, alpha });
  if (stroke !== undefined) g.stroke({ color: stroke, width: 1 });
}

export function slab(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  d: number,
  z: number,
  h: number,
  top: number,
  side = 0x958c78,
  front = 0xaaa08a,
) {
  polygon(
    g,
    [
      project(x, y + d, z),
      project(x + w, y + d, z),
      project(x + w, y + d, z + h),
      project(x, y + d, z + h),
    ],
    front,
  );
  polygon(
    g,
    [
      project(x + w, y, z),
      project(x + w, y + d, z),
      project(x + w, y + d, z + h),
      project(x + w, y, z + h),
    ],
    side,
  );
  polygon(
    g,
    [
      project(x, y, z + h),
      project(x + w, y, z + h),
      project(x + w, y + d, z + h),
      project(x, y + d, z + h),
    ],
    top,
  );
}

export function floor(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  d: number,
  fill: number,
  alpha = 1,
  z = 0,
) {
  polygon(
    g,
    [
      project(x, y, z),
      project(x + w, y, z),
      project(x + w, y + d, z),
      project(x, y + d, z),
    ],
    fill,
    alpha,
  );
}

export function line(
  g: Graphics,
  a: Point,
  b: Point,
  fill: number,
  width = 1,
  alpha = 1,
) {
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: fill, width, alpha });
}

export function worldOval(
  g: Graphics,
  x: number,
  y: number,
  rx: number,
  ry: number,
  z: number,
  fill: number,
  alpha = 1,
) {
  polygon(
    g,
    Array.from({ length: 28 }, (_, index) => {
      const angle = (index / 28) * Math.PI * 2;
      return project(x + Math.cos(angle) * rx, y + Math.sin(angle) * ry, z);
    }),
    fill,
    alpha,
  );
}
