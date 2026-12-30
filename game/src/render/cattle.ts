/**
 * Cattle, the dust they kick up, and fences. A herd is many cows, so all of them are drawn together: one instanced mesh for the
 * bodies, one for the heads (which go down to graze) and one for the legs, however many there are.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COW_BOLTS, COW_SIGHT, Fence } from '../sim/cattle';
import {
  dist,
  sub,
  Vec2,
  wrapDX,
  wrapDZ,
} from '../sim/math';
import type { Player, Sim } from '../sim/sim';
import { inViewCone } from './viewCone';

const MOST = 200;
const LEGS: [number, number][] = [
  [0.24, 0.5],
  [-0.24, 0.5],
  [0.24, -0.55],
  [-0.24, -0.55],
];
const HIP = 0.72;
/** Where the neck starts, on the body. */
const NECK = new THREE.Vector3(0, 1.12, 0.72);
/** The coats, by cow. */
const COATS = [0x8a4b27, 0xf2ece0, 0x3a2a22, 0xb5733c, 0x6d3a20].map((c) => new THREE.Color(c));

function part(geo: THREE.BufferGeometry, color: number, at: [number, number, number], size: [number, number, number] = [1, 1, 1], turn: [number, number, number] = [0, 0, 0]): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const c = new THREE.Color(color);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

// White takes the coat of the cow; the other colours are mixed with it a little.
const ball = new THREE.SphereGeometry(1, 12, 9);
const bodyGeo = () =>
  mergeGeometries([
    part(new THREE.CapsuleGeometry(0.42, 0.95, 5, 12), 0xffffff, [0, 1.05, -0.02], [1, 1, 1], [Math.PI / 2, 0, 0]),
    part(ball, 0xffffff, [0, 1.2, 0.5], [0.33, 0.34, 0.36]),
    part(ball, 0xffb7a8, [0, 0.68, -0.42], [0.17, 0.13, 0.2]),
    part(new THREE.CylinderGeometry(0.025, 0.02, 0.75, 5), 0xffffff, [0, 0.98, -0.95], [1, 1, 1], [0.18, 0, 0]),
    part(ball, 0x504038, [0, 0.6, -1.02], [0.06, 0.12, 0.06]),
  ]);
const headGeo = () =>
  mergeGeometries([
    part(new THREE.CylinderGeometry(0.17, 0.25, 0.55, 8), 0xffffff, [0, 0.12, 0.16], [1, 1, 1], [0.95, 0, 0]),
    part(new THREE.BoxGeometry(0.32, 0.34, 0.5), 0xffffff, [0, 0.28, 0.5]),
    part(new THREE.BoxGeometry(0.28, 0.22, 0.16), 0xffc9b8, [0, 0.2, 0.8]),
    ...[1, -1].flatMap((s) => [
      part(ball, 0xffffff, [s * 0.27, 0.36, 0.34], [0.14, 0.06, 0.04]),
      part(new THREE.ConeGeometry(0.045, 0.28, 6), 0xfff4d8, [s * 0.2, 0.55, 0.36], [1, 1, 1], [0, 0, -s * 0.75]),
      part(ball, 0x181210, [s * 0.165, 0.34, 0.6], [0.02, 0.04, 0.04]),
    ]),
  ]);
const legGeo = () => mergeGeometries([part(new THREE.CylinderGeometry(0.1, 0.07, HIP - 0.08, 7), 0xffffff, [0, -(HIP - 0.08) / 2, 0]), part(new THREE.CylinderGeometry(0.085, 0.1, 0.1, 7), 0x40342c, [0, -HIP + 0.05, 0])]);

const FENCE_WOOD = new THREE.MeshLambertMaterial({ color: 0xb98a55 });
const POST = new THREE.BoxGeometry(0.13, 1.15, 0.13).translate(0, 0.5, 0);
const RAIL = new THREE.BoxGeometry(1, 0.1, 0.06);
/** Puffs of dust, for each few cows: how high they rise (meters) and how long that takes (seconds). */
const PUFFS = 36;
const DUST_HIGH = 9;
const DUST_SECONDS = 5;

export class CattleViews {
  private readonly bodies: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private readonly legs: THREE.InstancedMesh;
  private readonly dust: THREE.InstancedMesh;
  private readonly puffs = Array.from({ length: PUFFS }, (_, i) => ({ x: 0, y: 0, z: 0, at: -(i / PUFFS) * DUST_SECONDS, on: false }));
  private readonly looks = new Map<number, { stride: number; facing: number; graze: number; shown: number; fallen: number }>();
  private readonly fences = new Map<number, THREE.Group>();

  constructor(private readonly scene: THREE.Scene) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const make = (geo: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const mesh = new THREE.InstancedMesh(geo, m, n);
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    this.bodies = make(bodyGeo(), mat, MOST);
    this.heads = make(headGeo(), mat, MOST);
    this.legs = make(legGeo(), mat, MOST * 4);
    for (const m of [this.bodies, this.heads, this.legs]) m.castShadow = true;
    // (Not hidden by haze: that is what a lookout looks for.)
    this.dust = make(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xd9c39a, transparent: true, opacity: 0.4, depthWrite: false, fog: false }), PUFFS);
  }

  /** Call every frame. `yaw`: where the camera looks. `near`: the copy of a spot closest to the viewer, on a map that wraps around. */
  update(sim: Sim, me: Player, yaw: number, time: number, dt: number, near: (p: Vec2) => Vec2, all: boolean) {
    this.drawFences(sim, near);
    const root = new THREE.Matrix4();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const at = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const seen: Vec2[] = [];
    let n = 0;
    const live = new Set<number>();
    const far = all || !!me.ride;
    for (const c of sim.cattle) {
      if (n >= MOST) break;
      live.add(c.id);
      let l = this.looks.get(c.id);
      if (!l) this.looks.set(c.id, (l = { stride: c.id, facing: c.facing, graze: 0, shown: 0, fallen: 0 }));
      const sees = all || sim.canSeeCow(me, c);
      const speed = Math.hypot(c.vel.x, c.vel.z);
      if (sees && speed > 0.8) seen.push(c.pos);
      l.shown += ((sees ? 1 : 0) - l.shown) * Math.min(1, dt * 4);
      l.stride += speed * 2.2 * dt;
      const turn = c.facing - l.facing;
      l.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 6);
      l.graze += ((speed < 0.3 && Math.sin(time * 0.35 + c.id * 1.9) > -0.3 ? 1 : 0) - l.graze) * Math.min(1, dt * 3);
      // A dead one falls over on its side.
      l.fallen += ((c.state === 'dead' ? 1 : 0) - l.fallen) * Math.min(1, dt * 7);
      const p = near(c.pos);
      if (l.shown < 0.02 || !inViewCone(me.pos, yaw, me.pos.x + wrapDX(c.pos.x - me.pos.x), me.pos.z + wrapDZ(c.pos.z - me.pos.z))) continue;
      const bolts = speed > COW_BOLTS * 0.6;
      const bob = speed > 0.3 ? Math.abs(Math.sin(l.stride)) * (bolts ? 0.22 : 0.04) : 0;
      root.compose(at.set(p.x, sim.world.groundAt(c.pos) + bob + 0.4 * l.fallen, p.z), q.setFromEuler(e.set(bolts ? Math.sin(l.stride) * 0.1 : 0, l.facing, (l.fallen * Math.PI) / 2)), one.setScalar(l.shown));
      one.setScalar(1);
      const coat = COATS[(c.id * 7) % COATS.length];
      this.bodies.setMatrixAt(n, root);
      this.bodies.setColorAt(n, coat);
      this.heads.setMatrixAt(n, m.compose(NECK, q.setFromEuler(e.set(l.graze * 1.15 + Math.sin(l.stride) * 0.05, 0, 0)), one).premultiply(root));
      this.heads.setColorAt(n, coat);
      LEGS.forEach(([x, z], i) => {
        const swing = speed > 0.3 ? Math.sin(l.stride + (i === 0 || i === 3 ? 0 : Math.PI)) * (bolts ? 0.8 : 0.4) : 0;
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
    this.drawDust(sim, me, seen, time, near, far);
  }

  /** Dust hangs over a herd on the move: low from close by, and a high cloud for who looks out for it from above. */
  private drawDust(sim: Sim, me: Player, cows: Vec2[], time: number, near: (p: Vec2) => Vec2, far: boolean) {
    const m = new THREE.Matrix4();
    let n = 0;
    for (const f of this.puffs) {
      if (time - f.at >= DUST_SECONDS) {
        f.at += DUST_SECONDS * Math.max(1, Math.floor((time - f.at) / DUST_SECONDS));
        const from = cows[Math.floor(Math.random() * cows.length)];
        f.on = !!from;
        if (from) [f.x, f.y, f.z] = [from.x + Math.random() * 2 - 1, sim.world.groundAt(from), from.z + Math.random() * 2 - 1];
      }
      if (!f.on) continue;
      const age = (time - f.at) / DUST_SECONDS;
      const p = near(f);
      const high = far && dist(f, me.pos) > COW_SIGHT / 2 ? 1 : 0.1;
      const size = Math.sin(Math.PI * Math.min(1, age * 1.1)) * (high === 1 ? 1.2 + age * 3.2 : 0.25 + age * 0.45);
      if (size <= 0.02) continue;
      this.dust.setMatrixAt(n++, m.makeScale(size, size * 0.8, size).setPosition(p.x + age * 2 * high, f.y + 0.4 + age * DUST_HIGH * high, p.z));
    }
    this.dust.count = n;
    this.dust.instanceMatrix.needsUpdate = true;
  }

  private drawFences(sim: Sim, near: (p: Vec2) => Vec2) {
    for (const f of sim.fences) {
      let g = this.fences.get(f.id);
      if (!g) {
        this.fences.set(f.id, (g = buildFence(f, (p) => sim.world.groundAt(p))));
        this.scene.add(g);
      }
      const p = near(f.a);
      g.position.set(p.x, 0, p.z);
    }
    if (this.fences.size === sim.fences.length) return;
    for (const [id, g] of this.fences) {
      if (sim.fences.some((f) => f.id === id)) continue;
      this.scene.remove(g);
      this.fences.delete(id);
    }
  }
}

/** Posts at both ends and halfway, and two rails that follow the ground. Its origin is its first end, at height 0. */
export function buildFence(f: Pick<Fence, 'a' | 'b'>, ground: (p: Vec2) => number): THREE.Group {
  const g = new THREE.Group();
  const ab = sub(f.b, f.a);
  const spots = [0, 0.5, 1].map((t) => new THREE.Vector3(ab.x * t, ground({ x: f.a.x + ab.x * t, z: f.a.z + ab.z * t }), ab.z * t));
  for (const s of spots) {
    const post = new THREE.Mesh(POST, FENCE_WOOD);
    post.position.copy(s);
    post.castShadow = true;
    g.add(post);
  }
  for (let i = 0; i < 2; i++) {
    const [a, b] = [spots[i], spots[i + 1]];
    const way = b.clone().sub(a);
    for (const y of [0.5, 0.88]) {
      const rail = new THREE.Mesh(RAIL, FENCE_WOOD);
      rail.position.copy(a).add(b).multiplyScalar(0.5);
      rail.position.y += y;
      rail.scale.x = way.length();
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), way.clone().normalize());
      g.add(rail);
    }
  }
  return g;
}
