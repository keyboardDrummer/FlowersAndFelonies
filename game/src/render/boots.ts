import * as THREE from 'three';
import { Boot } from '../sim/boots';

/**
 * The boots as small three.js models, in the space of the leg that wears them (the
 * shoe at y -0.3, like the shop's footwear in cosmetics.ts). What makes a pair
 * recognisable (wings, wheels, wide golden tops, a fleece sole) also shows under shoes from a shop; the boot itself
 * gives way to them.
 */

const mats = new Map<number, THREE.Material>();
const lambert = (color: number) => {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshLambertMaterial({ color })));
  return m;
};
function mesh(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, lambert(color));
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
}

const GEO = {
  toe: new THREE.SphereGeometry(0.122, 12, 8),
  shaft: new THREE.CylinderGeometry(0.105, 0.1, 0.2, 12),
  cuff: new THREE.TorusGeometry(0.1, 0.022, 6, 16),
  sole: new THREE.CylinderGeometry(0.125, 0.125, 0.035, 16),
  lace: new THREE.BoxGeometry(0.1, 0.014, 0.02),
  stripe: new THREE.BoxGeometry(0.012, 0.035, 0.2),
  frame: new THREE.BoxGeometry(0.035, 0.05, 0.3),
  wheel: new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12),
  top: new THREE.CylinderGeometry(0.15, 0.108, 0.09, 14, 1, true),
  rim: new THREE.TorusGeometry(0.15, 0.015, 6, 18),
  heel: new THREE.BoxGeometry(0.13, 0.05, 0.08),
  buckle: new THREE.BoxGeometry(0.085, 0.07, 0.02),
  tuft: new THREE.SphereGeometry(0.042, 8, 6),
  hub: new THREE.CylinderGeometry(0.018, 0.018, 0.046, 8),
  feather: (() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.025);
    s.quadraticCurveTo(0.12, -0.05, 0.2, 0.02);
    s.quadraticCurveTo(0.1, 0.045, 0, 0.025);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
  })(),
};

/** Seen from above, the inside of the wide tops shows too. */
const TOP = new THREE.MeshLambertMaterial({ color: 0xa83244, side: THREE.DoubleSide });

/** How much higher than on plain soles you stand: the wheels of the skates. */
export const bootLift = (id: Boot | undefined) => (id === 'skates' ? 0.09 : 0);

const STYLE: Record<Boot, { boot: number; sole: number; cuff: number; lace: number }> = {
  plain: { boot: 0x9a9184, sole: 0x55504a, cuff: 0x9a9184, lace: 0xd8d2c6 },
  runner: { boot: 0x8a5a30, sole: 0x3a2a1e, cuff: 0xd9b27a, lace: 0xe8d8b0 },
  sprint: { boot: 0xff6a1f, sole: 0xffffff, cuff: 0xffd23f, lace: 0xffffff },
  skates: { boot: 0xf6f8fb, sole: 0x2c6fd6, cuff: 0x35c4e8, lace: 0x2c6fd6 },
  league: { boot: 0x7c1f2d, sole: 0x2a1a14, cuff: 0xe3b23c, lace: 0x7c1f2d },
  quiet: { boot: 0x2f2a45, sole: 0xb9a8e0, cuff: 0x7a5cc0, lace: 0x7a5cc0 },
};

/** One boot. Side: 1 for the left leg, -1 for the right. Covered: shoes from a shop are worn over it. */
export function buildBoot(id: Boot, side: number, covered = false): THREE.Object3D {
  const g = new THREE.Group();
  const c = STYLE[id];
  if (!covered) {
    const toe = mesh(GEO.toe, c.boot, 0, -0.3, 0.04);
    toe.scale.set(1, 0.75, 1.4);
    const sole = mesh(GEO.sole, c.sole, 0, -0.36, 0.04);
    sole.scale.z = 1.4;
    const cuff = mesh(GEO.cuff, c.cuff, 0, -0.1, 0);
    cuff.rotation.x = Math.PI / 2;
    g.add(toe, sole, mesh(GEO.shaft, c.boot, 0, -0.2, 0));
    if (id !== 'league') g.add(cuff); // (those have a wide golden rim instead)
    for (let i = 0; i < 3; i++) g.add(mesh(GEO.lace, c.lace, 0, -0.145 - i * 0.035, 0.1 + i * 0.006));
  }
  if (id === 'sprint') {
    // Little wings at the ankles, swept back and up.
    for (let i = 0; i < 3; i++) {
      const f = mesh(GEO.feather, i === 1 ? 0xffe9a8 : 0xffffff, side * 0.115, -0.2 + i * 0.045, -0.02);
      f.rotation.set(0, Math.PI / 2 + side * 0.35, 0.25 + i * 0.3);
      f.scale.setScalar(1.15 - i * 0.12);
      g.add(f);
    }
    if (!covered) g.add(mesh(GEO.stripe, 0xffd23f, side * 0.118, -0.295, 0.05));
  } else if (id === 'quiet') {
    // A thick fleece sole that swallows every step.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.add(mesh(GEO.tuft, i % 2 ? 0xd9cdf5 : 0xb9a8e0, Math.sin(a) * 0.12, -0.355, 0.04 + Math.cos(a) * 0.17));
    }
  } else if (id === 'league') {
    // Out of a fairy tale: wide turned-down tops with a golden rim, and a big buckle on the instep.
    const top = mesh(GEO.top, 0xa83244, 0, -0.16, 0);
    top.material = TOP;
    const rim = mesh(GEO.rim, c.cuff, 0, -0.115, 0);
    rim.rotation.x = Math.PI / 2;
    const buckle = mesh(GEO.buckle, c.cuff, 0, -0.225, 0.135);
    buckle.rotation.x = -0.5;
    g.add(top, rim, buckle, mesh(GEO.heel, c.sole, 0, -0.385, -0.07));
  } else if (id === 'skates') {
    // A row of wheels under the sole.
    g.add(mesh(GEO.frame, 0x8d99a8, 0, -0.395, 0.04));
    for (let i = 0; i < 4; i++) {
      const z = -0.095 + i * 0.09;
      for (const [geo, color] of [[GEO.wheel, 0xff3d7f], [GEO.hub, 0xffffff]] as const) {
        const w = mesh(geo, color, 0, -0.42, z);
        w.rotation.z = Math.PI / 2;
        g.add(w);
      }
    }
  }
  return g;
}

/** A pair of boots standing side by side, for the shack's pictures. */
export function bootDisplay(id: Boot): THREE.Object3D {
  const g = new THREE.Group();
  for (const side of [1, -1]) {
    const b = buildBoot(id, side);
    b.position.x = 0.15 * side;
    g.add(b);
  }
  return g;
}
