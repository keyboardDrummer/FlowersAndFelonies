import * as THREE from 'three';

/** A mushroom's model, standing on its own origin: a stalk under a spotted cap, in the colours of the forest floor, so that it does not stand out. */
const stalk = new THREE.CylinderGeometry(0.1, 0.14, 0.45, 10);
const cap = new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const under = new THREE.CircleGeometry(0.36, 16);
const spot = new THREE.SphereGeometry(0.055, 8, 6);
/** The colours of one that just came up, of one about to burst, and of one that did. */
const YOUNG = { stalk: new THREE.Color(0x8f8464), cap: new THREE.Color(0x6e6a3c), under: new THREE.Color(0x857a5a), spot: new THREE.Color(0x8c8658) };
const RIPE = { stalk: new THREE.Color(0xcbbd9a), cap: new THREE.Color(0x9a3f22), under: new THREE.Color(0xb9a883), spot: new THREE.Color(0xd9c9a0) };
const BURST = new THREE.Color(0x4a3a28);
type Part = keyof typeof YOUNG;

export interface MushroomModel {
  root: THREE.Group;
  /** Each mushroom has its own materials: how ripe it is and how well you see it differ. */
  mats: Record<Part, THREE.MeshLambertMaterial>;
}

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

/** Colours a mushroom: how ripe it is (0 to 1, or burst), and how clearly it shows (0 to 1). */
export function paintMushroom({ mats }: MushroomModel, ripe: number | 'burst', opacity: number) {
  for (const part of Object.keys(mats) as Part[]) {
    const mat = mats[part];
    if (ripe === 'burst') mat.color.copy(BURST);
    else mat.color.lerpColors(YOUNG[part], RIPE[part], ripe);
    mat.opacity = opacity;
  }
}

export function buildMushroom(): MushroomModel {
  const material = (side: THREE.Side = THREE.FrontSide) => new THREE.MeshLambertMaterial({ transparent: true, side });
  const mats = { stalk: material(), cap: material(), under: material(THREE.DoubleSide), spot: material() };
  const g = new THREE.Group();
  const s = new THREE.Mesh(stalk, mats.stalk);
  s.position.y = 0.225;
  const c = new THREE.Mesh(cap, mats.cap);
  c.position.y = 0.42;
  c.scale.y = 0.75;
  const u = new THREE.Mesh(under, mats.under);
  u.rotation.x = Math.PI / 2;
  u.position.y = 0.42;
  g.add(s, c, u);
  for (const [a, d] of SPOTS) {
    const m = new THREE.Mesh(spot, mats.spot);
    m.position.set(Math.sin(a) * Math.sin(d) * 0.36, 0.42 + Math.cos(d) * 0.36 * 0.75, Math.cos(a) * Math.sin(d) * 0.36);
    m.scale.y = 0.5;
    m.lookAt(m.position.x * 2, 0.42 + (m.position.y - 0.42) * 2, m.position.z * 2);
    g.add(m);
  }
  return { root: g, mats };
}
