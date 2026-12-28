import * as THREE from 'three';
import {
  BuildingModel,
  DARK,
  lambert,
  shade,
  Site,
} from './modelKit';

const GOLD = 0xd9a520;

/** A fortune teller's stand: a glass ball on a draped table, under a pointed canopy on four poles. A moon turns on top. */
function crystalBall(s: Site): THREE.Object3D {
  const d = s.damage;
  for (let i = 0; i < 4; i++) {
    // The last hit takes one pole out.
    if (d === 2 && i === 1) continue;
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    s.cyl(0.05, 0.06, 2, 6, DARK, Math.sin(a) * 1.05, 1, Math.cos(a) * 1.05);
  }
  // The table under its cloth, with a golden hem.
  s.cyl(0.46, 0.62, 0.82, 10, s.color, 0, 0.41, 0);
  s.cyl(0.63, 0.65, 0.07, 10, GOLD, 0, 0.05, 0);
  s.cyl(0.16, 0.26, 0.14, 8, GOLD, 0, 0.88, 0);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), new THREE.MeshLambertMaterial({ color: 0xbfe6ff, emissive: d === 2 ? 0x1c2440 : 0x4a6fd0 }));
  glass.name = 'orb';
  s.add(glass, 0, 1.24, 0);
  if (d > 0) s.box(0.04, 0.4, 0.04, DARK, 0.12, 1.26, 0.33, 0, 0, 0.5);
  // The canopy: strips of cloth, some of which are torn off by every hit.
  const gone = [[], [2, 5], [0, 2, 3, 5, 6]][d];
  const n = 8;
  for (let i = 0; i < n; i++) {
    if (gone.includes(i)) continue;
    const geo = new THREE.CylinderGeometry(0.04, 1.35, 0.85, 1, 1, true, (i / n) * Math.PI * 2, (Math.PI * 2) / n);
    const color = i % 2 ? s.color : shade(0xe8dcff, d ? 0.8 : 1);
    s.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, flatShading: true })), 0, 2.4, 0);
  }
  const moon = new THREE.Shape();
  moon.absarc(0, 0, 0.3, 0.5, Math.PI * 2 - 0.5, false);
  moon.absarc(0.14, 0, 0.2, Math.PI * 2 - 0.8, 0.8, true);
  const sign = new THREE.Group();
  const crescent = new THREE.Mesh(new THREE.ExtrudeGeometry(moon, { depth: 0.08, bevelEnabled: false }), lambert(GOLD));
  crescent.position.z = -0.04;
  sign.add(crescent);
  return sign;
}

export const crystalBallModel: BuildingModel = {
  build: crystalBall,
  base: () => new THREE.CylinderGeometry(1.2, 1.25, 1.4, 12),
  signY: 3.2,
  loose: ['orb'],
  animate(group, _shack, time) {
    const orb = group.getObjectByName('orb');
    if (orb) orb.scale.setScalar(1 + 0.03 * Math.sin(time * 1.7));
  },
};
