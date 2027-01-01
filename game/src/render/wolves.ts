/** Wolves. A pack is drawn together, like cattle: one instanced mesh for the bodies, one for the heads and one for the legs. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Player, Sim } from '../sim/sim';
import { WOLF_LOPES } from '../sim/wolves';
import { part } from './cattle';
import { inViewCone } from './viewCone';

const MOST = 64;
const HIP = 0.56;
const LEGS: [number, number][] = [
  [0.14, 0.36],
  [-0.14, 0.36],
  [0.14, -0.4],
  [-0.14, -0.4],
];
/** Where the neck starts, on the body. */
const NECK = new THREE.Vector3(0, 0.84, 0.46);
/** The coats, by wolf: greys, and a dark one now and then. */
const COATS = [0x8d9199, 0x767a84, 0xa29c92, 0x4b4e58].map((c) => new THREE.Color(c));

// White takes the coat of the wolf; the other colours are mixed with it a little.
const ball = new THREE.SphereGeometry(1, 10, 8);
const bodyGeo = () =>
  mergeGeometries([
    part(new THREE.CapsuleGeometry(0.2, 0.62, 5, 10), 0xffffff, [0, 0.72, -0.04], [1, 1, 1], [Math.PI / 2, 0, 0]),
    // A deep chest, with a ruff around the shoulders, and a bushy tail.
    part(ball, 0xe4e4ea, [0, 0.74, 0.3], [0.25, 0.3, 0.28]),
    part(ball, 0xffffff, [0, 0.9, 0.34], [0.2, 0.16, 0.26]),
    part(ball, 0xffffff, [0, 0.72, -0.4], [0.19, 0.22, 0.22]),
    part(new THREE.ConeGeometry(0.11, 0.62, 7), 0xc8c8d0, [0, 0.62, -0.78], [1, 1, 1], [-2.35, 0, 0]),
  ]);
const headGeo = () =>
  mergeGeometries([
    part(new THREE.CylinderGeometry(0.13, 0.19, 0.34, 8), 0xffffff, [0, 0.08, 0.1], [1, 1, 1], [0.9, 0, 0]),
    part(ball, 0xffffff, [0, 0.2, 0.27], [0.16, 0.15, 0.19]),
    part(new THREE.BoxGeometry(0.13, 0.11, 0.26), 0xf4f4f6, [0, 0.15, 0.5]),
    part(ball, 0x15120f, [0, 0.2, 0.63], [0.045, 0.035, 0.035]),
    // An open mouth, with teeth.
    part(new THREE.BoxGeometry(0.1, 0.04, 0.22), 0x7a2424, [0, 0.07, 0.48], [1, 1, 1], [0.25, 0, 0]),
    ...[1, -1].flatMap((s) => [
      part(new THREE.ConeGeometry(0.06, 0.19, 5), 0xd6d6dc, [s * 0.1, 0.38, 0.2], [1, 1, 1], [-0.1, 0, -s * 0.15]),
      part(new THREE.ConeGeometry(0.014, 0.06, 4), 0xffffff, [s * 0.045, 0.085, 0.59], [1, 1, 1], [Math.PI, 0, 0]),
      part(ball, 0xffc21a, [s * 0.085, 0.25, 0.42], [0.03, 0.026, 0.026]),
    ]),
  ]);
const legGeo = () =>
  mergeGeometries([
    part(new THREE.CylinderGeometry(0.075, 0.04, HIP - 0.04, 6), 0xffffff, [0, -(HIP - 0.04) / 2, 0]),
    part(ball, 0xe4e4ea, [0, -HIP + 0.04, 0.03], [0.055, 0.04, 0.08]),
  ]);

interface Look {
  stride: number;
  facing: number;
  shown: number;
  fallen: number;
  /** How far its head is down, at the throat of who it holds or the wood of a stable. */
  bent: number;
}

export class WolfViews {
  private readonly bodies: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly legs: THREE.InstancedMesh;
  private readonly looks = new Map<number, Look>();

  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const make = (geo: THREE.BufferGeometry, n: number) => {
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    this.bodies = make(bodyGeo(), MOST);
    this.heads = make(headGeo(), MOST);
    this.legs = make(legGeo(), MOST * 4);
  }

  /** Call every frame. `yaw`: where the camera looks. */
  update(sim: Sim, me: Player, yaw: number, time: number, dt: number, all: boolean) {
    if (!sim.wolves.length && !this.looks.size) return;
    const root = new THREE.Matrix4();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3(1, 1, 1);
    const one = new THREE.Vector3(1, 1, 1);
    const live = new Set<number>();
    let n = 0;
    for (const w of sim.wolves) {
      if (n >= MOST) break;
      live.add(w.id);
      let l = this.looks.get(w.id);
      if (!l) this.looks.set(w.id, (l = { stride: w.id, facing: w.facing, shown: 0, fallen: 0, bent: 0 }));
      const ease = (rate: number) => Math.min(1, dt * rate);
      const speed = Math.hypot(w.vel.x, w.vel.z);
      const tugs = w.state === 'hold' || w.state === 'gnaw';
      const turn = w.facing - l.facing;
      l.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * ease(9);
      l.shown += ((all || sim.canSeeCow(me, w) ? 1 : 0) - l.shown) * ease(4);
      l.fallen += ((w.state === 'dead' ? 1 : 0) - l.fallen) * ease(8);
      l.bent += ((tugs ? 1 : 0) - l.bent) * ease(8);
      l.stride += speed * 2.4 * dt;
      if (l.shown < 0.02 || !inViewCone(me.pos, yaw, w.pos.x, w.pos.z)) continue;
      // It bounds: both front legs, then both hind legs.
      const runs = speed > WOLF_LOPES * 0.5;
      const bob = runs ? Math.abs(Math.sin(l.stride)) * 0.16 : 0;
      const shake = tugs ? Math.sin(time * 17 + w.id) * 0.12 : 0;
      size.setScalar(l.shown * 1.15);
      root.compose(at.set(w.pos.x, sim.world.groundAt(w.pos) + bob + 0.22 * l.fallen, w.pos.z), q.setFromEuler(e.set(runs ? Math.sin(l.stride) * 0.13 : 0, l.facing + shake * 0.5, (l.fallen * Math.PI) / 2)), size);
      const coat = COATS[(w.id * 5) % COATS.length];
      this.bodies.setMatrixAt(n, root);
      this.bodies.setColorAt(n, coat);
      this.heads.setMatrixAt(n, m.compose(NECK, q.setFromEuler(e.set(l.bent * 0.35 - (runs ? 0.1 : 0), shake * 1.6, shake)), one).premultiply(root));
      this.heads.setColorAt(n, coat);
      LEGS.forEach(([x, z], i) => {
        const swing = runs ? Math.sin(l.stride + (i < 2 ? 0 : 2.4) + (i % 2) * 0.35) * 0.85 : tugs ? (i < 2 ? -0.35 : 0.25) : 0;
        this.legs.setMatrixAt(n * 4 + i, m.compose(at.set(x, HIP, z), q.setFromEuler(e.set(swing, 0, 0)), one).premultiply(root));
        this.legs.setColorAt(n * 4 + i, coat);
      });
      n++;
    }
    for (const id of this.looks.keys()) if (!live.has(id)) this.looks.delete(id);
    this.bodies.count = this.heads.count = n;
    this.legs.count = n * 4;
    for (const mesh of [this.bodies, this.heads, this.legs]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
