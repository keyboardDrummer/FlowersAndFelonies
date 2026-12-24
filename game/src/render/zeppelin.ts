import * as THREE from 'three';
import {
  GONDOLA_HALF,
  GONDOLA_RAIL,
  GONDOLA_UNDER,
  GONDOLA_WIDE,
  HULL_HALF,
  HULL_RADIUS,
  HULL_UP,
  ZEPPELIN_HEIGHT,
} from '../sim/zeppelin';
import { mergeStatic } from './merge';

/**
 * The zeppelin as a three.js model, its deck at the origin and its nose to +z: a hull striped in its owner's colour with
 * gold trim and the owner's name on both sides, and under it an open gondola with a wheel, two propellers and a rope ladder.
 */

const GOLD = 0xe6b23c;
const CREAM = 0xfff3df;
const WOOD = 0x8a5a2e;
const DARK = 0x4a3020;
const ROPE = 0xd8c39a;

const mats = new Map<number, THREE.Material>();
const lambert = (color: number) => {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
};
const HOLE_MAT = new THREE.MeshBasicMaterial({ color: 0x17100b, side: THREE.DoubleSide });
const GORES = 16;

export interface ZeppelinModel {
  root: THREE.Group;
  /** Hangs from the deck to the ground: ZEPPELIN_HEIGHT long. */
  ladder: THREE.Object3D;
  propellers: THREE.Object3D[];
  /** Tears in the hull, shown one by one as it is hit. */
  tears: THREE.Object3D[];
  /** Makes the hull see-through, for whoever is aboard: the camera is often right in it. */
  fade(on: boolean): void;
  dispose(): void;
}

/** A point on the hull: `a` around it (0: the top, positive to its left, +x), `f` along it (-1 to 1). */
function onHull(a: number, f: number, out = 1.01): THREE.Vector3 {
  const r = HULL_RADIUS * Math.sqrt(1 - f * f) * out;
  return new THREE.Vector3(Math.sin(a) * r, HULL_UP + Math.cos(a) * r, f * HULL_HALF);
}

function hullGeometry(color: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, GORES * 2, 20).toNonIndexed();
  geo.rotateX(Math.PI / 2);
  geo.scale(HULL_RADIUS, HULL_RADIUS, HULL_HALF);
  geo.computeVertexNormals();
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const main = new THREE.Color(color);
  const cream = new THREE.Color(CREAM);
  const gold = new THREE.Color(GOLD);
  for (let i = 0; i < pos.count; i += 3) {
    // One colour a triangle, from where its middle is.
    const mid = (g: (j: number) => number) => (g(i) + g(i + 1) + g(i + 2)) / 3;
    const a = Math.atan2(mid((j) => pos.getX(j)), mid((j) => pos.getY(j)));
    const along = Math.abs(mid((j) => pos.getZ(j))) / HULL_HALF;
    const c = along > 0.93 ? gold : Math.floor(((a + Math.PI) / (Math.PI * 2)) * GORES) % 2 ? main : cream;
    for (let j = i; j < i + 3; j++) c.toArray(colors, j * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Smooth shading all the same.
  const n = geo.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i) / HULL_RADIUS ** 2, pos.getY(i) / HULL_RADIUS ** 2, pos.getZ(i) / HULL_HALF ** 2).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

/** The owner's name on a band along one side of the hull. */
function nameBand(name: string, side: number, color: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff3df';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = '#e6b23c';
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillRect(0, 178, 1024, 14);
  ctx.font = 'bold 130px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#4a3020';
  ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  ctx.strokeText(name, 512, 100, 960);
  ctx.fillText(name, 512, 100, 960);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1, 20, 4);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    // Read from outside, left to right runs toward the tail on one side and toward the nose on the other.
    const p = onHull(side * (Math.PI / 2 - pos.getY(i) * 0.62), -side * pos.getX(i) * 1.15);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map }));
}

export function buildZeppelin(color: number, name = ''): ZeppelinModel {
  const root = new THREE.Group();
  const fixed = new THREE.Group();
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, c: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, lambert(c));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, parent: THREE.Object3D = fixed) =>
    add(parent, new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);

  // The hull, with everything on it that fades along.
  const hull = new THREE.Group();
  const skin = new THREE.Mesh(hullGeometry(color), new THREE.MeshLambertMaterial({ vertexColors: true }));
  skin.position.y = HULL_UP;
  hull.add(skin);
  const fading: THREE.MeshLambertMaterial[] = [skin.material];
  if (name) for (const side of [1, -1]) {
    const band = nameBand(name, side, color);
    fading.push(band.material);
    hull.add(band);
  }
  const finMat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  const edgeMat = new THREE.MeshLambertMaterial({ color: GOLD });
  fading.push(finMat, edgeMat);
  const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(2.9, 0), new THREE.Vector2(0.4, 2.3), new THREE.Vector2(-0.7, 2.3)]);
  const finGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
  finGeo.rotateY(-Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Group();
    const m = new THREE.Mesh(finGeo, finMat);
    m.position.set(0.06, 0.9, -6.4);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 1.2), edgeMat);
    edge.position.set(0, 3.2, -6.55);
    fin.add(m, edge);
    fin.position.y = HULL_UP;
    fin.rotation.z = (i * Math.PI) / 2;
    hull.add(fin);
  }
  root.add(hull);
  const tears = Array.from({ length: 8 }, (_, i) => {
    const t = new THREE.Mesh(new THREE.CircleGeometry(0.32 + (i % 3) * 0.12, 6), HOLE_MAT);
    // Mostly low on the flanks, where the arrows come from.
    const a = (i % 2 ? 1 : -1) * (1.95 + (i % 3) * 0.35);
    const f = -0.7 + ((i * 0.37) % 1) * 1.4;
    t.position.copy(onHull(a, f, 1.03));
    t.lookAt(onHull(a, f, 2));
    t.visible = false;
    root.add(t);
    return t;
  });

  // The gondola: a boat-like basket with a gold rail.
  const w = GONDOLA_WIDE;
  const l = GONDOLA_HALF;
  box(w * 2, 0.14, l * 2, WOOD, 0, -0.07, 0);
  box(w * 1.5, GONDOLA_UNDER - 0.1, l * 1.7, DARK, 0, -GONDOLA_UNDER / 2 - 0.05, 0);
  for (const s of [1, -1]) {
    box(0.08, GONDOLA_RAIL, l * 2, WOOD, s * w, GONDOLA_RAIL / 2, 0);
    box(0.09, 0.16, l * 2, color, s * (w + 0.01), GONDOLA_RAIL * 0.55, 0);
    box(0.15, 0.08, l * 2 + 0.1, GOLD, s * w, GONDOLA_RAIL, 0);
    box(w * 2, GONDOLA_RAIL, 0.08, WOOD, 0, GONDOLA_RAIL / 2, s * l);
    box(w * 2 + 0.1, 0.08, 0.15, GOLD, 0, GONDOLA_RAIL, s * l);
    // Ropes up into the hull.
    for (const z of [l, 0.75, -0.75, -l]) {
      const top = 1.9;
      const lean = Math.atan2(0.5, top);
      add(fixed, new THREE.CylinderGeometry(0.03, 0.03, Math.hypot(top, 0.5), 5), ROPE, s * (w + 0.25), GONDOLA_RAIL + top / 2, z, 0, 0, -s * lean);
    }
    // Engines on arms.
    box(1, 0.1, 0.2, DARK, s * (w + 0.45), 0.3, -1.5);
    add(fixed, new THREE.CylinderGeometry(0.24, 0.2, 0.9, 10), GOLD, s * (w + 0.95), 0.3, -1.5, Math.PI / 2);
  }
  // The wheel, on its stand.
  box(0.12, 0.85, 0.12, DARK, 0, 0.42, l - 0.3);
  add(fixed, new THREE.TorusGeometry(0.3, 0.045, 6, 18), WOOD, 0, 1, l - 0.38);
  for (let i = 0; i < 4; i++) box(0.03, 0.78, 0.03, WOOD, 0, 1, l - 0.38, 0, 0, (i * Math.PI) / 4);
  add(fixed, new THREE.SphereGeometry(0.07, 8, 6), GOLD, 0, 1, l - 0.42);
  // Lanterns at the bow.
  for (const s of [1, -1]) add(fixed, new THREE.SphereGeometry(0.12, 8, 6), 0xfff2b0, s * w, GONDOLA_RAIL + 0.18, l);
  root.add(fixed);
  mergeStatic(fixed);

  const propellers = [1, -1].map((s) => {
    const p = new THREE.Group();
    for (let i = 0; i < 2; i++) box(0.14, 1.3, 0.04, DARK, 0, 0, 0, 0, 0.35, (i * Math.PI) / 2, p);
    p.position.set(s * (w + 0.95), 0.3, -2.02);
    root.add(p);
    return p;
  });

  const ladder = new THREE.Group();
  for (const s of [1, -1]) box(0.04, ZEPPELIN_HEIGHT, 0.04, ROPE, s * 0.22, -ZEPPELIN_HEIGHT / 2, 0, 0, 0, 0, ladder);
  for (let y = 0.4; y < ZEPPELIN_HEIGHT; y += 0.4) box(0.5, 0.05, 0.07, WOOD, 0, -y, 0, 0, 0, 0, ladder);
  mergeStatic(ladder);
  root.add(ladder);

  root.traverse((o) => (o.castShadow = true));
  return {
    root,
    ladder,
    propellers,
    tears,
    fade(on) {
      for (const m of fading) {
        if (m.transparent === on) continue;
        m.transparent = on;
        m.opacity = on ? 0.13 : 1;
        m.depthWrite = !on;
        m.needsUpdate = true;
      }
    },
    dispose() {
      for (const m of fading) {
        m.map?.dispose();
        m.dispose();
      }
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}
