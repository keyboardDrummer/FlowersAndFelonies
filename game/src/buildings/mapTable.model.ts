import * as THREE from 'three';
import {
  BuildingModel,
  DARK,
  lambert,
  PLANK,
  shade,
  Site,
  WOOD,
} from './modelKit';

const PARCHMENT = 0xe6cf98;
const LAND = 0x7fae62;
const WATER = 0x5b9bc4;
const RED = 0xd0342c;
/** How high the table top is. */
const TOP = 0.86;

/** A flat patch on the map, along these points (x, z). */
function patch(color: number, points: [number, number][]): THREE.Mesh {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  return new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), lambert(color));
}

/** A big map spread out on a sturdy table, with an island, a river, roads and pins on it. A red pin turns above it. */
function mapTable(s: Site): THREE.Object3D {
  const d = s.damage;
  for (const [x, z] of [[-0.82, -0.55], [0.82, -0.55], [-0.82, 0.55], [0.82, 0.55]]) {
    // The last hit takes one leg out.
    if (d === 2 && x > 0 && z > 0) continue;
    s.box(0.13, TOP - 0.05, 0.13, WOOD, x, (TOP - 0.05) / 2, z);
  }
  for (const z of [-0.55, 0.55]) s.box(1.6, 0.1, 0.06, DARK, 0, TOP - 0.16, z);
  for (const x of [-0.82, 0.82]) s.box(0.06, 0.1, 1.06, DARK, x, TOP - 0.16, 0);
  // The top: planks, some of which every hit breaks out.
  const gone = [[], [4], [0, 4]][d];
  for (let i = 0; i < 5; i++) if (!gone.includes(i)) s.box(2, 0.07, 0.27, i % 2 ? PLANK : shade(PLANK, 0.88), 0, TOP, -0.56 + i * 0.28, 0, d && i === 1 ? 0.06 : 0, 0);

  // The map, askew after a hit, with its ends curling up.
  const map = new THREE.Group();
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.02, 1.08), lambert(d ? shade(PARCHMENT, 0.85) : PARCHMENT));
  const on = (m: THREE.Object3D, y: number) => {
    m.position.y = y;
    map.add(m);
  };
  on(sheet, 0);
  on(patch(WATER, [[-0.7, -0.44], [0.7, -0.44], [0.7, 0.44], [-0.7, 0.44]]), 0.014);
  on(patch(LAND, [[-0.56, -0.1], [-0.44, -0.32], [-0.12, -0.36], [0.16, -0.3], [0.44, -0.35], [0.6, -0.12], [0.52, 0.14], [0.56, 0.3], [0.24, 0.37], [-0.04, 0.3], [-0.34, 0.36], [-0.52, 0.18]]), 0.02);
  on(patch(shade(LAND, 0.72), [[0.2, -0.24], [0.42, -0.26], [0.5, -0.1], [0.34, -0.02], [0.18, -0.1]]), 0.025);
  on(patch(WATER, [[-0.14, -0.36], [-0.08, -0.36], [0.02, -0.08], [-0.05, 0.1], [0.02, 0.31], [-0.05, 0.3], [-0.11, 0.1], [-0.05, -0.08]]), 0.026);
  // The road between two towns.
  on(patch(0xf3e3bd, [[-0.37, 0.08], [-0.35, 0.04], [0.37, 0.14], [0.36, 0.18]]), 0.03);
  for (const side of [-1, 1]) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.1, 9).rotateX(Math.PI / 2), lambert(shade(PARCHMENT, 0.9)));
    roll.position.set(side * 0.82, 0.035, 0);
    map.add(roll);
  }
  for (const [x, z, color] of [[-0.36, 0.06, RED], [0.36, 0.16, 0x2f62c9], [0.1, -0.2, RED]]) {
    if (d === 2 && x > 0) continue;
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5), lambert(DARK));
    pin.position.set(x, 0.09, z);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), lambert(color));
    head.position.set(x, 0.17, z);
    map.add(pin, head);
  }
  s.add(map, 0, TOP + 0.05, 0, 0, [0, 0.07, -0.14][d], 0);

  const sign = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), lambert(RED));
  const point = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.36, 16).rotateX(Math.PI), lambert(RED));
  point.position.y = -0.27;
  const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.41, 14).rotateX(Math.PI / 2), lambert(0xffffff));
  sign.add(head, point, eye);
  return sign;
}

export const mapTableModel: BuildingModel = {
  build: mapTable,
  base: () => new THREE.CylinderGeometry(1.2, 1.25, 1.4, 12),
  signY: 2.1,
};
