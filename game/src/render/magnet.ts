import * as THREE from 'three';

/** The coin magnet of telekleptomania: a big red horseshoe magnet, standing on its bend with both poles up; it fits on a player's head. */
const red = new THREE.MeshLambertMaterial({ color: 0xe0282e, emissive: 0x7a0c10, emissiveIntensity: 0.5 });
const steel = new THREE.MeshLambertMaterial({ color: 0xe4eaf0, emissive: 0x7d8790, emissiveIntensity: 0.4 });
const gold = new THREE.MeshLambertMaterial({ color: 0xffc933, emissive: 0xa86a00, emissiveIntensity: 0.6 });
const RADIUS = 0.2;
const THICK = 0.075;
const bend = new THREE.TorusGeometry(RADIUS, THICK, 10, 20, Math.PI);
const leg = new THREE.CylinderGeometry(THICK, THICK, 0.14, 12);
const pole = new THREE.CylinderGeometry(THICK * 1.04, THICK * 1.04, 0.11, 12);
const coin = new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14);

export function buildMagnet(): THREE.Group {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, turn = 0, tip = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, 0);
    m.rotation.set(tip, 0, turn);
    m.castShadow = true;
    g.add(m);
  };
  const middle = RADIUS + THICK;
  add(bend, red, 0, middle, Math.PI);
  for (const side of [-1, 1]) {
    add(leg, red, side * RADIUS, middle + 0.07);
    add(pole, steel, side * RADIUS, middle + 0.195);
  }
  // A few coins stuck to it already.
  add(coin, gold, -RADIUS, middle + 0.27, 0.35);
  add(coin, gold, RADIUS, middle + 0.27, -0.2);
  add(coin, gold, 0.03, middle + 0.02, 0.5, Math.PI / 2);
  return g;
}
