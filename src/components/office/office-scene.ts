import { Container, Graphics, Polygon, Text } from "pixi.js";
import { officeRooms } from "./office-rooms";
import type { Employee } from "@/lib/contracts";
import {
  officeMotion,
  officeMotionPhase,
  type OfficeActivity,
} from "./office-activity";
import {
  modelArm,
  reviewEasel,
  specimenCase,
  trestle,
} from "./office-furnishings";
import type { OfficeFloorKind } from "./office-floors";
import {
  floor,
  line,
  polygon,
  project,
  slab,
  worldOval,
} from "./office-geometry";
import {
  facadeGallery,
  facadeWindow,
  floorFinish,
  floorMaterials,
  rolledRunner,
  seaGlass,
  windowLight,
} from "./office-materials";

export { ISO, project, unproject } from "./office-geometry";

export type OfficeSceneFloor = {
  id: string;
  name: string;
  number: number;
  kind: OfficeFloorKind;
};
type AnimatedActor = {
  body: Graphics;
  badge: Graphics;
  leftArm: Container;
  rightArm: Container;
  document: Graphics;
  phase: number;
  activity?: OfficeActivity;
};
type DeskActivityCue = {
  container: Container;
  screen: Graphics;
  cursor: Graphics;
  activity: OfficeActivity;
  phase: number;
};

const color = (s: string, fallback: number) =>
  /^#[0-9a-f]{6}$/i.test(s) ? Number.parseInt(s.slice(1), 16) : fallback;

function label(
  parent: Container,
  content: string,
  x: number,
  y: number,
  options: {
    size?: number;
    fill?: number;
    weight?: "400" | "500" | "600" | "700";
    rotation?: number;
    alpha?: number;
  } = {},
) {
  const t = new Text({
    text: content,
    style: {
      fontFamily: "Arial, sans-serif",
      fontSize: options.size ?? 14,
      fill: options.fill ?? 0x566556,
      fontWeight: options.weight ?? "500",
      letterSpacing: 1.4,
    },
  });
  t.anchor.set(0.5);
  t.position.set(x, y);
  t.rotation = options.rotation ?? 0;
  t.alpha = options.alpha ?? 1;
  parent.addChild(t);
  return t;
}

function plant(parent: Container, x: number, y: number, large = false, z = 0) {
  const p = project(x, y, z),
    scale = large ? 1.2 : 0.78;
  const g = new Graphics();
  g.ellipse(p.x + 4, p.y + 6, 22 * scale, 10 * scale).fill({
    color: 0x09283a,
    alpha: 0.14,
  });
  g.moveTo(p.x - 13 * scale, p.y - 14 * scale)
    .lineTo(p.x + 13 * scale, p.y - 14 * scale)
    .lineTo(p.x + 9 * scale, p.y + 7 * scale)
    .lineTo(p.x - 9 * scale, p.y + 7 * scale)
    .closePath()
    .fill(0xad735a);
  g.ellipse(p.x, p.y - 14 * scale, 13 * scale, 5 * scale).fill(0xd6a383);
  g.ellipse(p.x, p.y - 14 * scale, 10 * scale, 3 * scale).fill(0x3c4036);
  for (let index = 0; index < 9; index++) {
    const angle = index * 2.4,
      dx = Math.cos(angle) * (14 + (index % 3) * 4) * scale;
    const dy = -(31 + (index % 4) * 9) * scale;
    const tip = { x: p.x + dx, y: p.y + dy };
    line(g, { x: p.x, y: p.y - 13 * scale }, tip, 0x376e5f, 1.8 * scale);
    g.moveTo(p.x + dx * 0.35, p.y - 20 * scale)
      .quadraticCurveTo(
        tip.x - 12 * scale,
        tip.y + 4 * scale,
        tip.x,
        tip.y - 9 * scale,
      )
      .quadraticCurveTo(
        tip.x + 12 * scale,
        tip.y + 5 * scale,
        p.x + dx * 0.35,
        p.y - 20 * scale,
      )
      .fill([0x2d7569, 0x4c9c86, 0x79b39a][index % 3]);
    line(
      g,
      { x: p.x + dx * 0.35, y: p.y - 20 * scale },
      { x: tip.x, y: tip.y - 7 * scale },
      0xa3c5a5,
      0.7,
      0.5,
    );
  }
  parent.addChild(g);
}

function arcLamp(parent: Container, x: number, y: number, night: boolean) {
  const g = new Graphics();
  const foot = project(x, y),
    crown = project(x, y, 121);
  const shade = project(x + 56, y - 7, 117);
  const light = project(x + 56, y - 7);
  if (night) {
    for (let ring = 5; ring > 0; ring--)
      g.ellipse(light.x, light.y, 24 + ring * 13, 12 + ring * 6).fill({
        color: 0xffd491,
        alpha: 0.065,
      });
  }
  worldOval(g, x, y, 13, 13, 0, 0x463f40);
  worldOval(g, x, y, 12, 12, 3, 0xbe976d);
  g.moveTo(foot.x, foot.y - 3)
    .lineTo(crown.x, crown.y)
    .bezierCurveTo(
      crown.x,
      crown.y - 35,
      shade.x,
      shade.y - 36,
      shade.x,
      shade.y,
    )
    .stroke({ color: 0x614d41, width: 4 });
  g.moveTo(foot.x - 1, foot.y - 3)
    .lineTo(crown.x - 1, crown.y)
    .bezierCurveTo(
      crown.x - 1,
      crown.y - 35,
      shade.x - 1,
      shade.y - 36,
      shade.x - 1,
      shade.y,
    )
    .stroke({ color: 0xd5ae75, width: 1.5 });
  g.moveTo(shade.x - 17, shade.y + 9)
    .quadraticCurveTo(shade.x - 14, shade.y - 9, shade.x, shade.y - 9)
    .quadraticCurveTo(shade.x + 14, shade.y - 9, shade.x + 17, shade.y + 9)
    .closePath()
    .fill(0xae7951);
  g.ellipse(shade.x, shade.y + 9, 17, 4).fill(night ? 0xffdfab : 0xeed9ad);
  parent.addChild(g);
}

function partition(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  d: number,
  height = 104,
) {
  const a = project(x, y),
    b = project(x + w, y + d),
    c = project(x + w, y + d, height),
    e = project(x, y, height);
  polygon(g, [a, b, c, e], 0x72c7c3, 0.18);
  line(g, a, b, 0x244c5b, 5);
  line(g, e, c, 0x3b6870, 2.5);
  const length = Math.max(w, d),
    panes = Math.max(1, Math.round(length / 85));
  for (let index = 0; index <= panes; index++) {
    const fraction = index / panes;
    line(
      g,
      project(x + w * fraction, y + d * fraction),
      project(x + w * fraction, y + d * fraction, height),
      0x63938f,
      2,
    );
  }
  line(
    g,
    project(x, y, height * 0.55),
    project(x + w, y + d, height * 0.55),
    0xe2f4ec,
    1,
    0.45,
  );
  line(
    g,
    project(x + w * 0.12, y + d * 0.12, height * 0.85),
    project(x + w * 0.3, y + d * 0.3, height * 0.65),
    0xe3f8f2,
    3,
    0.3,
  );
}

function bookcase(parent: Container, x: number, y: number) {
  const g = new Graphics();
  slab(g, x, y, 104, 27, 0, 94, 0x2f5261, 0x133448, 0x244657);
  for (let shelf = 0; shelf < 3; shelf++) {
    for (let book = 0; book < 9; book++) {
      const shade = [0xcbad83, 0x6b9b98, 0xb87661, 0xe9e1ca, 0x819baa][
        book % 5
      ];
      slab(
        g,
        x + 7 + book * 9,
        y + 28,
        6,
        2,
        9 + shelf * 27,
        15 + (book % 3) * 4,
        shade,
        shade,
        shade,
      );
    }
    line(
      g,
      project(x, y + 29, 5 + shelf * 27),
      project(x + 104, y + 29, 5 + shelf * 27),
      0xc6a886,
      2.5,
    );
  }
  parent.addChild(g);
}

function chair(g: Graphics, x: number, y: number, fill = 0x426c7a) {
  const p = project(x, y);
  g.ellipse(p.x + 3, p.y + 7, 20, 8).fill({ color: 0x062239, alpha: 0.17 });
  for (const delta of [-1, 1]) {
    line(g, project(x, y, 12), project(x + delta * 15, y + 9, 1), 0x4a626a, 2);
    line(g, project(x, y, 12), project(x + delta * 12, y - 11, 1), 0x4a626a, 2);
  }
  slab(g, x - 15, y - 12, 30, 27, 15, 7, fill, 0x183d50, 0x2e5362);
  slab(g, x - 15, y + 10, 30, 5, 18, 34, fill, 0x23485a, fill);
  line(
    g,
    project(x - 14, y + 13, 47),
    project(x + 14, y + 13, 47),
    0xb2cbc4,
    1,
    0.24,
  );
}

// The furnishings are cached as a single texture. Pick the actual desk surface
// independently so the monitor and tabletop still open the colleague's record.
export function deskHitArea(x: number, y: number, executive: boolean) {
  const halfWidth = executive ? 80 : 71;
  const halfDepth = executive ? 39.5 : 36;
  return new Polygon(
    [
      project(x - halfWidth, y - halfDepth, 48),
      project(x - 40, y - 17, 99),
      project(x + 20, y - 17, 99),
      project(x + halfWidth, y - halfDepth, 46),
      project(x + halfWidth, y - halfDepth, 12),
      project(x + halfWidth, y + halfDepth, 12),
      project(x - halfWidth, y + halfDepth, 12),
      project(x - halfWidth, y + halfDepth, 46),
    ].flatMap((point) => [point.x, point.y]),
  );
}

export function desk(
  parent: Container,
  x: number,
  y: number,
  executive = false,
  kind: OfficeFloorKind = "executive",
  night = false,
) {
  const mat = floorMaterials[kind];
  const g = new Graphics();
  const width = executive ? 160 : 142,
    depth = executive ? 79 : 72;
  floor(
    g,
    x - width / 2 + 10,
    y - depth / 2 + 12,
    width + 8,
    depth + 12,
    0x031d2e,
    0.16,
  );
  for (const dx of [-width / 2 + 9, width / 2 - 14])
    slab(
      g,
      x + dx,
      y - depth / 2 + 9,
      6,
      depth - 18,
      0,
      40,
      0x325563,
      0x173547,
      0x254758,
    );
  // A pedestal and recessed pulls give the desk a silhouette even at overview scale.
  slab(
    g,
    x + width / 2 - 39,
    y - depth / 2 + 8,
    33,
    depth - 20,
    4,
    35,
    mat.top,
    mat.casework,
    mat.casework,
  );
  for (const z of [15, 27])
    line(
      g,
      project(x + width / 2 - 31, y + depth / 2 - 12, z),
      project(x + width / 2 - 15, y + depth / 2 - 12, z),
      mat.trim,
      1.7,
    );
  slab(
    g,
    x - width / 2,
    y - depth / 2,
    width,
    depth,
    40,
    6,
    mat.top,
    0xa78059,
    0xc09b70,
  );
  for (let grain = 0; grain < 4; grain++)
    line(
      g,
      project(x - width / 2 + 8, y - depth / 2 + 13 + grain * 13, 46),
      project(x + width / 2 - 8, y - depth / 2 + 13 + grain * 13, 46),
      0x9a724c,
      0.5,
      0.2,
    );
  if (night)
    floor(g, x - width / 2, y - depth / 2, width, depth, 0x152a33, 0.24, 46);
  floor(g, x - 43, y - 22, 72, 47, mat.casework, 0.93, 46);
  line(
    g,
    project(x - width / 2, y + depth / 2, 43),
    project(x + width / 2, y + depth / 2, 43),
    mat.trim,
    1.5,
  );
  const mx = x - 12,
    my = y - 17;
  slab(g, mx - 8, my + 5, 26, 12, 46, 2, 0x6a828c, 0x234355, 0x3d5968);
  slab(g, mx + 2, my + 7, 4, 5, 48, 11, 0x8fa4a9, 0x3d5c6d, 0x587581);
  const left = project(mx - 28, my + 5, 59),
    right = project(mx + 32, my + 5, 59);
  polygon(
    g,
    [
      left,
      right,
      { x: right.x, y: right.y - 35 },
      { x: left.x, y: left.y - 35 },
    ],
    0x092536,
  );
  const screenPoint = (u: number, v: number) =>
    project(mx - 28 + u, my + 5, 59 + v);
  polygon(
    g,
    [
      screenPoint(3, 3),
      screenPoint(57, 3),
      screenPoint(57, 32),
      screenPoint(3, 32),
    ],
    mat.screen,
  );
  // Abstract wallpaper follows the same projection as the frame and uses no task signals.
  polygon(
    g,
    [
      screenPoint(3, 3),
      screenPoint(23, 22),
      screenPoint(38, 10),
      screenPoint(57, 22),
      screenPoint(57, 3),
    ],
    mat.trim,
    0.84,
  );
  polygon(
    g,
    [
      screenPoint(3, 3),
      screenPoint(35, 15),
      screenPoint(57, 5),
      screenPoint(57, 3),
    ],
    mat.casework,
  );
  line(g, screenPoint(2, 34), screenPoint(58, 34), 0xd0dcda, 1.35, 0.78);
  slab(g, x - 29, y + 10, 44, 16, 46, 2, 0xcbd4cd, 0x7f9a9e, 0xa7bab7);
  for (let row = 0; row < 4; row++)
    line(
      g,
      project(x - 26, y + 12 + row * 3, 48),
      project(x + 11, y + 12 + row * 3, 48),
      0x678990,
      0.7,
    );
  const mouse = project(x + 24, y + 17, 49);
  g.ellipse(mouse.x, mouse.y, 4, 6).fill(0xcbd4cd);
  slab(
    g,
    x + 43,
    y - 13,
    19,
    27,
    46,
    2,
    executive ? 0x925f50 : 0x648f8d,
    0x36566a,
    0x476e7b,
  );
  line(g, project(x + 46, y - 7, 48), project(x + 58, y - 7, 48), 0xf2ddbb, 1);
  const mug = project(x + 42, y + 27, 51);
  g.roundRect(mug.x - 4, mug.y - 6, 10, 10, 2).fill(0xf3e7cf);
  g.circle(mug.x + 7, mug.y - 1, 3).stroke({ color: 0xe4c8a6, width: 2 });
  const lamp = project(x - width / 2 + 12, y - depth / 2 + 13, 48);
  line(g, lamp, { x: lamp.x, y: lamp.y - 26 }, 0xb68b64, 2);
  line(
    g,
    { x: lamp.x, y: lamp.y - 26 },
    { x: lamp.x + 10, y: lamp.y - 33 },
    0xb68b64,
    2,
  );
  g.ellipse(lamp.x + 11, lamp.y - 33, 7, 3).fill(night ? 0xfff1c4 : 0xdfc19c);
  if (night) {
    // A fixed reading light only. Task progress is drawn on the live layer.
    g.ellipse(lamp.x + 11, lamp.y - 33, 11, 6).fill({
      color: 0xffdfa7,
      alpha: 0.18,
    });
  }
  parent.addChild(g);
  const seat = new Graphics();
  chair(seat, x + 8, y + 52, mat.seat);
  parent.addChild(seat);
}

function sofa(
  parent: Container,
  x: number,
  y: number,
  width: number,
  clay = false,
) {
  const g = new Graphics(),
    fill = clay ? 0xb76954 : 0x2b7472;
  floor(g, x + 6, y + 6, width + 8, 53, 0x092537, 0.15);
  slab(g, x, y, width, 48, 8, 19, fill, 0x244d60, clay ? 0x8c443b : 0x1d5456);
  slab(g, x, y, width, 8, 24, 31, fill, 0x244d60, clay ? 0x9f4e41 : 0x2b7472);
  for (const dx of [0, width - 10])
    slab(g, x + dx, y, 10, 48, 20, 23, fill, 0x244d60, fill);
  for (let cushion = 0; cushion < Math.floor(width / 41); cushion++)
    slab(
      g,
      x + 13 + cushion * 40,
      y + 10,
      36,
      32,
      27,
      4,
      clay ? 0xc37965 : 0x489a92,
      0x325c6e,
      clay ? 0xa85547 : 0x317a77,
    );
  for (const offset of [15, width - 45]) {
    const p = (u: number, z: number) =>
      project(x + offset + u, y + 9 + (56 - z) * 0.25, z);
    polygon(
      g,
      [p(0, 33), p(29, 33), p(27, 57), p(3, 57)],
      clay ? 0xd9ae86 : 0x9bb3a4,
    );
    line(g, p(4, 37), p(24, 53), clay ? 0xaa735c : 0x74958b, 2);
  }
  parent.addChild(g);
}

export function renderArchitecture(
  parent: Container,
  height: number,
  night: boolean,
  identity?: OfficeSceneFloor,
  palette = seaGlass,
) {
  const kind = identity?.kind ?? "executive";
  const level = String(identity?.number ?? 1).padStart(2, "0");
  const mat = floorMaterials[kind];
  const accent = mat.trim;
  const rooms = officeRooms(kind, height);
  const g = new Graphics();
  for (const [offset, alpha] of [
    [25, 0.055],
    [17, 0.09],
    [9, 0.16],
  ]) {
    floor(g, offset, offset, 1180, height, 0x071b19, alpha, -23);
  }
  slab(g, 5, 5, 1170, height - 10, -35, 13, mat.casework, 0x0c202a, 0x152a33);
  slab(g, 0, 0, 1180, height, -23, 23, mat.deck, 0x34383b, 0x4b5053);
  for (let x = 118; x < 1180; x += 118)
    line(g, project(x, height, -22), project(x, height, -7), 0x152a33, 1.5);
  const spacing = Math.max(118, Math.ceil(height / 32));
  for (let y = spacing; y < height; y += spacing)
    line(g, project(1180, y, -22), project(1180, y, -7), 0x152a33, 1.5);
  line(g, project(0, height, -5), project(1180, height, -5), accent, 3);
  line(g, project(1180, 0, -5), project(1180, height, -5), accent, 2, 0.75);
  floorFinish(g, kind, height, night);
  rolledRunner(
    g,
    rooms.find((room) => room.id === "desks")!,
    kind,
    night,
  );
  const rearCarpets = [
    mat.casework,
    kind === "studio" ? mat.seam : mat.seat,
    mat.wool,
  ];
  rooms.slice(0, 3).forEach((room, i) => {
    floor(
      g,
      room.x,
      room.y,
      room.width,
      room.depth,
      rearCarpets[i],
      i === 0 ? 0.82 : 0.9,
    );
  });
  windowLight(g, height, night);
  polygon(
    g,
    [
      project(0, 0),
      project(1180, 0),
      project(1180, 0, 181),
      project(0, 0, 181),
    ],
    night ? 0x314349 : mat.wall,
  );
  polygon(
    g,
    [
      project(0, 0),
      project(0, height),
      project(0, height, 181),
      project(0, 0, 181),
    ],
    night ? 0x152a33 : mat.casework,
  );
  facadeWindow(g, 24, 4, 281, false, night, false, palette);
  const bays = Math.max(2, Math.min(24, Math.round(height / 193)));
  const bayWidth = (height - 28) / bays;
  for (let i = 0; i < bays; i++) {
    const y = 14 + i * bayWidth;
    facadeWindow(g, 4, y, bayWidth - 13, true, night, i === 1, palette);
    slab(g, 0, y - 6, 15, 8, 0, 181, mat.trim, mat.casework, mat.wall);
    slab(g, 0, y - 9, 20, 15, 0, 23, mat.trim, mat.casework, mat.wall);
  }
  facadeGallery(g, kind, night, palette);
  slab(g, -2, -2, 1184, 12, 177, 7, mat.wall, mat.casework, mat.casework);
  slab(g, -2, -2, 12, height + 4, 177, 7, mat.wall, mat.casework, mat.casework);
  line(g, project(0, 0, 13), project(1180, 0, 13), mat.trim, 4);
  line(g, project(0, 0, 13), project(0, height, 13), mat.trim, 4);
  partition(g, 317, 10, 0, 207, 112);
  partition(g, 632, 10, 0, 207, 112);
  partition(g, 24, 239, 231, 0, 70);
  partition(g, 350, 239, 241, 0, 70);
  partition(g, 708, 239, 424, 0, 102);
  parent.addChild(g);

  // Only the executive floor carries the permanent founder / COO suites.
  if (kind === "executive") {
    const cabinets = new Graphics();
    slab(cabinets, 66, 12, 173, 25, 0, 45, 0xd2ad7f, 0x825b46, 0x9b7155);
    slab(cabinets, 380, 12, 173, 25, 0, 45, 0xb9ad8c, 0x254a5c, 0x315d70);
    for (const x of [90, 145, 200, 404, 459, 514])
      line(cabinets, project(x, 38, 8), project(x, 38, 40), 0x23495b, 1, 0.5);
    const frame = project(272, 13, 133);
    cabinets.roundRect(frame.x - 21, frame.y - 27, 42, 46, 3).fill(0xe3ca9c);
    cabinets.roundRect(frame.x - 16, frame.y - 22, 32, 36, 2).fill(0x376b7a);
    cabinets.circle(frame.x, frame.y - 6, 9).fill(0x8ec3bd);
    parent.addChild(cabinets);
  } else {
    const equipment = new Graphics();
    if (kind === "lab") {
      // Long validation benches and enclosed equipment, separate from staff desks.
      for (const x of [68, 389]) {
        slab(equipment, x, 50, 177, 70, 0, 49, 0xd9d6cc, 0x6f7380, 0xaeb3b5);
        slab(
          equipment,
          x + 28,
          60,
          75,
          44,
          49,
          46,
          0xbfc9cc,
          0x667985,
          0x8ea4ab,
        );
        slab(
          equipment,
          x + 34,
          58,
          62,
          3,
          57,
          29,
          0x2c4644,
          0x172f30,
          0x426e69,
        );
        for (let tube = 0; tube < 4; tube++)
          slab(
            equipment,
            x + 122 + tube * 10,
            82,
            5,
            8,
            49,
            19,
            0x80c6b6,
            0x36816c,
            0x58b3a4,
          );
      }
    } else if (kind === "engineering") {
      // Graphite equipment racks, visible cabling and a separate systems bench.
      for (let rack = 0; rack < 3; rack++) {
        const x = 65 + rack * 72;
        slab(equipment, x, 44, 58, 54, 0, 119, 0x41535d, 0x172629, 0x243841);
        for (let unit = 0; unit < 6; unit++) {
          slab(
            equipment,
            x + 6,
            99,
            46,
            3,
            10 + unit * 16,
            11,
            0x5b7583,
            0x243841,
            0x41535d,
          );
          const pip = project(x + 13, 103, 16 + unit * 16);
          equipment
            .circle(pip.x, pip.y, 1.4)
            .fill(unit % 2 ? 0x94edda : 0xffc29b);
        }
      }
      slab(equipment, 379, 60, 182, 68, 0, 45, 0xc5ac8c, 0x243b46, 0x476370);
      for (const x of [400, 472])
        slab(equipment, x, 71, 51, 31, 45, 27, 0x68828e, 0x1f3439, 0x44616f);
      for (let cable = 0; cable < 5; cable++)
        line(
          equipment,
          project(239 + 7 * cable, 75),
          project(338 + 7 * cable, 75),
          palette.mist,
          2,
          0.55,
        );
    } else {
      // Creative tables, material swatches and an angled freestanding mood board.
      trestle(equipment, 69, 66, 178, 83, 39, 0xdabe95, 0x99725f);
      for (let swatch = 0; swatch < 5; swatch++)
        slab(
          equipment,
          89 + swatch * 26,
          84,
          20,
          31,
          40,
          2,
          [palette.lagoon, palette.mist, 0xeffaf8, palette.clay, 0x152a33][
            swatch
          ],
          0x8d6644,
          0x8d6644,
        );
      trestle(equipment, 366, 60, 186, 55, 29, 0xb6846c, 0x92644f);
      slab(equipment, 380, 80, 171, 8, 29, 75, 0xd4a67a, 0x73554b, 0xd9b997);
      for (let card = 0; card < 4; card++)
        slab(
          equipment,
          392 + card * 36,
          91,
          28,
          2,
          48 + (card % 2) * 20,
          27,
          [0xeffaf8, palette.depth, palette.lagoon, palette.mist][card],
          0x654d38,
          0x654d38,
        );
    }
    parent.addChild(equipment);
  }
  plant(parent, 47, 133, true);
  plant(parent, 284, 60, true);
  plant(parent, 357, 132, true);
  plant(parent, 600, 57, true);
  plant(parent, 660, 211, true);

  // The boardroom and specialist meeting spaces share the east gallery.
  const meeting = new Graphics();
  if (kind === "executive") {
    for (const x of [792, 857, 922, 987]) {
      chair(meeting, x, 62, 0x927764);
      chair(meeting, x, 181, 0x927764);
    }
    for (const x of [813, 962])
      slab(meeting, x, 101, 8, 47, 0, 31, 0x325667, 0x17394b, 0x254a5c);
    worldOval(meeting, 891, 121, 137, 52, 30, 0x9c7756);
    worldOval(meeting, 891, 121, 137, 52, 37, 0xd8b384);
    for (let grain = 0; grain < 4; grain++)
      line(
        meeting,
        project(783, 101 + grain * 12, 38),
        project(999, 101 + grain * 12, 38),
        0xa37b55,
        0.7,
        0.25,
      );
    slab(meeting, 825, 110, 32, 22, 38, 2, 0xe9e1ce, 0xb7c7bf, 0xcdd5ca);
    slab(meeting, 947, 126, 25, 18, 38, 2, 0x417482, 0x234b5c, 0x315969);
  } else if (kind === "lab") {
    specimenCase(meeting, 978, 53, night);
    for (const y of [75, 153]) {
      trestle(meeting, 770, y, 180, 42, 38, 0xe2e4d2, 0x6b8881);
      for (const x of [800, 891]) {
        slab(meeting, x, y + 9, 31, 20, 38, 15, 0xb1dbd6, 0x457475, 0x679d94);
        const dot = project(x + 11, y + 16, 57);
        meeting.circle(dot.x, dot.y, 3).fill(0xe6c4a6);
      }
    }
  } else if (kind === "engineering") {
    trestle(meeting, 761, 79, 279, 73, 42, 0xb0b5ad, 0x4f6270);
    modelArm(meeting, 979, 105, 42);
    {
      const x = 788;
      slab(meeting, x, 92, 58, 35, 42, 36, 0x778e98, 0x405461, 0x506c78);
      for (let port = 0; port < 3; port++) {
        const p = project(x + 12 + port * 13, 130, 63);
        meeting.circle(p.x, p.y, 2).fill(0x68cbda);
      }
    }
    for (const x of [820, 915, 1008]) chair(meeting, x, 183, 0x335c6a);
  } else {
    reviewEasel(meeting, 1062, 69);
    trestle(meeting, 765, 69, 278, 83, 37, 0xe3c297, 0x9e7664);
    for (let sheet = 0; sheet < 5; sheet++) {
      slab(
        meeting,
        784 + sheet * 46,
        87,
        37,
        46,
        38,
        1,
        [palette.coral, palette.clay, 0xfff4ed, palette.mist, palette.depth][
          sheet
        ],
        0x826342,
        0x826342,
      );
      line(
        meeting,
        project(791 + sheet * 46, 102, 40),
        project(810 + sheet * 46, 102, 40),
        0x324248,
        1.5,
      );
    }
    for (const x of [817, 918, 1016]) chair(meeting, x, 183, 0xb65d51);
  }
  parent.addChild(meeting);
  plant(parent, 1143, 49, true);
  plant(parent, 1130, 219, true);
  bookcase(parent, 636, 18);

  // Planted dividers create a studio aisle without hiding desk surfaces.
  const borders = new Graphics();
  for (const y of [295, height - 285])
    slab(borders, 1061, y, 69, 25, 0, 24, 0x426d6b, 0x244d5b, 0x365d65);
  parent.addChild(borders);
  for (const y of [307, height - 273])
    for (const x of [1078, 1112]) plant(parent, x, y, false, 23);

  // Front-of-house lounge, a copper coffee bar and an open central arrival.
  const loungeY = height - 168;
  const rugs = new Graphics();
  worldOval(rugs, 259, loungeY + 78, 201, 80, 0, mat.casework, 0.84);
  worldOval(rugs, 259, loungeY + 78, 190, 73, 0, mat.trim, 0.81);
  worldOval(rugs, 259, loungeY + 78, 186, 69, 0, mat.wool);
  worldOval(rugs, 939, loungeY + 88, 169, 69, 0, 0xb78e70, 0.42);
  parent.addChild(rugs);
  sofa(parent, 82, loungeY + 15, 175, true);
  sofa(parent, 281, loungeY + 96, 133, false);
  const coffee = new Graphics();
  worldOval(coffee, 296, loungeY + 73, 65, 37, 22, 0x15394d);
  worldOval(coffee, 296, loungeY + 73, 65, 37, 27, 0xd1b48d);
  slab(coffee, 278, loungeY + 62, 30, 20, 28, 2, 0xb47a63, 0x4d6972, 0x4d6972);
  slab(coffee, 842, loungeY + 16, 257, 42, 0, 57, 0xe0c297, 0x234c60, 0x315e71);
  for (let x = 850; x < 1096; x += 10)
    line(
      coffee,
      project(x, loungeY + 59, 5),
      project(x, loungeY + 59, 49),
      mat.trim,
      1.8,
    );
  slab(coffee, 862, loungeY + 22, 43, 25, 57, 27, 0x7f8e90, 0x274657, 0x3f5e6b);
  slab(coffee, 866, loungeY + 46, 35, 4, 65, 13, 0x183a4e, 0x17384a, 0x284b5d);
  const cup = project(965, loungeY + 35, 65);
  coffee.roundRect(cup.x - 5, cup.y - 6, 11, 11, 3).fill(0xf1e2c6);
  coffee.circle(cup.x + 7, cup.y - 1, 4).stroke({ color: 0xdac39f, width: 2 });
  for (const x of [889, 957, 1025]) {
    worldOval(coffee, x + 3, loungeY + 99, 18, 11, 0, 0x1b302d, 0.22);
    slab(
      coffee,
      x - 3,
      loungeY + 91,
      6,
      6,
      0,
      30,
      mat.trim,
      mat.casework,
      mat.casework,
    );
    worldOval(coffee, x, loungeY + 94, 16, 16, 28, mat.casework);
    worldOval(coffee, x, loungeY + 94, 16, 16, 32, mat.trim);
  }
  parent.addChild(coffee);
  plant(parent, 69, height - 52, true);
  plant(parent, 454, height - 58, true);
  plant(parent, 1120, height - 53, true);
  plant(parent, 1005, loungeY + 28, false, 58);
  arcLamp(parent, 64, loungeY + 31, night);
  if (kind === "executive") {
    const chandelier = new Graphics();
    for (const x of [810, 970]) {
      line(chandelier, project(x, 0, 171), project(x, 95, 171), 0x8c755b, 3);
      line(chandelier, project(x, 95, 171), project(x, 95, 136), 0x8c755b, 2);
    }
    slab(chandelier, 785, 90, 210, 12, 132, 6, 0xe0bc80, 0x826947, 0xa78555);
    for (const x of [800, 842, 884, 926, 968]) {
      const bulb = project(x, 96, 127);
      chandelier.circle(bulb.x, bulb.y, 8).fill(night ? 0xffdfaa : 0xf3dfb8);
    }
    parent.addChild(chandelier);
  }
  const arrival = project(611, height - 88);
  const insignia = new Graphics();
  insignia
    .ellipse(arrival.x, arrival.y, 53, 28)
    .stroke({ color: night ? mat.trim : 0x152a33, width: 1.6, alpha: 0.65 });
  insignia
    .ellipse(arrival.x, arrival.y, 47, 24)
    .stroke({ color: night ? 0xeffaf8 : palette.depth, width: 1, alpha: 0.65 });
  parent.addChild(insignia);
  label(parent, "SA", arrival.x, arrival.y - 1, {
    size: 29,
    fill: night ? 0xeffaf8 : 0x152a33,
    weight: "700",
  });
  for (const room of rooms) {
    const p = project(room.sign.x, room.sign.y, room.sign.z);
    const text =
      room.id === "desks"
        ? `${level}  /  ${(identity?.name ?? "Executive").toUpperCase()}`
        : room.name.toUpperCase();
    const inlay = new Graphics();
    inlay.position.set(p.x, p.y);
    inlay.rotation = Math.PI / 6;
    parent.addChild(inlay);
    const lettering = label(parent, text, p.x, p.y, {
      size: room.id === "desks" ? 17 : 14,
      fill: 0xeffaf8,
      weight: "700",
      rotation: Math.PI / 6,
    });
    const halfWidth = lettering.width / 2 + 12;
    inlay
      .roundRect(-halfWidth, -13, halfWidth * 2, 26, 4)
      .fill({ color: palette.depth, alpha: 0.97 })
      .stroke({ color: mat.trim, width: 1.4, alpha: 0.78 });
  }
  const brand = project(163, 5, 158);
  const lintel = new Graphics();
  lintel.position.set(brand.x, brand.y);
  lintel.rotation = Math.PI / 6;
  lintel.roundRect(-131, -13, 262, 26, 4).fill(palette.depth);
  parent.addChild(lintel);
  label(parent, `scalableAnnotations  /  ${level}`, brand.x, brand.y, {
    size: 14,
    fill: 0xeffaf8,
    weight: "700",
    rotation: Math.PI / 6,
  });
}

export function character(
  parent: Container,
  employee: Employee,
  x: number,
  y: number,
  active: boolean,
  onPick: () => void,
  editable: boolean,
  selected = false,
  night = false,
  activity?: OfficeActivity,
  showActivityCaption = true,
  palette = seaGlass,
) {
  const c = new Container();
  const p = project(x, y, 22);
  c.position.set(p.x, p.y);
  c.scale.set(1.2);
  c.eventMode = "static";
  c.cursor = editable ? "grab" : "pointer";
  if (selected) {
    const halo = new Graphics();
    halo
      .ellipse(1, 18, 31, 16)
      .fill({ color: palette.mist, alpha: 0.2 })
      .stroke({ color: palette.mist, width: 2.5 });
    halo
      .ellipse(1, 18, 36, 19)
      .stroke({ color: 0xe9f8ef, width: 1, alpha: 0.65 });
    halo
      .moveTo(-7, -54)
      .lineTo(0, -47)
      .lineTo(7, -54)
      .closePath()
      .fill(palette.lagoon)
      .stroke({ color: 0xfffbef, width: 2 });
    c.addChild(halo);
  }
  const g = new Graphics();
  const shirt = color(employee.appearance.shirt, 0x55765f),
    skin = color(employee.appearance.skin, 0xd5a080),
    hair = color(employee.appearance.hair, 0x354639);
  const long = employee.appearance.style % 3 === 1;
  g.ellipse(2, 17, 16, 6).fill({ color: 0x1e3026, alpha: 0.13 });
  g.roundRect(-8, 4, 6, 15, 2).fill(0x2c4555);
  g.roundRect(3, 4, 6, 15, 2).fill(0x2c4555);
  g.roundRect(-10, 17, 9, 5, 2).fill(0x173348);
  g.roundRect(2, 17, 10, 5, 2).fill(0x173348);
  if (long) g.roundRect(-12, -29, 24, 34, 8).fill(hair);
  g.roundRect(-13, -11, 26, 24, 7).fill(shirt);
  g.moveTo(2, -9)
    .quadraticCurveTo(13, -8, 13, -2)
    .lineTo(13, 8)
    .quadraticCurveTo(12, 14, 3, 13)
    .closePath()
    .fill({ color: 0x1b3130, alpha: 0.18 });
  g.moveTo(-4, -9).lineTo(0, -1).lineTo(5, -9).closePath().fill(0xe8dfc9);
  g.roundRect(-4, -17, 8, 10, 3).fill(skin);
  g.ellipse(0, -26, 13, 16).fill(hair);
  g.ellipse(-12, -23, 3, 4).fill(skin);
  g.ellipse(12, -23, 3, 4).fill(skin);
  g.ellipse(0, -22, 11, 14).fill(skin);
  g.moveTo(-12, -27)
    .quadraticCurveTo(-13, -43, 1, -42)
    .quadraticCurveTo(15, -40, 13, -25)
    .lineTo(6, -34)
    .quadraticCurveTo(-1, -27, -12, -27)
    .fill(hair);
  if (employee.appearance.style % 3 === 2) {
    for (const [cx, cy, r] of [
      [-9, -34, 5],
      [-5, -39, 5],
      [1, -40, 6],
      [7, -37, 5],
      [11, -32, 4],
    ])
      g.circle(cx, cy, r).fill(hair);
  } else if (long) g.ellipse(-10, -41, 6, 7).fill(hair);
  g.circle(-4, -24, 1.1).fill(0x2d3b31);
  g.circle(5, -24, 1.1).fill(0x2d3b31);
  g.moveTo(-3, -17)
    .quadraticCurveTo(0, -15, 4, -18)
    .stroke({ color: 0x8d5b46, width: 1 });
  if (employee.appearance.glasses) {
    g.roundRect(-9, -28, 8, 7, 2).stroke({ color: 0x293e33, width: 1.2 });
    g.roundRect(2, -28, 8, 7, 2).stroke({ color: 0x293e33, width: 1.2 });
    line(g, { x: -1, y: -25 }, { x: 2, y: -25 }, 0x293e33, 1);
  }
  const leftArm = new Container(),
    rightArm = new Container();
  leftArm.position.set(-12, -4);
  rightArm.position.set(12, -4);
  for (const arm of [leftArm, rightArm]) {
    const limb = new Graphics();
    limb.roundRect(-3.5, 0, 7, 14, 3).fill(shirt);
    limb.circle(0, 14, 3.5).fill(skin);
    arm.addChild(limb);
  }
  const document = new Graphics();
  document
    .roundRect(-9, -5, 18, 22, 2)
    .fill(0xf2e9d6)
    .stroke({ color: 0xb99b70, width: 1 });
  for (let row = 0; row < 4; row++)
    line(
      document,
      { x: -5, y: row * 4 },
      { x: row === 3 ? 2 : 5, y: row * 4 },
      0x926f4b,
      0.8,
    );
  document.visible =
    activity?.kind === "reviewing" || activity?.kind === "auditing";
  const device = new Graphics();
  device
    .roundRect(-15, 5, 30, 10, 2)
    .fill(0x112e32)
    .stroke({ color: 0x93b9b4, width: 1 });
  for (let row = 0; row < 2; row++)
    for (let key = 0; key < 6; key++)
      device.roundRect(-11 + key * 4, 7 + row * 3, 2, 1.3, 0.3).fill(0xc0dfd9);
  device.visible =
    activity?.kind === "writing" || activity?.kind === "revising";
  const badge = new Graphics();
  const status = activity?.simulated
    ? 0x81c9f8
    : activity?.genuineWorking
      ? 0x91dda6
      : employee.status === "ready"
        ? active
          ? 0x91dda6
          : 0x92a6b1
        : employee.status === "paused"
          ? 0xc09c5c
          : 0x92968a;
  const needsAttention =
    activity?.kind === "blocked" ||
    activity?.kind === "failed" ||
    activity?.kind === "quota_limited";
  if (
    !activity?.simulated &&
    (needsAttention || activity?.kind === "awaiting_approval")
  ) {
    badge
      .roundRect(11, -47, 14, 14, needsAttention ? 4 : 7)
      .fill(needsAttention ? 0xa64239 : 0x995d27)
      .stroke({ color: 0xffedcb, width: 1.6 });
    line(badge, { x: 18, y: -44 }, { x: 18, y: -39 }, 0xffffff, 2.2);
    badge.circle(18, -36.5, 1.1).fill(0xffffff);
  } else
    badge.circle(17, -39, 5).fill(status).stroke({ color: 0xe5ece8, width: 2 });
  c.addChild(g, device, document, leftArm, rightArm, badge);
  const txt = new Text({
    text: employee.name.split(" ")[0],
    style: {
      fontFamily: "Arial, sans-serif",
      fontSize: 14,
      fontWeight: "700",
      fill: selected ? 0xeffaf8 : night ? 0xf2f4e8 : 0x0c202a,
      letterSpacing: 0.25,
    },
  });
  txt.anchor.set(0.5, 0);
  txt.position.set(0, 30);
  const showActivity = Boolean(
    showActivityCaption && activity && activity.kind !== "idle",
  );
  const statusText = showActivity
    ? new Text({
        text: `${activity!.simulated ? "Simulation: " : ""}${activity!.label}`,
        style: {
          fontFamily: "Arial, sans-serif",
          fontSize: 10,
          fontWeight: "600",
          fill: selected
            ? 0xfff8df
            : activity!.simulated
              ? night
                ? 0x90d7ff
                : 0x175489
              : activity!.genuineWorking
                ? night
                  ? 0x92ddb0
                  : 0x2c7042
                : night
                  ? 0xc1d4c8
                  : 0x485d58,
        },
      })
    : undefined;
  const plate = new Graphics(),
    plateWidth = txt.width + 16;
  const labelWidth = Math.max(
    plateWidth,
    statusText ? statusText.width + 16 : 0,
  );
  plate
    .roundRect(-labelWidth / 2, 26, labelWidth, showActivity ? 37 : 23, 6)
    .fill({
      color: selected ? palette.depth : night ? 0x152a33 : 0xeffaf8,
      alpha: 0.96,
    });
  plate
    .roundRect(-labelWidth / 2, 26, labelWidth, showActivity ? 37 : 23, 6)
    .stroke({
      color: selected ? palette.mist : 0x738787,
      width: 1,
      alpha: selected ? 1 : 0.4,
    });
  c.addChild(plate);
  c.addChild(txt);
  if (statusText) {
    statusText.anchor.set(0.5, 0);
    statusText.position.set(0, 46);
    c.addChild(statusText);
  }
  c.on("pointertap", onPick);
  c.on("pointerover", () => {
    g.tint = 0xf2ffe9;
  });
  c.on("pointerout", () => {
    g.tint = 0xffffff;
  });
  parent.addChild(c);
  const actor = {
    container: c,
    body: g,
    badge,
    baseY: c.y,
    employeeId: employee.id,
    active,
    activity,
    leftArm,
    rightArm,
    document,
    phase: officeMotionPhase(employee.id),
  };
  applyCharacterMotion(actor, 0, true);
  return actor;
}

export function applyCharacterMotion(
  actor: AnimatedActor,
  seconds: number,
  reducedMotion = false,
) {
  if (!actor.activity) return;
  const frame = officeMotion(
    actor.activity,
    seconds,
    actor.phase,
    reducedMotion,
  );
  actor.body.y = frame.bodyLift;
  actor.leftArm.rotation = frame.leftRotation;
  actor.rightArm.rotation = frame.rightRotation;
  actor.leftArm.y = -4 + frame.leftLift;
  actor.rightArm.y = -4 + frame.rightLift;
  actor.document.rotation = frame.documentRotation;
  actor.badge.alpha =
    actor.activity.animate && !reducedMotion
      ? 0.84 + Math.sin(seconds * 2 + actor.phase) * 0.16
      : 1;
}

/** Uncached observable desk layer. It never changes the static architecture. */
export function deskActivity(
  parent: Container,
  x: number,
  y: number,
  activity: OfficeActivity,
  employeeId: string,
  showActivityCaption = true,
): DeskActivityCue {
  const c = new Container(),
    screen = new Graphics(),
    cursor = new Graphics();
  c.eventMode = "none";
  const executing = ["writing", "revising", "reviewing", "auditing"].includes(
    activity.kind,
  );
  const hue = activity.simulated
    ? 0x8cceff
    : activity.genuineWorking
      ? 0x8bdda6
      : ["blocked", "failed", "quota_limited"].includes(activity.kind)
        ? 0xe3ae85
        : 0xb4d1d0;
  if (executing) {
    const mx = x - 12,
      my = y - 17,
      left = project(mx - 28, my + 5, 59),
      right = project(mx + 32, my + 5, 59);
    polygon(
      screen,
      [
        { x: left.x + 3, y: left.y - 3 },
        { x: right.x - 3, y: right.y - 3 },
        { x: right.x - 3, y: right.y - 32 },
        { x: left.x + 3, y: left.y - 32 },
      ],
      hue,
    );
    const p = { x: left.x + 9, y: left.y - 17 };
    cursor
      .moveTo(p.x, p.y)
      .lineTo(p.x + 12, p.y + 7)
      .stroke({ color: 0xf5f5ec, width: 2 });
  }
  c.addChild(screen, cursor);
  if (showActivityCaption && activity.kind !== "idle") {
    const p = project(x - 4, y - 15, 108),
      caption = new Text({
        text: `${activity.simulated ? "Simulation: " : ""}${activity.label}`,
        style: {
          fontFamily: "Arial, sans-serif",
          fontSize: 11,
          fontWeight: "600",
          fill: hue,
        },
      });
    caption.anchor.set(0.5, 0.5);
    caption.position.set(p.x, p.y);
    const width = caption.width + 20,
      chip = new Graphics();
    chip
      .roundRect(p.x - width / 2, p.y - 11, width, 22, 7)
      .fill({ color: 0x152a33, alpha: 0.97 })
      .stroke({ color: hue, width: 1, alpha: 0.7 });
    c.addChild(chip, caption);
  }
  parent.addChild(c);
  const cue = {
    container: c,
    screen,
    cursor,
    activity,
    phase: officeMotionPhase(employeeId),
  };
  applyDeskMotion(cue, 0, true);
  return cue;
}

export function applyDeskMotion(
  cue: DeskActivityCue,
  seconds: number,
  reducedMotion = false,
) {
  const frame = officeMotion(cue.activity, seconds, cue.phase, reducedMotion);
  cue.screen.alpha = frame.screenAlpha;
  cue.cursor.alpha = frame.cursorAlpha;
  cue.cursor.y = frame.cursorOffset;
}
