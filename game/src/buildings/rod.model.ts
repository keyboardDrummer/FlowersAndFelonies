import * as THREE from 'three';
import { ROD_HEIGHT, ROD_REACH } from './rod';
import {
  BuildingModel,
  Site,
  DARK,
  STONE,
  lambert,
  shade,
} from './modelKit';

const IRON = 0x3c3f46;
const BRASS = 0xd9a83a;

/**
 * A lightning rod: an iron pole on a stone footing, guyed by three wires, a brass point on top and a copper cable down
 * into the ground. A band in its colour turns around it. The part named 'charge' glows at the point once a storm has come by.
 */
function rod(s: Site): THREE.Object3D {
  const d = s.damage;
  const h = ROD_HEIGHT - [0, 0.5, 1.4][d];
  const pole = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, h - 0.6, 8), lambert(IRON));
  shaft.position.y = (h - 0.6) / 2;
  const point = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.6, 8), lambert(BRASS));
  point.position.y = h - 0.3;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lambert(BRASS));
  ball.position.y = h - 0.75;
  const charge = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.8, depthWrite: false }));
  charge.name = 'charge';
  charge.position.y = h - 0.2;
  charge.visible = false;
  pole.add(shaft, point, ball, charge);
  // Once hit, it bends a little more each time.
  s.add(pole, 0, 0, 0, 0, 0, [0, 0.08, 0.2][d]);
  s.cyl(0.3, 0.34, 0.25, 8, shade(STONE, 0.85), 0, 0.12, 0);
  // The copper cable down its side, into the ground.
  s.box(0.03, h * 0.8, 0.03, 0xb06a3a, 0.12, h * 0.4, 0);
  // Guy wires to three pegs; the second hit snaps one.
  for (let i = 0; i < 3; i++) {
    if (d === 2 && i === 1) continue;
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const top = h * 0.55;
    const out = 1.0;
    const len = Math.hypot(top, out);
    const wire = s.box(0.015, len, 0.015, 0x8a8a90, Math.sin(a) * out * 0.5, top / 2, Math.cos(a) * out * 0.5);
    wire.rotation.set(0, 0, 0);
    wire.rotateOnWorldAxis(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), -Math.atan2(out, top));
    s.box(0.08, 0.15, 0.08, DARK, Math.sin(a) * out, 0.07, Math.cos(a) * out);
  }
  // The turning band: a zigzag bolt on both sides.
  const sign = new THREE.Group();
  const bolt = new THREE.Shape([new THREE.Vector2(0.12, 0.45), new THREE.Vector2(-0.2, 0), new THREE.Vector2(0.02, 0), new THREE.Vector2(-0.12, -0.45), new THREE.Vector2(0.2, 0.05), new THREE.Vector2(-0.02, 0.05)]);
  const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(bolt, { depth: 0.04, bevelEnabled: false }), lambert(s.color));
  plate.position.set(0, 0, 0.12);
  const back = plate.clone();
  back.position.z = -0.16;
  sign.add(plate, back);
  return sign;
}

export const rodModel: BuildingModel = {
  build: rod,
  base: () => new THREE.CylinderGeometry(0.42, 0.5, 1.4, 8),
  signY: ROD_HEIGHT * 0.62,
  loose: ['charge'],
  // It shows how far it guards: a ring a little above the ground.
  preview() {
    const ring = new THREE.Mesh(new THREE.RingGeometry(ROD_REACH - 0.15, ROD_REACH, 64));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.35;
    return [ring];
  },
  // Once it has had its storm it crackles at its point until the storm is gone, and it with it.
  animate(group, shack, time) {
    const charge = group.getObjectByName('charge');
    if (!charge) return;
    charge.visible = !!shack.spent && Math.sin(time * 31) + Math.sin(time * 17) > -0.6;
    charge.scale.setScalar(0.7 + 0.3 * Math.abs(Math.sin(time * 23)));
  },
};
