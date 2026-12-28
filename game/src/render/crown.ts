import * as THREE from 'three';

/** A golden crown with coloured stones, standing on its own origin; it fits a player's head. Nobles wear it, and it tops their totem. */
const gold = new THREE.MeshLambertMaterial({ color: 0xffc933, emissive: 0xa86a00, emissiveIntensity: 0.55, side: THREE.DoubleSide });
const gems = [0xe0345c, 0x2ea8e0, 0x3fc46b].map((c) => new THREE.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.4 }));
const band = new THREE.CylinderGeometry(0.29, 0.26, 0.14, 24, 1, true);
const point = new THREE.ConeGeometry(0.085, 0.2, 4);
const ball = new THREE.SphereGeometry(0.035, 8, 6);
const gem = new THREE.OctahedronGeometry(0.045);
const POINTS = 6;

export function buildCrown(): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  add(band, gold, 0, 0.07, 0);
  for (let k = 0; k < POINTS; k++) {
    const a = (k / POINTS) * Math.PI * 2;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    add(point, gold, x * 0.28, 0.23, z * 0.28);
    add(ball, gold, x * 0.28, 0.35, z * 0.28);
    add(gem, gems[k % gems.length], x * 0.29, 0.08, z * 0.29);
  }
  return g;
}
