import * as THREE from 'three';
import {
  BuildingModel,
  lambert,
  shade,
  Site,
} from './modelKit';

const MARBLE = 0xf2eee2;
const GOLD = 0xe0b040;
const STONE_PALE = 0xd9d2c0;
const GLOW = 0xc77dff;
const glow = () => new THREE.MeshLambertMaterial({ color: GLOW, emissive: 0x6a2fa0 });

/** A little round temple: white columns around a pillar. The first hit takes a column and tilts the roof, the second takes the roof. A thunderbolt turns above it. */
function temple(s: Site): THREE.Object3D {
  const d = s.damage;
  s.cyl(1.3, 1.45, 0.18, 20, MARBLE, 0, 0.09, 0);
  s.cyl(0.34, 0.44, d === 2 ? 1.1 : 2.6, 7, STONE_PALE, 0, d === 2 ? 0.7 : 1.45, 0);
  for (let i = 0; i < 3; i++) if (d === 0 || i !== 1) s.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.06), glow()), Math.sin(i * 2.09) * 0.38, 0.95, Math.cos(i * 2.09) * 0.38, 0, i * 2.09, 0);
  // How much of each column is left.
  const left = [[1, 1, 1, 1, 1, 1], [1, 1, 0.3, 1, 1, 1], [0.55, 1, 0.15, 0.35, 0.8, 0.2]][d];
  left.forEach((part, i) => {
    const a = ((i + 0.5) / left.length) * Math.PI * 2;
    s.cyl(0.1, 0.12, 2.7 * part, 8, MARBLE, Math.sin(a) * 1.05, 0.15 + 1.35 * part, Math.cos(a) * 1.05);
  });
  if (d < 2) {
    const roof = new THREE.Group();
    const ledge = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.16, 20), lambert(GOLD));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.6, 20), lambert(MARBLE));
    cone.position.y = 0.37;
    roof.add(ledge, cone);
    s.add(roof, 0, 2.93, 0, 0, 0, d ? -0.07 : 0);
  }
  // Drums of the columns that fell.
  for (let i = 0; i < [0, 2, 6][d]; i++) {
    const a = i * 2.3 + 2.4;
    const r = 1.55 + (i % 3) * 0.15;
    s.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.5, 8), lambert(shade(MARBLE, i % 2 ? 0.85 : 1))), Math.sin(a) * r, 0.11, Math.cos(a) * r, Math.PI / 2, a * 1.7, 0);
  }
  const sign = new THREE.Group();
  const shape = new THREE.Shape([[0.25, 0.75], [-0.5, -0.1], [-0.08, -0.1], [-0.28, -0.75], [0.5, 0.15], [0.08, 0.15]].map(([x, y]) => new THREE.Vector2(x, y)));
  sign.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06), glow()));
  return sign;
}

/** The pillar of light over it while the gods are challenged. */
function beam(): THREE.Object3D {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 60, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: GLOW, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  m.name = 'beam';
  m.position.y = 34;
  m.visible = false;
  return m;
}

export const challengeTotemModel: BuildingModel = {
  build: temple,
  base: () => new THREE.CylinderGeometry(1.45, 1.5, 1.4, 20),
  signY: 4.5,
  lean: 0.4,
  extra: beam,
  lifeless: ['beam'],
  animate(group, shack, time) {
    const on = shack.challengeUntil !== undefined;
    const light = group.getObjectByName('beam');
    if (light) light.visible = on;
    const sign = group.getObjectByName('sign');
    if (sign && on) sign.rotation.y = time * 5;
  },
};
