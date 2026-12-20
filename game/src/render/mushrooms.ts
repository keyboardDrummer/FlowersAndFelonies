import * as THREE from 'three';

/** A mushroom's model, standing on its own origin: a white stalk under a bright red cap with white spots, about knee-high. */
const stalk = new THREE.CylinderGeometry(0.1, 0.14, 0.45, 10);
const cap = new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const under = new THREE.CircleGeometry(0.36, 16);
const spot = new THREE.SphereGeometry(0.055, 8, 6);
const stalkMat = new THREE.MeshLambertMaterial({ color: 0xf4efe4 });
const capMat = new THREE.MeshLambertMaterial({ color: 0xe8262c, emissive: 0xe8262c, emissiveIntensity: 0.35 });
const underMat = new THREE.MeshLambertMaterial({ color: 0xe9dcc2, side: THREE.DoubleSide });
const spotMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.3 });
/** What a rotten one turns into. */
export const ROTTEN_MAT = new THREE.MeshLambertMaterial({ color: 0x5a4630 });

/** Spots on the cap: (angle around, angle down from the top). */
const SPOTS: [number, number][] = [
  [0, 0.15],
  [0.9, 0.7],
  [2.2, 0.55],
  [3.3, 0.85],
  [4.4, 0.5],
  [5.5, 0.8],
  [1.6, 1.15],
  [3.9, 1.2],
  [5.9, 1.25],
];

export function buildMushroom(): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Mesh(stalk, stalkMat);
  s.position.y = 0.225;
  const c = new THREE.Mesh(cap, capMat);
  c.position.y = 0.42;
  c.scale.y = 0.75;
  const u = new THREE.Mesh(under, underMat);
  u.rotation.x = Math.PI / 2;
  u.position.y = 0.42;
  g.add(s, c, u);
  for (const [a, d] of SPOTS) {
    const m = new THREE.Mesh(spot, spotMat);
    m.position.set(Math.sin(a) * Math.sin(d) * 0.36, 0.42 + Math.cos(d) * 0.36 * 0.75, Math.cos(a) * Math.sin(d) * 0.36);
    m.scale.y = 0.5;
    m.lookAt(m.position.x * 2, 0.42 + (m.position.y - 0.42) * 2, m.position.z * 2);
    g.add(m);
  }
  return g;
}
