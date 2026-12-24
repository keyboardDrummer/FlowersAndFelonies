import * as THREE from 'three';
import {
  add,
  fromHeading,
  scale,
  v,
  Vec2,
  wrap,
} from '../sim/math';
import { ROAD_HALF_WIDTH } from '../sim/roads';
import { WAYPOINT_RADIUS } from '../sim/shacks';
import { World } from '../sim/world';

/**
 * Roads as strips of packed earth with worn wheel tracks and pebbled edges, and the paved circles of waypoints, laid over
 * the ground (and bridges). Both are made around their first point, so they can be drawn on the near side of the map.
 */

/** Drawn this far above the ground, which is a little coarser as drawn than as walked on. */
const LIFT = 0.06;
const EARTH = new THREE.Color(0xb08f5f);
const TRACK = new THREE.Color(0x93744a);
const EDGE = new THREE.Color(0x8d8270);
const PAVING = new THREE.Color(0xa9a294);
const JOINT = new THREE.Color(0x7d776b);
const DARK_PAVING = new THREE.Color(0x4a5266);
const RUNE = new THREE.Color(0x3fd0ff);

const layer = (order: number) =>
  new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order * 2 });
const roadMat = layer(2);
const paveMat = layer(4);

/** A number from 0 to 1 that is always the same for a spot. */
const speckle = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Where the strip has corners: from edge to edge. */
const ACROSS = [-1, -0.82, -0.5, -0.2, 0.2, 0.5, 0.82, 1];

/** The ground a road covers: along these points (not wrapped), as seen from the first one. */
export function roadGeometry(w: World, points: Vec2[]): THREE.BufferGeometry {
  const fine: Vec2[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
    for (let k = 0; k < n; k++) fine.push(v(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n));
  }
  fine.push(points[points.length - 1]);
  const o = points[0];
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const c = new THREE.Color();
  fine.forEach((p, i) => {
    const a = fine[Math.max(0, i - 2)];
    const b = fine[Math.min(fine.length - 1, i + 2)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const side = v(-(b.z - a.z) / l, (b.x - a.x) / l);
    ACROSS.forEach((k, j) => {
      const rough = Math.abs(k) === 1 ? 0.88 + 0.2 * speckle(p.x + k, p.z) : 1;
      const q = add(p, scale(side, k * rough * ROAD_HALF_WIDTH));
      pos.push(q.x - o.x, w.groundAt(wrap(q)) + LIFT, q.z - o.z);
      c.copy(Math.abs(k) > 0.8 ? EDGE : Math.abs(k) === 0.5 ? TRACK : EARTH).multiplyScalar(0.88 + 0.24 * speckle(q.x, q.z));
      col.push(c.r, c.g, c.b);
      if (i === 0 || j === 0) return;
      const m = ACROSS.length;
      const at = i * m + j;
      index.push(at - m - 1, at - m, at - 1, at - 1, at - m, at);
    });
  });
  return finish(pos, col, index);
}

/** The paved circle of a waypoint (or a town square, which is wider), or the dark one with bright rings of a teleporter. */
export function pavingGeometry(w: World, at: Vec2, teleporter = false, radius = WAYPOINT_RADIUS): THREE.BufferGeometry {
  const pos: number[] = [0, w.groundAt(at) + LIFT * 1.4, 0];
  const [stone, joint] = teleporter ? [DARK_PAVING, RUNE] : [PAVING, JOINT];
  const col: number[] = [stone.r, stone.g, stone.b];
  const index: number[] = [];
  const c = new THREE.Color();
  const around = 24;
  const rings = [0.3, 0.38, 0.65, 0.72, 0.95, 1];
  rings.forEach((r, i) => {
    for (let k = 0; k < around; k++) {
      const q = scale(fromHeading((k / around) * Math.PI * 2), r * radius);
      pos.push(q.x, w.groundAt(wrap(add(at, q))) + LIFT * 1.4, q.z);
      // Rings of flagstones: light, with darker joints between them.
      c.copy(i % 2 ? joint : stone).multiplyScalar(0.85 + 0.25 * speckle(at.x + q.x, at.z + q.z));
      col.push(c.r, c.g, c.b);
      const next = (k + 1) % around;
      const here = 1 + i * around;
      if (i === 0) index.push(0, here + k, here + next);
      else index.push(here - around + k, here + k, here + next, here - around + k, here + next, here - around + next);
    }
  });
  return finish(pos, col, index);
}

function finish(pos: number[], col: number[], index: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
};
export const roadMesh = (w: World, points: Vec2[]) => mesh(roadGeometry(w, points), roadMat);
export const pavingMesh = (w: World, at: Vec2, teleporter: boolean, radius?: number) => mesh(pavingGeometry(w, at, teleporter, radius), paveMat);
