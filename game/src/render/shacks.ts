import * as THREE from 'three';
import { Weapon } from '../sim/weapons';
import { POST_ANGLE, POST_DIST, POST_HEIGHT, ROD_HEIGHT, ROD_REACH, SHACK_HP, Shack, ShackKind, WAYPOINT_RADIUS, extraRoom, isWaypoint, shackSpec } from '../sim/shacks';
import { bootDisplay } from './boots';
import { mergeStatic } from './merge';
import { MonumentLook, buildMonument } from './monuments';
import { weaponDisplay } from './weapons';
import { buildBike } from './bike';
import { buildZeppelin } from './zeppelin';

/**
 * The shacks as small three.js models: a smithy with a chimney, a bowyer's open lookout, a
 * cobbler's round hut, a vehicle shop's hangar and a market stall, each telling by its outline and roof colour what it sells. The front
 * (with the counter) faces +z. Every hit leaves them in a visibly worse state. A lightning rod is
 * a tall iron pole with a brass point. A waypoint is a signpost beside a paved circle (which is drawn with the roads).
 */

const mats = new Map<number, THREE.Material>();
const lambert = (color: number) => {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
};
const WOOD = 0x8a5a2e;
const DARK = 0x4a3020;
const PLANK = 0xb07a40;
const STONE = 0x8b8b90;
const HOLE = 0x17100b;

/** What a builder needs: where to put things, and how damaged the shack is (0: as new, 1: hit once, 2: about to fall). */
class Site {
  /** The building itself, which leans when damaged; the base stays level. */
  readonly house = new THREE.Group();
  constructor(
    readonly damage: number,
    readonly color: number,
  ) {}

  add<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.traverse((m) => (m.castShadow = true));
    this.house.add(o);
    return o;
  }

  box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    return this.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color)), x, y, z, rx, ry, rz);
  }

  cyl(top: number, bottom: number, h: number, sides: number, color: number, x: number, y: number, z: number) {
    return this.add(new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, sides), lambert(color)), x, y, z);
  }

  weapon(id: Weapon, x: number, y: number, z: number, ry: number, rz: number) {
    this.add(weaponDisplay(id), x, y, z, 0, ry, rz);
  }

  /**
   * A roof side of planks, `n` along z, sloping down from (x, y) by `slope`. The first hit tears out one
   * plank and loosens another; the second leaves only a few.
   */
  roofSide(side: number, w: number, x: number, y: number, depth: number, slope: number, n = 5) {
    const gone = [[], [3], [0, 2, 3]][this.damage];
    const pitch = depth / n;
    for (let i = 0; i < n; i++) {
      // The other side loses other planks.
      const k = side > 0 ? i : (i + 2) % n;
      if (gone.includes(k)) continue;
      const loose = this.damage > 0 && k === 1;
      this.box(w, 0.08, pitch * 0.97, i % 2 ? this.color : shade(this.color, 0.86), x * side, y - (loose ? 0.12 : 0), -depth / 2 + pitch * (i + 0.5), loose ? 0.12 : 0, loose ? 0.2 * side : 0, -slope * side - (loose ? 0.18 * side : 0));
    }
  }

  /** A beam under the roof, running down and outward in one direction, its middle r from the centre. */
  rafter(dir: number, r: number, y: number, length: number, slope: number) {
    const m = this.box(0.06, 0.06, length, DARK, Math.sin(dir) * r, y, Math.cos(dir) * r);
    m.rotation.set(slope, dir, 0, 'YXZ');
  }

  /** Holes knocked in a wall: dark, with splintered boards across. */
  hole(x: number, y: number, z: number, ry: number, size: number) {
    const g = new THREE.Group();
    const dark = new THREE.Mesh(new THREE.CircleGeometry(size, 7), lambert(HOLE));
    dark.position.z = 0.012;
    const board = new THREE.Mesh(new THREE.BoxGeometry(size * 2.3, 0.07, 0.03), lambert(PLANK));
    board.position.z = 0.03;
    board.rotation.z = 0.5;
    g.add(dark, board);
    this.add(g, x, y, z, 0, ry, 0);
  }

  /** Planks and splinters lying around the foot. */
  debris() {
    const n = [0, 4, 10][this.damage];
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.7;
      const r = 1.15 + (i % 3) * 0.16;
      this.box(0.5 - (i % 3) * 0.1, 0.05, 0.14, i % 3 === 1 ? this.color : i % 2 ? PLANK : WOOD, Math.sin(a) * r, 0.06 + (i % 2) * 0.04, Math.cos(a) * r, 0.1, a * 1.7, 0.08);
    }
  }
}

function shade(color: number, k: number) {
  return new THREE.Color(color).multiplyScalar(k).getHex();
}

/** Any building in the state it is in, its front to +z. */
export function buildBuilding(s: Pick<Shack, 'kind' | 'hp' | 'monument' | 'ownerName'>, hp = s.hp): THREE.Group {
  return s.kind === 'monument' ? (s.monument ? buildMonument(s.monument, s.ownerName, hp) : new THREE.Group()) : buildShack(s.kind, hp);
}

/** A shack with this many hits left, its front to +z. The part named 'sign' turns above the roof; it is gone once the roof is. */
export function buildShack(kind: Exclude<ShackKind, 'monument'>, hp: number = SHACK_HP): THREE.Group {
  const damage = Math.max(0, Math.min(2, SHACK_HP - hp));
  const s = new Site(damage, shackSpec(kind).color);
  const root = new THREE.Group();
  // Footings that reach into the ground, so a shack on a slope does not float.
  const base = new THREE.Mesh(
    kind === 'boots' ? new THREE.CylinderGeometry(1.08, 1.12, 1.4, 14) : kind === 'rod' ? new THREE.CylinderGeometry(0.42, 0.5, 1.4, 8) : isWaypoint(kind) ? new THREE.CylinderGeometry(0.24, 0.3, 1.4, 7) : new THREE.BoxGeometry(2.05, 1.4, 1.9),
    lambert(STONE),
  );
  base.position.y = -0.63;
  base.receiveShadow = true;
  root.add(base);
  const sign = { melee: smithy, ranged: bowyer, boots: cobbler, vehicles: hangar, fun: market, rod, waypoint, teleporter }[kind](s);
  s.debris();
  s.house.position.y = 0.06;
  // It leans more with every hit.
  s.house.rotation.set([0, -0.02, -0.06][damage], 0, [0, 0.07, 0.17][damage]);
  root.add(s.house);
  // What moves or changes on its own stays a part of its own.
  mergeStatic(root, ['display', 'charge'].flatMap((name) => root.getObjectByName(name) ?? []));
  if (damage < 2) {
    if (damage === 1) sign.rotation.z = 0.35;
    const turner = new THREE.Group();
    turner.name = 'sign';
    turner.position.y = kind === 'ranged' ? 3.75 : kind === 'rod' ? ROD_HEIGHT * 0.62 : isWaypoint(kind) ? POST_HEIGHT : kind === 'vehicles' ? 3.3 : 3.05;
    turner.add(sign);
    mergeStatic(turner);
    root.add(turner);
  }
  if (isWaypoint(kind)) {
    // All of it stands beside the paving (see shackBody).
    for (const part of root.children) {
      part.position.x += Math.sin(POST_ANGLE) * POST_DIST;
      part.position.z += Math.cos(POST_ANGLE) * POST_DIST;
    }
    if (kind === 'teleporter') root.add(portal());
  }
  return root;
}

/** A closed wooden hut with a counter, an orange gable roof, a forge's chimney and an anvil. */
function smithy(s: Site): THREE.Object3D {
  const d = s.damage;
  s.box(1.8, 1.9, 1.5, WOOD, 0, 0.95, -0.1);
  for (let i = 0; i < 6; i++) s.box(0.03, 1.9, 0.02, DARK, -0.75 + i * 0.3, 0.95, 0.66);
  // The counter breaks at the second hit: one end on the ground.
  if (d < 2) s.box(1.9, 0.1, 0.5, PLANK, 0, 1.0, 0.85);
  else s.box(1.8, 0.1, 0.5, PLANK, 0.05, 0.55, 0.9, 0, 0, -0.5);
  for (const x of d < 2 ? [-0.9, 0.9] : [-0.9]) s.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), lambert(DARK)), x, 0.5, 1.05);
  s.roofSide(1, 1.15, 0.48, 2.15, 2.1, 0.6);
  s.roofSide(-1, 1.15, 0.48, 2.15, 2.1, 0.6);
  // The chimney loses its top, then most of itself.
  const h = [2.9, 2.3, 1.3][d];
  s.box(0.46, h, 0.46, STONE, -0.72, h / 2, -0.95);
  if (d === 0) s.box(0.56, 0.12, 0.56, shade(STONE, 0.8), -0.72, 2.92, -0.95);
  // An anvil on a block, beside the counter.
  s.cyl(0.17, 0.2, 0.4, 8, DARK, 1.25, 0.2, 0.75);
  s.box(0.5, 0.14, 0.18, 0x4a4a52, 1.25, 0.5, 0.75, 0, 0.5, d === 2 ? 0.5 : 0);
  if (d < 2) s.weapon('sword', -0.4, 1.12, 0.85, 0, Math.PI / 2);
  s.weapon('axe', -0.93, 1.0, 0.1, Math.PI / 2, 0.3 + d * 0.5);
  if (d < 1) s.weapon('spear', 0.93, 1.1, 0.3, Math.PI / 2, -0.1);
  s.weapon('shield', 0.95, 1.1 - d * 0.4, -0.3, Math.PI / 2, 0);
  if (d > 0) s.hole(0.45, 1.5, 0.68, 0, 0.26);
  if (d > 1) {
    s.hole(-0.45, 1.35, 0.68, 0, 0.36);
    s.hole(0.91, 0.8, -0.1, Math.PI / 2, 0.34);
    s.hole(-0.91, 1.3, -0.2, -Math.PI / 2, 0.3);
  }
  const sign = new THREE.Group();
  for (const side of [-1, 1]) {
    const w = weaponDisplay('sword');
    w.rotation.z = 0.7 * side;
    sign.add(w);
  }
  return sign;
}

/** An open, tall stand on four posts with a pointed green roof, bows on its rack and a target at its side. */
function bowyer(s: Site): THREE.Object3D {
  const d = s.damage;
  const posts: [number, number][] = [[-0.85, -0.7], [0.85, -0.7], [-0.85, 0.75], [0.85, 0.75]];
  posts.forEach(([x, z], i) => {
    // One front post snaps at the second hit.
    if (d === 2 && i === 3) {
      s.box(0.14, 0.8, 0.14, DARK, x, 0.4, z);
      s.box(0.14, 1.5, 0.14, DARK, 1.2, 0.2, 1.0, 1.4, 0.6, 0);
    } else s.box(0.14, 2.45, 0.14, DARK, x, 1.22, z);
  });
  s.box(1.85, 0.1, 1.6, WOOD, 0, 0.05, 0);
  // The back wall, and the rail in front.
  for (let i = 0; i < 6; i++) {
    if ((d > 0 && i === 2) || (d > 1 && (i === 3 || i === 5))) continue;
    const loose = d > 0 && i === 4;
    s.box(0.27, 1.75, 0.07, i % 2 ? WOOD : shade(WOOD, 0.88), -0.72 + i * 0.288, 0.95, -0.72, 0, 0, loose ? 0.22 : 0);
  }
  if (d < 2) s.box(1.85, 0.1, 0.35, PLANK, 0, 0.95, 0.75, 0, 0, d === 1 ? 0.06 : 0);
  else s.box(1.7, 0.1, 0.35, PLANK, -0.1, 0.5, 0.8, 0, 0, 0.5);
  // The pointed roof: four sides of two boards each, which go one by one.
  const missing = [[], [5], [0, 3, 5, 6]][d];
  for (let i = 0; i < 8; i++) {
    if (missing.includes(i)) continue;
    const wedge = new THREE.ConeGeometry(1.55, 1.05, 1, 1, true, (i * Math.PI) / 4, Math.PI / 4);
    const m = new THREE.Mesh(wedge, new THREE.MeshLambertMaterial({ color: shade(s.color, i % 2 ? 1 : 0.8), side: THREE.DoubleSide, flatShading: true }));
    s.add(m, 0, 2.9 - (d > 0 && i === 2 ? 0.16 : 0), 0);
  }
  // The rafters show through the gaps.
  for (let i = 0; i < 4; i++) s.rafter((i + 0.5) * (Math.PI / 2), 0.74, 2.8, 1.6, 0.6);
  if (d < 2) s.weapon('longbow', -0.4, 1.25, -0.6, 0, 0.1);
  s.weapon('bow', 0.2, 1.2 - d * 0.35, -0.6, 0, d * 0.7);
  if (d < 2) s.weapon('crossbow', 0.3, 1.07, 0.75, 0, Math.PI / 2);
  // The target, with rings.
  const target = new THREE.Group();
  [[0.42, 0xf4ead2], [0.3, 0xd83a2e], [0.18, 0xf4ead2], [0.08, 0xd83a2e]].forEach(([r, c], i) => {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08 + i * 0.015, 18), lambert(c));
    disc.rotation.x = Math.PI / 2;
    target.add(disc);
  });
  s.add(target, d === 2 ? 1.3 : 1.15, d === 2 ? 0.14 : 0.75, 0.2, d === 2 ? -1.4 : -0.15, Math.PI / 2 - 0.4, 0);
  const sign = new THREE.Group();
  const bow = weaponDisplay('longbow');
  bow.scale.setScalar(0.9);
  sign.add(bow);
  return sign;
}

/** A round plastered hut under a cone of teal shingles, with a round window, a bench and boots on it. */
function cobbler(s: Site): THREE.Object3D {
  const d = s.damage;
  const WALL = d === 2 ? 0xb9a583 : 0xe6d3ab;
  s.cyl(0.95, 1.0, 1.6, 14, WALL, 0, 0.8, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.45;
    s.box(0.08, 1.6, 0.06, DARK, Math.sin(a) * 0.98, 0.8, Math.cos(a) * 0.98, 0, a, 0);
  }
  // The hatch in front and its bench.
  s.box(0.8, 0.62, 0.06, HOLE, 0, 1.12, 0.96);
  s.box(0.92, 0.07, 0.1, DARK, 0, 1.46, 0.97);
  if (d < 2) s.box(1.2, 0.09, 0.42, PLANK, 0, 0.78, 1.12, 0, 0, d === 1 ? 0.07 : 0);
  else s.box(1.2, 0.09, 0.42, PLANK, 0.1, 0.4, 1.15, 0, 0, 0.6);
  // Shingles in two rings; some go at each hit, and the ones left hang lower.
  const gone = [[], [1, 6, 12], [0, 1, 3, 5, 6, 8, 9, 12, 13, 15, 17]][d];
  const n = 10;
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < n; i++) {
      if (gone.includes(ring * n + i)) continue;
      const top = ring ? 0.02 : 0.68;
      const geo = new THREE.CylinderGeometry(top, ring ? 0.72 : 1.32, ring ? 0.75 : 0.62, 2, 1, true, (i / n) * Math.PI * 2, (Math.PI * 2) / n);
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: shade(s.color, (i + ring) % 2 ? 1 : 0.82), side: THREE.DoubleSide, flatShading: true }));
      s.add(m, 0, ring ? 2.48 : 1.85, 0);
    }
  }
  // Rafters, seen through the gaps.
  for (let i = 0; i < 5; i++) {
    s.rafter((i / 5) * Math.PI * 2, 0.56, 2.1, 1.45, 0.8);
  }
  const pair = (id: 'runner' | 'sprint' | 'skates', x: number, y: number, z: number, ry: number) => {
    const b = bootDisplay(id);
    s.add(b, x, y + 0.42, z, 0, ry, 0);
  };
  if (d < 2) pair('sprint', -0.3, 0.83, 1.12, 0.3);
  if (d < 1) pair('skates', 0.3, 0.86, 1.12, -0.3);
  if (d > 0) s.hole(-0.72, 0.85, 0.68, -0.8, 0.26);
  if (d > 1) {
    s.hole(0.72, 0.95, 0.68, 0.8, 0.36);
    s.hole(0.98, 0.7, -0.2, Math.PI / 2 + 0.2, 0.3);
    s.hole(-0.7, 0.9, -0.72, Math.PI + 0.8, 0.36);
  }
  const sign = new THREE.Group();
  const boot = bootDisplay('sprint');
  boot.scale.setScalar(1.9);
  boot.position.y = 0.6;
  sign.add(boot);
  return sign;
}

/** A waypoint's signpost: a wooden post with boards that point along its four ways. A cross in its colour turns on top. */
function waypoint(s: Site): THREE.Object3D {
  const d = s.damage;
  const h = POST_HEIGHT - [0.25, 0.3, 0.9][d];
  s.cyl(0.07, 0.09, h, 7, WOOD, 0, h / 2, 0);
  for (let i = 0; i < 4 - [0, 1, 3][d]; i++) {
    // The post stands between two of the ways: each board points along one.
    const y = h - 0.25 - i * 0.24;
    const board = new THREE.Shape([[-0.12, -0.09], [0.5, -0.09], [0.66, 0], [0.5, 0.09], [-0.12, 0.09]].map(([x, z]) => new THREE.Vector2(x, z)));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(board, { depth: 0.05, bevelEnabled: false }), lambert(i % 2 ? PLANK : s.color));
    m.position.z = 0.06;
    const arm = new THREE.Group();
    arm.add(m);
    s.add(arm, 0, y, 0, 0, (i * Math.PI) / 2, d === 1 && i === 2 ? -0.5 : 0);
  }
  const sign = new THREE.Group();
  for (const turn of [0, Math.PI / 2]) {
    const bar = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), lambert(s.color));
    bar.scale.set(1, 0.35, 0.35);
    bar.rotation.y = turn;
    sign.add(bar);
  }
  return sign;
}

/** A teleporter's stone: a dark obelisk with bright runes, which breaks off at the second hit. A crystal turns on top. */
function teleporter(s: Site): THREE.Object3D {
  const d = s.damage;
  const h = POST_HEIGHT - [0.45, 0.45, 1.2][d];
  s.cyl(0.13, 0.24, h, 4, 0x3a4256, 0, h / 2, 0);
  for (let i = 0; i < [5, 3, 1][d]; i++) s.box(0.34 - i * 0.03, 0.05, 0.34 - i * 0.03, s.color, 0, 0.35 + i * 0.36, 0, 0, Math.PI / 4);
  const sign = new THREE.Group();
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), new THREE.MeshLambertMaterial({ color: s.color, emissive: 0x1a7fa8 }));
  crystal.scale.y = 1.5;
  sign.add(crystal);
  return sign;
}

/** The light on a teleporter that is linked to another (the game shows and moves it). */
function portal(): THREE.Object3D {
  const light = (r: number, h: number, sides: number, opacity: number) => {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, sides, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x3fd0ff, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    m.position.y = h / 2;
    return m;
  };
  const g = new THREE.Group();
  g.name = 'portal';
  g.add(light(WAYPOINT_RADIUS * 0.95, 1.1, 20, 0.16), light(WAYPOINT_RADIUS * 0.65, 2.3, 6, 0.2));
  g.visible = false;
  return g;
}

/** A small hangar: a round blue roof from the ground up, open in front, with a bike in the doorway, tyres outside and a little zeppelin for a sign. */
function hangar(s: Site): THREE.Object3D {
  const d = s.damage;
  const ribs = 11;
  const R = 1.05;
  // The roof is an arch of sheets in three rows; at each hit some come off.
  const gone = [[], [4, 18], [2, 4, 9, 13, 18, 19, 24, 29]][d];
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < ribs; i++) {
      if (gone.includes(row * ribs + i)) continue;
      const [a, b] = [i, i + 1].map((k) => (k / ribs) * Math.PI);
      const [x1, y1, x2, y2] = [Math.cos(a) * R, Math.sin(a) * R * 1.95, Math.cos(b) * R, Math.sin(b) * R * 1.95];
      const loose = d > 0 && (row * ribs + i) % 7 === 5 ? 0.25 : 0;
      s.box(0.05, Math.hypot(x2 - x1, y2 - y1) + 0.03, 0.58, (i + row) % 2 ? s.color : shade(s.color, 0.82), (x1 + x2) / 2, (y1 + y2) / 2 + 0.05, -0.62 + row * 0.6, 0, 0, -Math.atan2(x2 - x1, y2 - y1) + loose);
    }
  // The arches it rests on, front and back, seen through the gaps.
  for (const z of [-0.88, 0.0, 0.84])
    for (let i = 0; i < 8; i++) {
      const [a, b] = [i, i + 1].map((k) => (k / 8) * Math.PI);
      const [x1, y1, x2, y2] = [Math.cos(a) * R * 0.95, Math.sin(a) * R * 1.86, Math.cos(b) * R * 0.95, Math.sin(b) * R * 1.86];
      s.box(0.08, Math.hypot(x2 - x1, y2 - y1) + 0.04, 0.08, 0xc9d1d9, (x1 + x2) / 2, (y1 + y2) / 2, z, 0, 0, -Math.atan2(x2 - x1, y2 - y1));
    }
  // The back wall, in planks as high as the arch.
  for (let i = 0; i < 7; i++) {
    if ((d > 0 && i === 2) || (d > 1 && (i === 4 || i === 5))) continue;
    const x = -0.84 + i * 0.28;
    const h = Math.sqrt(1 - (x / R) ** 2) * R * 1.85;
    s.box(0.27, h, 0.06, i % 2 ? WOOD : shade(WOOD, 0.88), x, h / 2, -0.82);
  }
  // A workbench, a bike for sale and a stack of tyres.
  if (d < 2) s.box(0.5, 0.75, 1.1, PLANK, -0.62, 0.4, -0.15);
  const bike = buildBike().root;
  s.add(bike, 0.3, d === 2 ? 0.12 : 0, 0.45, 0, 0.25, d === 2 ? 1.35 : 0.16);
  for (let i = 0; i < 3 - d; i++) s.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.09, 8, 16), lambert(0x2b2b33)), -1.2, 0.1 + i * 0.18, 0.75, Math.PI / 2, 0, 0);
  if (d > 1) s.box(0.5, 0.05, 1.1, PLANK, -0.6, 0.15, 0.2, 0, 0, 0.3);
  const sign = new THREE.Group();
  const ship = buildZeppelin(s.color);
  ship.ladder.removeFromParent();
  for (const t of ship.tears) t.removeFromParent();
  ship.root.scale.setScalar(0.13);
  ship.root.position.y = -0.45;
  sign.add(ship.root);
  return sign;
}

const IRON = 0x3c3f46;
const BRASS = 0xd9a83a;

/**
 * A lightning rod: an iron pole on a stone footing, guyed by three wires, a brass point on top and a copper cable down
 * into the ground. A band in its colour turns around it. The part named 'charge' glows at the point once a storm has come by.
 */
function rod(s: Site): THREE.Object3D {
  const d = s.damage;
  const h = ROD_HEIGHT - [0, 0.5, 1.4][d];
  const pole = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, h - 0.6, 8), lambert(IRON));
  shaft.position.y = (h - 0.6) / 2;
  const point = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.6, 8), lambert(BRASS));
  point.position.y = h - 0.3;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lambert(BRASS));
  ball.position.y = h - 0.75;
  const charge = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.8, depthWrite: false }));
  charge.name = 'charge';
  charge.position.y = h - 0.2;
  charge.visible = false;
  pole.add(shaft, point, ball, charge);
  // Once hit, it bends a little more each time.
  s.add(pole, 0, 0, 0, 0, 0, [0, 0.08, 0.2][d]);
  s.cyl(0.3, 0.34, 0.25, 8, shade(STONE, 0.85), 0, 0.12, 0);
  // The copper cable down its side, into the ground.
  s.box(0.03, h * 0.8, 0.03, 0xb06a3a, 0.12, h * 0.4, 0);
  // Guy wires to three pegs; the second hit snaps one.
  for (let i = 0; i < 3; i++) {
    if (d === 2 && i === 1) continue;
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const top = h * 0.55;
    const out = 1.0;
    const len = Math.hypot(top, out);
    const wire = s.box(0.015, len, 0.015, 0x8a8a90, Math.sin(a) * out * 0.5, top / 2, Math.cos(a) * out * 0.5);
    wire.rotation.set(0, 0, 0);
    wire.rotateOnWorldAxis(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), -Math.atan2(out, top));
    s.box(0.08, 0.15, 0.08, DARK, Math.sin(a) * out, 0.07, Math.cos(a) * out);
  }
  // The turning band: a zigzag bolt on both sides.
  const sign = new THREE.Group();
  const bolt = new THREE.Shape([new THREE.Vector2(0.12, 0.45), new THREE.Vector2(-0.2, 0), new THREE.Vector2(0.02, 0), new THREE.Vector2(-0.12, -0.45), new THREE.Vector2(0.2, 0.05), new THREE.Vector2(-0.02, 0.05)]);
  const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(bolt, { depth: 0.04, bevelEnabled: false }), lambert(s.color));
  plate.position.set(0, 0, 0.12);
  const back = plate.clone();
  back.position.z = -0.16;
  sign.add(plate, back);
  return sign;
}

/** A market stall on four posts under a striped awning, with folded clothes and a hat stand on its counter, and a gold coin for a sign. */
function market(s: Site): THREE.Object3D {
  const d = s.damage;
  const CREAM = 0xfff3df;
  s.box(2.1, 0.12, 1.7, DARK, 0, 0.06, 0);
  // The counter: a hole at the first hit, its top slips down at the second.
  s.box(1.9, 0.9, 0.62, WOOD, 0, 0.55, 0.45);
  if (d < 2) s.box(2.0, 0.08, 0.74, 0xd9a55a, 0, 1.04, 0.45);
  else s.box(1.9, 0.08, 0.74, 0xd9a55a, 0.15, 0.75, 0.6, 0, 0, -0.35);
  if (d > 0) s.hole(-0.5, 0.6, 0.77, 0, 0.24);
  if (d > 1) s.hole(0.5, 0.5, 0.77, 0, 0.3);
  // Posts: a front one snaps at the second hit.
  for (const x of [-0.98, 0.98])
    for (const z of [-0.7, 0.75]) {
      if (d === 2 && x > 0 && z > 0) {
        s.box(0.12, 0.9, 0.12, DARK, x, 0.45, z);
        s.box(0.12, 1.5, 0.12, DARK, 1.3, 0.15, 1.05, 1.4, 0.4, 0);
      } else s.box(0.12, 2.55, 0.12, DARK, x, 1.28, z);
    }
  // The awning, violet and cream stripes sloping down to the front; stripes tear away hit by hit.
  const stripes = 8;
  const gone = [[], [2], [1, 2, 5, 7]][d];
  for (let i = 0; i < stripes; i++) {
    if (gone.includes(i)) continue;
    const x = -1.15 + (2.3 / stripes) * (i + 0.5);
    const sag = d === 2 && i > 4 ? 0.25 : 0;
    s.box(2.3 / stripes, 0.05, 1.85, i % 2 ? CREAM : s.color, x, 2.62 - sag, 0.08, 0.22 + sag, 0, 0);
    if (d < 2 || i % 3) {
      // The scalloped edge along the front.
      s.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 12, 1, false, 0, Math.PI), lambert(i % 2 ? CREAM : s.color)), x, 2.4 - sag * 2, 1.0, Math.PI / 2, Math.PI, 0);
    }
  }
  // Folded clothes on the counter (fewer after each hit), and a hat stand.
  const piles = [0xe85d4a, 0x3f8fd8, 0xffd23f, 0x5fd0c0].slice(0, 4 - d);
  piles.forEach((c, i) => s.box(0.3, 0.08, 0.24, c, -0.75 + i * 0.25, 1.12 + (i % 2) * 0.08, 0.4));
  if (d === 2) s.box(0.3, 0.06, 0.24, 0x3f8fd8, 0.6, 0.07, 1.2, 0, 0.7, 0);
  s.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6), lambert(DARK)), 0.7, 1.33, 0.4, 0, 0, d === 2 ? 0.8 : 0);
  // Whatever the market shows off stands here (filled by the view); not once the counter is broken.
  if (d < 2) {
    const display = new THREE.Group();
    display.name = 'display';
    s.add(display, 0, 1.7, 0.15);
  }
  const sign = new THREE.Group();
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 24), new THREE.MeshLambertMaterial({ color: 0xffcc33, emissive: 0x664400 }));
  coin.rotation.x = Math.PI / 2;
  const mark = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 18), new THREE.MeshLambertMaterial({ color: 0xffe680, emissive: 0x664400 }));
  mark.position.z = 0.04;
  sign.add(coin, mark);
  sign.position.y = 0.3;
  return sign;
}

export const PREVIEW = {
  ok: new THREE.MeshBasicMaterial({ color: 0x58e07a, transparent: true, opacity: 0.4, depthWrite: false }),
  no: new THREE.MeshBasicMaterial({ color: 0xff4a3d, transparent: true, opacity: 0.4, depthWrite: false }),
};

/** A see-through shack, to show where one would be built: green when it can be, red when it cannot. */
export function shackPreview(kind: ShackKind, monument?: MonumentLook): { group: THREE.Group; paint(ok: boolean): void } {
  const group = kind === 'monument' ? buildMonument(monument!, '') : buildShack(kind);
  group.getObjectByName('glints')?.removeFromParent();
  // An arrow on the ground in front tells which side is the front.
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 3));
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0.2, 1.8 + extraRoom({ kind, monument }));
  group.add(arrow);
  // A lightning rod shows how far it guards: a ring a little above the ground.
  if (kind === 'rod') {
    const ring = new THREE.Mesh(new THREE.RingGeometry(ROD_REACH - 0.15, ROD_REACH, 64));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.35;
    group.add(ring);
  }
  // A waypoint shows its paving, and the other three ways a road can leave.
  if (isWaypoint(kind)) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(WAYPOINT_RADIUS - 0.2, WAYPOINT_RADIUS, 32));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.2;
    group.add(ring);
    for (let i = 1; i < 4; i++) {
      const way = new THREE.Group();
      way.add(arrow.clone());
      way.rotation.y = (i * Math.PI) / 2;
      group.add(way);
    }
  }
  let shown: boolean | null = null;
  return {
    group,
    paint(ok) {
      if (ok === shown) return;
      shown = ok;
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.material = ok ? PREVIEW.ok : PREVIEW.no;
        o.castShadow = o.receiveShadow = false;
      });
    },
  };
}
