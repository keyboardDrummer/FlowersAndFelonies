import * as THREE from 'three';
import { mergeStatic } from '../render/merge';
import {
  BuildingLook,
  BuildingModel,
  DARK,
  HOLE,
  lambert,
  PLANK,
  shade,
  STONE,
  WOOD,
} from './modelKit';

const MUD = 0x9c8262;
const STRAW = 0xc9a452;
/** No two next to each other should look the same: colors of the walls and the straw. */
const MUDS = [MUD, 0xad9676, 0x8a7360, 0xa88a5e];
const STRAWS = [STRAW, 0xb8924a, 0xd6b566];

/** A low hut of mud between crooked posts, with a sagging roof of straw, a patched wall, a stove pipe and a woodpile. 
 * One hit wrecks it, so it has no other states. They differ a bit: in color, and in what is on and around them. */
function hut({ id = 0 }: BuildingLook): THREE.Group {
  const [mud, straw] = [MUDS[id % MUDS.length], STRAWS[id % STRAWS.length]];
  const root = new THREE.Group();
  const put = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, lambert(color));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  // Its footing reaches into the ground.
  put(box(1.95, 1.4, 1.6), shade(STONE, 0.7), 0, -0.65, 0);
  put(box(1.75, 1.1, 1.4), mud, 0, 0.55, 0, 0, 0, 0.03);
  // The gables, under the roof: a prism with its edge up.
  put(new THREE.CylinderGeometry(1, 1, 1.36, 3).rotateX(-Math.PI / 2).scale(0.98, 0.44, 1), shade(mud, 0.9), 0, 1.29, 0);
  for (const [x, z, lean] of [[-0.88, 0.7, 0.05], [0.88, 0.7, -0.07], [-0.88, -0.7, 0.08], [0.88, -0.7, -0.04]]) put(new THREE.CylinderGeometry(0.05, 0.07, 1.06, 6), WOOD, x, 0.52, z, 0, 0, lean);
  // The door, ajar, and a window that is half boarded up.
  put(box(0.5, 0.86, 0.04), HOLE, -0.32, 0.46, 0.72);
  put(box(0.48, 0.84, 0.05), shade(WOOD, 0.8), -0.52, 0.45, 0.9, 0, -0.9, 0.04);
  put(box(0.36, 0.3, 0.04), HOLE, 0.42, 0.7, 0.72);
  put(box(0.5, 0.09, 0.05), PLANK, 0.42, 0.72, 0.75, 0, 0, 0.35);
  // A patch of planks on the side.
  if (id % 5 < 3) for (let i = 0; i < 3; i++) put(box(0.05, 0.13, 0.75), i % 2 ? PLANK : shade(PLANK, 0.8), 0.9, 0.42 + i * 0.16, -0.15, 0.06 * (i - 1), 0, 0.03);
  // Layers of straw on both sides, each a bit askew, that sag towards the eaves.
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const [x, y, slope] = [[0.95, 1.16, 0.5], [0.62, 1.39, 0.68], [0.26, 1.7, 0.78]][i];
      put(box(0.62, 0.16, 1.95 - i * 0.08), i % 2 ? straw : shade(straw, 0.84), side * x, y - (side > 0 ? 0.05 : 0), 0, 0, 0.03 * side * (i - 1), -side * slope);
    }
  put(new THREE.CylinderGeometry(0.13, 0.13, 1.9, 7), shade(straw, 0.7), 0, 1.87, 0, Math.PI / 2 + 0.05, 0, 0);
  // The stove pipe.
  if (id % 3 < 2) {
    const z = id % 2 ? 0.3 : -0.45;
    put(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 7), 0x4b4d52, 0.55, 1.85, z, 0, 0, -0.14);
    put(new THREE.ConeGeometry(0.15, 0.12, 7), 0x3a3c40, 0.61, 2.3, z, 0, 0, -0.14);
  }
  // Firewood along the other side.
  if (id % 2 === 0) for (let i = 0; i < 5; i++) put(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6), i % 2 ? WOOD : DARK, -1.02, 0.09 + (i > 2 ? 0.13 : 0), -0.4 + (i > 2 ? (i - 3) * 0.16 + 0.08 : i * 0.16), 0, 0, Math.PI / 2 - 0.05);
  mergeStatic(root);
  return root;
}

export const hovelModel: BuildingModel = { whole: hut };
