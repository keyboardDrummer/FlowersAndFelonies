import * as THREE from 'three';

/** A deer facing +z, about 1.4 m at the head: a brown body on thin legs, a white tail, and antlers on some. */
const COAT = new THREE.MeshLambertMaterial({ color: 0xa8672f });
const BELLY = new THREE.MeshLambertMaterial({ color: 0xe9d3ad });
const DARK = new THREE.MeshLambertMaterial({ color: 0x3b2616 });
const HORN = new THREE.MeshLambertMaterial({ color: 0xd8c49a });
const WHITE = new THREE.MeshLambertMaterial({ color: 0xffffff });
const ball = new THREE.SphereGeometry(1, 12, 9);
const legGeo = new THREE.CylinderGeometry(0.045, 0.03, 0.62, 6).translate(0, -0.31, 0);
const neckGeo = new THREE.CylinderGeometry(0.09, 0.14, 0.5, 8).translate(0, 0.25, 0);
const tineGeo = new THREE.CylinderGeometry(0.012, 0.022, 0.32, 5).translate(0, 0.16, 0);

export interface DeerModel {
  root: THREE.Group;
  /** Turns with the body, and leaps. */
  body: THREE.Group;
  /** Swings down to graze (rotation.x). */
  neck: THREE.Group;
  /** Front left, front right, back left, back right. */
  legs: THREE.Object3D[];
}

function blob(mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number): THREE.Mesh {
  const m = new THREE.Mesh(ball, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}

export function buildDeer(antlers: boolean): DeerModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(blob(COAT, 0, 0.8, 0, 0.21, 0.23, 0.5), blob(BELLY, 0, 0.72, 0, 0.18, 0.18, 0.42), blob(WHITE, 0, 0.9, -0.5, 0.06, 0.1, 0.07));
  const legs = [
    [0.12, 0.32],
    [-0.12, 0.32],
    [0.12, -0.32],
    [-0.12, -0.32],
  ].map(([x, z]) => {
    const leg = new THREE.Mesh(legGeo, COAT);
    leg.position.set(x, 0.64, z);
    body.add(leg);
    return leg;
  });
  const neck = new THREE.Group();
  neck.position.set(0, 0.88, 0.38);
  const stem = new THREE.Mesh(neckGeo, COAT);
  const head = new THREE.Group();
  head.position.y = 0.52;
  // The head keeps level while the neck leans forward.
  head.rotation.x = -0.45;
  head.add(blob(COAT, 0, 0, 0.08, 0.1, 0.1, 0.18), blob(DARK, 0, -0.02, 0.25, 0.04, 0.035, 0.035));
  for (const s of [-1, 1]) {
    head.add(blob(DARK, s * 0.085, 0.04, 0.12, 0.02, 0.025, 0.025));
    const ear = blob(COAT, s * 0.14, 0.09, -0.03, 0.09, 0.045, 0.025);
    ear.rotation.z = s * 0.5;
    head.add(ear);
    if (!antlers) continue;
    const horn = new THREE.Mesh(tineGeo, HORN);
    horn.position.set(s * 0.05, 0.08, 0);
    horn.rotation.set(-0.3, 0, -s * 0.5);
    const tine = new THREE.Mesh(tineGeo, HORN);
    tine.scale.setScalar(0.6);
    tine.position.y = 0.16;
    tine.rotation.x = 0.9;
    horn.add(tine);
    head.add(horn);
  }
  neck.add(stem, head);
  neck.rotation.x = 0.45;
  body.add(neck);
  return { root, body, neck, legs };
}
