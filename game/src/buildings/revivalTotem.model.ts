import * as THREE from 'three';
import { BuildingModel, shade, Site } from './modelKit';
import { REVIVER_LIVES } from './revivalTotem';

const STONE_BLUE = 0x7fa6b8;
const GLOW = 0x5ff0ff;
const spot = new THREE.Matrix4();
const glow = () => new THREE.MeshLambertMaterial({ color: GLOW, emissive: 0x1f9fb0 });

/** A pillar on a round step, cracked by the first hit and broken off by the second. A ring turns on top, like that of the ones in the wild. */
function totem(s: Site): THREE.Object3D {
  const d = s.damage;
  s.cyl(0.95, 1.05, 0.18, 16, shade(STONE_BLUE, 0.75), 0, 0.09, 0);
  s.cyl(0.7, 0.8, 0.16, 16, shade(STONE_BLUE, 0.9), 0, 0.26, 0);
  const high = d === 2 ? 0.9 : 1.5;
  s.cyl(d === 2 ? 0.34 : 0.28, 0.4, high, 7, STONE_BLUE, 0, 0.34 + high / 2, 0);
  for (let i = 0; i < 3; i++) if (d === 0 || i !== 1) s.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.05), glow()), Math.sin(i * 2.09) * 0.35, 0.95, Math.cos(i * 2.09) * 0.35, 0, i * 2.09, 0);
  if (d === 2) s.box(0.4, 0.3, 0.45, STONE_BLUE, 0.6, 0.48, 0.3, 0.4, 0.6, 0.2);
  const lives = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), glow(), REVIVER_LIVES);
  lives.name = 'lives';
  // (They move: what is measured of them once would hide them later.)
  lives.frustumCulled = false;
  s.add(lives, 0, 1.2, 0);
  const sign = new THREE.Group();
  sign.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 8, 24), glow()));
  sign.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), glow()));
  return sign;
}

export const revivalTotemModel: BuildingModel = {
  build: totem,
  base: () => new THREE.CylinderGeometry(1.05, 1.1, 1.4, 16),
  signY: 2.45,
  loose: ['lives'],
  lifeless: ['lives'],
  animate(group, shack, time) {
    const lives = group.getObjectByName('lives') as THREE.InstancedMesh | undefined;
    if (!lives) return;
    const left = shack.lives ?? REVIVER_LIVES;
    lives.count = left;
    for (let i = 0; i < left; i++) {
      const a = time * 1.1 + (i / left) * Math.PI * 2;
      lives.setMatrixAt(i, spot.makeTranslation(Math.sin(a) * 0.85, Math.sin(time * 2 + i) * 0.08, Math.cos(a) * 0.85));
    }
    lives.instanceMatrix.needsUpdate = true;
  },
};
