import * as THREE from 'three';
import { weaponDisplay } from '../render/weapons';
import {
  BuildingModel,
  Site,
  DARK,
  PLANK,
  WOOD,
  lambert,
  shade,
} from './modelKit';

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

export const bowyerModel: BuildingModel = {
  build: bowyer,
  signY: 3.75,
};
