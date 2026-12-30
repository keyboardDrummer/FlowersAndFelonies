import * as THREE from 'three';
import {
  BuildingModel,
  DARK,
  HOLE,
  lambert,
  shade,
  Site,
  WOOD,
} from './modelKit';

const WIDE = 3.1;
const DEEP = 2.9;
const WALL = 1.65;
const TRIM = 0xf0e6d2;
const HAY = 0xd9b44a;
const ROOF = 0x5d4a42;

/** A red barn with white beams, a roof that bends halfway down, an open door, and hay and a trough in front of it. */
function barn(s: Site): THREE.Object3D {
  const d = s.damage;
  const front = DEEP / 2;
  s.box(WIDE, WALL, DEEP, s.color, 0, WALL / 2, 0);
  // The gable, as wide as the walls at its foot, in the shape of the roof.
  const shape = new THREE.Shape([[-WIDE / 2, 0], [WIDE / 2, 0], [1.1, 0.85], [0, 1.35], [-1.1, 0.85]].map(([x, y]) => new THREE.Vector2(x, y)));
  s.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: DEEP - 0.04, bevelEnabled: false }), lambert(shade(s.color, 0.92))), 0, WALL, -front + 0.02);
  // The roof: steep below, flat above. Hits tear planks out of it.
  const planks = 6;
  for (const side of [-1, 1])
    for (let i = 0; i < planks; i++) {
      const k = side > 0 ? i : (i + 2) % planks;
      if ([[], [3], [0, 2, 3]][d].includes(k)) continue;
      const z = -front - 0.12 + ((DEEP + 0.24) / planks) * (i + 0.5);
      const color = i % 2 ? ROOF : shade(ROOF, 0.86);
      s.box(1.02, 0.09, 0.51, color, side * 1.36, WALL + 0.42, z, 0, 0, -side * 1.08);
      s.box(1.28, 0.09, 0.51, color, side * 0.57, WALL + 1.16, z, 0, 0, -side * 0.43);
    }
  // The door, wide open, and its white frame.
  s.box(1.3, 1.45, 0.04, HOLE, 0, 0.73, front + 0.01);
  for (const x of [-0.7, 0.7]) s.box(0.1, 1.5, 0.08, TRIM, x, 0.75, front + 0.03);
  s.box(1.5, 0.1, 0.08, TRIM, 0, 1.52, front + 0.03);
  for (const side of [-1, 1]) {
    if (d > 1 && side > 0) continue;
    // Each half of it stands folded back, with a cross on it.
    s.box(0.62, 1.4, 0.06, shade(s.color, 0.85), side * 1.08, 0.73, front + 0.07);
    for (const lean of [-1, 1]) s.box(0.07, 1.42, 0.03, TRIM, side * 1.08, 0.73, front + 0.12, 0, 0, lean * 0.4);
  }
  // The hatch of the hayloft, with hay sticking out.
  s.box(0.6, 0.52, 0.04, HOLE, 0, WALL + 0.5, front + 0.01);
  s.box(0.5, 0.2, 0.2, HAY, 0, WALL + 0.36, front + 0.06, 0.2);
  for (const x of [-WIDE / 2, WIDE / 2]) for (const z of [-front, front]) s.box(0.12, WALL, 0.12, TRIM, x, WALL / 2, z);
  if (d > 0) s.hole(WIDE / 2 + 0.01, 0.9, 0.3, Math.PI / 2, 0.36);
  if (d > 1) s.hole(-WIDE / 2 - 0.01, 1, -0.5, -Math.PI / 2, 0.42);
  // Bales of hay beside the door, and a trough with water.
  s.box(0.62, 0.42, 0.46, HAY, 1.2, 0.21, front + 0.5, 0, 0.3);
  if (d < 2) s.box(0.58, 0.4, 0.44, shade(HAY, 0.9), 1.14, 0.62, front + 0.48, 0, -0.15);
  s.box(0.95, 0.3, 0.4, WOOD, -1.2, 0.2, front + 0.5, 0, -0.1);
  s.box(0.82, 0.04, 0.28, 0x5fb4d8, -1.2, 0.35, front + 0.5, 0, -0.1);
  // A horseshoe above it, that brings luck.
  const sign = new THREE.Group();
  const shoe = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 6, 16, Math.PI * 1.5), lambert(0xc9ccd4));
  shoe.rotation.z = -Math.PI / 4;
  shoe.position.y = 0.42;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), lambert(DARK));
  sign.add(shoe, pole);
  return sign;
}

export const stableModel: BuildingModel = {
  build: barn,
  base: () => new THREE.BoxGeometry(WIDE + 0.15, 1.4, DEEP + 0.15),
  signY: WALL + 1.6,
  // It is wide: leaning as far as a shack, one side would come off the ground.
  lean: 0.4,
};
