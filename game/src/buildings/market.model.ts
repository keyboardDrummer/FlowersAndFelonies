import * as THREE from 'three';
import { displayModel } from '../render/cosmetics';
import { COSMETICS } from '../sim/cosmetics';
import {
  BuildingModel,
  DARK,
  lambert,
  Site,
  WOOD,
} from './modelKit';

/** How long the counter shows one item. */
const SHOW_SECONDS = 4;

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

export const marketModel: BuildingModel = {
  build: market,
  loose: ['display'],
  // The counter shows off a different item every few seconds, turning slowly.
  animate(group, shack, time) {
    const display = group.getObjectByName('display');
    if (!display) return;
    const showing = (shack.id * 5 + 1 + Math.floor(time / SHOW_SECONDS)) % COSMETICS.length;
    if (display.userData.showing !== showing) {
      display.userData.showing = showing;
      display.clear();
      const m = displayModel(COSMETICS[showing].id);
      m.scale.setScalar(1.3);
      display.add(m);
    }
    display.rotation.y = time * 0.8;
    display.position.y = 1.7 + Math.sin(time * 2 + shack.id) * 0.06;
  },
};
