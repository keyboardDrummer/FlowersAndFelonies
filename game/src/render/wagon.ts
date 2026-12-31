import * as THREE from 'three';
import type { BikeModel } from './bike';
import { mergeStatic } from './merge';

/** The wagon as a small three.js model, standing on the ground and pointing to +z: the middle of the bench is over the origin, the crates go behind it and the donkey is in front. */

/** Wheel radius. */
export const CART_WHEEL_R = 0.42;
/** How high the bodies of the two on the bench are lifted to sit. */
export const BENCH_LIFT = 0.68;
/** The floor of the wagon, and where its crates stand on it: two in a row, the first behind the bench. */
const FLOOR = 0.66;
export const crateSpot = (i: number) => new THREE.Vector3(i % 2 ? 0.31 : -0.31, FLOOR + 0.03, -0.72 - Math.floor(i / 2) * 0.6);

const WOOD = 0xa9713c;
const DARK_WOOD = 0x74481f;
const IRON = 0x3c3a40;
const COAT = 0x8d8478;
const PALE = 0xd8cfc0;
const MANE = 0x4a423c;

const mats = new Map<number, THREE.Material>();
const lambert = (color: number) => {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
};
function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, tilt = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  m.position.set(x, y, z);
  m.rotation.x = tilt;
  return m;
}

function wheel(x: number, z: number) {
  const w = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(CART_WHEEL_R - 0.05, 0.05, 6, 20), lambert(DARK_WOOD));
  rim.rotation.y = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), lambert(IRON));
  hub.rotation.z = Math.PI / 2;
  w.add(rim, hub);
  for (let i = 0; i < 4; i++) {
    const spoke = box(0.045, (CART_WHEEL_R - 0.05) * 2, 0.045, WOOD, 0, 0, 0);
    spoke.rotation.x = (i * Math.PI) / 4;
    w.add(spoke);
  }
  w.position.set(x, CART_WHEEL_R, z);
  return mergeStatic(w);
}

/** A leg that swings from the hip. */
function leg(x: number, z: number) {
  const g = new THREE.Group();
  g.add(box(0.13, 0.6, 0.14, COAT, 0, -0.3, 0), box(0.14, 0.1, 0.16, MANE, 0, -0.63, 0));
  g.position.set(x, 0.68, z);
  return mergeStatic(g);
}

export interface WagonModel extends BikeModel {
  /** The donkey's legs: each swings against the next. */
  legs: THREE.Object3D[];
}

export function buildWagon(): WagonModel {
  const root = new THREE.Group();
  const wheels = [wheel(0.76, -0.45), wheel(-0.76, -0.45), wheel(0.76, -1.95), wheel(-0.76, -1.95)];
  const legs = [leg(0.15, 2.1), leg(-0.15, 2.1), leg(-0.15, 1.35), leg(0.15, 1.35)];
  root.add(
    // The floor with its sides, and the axles.
    box(1.3, 0.06, 2.4, WOOD, 0, FLOOR, -1.0),
    box(0.06, 0.3, 2.0, WOOD, 0.65, FLOOR + 0.17, -1.2),
    box(0.06, 0.3, 2.0, WOOD, -0.65, FLOOR + 0.17, -1.2),
    box(1.3, 0.3, 0.06, DARK_WOOD, 0, FLOOR + 0.17, -2.2),
    box(1.44, 0.08, 0.08, DARK_WOOD, 0, CART_WHEEL_R, -0.45),
    box(1.44, 0.08, 0.08, DARK_WOOD, 0, CART_WHEEL_R, -1.95),
    box(0.12, 0.2, 1.7, DARK_WOOD, 0, 0.53, -1.2),
    // The bench, with a cushion and a board for the feet.
    box(1.3, 0.06, 0.4, DARK_WOOD, 0, 0.95, -0.05),
    box(1.2, 0.06, 0.34, 0x2f62d9, 0, 1.0, -0.05),
    box(0.06, 0.3, 0.3, DARK_WOOD, 0.55, 0.8, -0.05),
    box(0.06, 0.3, 0.3, DARK_WOOD, -0.55, 0.8, -0.05),
    box(1.3, 0.05, 0.45, WOOD, 0, 0.56, 0.38, -0.25),
    // The shafts, to either side of the donkey.
    box(0.06, 0.06, 2.1, DARK_WOOD, 0.36, 0.72, 1.2),
    box(0.06, 0.06, 2.1, DARK_WOOD, -0.36, 0.72, 1.2),
    box(0.78, 0.06, 0.06, DARK_WOOD, 0, 0.72, 0.6),
    // The donkey: body, belly, neck, head, muzzle, ears, mane and tail, and a collar.
    box(0.46, 0.48, 1.05, COAT, 0, 0.92, 1.72),
    box(0.4, 0.06, 0.9, PALE, 0, 0.67, 1.72),
    box(0.25, 0.62, 0.32, COAT, 0, 1.28, 2.26, 0.5),
    box(0.27, 0.28, 0.46, COAT, 0, 1.55, 2.52, 0.35),
    box(0.22, 0.2, 0.2, PALE, 0, 1.44, 2.78, 0.35),
    box(0.07, 0.36, 0.05, COAT, 0.1, 1.82, 2.36, -0.15),
    box(0.07, 0.36, 0.05, COAT, -0.1, 1.82, 2.36, -0.15),
    box(0.06, 0.6, 0.12, MANE, 0, 1.38, 2.1, 0.5),
    box(0.05, 0.45, 0.05, MANE, 0, 0.9, 1.15, 0.2),
    box(0.5, 0.56, 0.1, 0xb5402f, 0, 1.0, 2.12, 0.4),
    box(0.04, 0.05, 0.05, 0x1b1b1f, 0.14, 1.6, 2.6),
    box(0.04, 0.05, 0.05, 0x1b1b1f, -0.14, 1.6, 2.6),
    ...wheels,
    ...legs,
  );
  root.traverse((o) => (o.castShadow = true));
  mergeStatic(root, [...wheels, ...legs]);
  // (No pedals: what a bike has there does not show.)
  return { root, wheels, crank: new THREE.Group(), legs };
}
