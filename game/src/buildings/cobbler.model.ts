import * as THREE from 'three';
import { bootDisplay } from '../render/boots';
import type { Boot } from '../sim/boots';
import {
  BuildingModel,
  DARK,
  HOLE,
  PLANK,
  shade,
  Site,
} from './modelKit';

/** A round plastered hut under a cone of teal shingles, with a round window, a bench and boots on it. */
function cobbler(s: Site): THREE.Object3D {
  const d = s.damage;
  const WALL = d === 2 ? 0xb9a583 : 0xe6d3ab;
  s.cyl(0.95, 1.0, 1.6, 14, WALL, 0, 0.8, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.45;
    s.box(0.08, 1.6, 0.06, DARK, Math.sin(a) * 0.98, 0.8, Math.cos(a) * 0.98, 0, a, 0);
  }
  // The hatch in front and its bench.
  s.box(0.8, 0.62, 0.06, HOLE, 0, 1.12, 0.96);
  s.box(0.92, 0.07, 0.1, DARK, 0, 1.46, 0.97);
  if (d < 2) s.box(1.2, 0.09, 0.42, PLANK, 0, 0.78, 1.12, 0, 0, d === 1 ? 0.07 : 0);
  else s.box(1.2, 0.09, 0.42, PLANK, 0.1, 0.4, 1.15, 0, 0, 0.6);
  // Shingles in two rings; some go at each hit, and the ones left hang lower.
  const gone = [[], [1, 6, 12], [0, 1, 3, 5, 6, 8, 9, 12, 13, 15, 17]][d];
  const n = 10;
  for (let ring = 0; ring < 2; ring++) {
    for (let i = 0; i < n; i++) {
      if (gone.includes(ring * n + i)) continue;
      const top = ring ? 0.02 : 0.68;
      const geo = new THREE.CylinderGeometry(top, ring ? 0.72 : 1.32, ring ? 0.75 : 0.62, 2, 1, true, (i / n) * Math.PI * 2, (Math.PI * 2) / n);
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: shade(s.color, (i + ring) % 2 ? 1 : 0.82), side: THREE.DoubleSide, flatShading: true }));
      s.add(m, 0, ring ? 2.48 : 1.85, 0);
    }
  }
  // Rafters, seen through the gaps.
  for (let i = 0; i < 5; i++) {
    s.rafter((i / 5) * Math.PI * 2, 0.56, 2.1, 1.45, 0.8);
  }
  const pair = (id: Boot, x: number, y: number, z: number, ry: number) => {
    const b = bootDisplay(id);
    s.add(b, x, y + 0.42, z, 0, ry, 0);
  };
  if (d < 2) pair('sprint', -0.3, 0.83, 1.12, 0.3);
  if (d < 1) pair('skates', 0.3, 0.86, 1.12, -0.3);
  if (d > 0) s.hole(-0.72, 0.85, 0.68, -0.8, 0.26);
  if (d > 1) {
    s.hole(0.72, 0.95, 0.68, 0.8, 0.36);
    s.hole(0.98, 0.7, -0.2, Math.PI / 2 + 0.2, 0.3);
    s.hole(-0.7, 0.9, -0.72, Math.PI + 0.8, 0.36);
  }
  const sign = new THREE.Group();
  const boot = bootDisplay('sprint');
  boot.scale.setScalar(1.9);
  boot.position.y = 0.6;
  sign.add(boot);
  return sign;
}

export const cobblerModel: BuildingModel = {
  build: cobbler,
  base: () => new THREE.CylinderGeometry(1.08, 1.12, 1.4, 14),
};
