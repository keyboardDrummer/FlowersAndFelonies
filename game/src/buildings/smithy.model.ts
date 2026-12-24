import * as THREE from 'three';
import { weaponDisplay } from '../render/weapons';
import {
  BuildingModel,
  DARK,
  lambert,
  PLANK,
  shade,
  Site,
  STONE,
  WOOD,
} from './modelKit';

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

export const smithyModel: BuildingModel = {
  build: smithy,
};
