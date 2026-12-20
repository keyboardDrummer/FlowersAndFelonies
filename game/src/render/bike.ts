import * as THREE from 'three';

/** The bike as a small three.js model, standing on the ground and pointing to +z. */

const mats = new Map<number, THREE.Material>();
const lambert = (color: number) => {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
};
const FRAME = 0x1f9e8f;
const METAL = 0xc9d1d9;
const DARK = 0x2b2b33;
/** Wheel radius, tyre included, and how far in front of and behind the saddle the axles are. */
export const WHEEL_R = 0.34;
const FRONT = 0.62;
const REAR = -0.52;
/** How high the riders' bodies are lifted to sit, and where the feet turn around. */
export const SEAT_LIFT = 0.42;

const GEO = {
  tyre: new THREE.TorusGeometry(WHEEL_R - 0.035, 0.035, 8, 24),
  spoke: new THREE.CylinderGeometry(0.008, 0.008, (WHEEL_R - 0.04) * 2, 4),
  hub: new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8),
  tube: new THREE.CylinderGeometry(0.028, 0.028, 1, 8),
};

/** A tube from one point to another, in the plane of the bike unless x says otherwise. */
function tube(a: [number, number, number], b: [number, number, number], color: number, thick = 1) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const m = new THREE.Mesh(GEO.tube, lambert(color));
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.scale.set(thick, from.distanceTo(to), thick);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  return m;
}

function box(w: number, h: number, d: number, color: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  m.position.set(0, y, z);
  return m;
}

export interface BikeModel {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  crank: THREE.Object3D;
}

export function buildBike(): BikeModel {
  const root = new THREE.Group();
  const wheels = [FRONT, REAR].map((z) => {
    const w = new THREE.Group();
    const tyre = new THREE.Mesh(GEO.tyre, lambert(DARK));
    tyre.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(GEO.hub, lambert(METAL));
    hub.rotation.z = Math.PI / 2;
    w.add(tyre, hub);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(GEO.spoke, lambert(METAL));
      s.rotation.x = (i * Math.PI) / 4;
      w.add(s);
    }
    w.position.set(0, WHEEL_R, z);
    root.add(w);
    return w;
  });
  root.add(
    // The frame, the fork and the handlebars.
    tube([0, 0.3, 0.05], [0, 0.72, -0.08], FRAME),
    tube([0, 0.3, 0.05], [0, 0.7, 0.47], FRAME),
    tube([0, 0.66, -0.06], [0, 0.72, 0.46], FRAME),
    tube([0.05, WHEEL_R, REAR], [0, 0.3, 0.05], FRAME, 0.7),
    tube([0, 0.66, -0.06], [0.05, WHEEL_R, REAR], FRAME, 0.7),
    tube([0.05, WHEEL_R, FRONT], [0, 0.95, 0.42], METAL, 0.9),
    tube([-0.27, 0.97, 0.36], [0.27, 0.97, 0.36], METAL, 0.8),
    tube([-0.3, 0.97, 0.36], [-0.2, 0.97, 0.36], DARK, 1.2),
    tube([0.3, 0.97, 0.36], [0.2, 0.97, 0.36], DARK, 1.2),
    // The saddle, and the rack with a cushion for the passenger.
    box(0.2, 0.06, 0.28, DARK, 0.74, -0.06),
    box(0.22, 0.03, 0.5, METAL, 0.7, -0.55),
    box(0.24, 0.07, 0.42, 0xe0662a, 0.75, -0.57),
    tube([0.08, 0.7, -0.72], [0.06, WHEEL_R, REAR], METAL, 0.5),
    tube([-0.08, 0.7, -0.72], [-0.06, WHEEL_R, REAR], METAL, 0.5),
    // A lamp.
    box(0.1, 0.1, 0.08, 0xfff2b0, 0.84, 0.52),
  );
  const crank = new THREE.Group();
  crank.position.set(0, 0.3, 0.05);
  for (const side of [1, -1]) {
    crank.add(tube([0.07 * side, 0, 0], [0.07 * side, 0.13 * side, 0], METAL, 0.6));
    const pedal = box(0.1, 0.025, 0.08, DARK, 0.13 * side, 0);
    pedal.position.x = 0.12 * side;
    crank.add(pedal);
  }
  root.add(crank);
  root.traverse((o) => (o.castShadow = true));
  return { root, wheels, crank };
}
