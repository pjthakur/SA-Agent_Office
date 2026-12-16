import type { Graphics } from "pixi.js";
import type { OfficeFloorKind } from "./office-floors";
import {
  floor,
  line,
  polygon,
  project,
  slab,
  type Point,
} from "./office-geometry";
import type { OfficeRoom } from "./office-rooms";

// These are paint and lighting accents. Keep each floor's physical materials
// independent of the current interface palette so its identity stays familiar.
export const seaGlass = {
  lagoon: 0x2a9d8f,
  mist: 0x8bdfd2,
  sunlight: 0xe9c46a,
  clay: 0xf4a261,
  depth: 0x264653,
  coral: 0xe76f51,
};

export function readOfficePalette(
  style: Pick<CSSStyleDeclaration, "getPropertyValue">,
) {
  const palette = { ...seaGlass };
  for (const key of Object.keys(palette) as (keyof typeof palette)[]) {
    const token = style.getPropertyValue("--" + key).trim();
    if (/^#[0-9a-f]{6}$/i.test(token))
      palette[key] = Number.parseInt(token.slice(1), 16);
  }
  return palette;
}

export const floorMaterials = {
  studio: {
    deck: 0xe4c6a6,
    seam: 0xab8063,
    wool: 0x346763,
    trim: 0xf4c6a1,
    casework: 0x23494e,
    wall: 0xc7ab94,
    top: 0xf2d9b9,
    seat: 0xcd8056,
    screen: 0x2a9d8f,
  },
  engineering: {
    deck: 0xaec1c5,
    seam: 0x678184,
    wool: 0x3e6078,
    trim: 0x9ad6dd,
    casework: 0x182936,
    wall: 0x4b7581,
    top: 0xd4ded8,
    seat: 0x397c98,
    screen: 0x3185ad,
  },
  lab: {
    deck: 0xdee4cd,
    seam: 0x91a79c,
    wool: 0x7b9a7e,
    trim: 0xf6dc7e,
    casework: 0x255144,
    wall: 0x95bd97,
    top: 0xf4eed7,
    seat: 0x387854,
    screen: 0x2f8b6c,
  },
  executive: {
    deck: 0xc19473,
    seam: 0x785c4c,
    wool: 0x64584a,
    trim: 0xf3cb92,
    casework: 0x423529,
    wall: 0x8e5e43,
    top: 0xe7ae79,
    seat: 0x986a42,
    screen: 0xb86231,
  },
} as const;

// Use broad changes in material value first. The finer seams appear when the camera moves in.
export function floorFinish(
  g: Graphics,
  kind: OfficeFloorKind,
  height: number,
  night: boolean,
) {
  const mat = floorMaterials[kind];
  const timber = kind === "executive" || kind === "studio";
  // Saved layouts can reach 20,000 world units. Limit this decorative mesh independently of desk positions.
  const rowDepth = Math.max(timber ? 36 : 96, Math.ceil(height / 56));
  const colWidth = timber ? 172 : 96;
  for (let y = 0, row = 0; y < height; y += rowDepth, row++) {
    const depth = Math.min(rowDepth, height - y);
    for (
      let col = 0, offset = timber && row % 2 ? -colWidth / 2 : 0;
      offset < 1180;
      offset += colWidth, col++
    ) {
      const x = Math.max(0, offset);
      const width = Math.min(1180, offset + colWidth) - x;
      const light = (row * 3 + col * 5) % 7;
      floor(
        g,
        x,
        y,
        width,
        depth,
        light > 3 ? 0xfff8df : mat.seam,
        light > 3 ? 0.1 : 0.09,
      );
      line(g, project(x, y), project(x + width, y), mat.seam, 1, 0.42);
      if (x > 0)
        line(g, project(x, y), project(x, y + depth), mat.seam, 1, 0.36);
      if (kind === "lab" && depth > 20) {
        for (let i = 0; i < 4; i++) {
          const tx = x + ((light * 13 + i * 19) % width);
          const ty = y + ((col * 23 + i * 13) % (depth - 4));
          const p = project(tx, ty);
          polygon(
            g,
            [p, { x: p.x + 3, y: p.y - 1 }, { x: p.x + 1, y: p.y + 1 }],
            mat.seam,
            0.46,
          );
        }
      }
    }
  }
  if (night) floor(g, 0, 0, 1180, height, 0x081c26, 0.42);
}

export function rolledRunner(
  g: Graphics,
  room: OfficeRoom,
  kind: OfficeFloorKind,
  night: boolean,
) {
  const mat = floorMaterials[kind];
  const { x, y, width, depth } = room;
  floor(g, x + 3, y + 5, width, depth, 0x152929, 0.34);
  floor(g, x, y, width, depth, mat.wool);
  // Carpet tiles alternate the direction of the weave, as in commercial workspaces.
  const tileDepth = Math.max(92, Math.ceil(depth / 28));
  for (let row = 0; row * tileDepth < depth; row++) {
    for (let col = 0; col * 92 < width; col++) {
      floor(
        g,
        x + col * 92,
        y + row * tileDepth,
        Math.min(92, width - col * 92),
        Math.min(tileDepth, depth - row * tileDepth),
        (col + row) % 2 ? 0x1e2534 : 0xf5dfc4,
        0.033,
      );
    }
  }
  for (const inset of [5, 13]) {
    const corners = [
      project(x + inset, y + inset),
      project(x + width - inset, y + inset),
      project(x + width - inset, y + depth - inset),
      project(x + inset, y + depth - inset),
    ];
    g.poly(corners.flatMap((p) => [p.x, p.y])).stroke({
      color: mat.trim,
      width: inset === 5 ? 2 : 1,
      alpha: 0.62,
    });
  }
  // A woven compass rose on the executive runner echoes the coastal view.
  // Keep the inlay on the floor plane, behind furniture even after a desk move.
  if (kind === "executive") {
    const cx = x + width / 2,
      cy = y + depth / 2;
    const radial = (angle: number, radius: number) =>
      project(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    for (const radius of [107, 122]) {
      const ring = Array.from({ length: 48 }, (_, i) =>
        radial((i * Math.PI) / 24, radius),
      );
      g.poly(ring.flatMap(({ x, y }) => [x, y])).stroke({
        color: mat.trim,
        width: 2,
        alpha: 0.45,
      });
    }
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const tip = radial(angle, i % 2 ? 84 : 141);
      for (const side of [-1, 1])
        polygon(
          g,
          [project(cx, cy), radial(angle + (side * Math.PI) / 8, 37), tip],
          side < 0 ? mat.casework : mat.trim,
          0.48,
        );
    }
  }
  if (night) floor(g, x, y, width, depth, 0x081c26, 0.4);
}

export function windowLight(g: Graphics, height: number, night: boolean) {
  // The left glazing throws a rhythm of panes and mullion shadows across the desk floor.
  const spacing = Math.max(193, Math.ceil(height / 24));
  for (let y = 30; y + 191 <= height; y += spacing) {
    for (let i = 0; i < 3; i++) {
      const edge = y + i * 51;
      polygon(
        g,
        [
          project(2, edge),
          project(2, edge + 44),
          project(375, edge + 89),
          project(375, edge + 48),
        ],
        night ? 0x7fbdbf : 0xffe7cc,
        night ? 0.06 : 0.16,
      );
    }
  }
}

type WallPoint = (x: number, z: number) => Point;

// All artwork lies in the plane of the rear wall, including the circular forms.
function disc(
  g: Graphics,
  p: WallPoint,
  x: number,
  z: number,
  rx: number,
  rz: number,
  fill: number,
) {
  polygon(
    g,
    Array.from({ length: 40 }, (_, i) => {
      const a = (i * Math.PI) / 20;
      return p(x + rx * Math.cos(a), z + rz * Math.sin(a));
    }),
    fill,
  );
}

// One coastal skyline wraps around the corner. All coordinates are in the
// wall plane so a reflection stays on the glass as the user pans and zooms.
export function facadeWindow(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  alongY: boolean,
  night: boolean,
  sunFacing = false,
  palette = seaGlass,
) {
  const p: WallPoint = (u, z) =>
    alongY ? project(x, y + u, z) : project(x + u, y, z);
  const band = (bottom: number, top: number, fill: number) =>
    polygon(
      g,
      [p(0, bottom), p(width, bottom), p(width, top), p(0, top)],
      fill,
    );
  const sky = night
    ? [0x6b6971, 0x4a535e, 0x303e4f, 0x243140, 0x16202c, 0x11161c]
    : [0xffd3a6, 0xffdfb5, 0xffe7cc, 0xf7ebd6, 0xdce6db, 0xc1e3e3];
  sky.forEach((shade, i) => band(68 + i * 16, 84 + i * 16, shade));
  if (night) {
    for (let i = 0; i < 5; i++) {
      const star = p(
        width * (0.1 + 0.19 * i),
        126 + ((i * 17 + Math.floor(y)) % 32),
      );
      g.circle(star.x, star.y, 1.2).fill({ color: 0xd7ede4, alpha: 0.78 });
    }
  }
  const sunX = width * 0.29;
  if (sunFacing) disc(g, p, sunX, 127, 24, 24, night ? 0xfff6e8 : palette.clay);
  for (const far of [true, false]) {
    const ridge = Array.from({ length: 19 }, (_, i) => {
      const u = (width * i) / 18;
      const world = alongY ? y + u : -x - u;
      const z = far
        ? 97 + 12 * Math.sin(world / 74) + 6 * Math.cos(world / 31)
        : 83 + 10 * Math.sin(world / 52) + 4 * Math.cos(world / 24);
      return p(u, z);
    });
    polygon(
      g,
      [p(0, 68), ...ridge, p(width, 68)],
      far ? (night ? 0x212c37 : 0xa79376) : night ? 0x0d171f : palette.depth,
    );
  }
  band(34, 69, night ? 0x223442 : palette.lagoon);
  band(34, 52, night ? 0x142532 : palette.depth);
  line(g, p(0, 69), p(width, 69), night ? 0x6ab7b5 : 0xffefd5, 2, 0.7);
  if (sunFacing) {
    for (let i = 0; i < 6; i++) {
      const center = sunX + (i % 2 === 0 ? -4 : 4);
      const z = 65 - i * 5;
      line(
        g,
        p(center - 16 + i, z),
        p(center + 16 - i, z),
        night ? 0xc4e1da : palette.sunlight,
        2.6,
        0.9 - i * 0.1,
      );
    }
  }
  // Twin highlights cross each pane under the slim metal frame.
  for (const offset of [0, width / 2]) {
    const span = width / 2;
    polygon(
      g,
      [
        p(offset + span * 0.08, 34),
        p(offset + span * 0.26, 34),
        p(offset + span * 0.8, 164),
        p(offset + span * 0.62, 164),
      ],
      0xf8f6dd,
      night ? 0.045 : 0.13,
    );
    line(
      g,
      p(offset + span * 0.34, 34),
      p(offset + span * 0.88, 164),
      0xf9f8e9,
      2,
      night ? 0.08 : 0.29,
    );
  }
  for (const u of [0, width / 2, width])
    line(g, p(u, 32), p(u, 166), 0x142f37, 4);
  line(g, p(0, 34), p(width, 34), 0x264653, 5);
  line(g, p(0, 166), p(width, 166), 0x264653, 4);
}

export function facadeGallery(
  g: Graphics,
  kind: OfficeFloorKind,
  night: boolean,
  palette = seaGlass,
) {
  const mat = floorMaterials[kind];
  const start = 350,
    width = 790;
  const p: WallPoint = (x, z) => project(start + x, 8, z);
  const rect = (x: number, z: number, w: number, h: number, color: number) =>
    polygon(g, [p(x, z), p(x + w, z), p(x + w, z + h), p(x, z + h)], color);

  // Deep timber fins and a continuous sill frame the gallery at architectural scale.
  slab(
    g,
    start - 17,
    0,
    width + 39,
    10,
    23,
    144,
    mat.trim,
    mat.casework,
    mat.casework,
  );
  rect(
    0,
    32,
    width,
    126,
    kind === "engineering"
      ? 0x20394b
      : kind === "lab"
        ? 0x35685e
        : kind === "studio"
          ? 0xf5e6d8
          : 0xe2cda6,
  );
  if (kind === "studio") {
    // A cut-paper gallery in the coastal print palette.
    rect(0, 32, 149, 126, palette.lagoon);
    disc(g, p, 74, 95, 51, 51, 0xffe5d4);
    disc(g, p, 74, 95, 27, 27, 0x142f37);
    for (let i = 0; i < 4; i++) {
      const left = 160 + i * 52;
      polygon(
        g,
        [p(left, 32), p(left + 43, 32), p(left + 91, 158), p(left + 48, 158)],
        i % 2 ? palette.depth : palette.lagoon,
      );
    }
    rect(428, 32, 181, 126, 0x142f37);
    for (let i = 0; i < 3; i++) {
      const x = 457 + i * 57;
      const tone = i === 1 ? palette.clay : palette.sunlight;
      disc(g, p, x, 92, 24, 50, tone);
      rect(x - 24, 32, 48, 60, tone);
    }
    disc(g, p, 696, 95, 54, 54, palette.clay);
    polygon(g, [p(609, 32), p(723, 117), p(790, 80), p(790, 32)], 0x6c787a);
    polygon(g, [p(609, 32), p(667, 85), p(756, 32)], 0x142f37);
  } else if (kind === "lab") {
    // Botanical relief. Leaf pairs radiate from an arcing vein across the room.
    for (let i = 0; i < 3; i++) {
      const base = i * 251;
      const vein = Array.from({ length: 21 }, (_, j) =>
        p(base + 21 + j * 11, 52 + 62 * Math.sin((j * Math.PI) / 39)),
      );
      for (let j = 1; j < vein.length; j++)
        line(g, vein[j - 1], vein[j], 0xc8cf79, 3);
      for (let leaf = 0; leaf < 7; leaf++) {
        const u = base + 29 + leaf * 29;
        const v = 55 + 57 * Math.sin((leaf * Math.PI) / 13);
        const upper = leaf % 2 === 0;
        polygon(
          g,
          [
            p(u, v),
            p(u + 12, v + (upper ? 35 : -29)),
            p(u + 47, v + (upper ? 40 : -35)),
            p(u + 38, v + (upper ? 13 : -9)),
          ],
          upper ? 0xa8c99a : palette.mist,
        );
      }
    }
  } else if (kind === "engineering") {
    // Wide parallel traces and junctions in the engineering floor's blue enamel.
    for (let grid = 20; grid < width; grid += 40)
      line(g, p(grid, 32), p(grid, 158), 0x7395a3, 1, 0.22);
    for (let i = 0; i < 5; i++) {
      const z = 46 + i * 18;
      const route = [
        p(0, z),
        p(121 + i * 15, z),
        p(163 + i * 15, z + 19),
        p(332 + i * 13, z + 19),
        p(390 + i * 13, z - 9),
        p(555 + i * 13, z - 9),
        p(597 + i * 13, z + 12),
        p(755 - i * 5, z + 12),
      ];
      for (let j = 1; j < route.length; j++)
        line(
          g,
          route[j - 1],
          route[j],
          i === 2 ? palette.sunlight : palette.mist,
          i === 2 ? 5 : 3,
        );
      disc(
        g,
        p,
        755 - i * 5,
        z + 12,
        5,
        5,
        i === 2 ? palette.sunlight : palette.mist,
      );
    }
  } else {
    // A continuous alpine panorama in brass, stone and walnut marquetry.
    disc(g, p, 544, 119, 27, 27, palette.clay);
    polygon(
      g,
      [
        p(0, 32),
        p(0, 68),
        p(95, 114),
        p(159, 82),
        p(258, 142),
        p(328, 95),
        p(425, 128),
        p(507, 91),
        p(602, 120),
        p(683, 80),
        p(733, 112),
        p(790, 92),
        p(790, 32),
      ],
      0xb29672,
    );
    polygon(
      g,
      [
        p(0, 32),
        p(0, 80),
        p(76, 61),
        p(182, 110),
        p(264, 78),
        p(369, 121),
        p(468, 70),
        p(551, 101),
        p(657, 65),
        p(734, 89),
        p(790, 74),
        p(790, 32),
      ],
      0x716d52,
    );
    polygon(
      g,
      [
        p(0, 32),
        p(0, 52),
        p(118, 84),
        p(206, 50),
        p(328, 89),
        p(425, 59),
        p(500, 78),
        p(613, 53),
        p(718, 70),
        p(790, 45),
        p(790, 32),
      ],
      0x284c45,
    );
  }
  if (night)
    polygon(
      g,
      [p(0, 32), p(width, 32), p(width, 158), p(0, 158)],
      0x081c26,
      0.25,
    );
  for (const offset of [-14, -5, width + 5, width + 14])
    slab(g, start + offset, 8, 4, 6, 18, 153, mat.trim, mat.casework, mat.wall);
  line(
    g,
    p(0, 159),
    p(width, 159),
    night ? 0xffcd84 : 0xf2dbbd,
    night ? 4 : 2.5,
  );
  slab(
    g,
    start - 17,
    6,
    width + 40,
    13,
    20,
    6,
    mat.trim,
    mat.casework,
    mat.casework,
  );
}
