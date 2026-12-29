import * as THREE from 'three';
import { TOWER_DECK, TOWER_REACH } from './watchtower';
import {
  BuildingModel,
  DARK,
  lambert,
  PLANK,
  shade,
  Site,
  WOOD,
} from './modelKit';

/** Half the width of the deck, and of the feet. */
const DECK = 1.25;
const FEET = 1.05;
const RAIL = 0.9;

/** A deck on four legs that stand a bit wider at the foot, with a ladder up one side, a rail and a small roof. */
function tower(s: Site): THREE.Object3D {
  const d = s.damage;
  const beam = (a: THREE.Vector3, b: THREE.Vector3, r: number, color: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6), lambert(color));
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const holder = new THREE.Group();
    holder.add(m);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    s.add(holder, mid.x, mid.y, mid.z);
  };
  const corner = (i: number, y: number) => {
    const w = FEET + (DECK - 0.15 - FEET) * (y / TOWER_DECK);
    return new THREE.Vector3(i === 0 || i === 3 ? w : -w, y, i < 2 ? w : -w);
  };
  for (let i = 0; i < 4; i++) {
    beam(corner(i, 0), corner(i, TOWER_DECK + 2.3), 0.11, i % 2 ? WOOD : shade(WOOD, 0.9));
    // Crossed braces between the legs, some of which are broken after a hit.
    for (let k = 0; k < 3; k++) {
      if ((d > 0 && i === 1 && k === 0) || (d > 1 && (i + k) % 2 === 0)) continue;
      const [lo, hi] = [0.8 + k * 3.3, 3.7 + k * 3.3];
      beam(corner(i, lo), corner((i + 1) % 4, hi), 0.055, DARK);
      beam(corner(i, hi), corner((i + 1) % 4, lo), 0.055, DARK);
    }
    // The rail.
    beam(corner(i, TOWER_DECK + RAIL), corner((i + 1) % 4, TOWER_DECK + RAIL), 0.05, DARK);
    beam(corner(i, TOWER_DECK + RAIL / 2), corner((i + 1) % 4, TOWER_DECK + RAIL / 2), 0.035, DARK);
  }
  s.box(DECK * 2, 0.14, DECK * 2, PLANK, 0, TOWER_DECK - 0.07, 0);
  // The ladder, up the front.
  for (const x of [-0.28, 0.28]) beam(new THREE.Vector3(x, 0, FEET + 0.45), new THREE.Vector3(x, TOWER_DECK + 0.5, DECK + 0.05), 0.04, DARK);
  for (let y = 0.4; y < TOWER_DECK; y += 0.45) {
    if (d > 1 && y > 2 && y < 3) continue;
    s.box(0.56, 0.05, 0.05, DARK, 0, y, FEET + 0.45 - (0.25 * y) / TOWER_DECK);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(DECK * 1.5, 0.9, 4), lambert(s.color));
  roof.name = 'roof';
  s.add(roof, 0, TOWER_DECK + 2.7, 0, 0, Math.PI / 4, d * 0.05);
  const sign = new THREE.Group();
  const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 3), lambert(0xe0483a));
  pennant.rotation.z = -Math.PI / 2;
  pennant.position.set(0.35, 0.55, 0);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6), lambert(DARK));
  pole.position.y = 0.35;
  sign.add(pennant, pole);
  return sign;
}

export const watchtowerModel: BuildingModel = {
  build: tower,
  base: () => new THREE.BoxGeometry(FEET * 2.3, 1.4, FEET * 2.3),
  signY: TOWER_DECK + 3.1,
  // Not drawn for whoever stands under it (see WorldView.drawShacks): the camera is above it.
  loose: ['roof'],
  // Anything this tall that leans as far as a shack would no longer stand under its deck.
  lean: 0.1,
  // While you place it: from where it can be climbed.
  preview(arrow) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(TOWER_REACH - 0.1, TOWER_REACH, 40));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.35;
    return [arrow, ring];
  },
};
