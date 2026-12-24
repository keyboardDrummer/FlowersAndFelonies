import * as THREE from 'three';
import { buildBike } from '../render/bike';
import { buildZeppelin } from '../render/zeppelin';
import {
  BuildingModel,
  lambert,
  PLANK,
  shade,
  Site,
  WOOD,
} from './modelKit';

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

export const vehicleShopModel: BuildingModel = {
  build: hangar,
  signY: 3.3,
};
