/** Bulls on the run, with the arrows that stick in them and the dust they kick up; and their meat. */
import * as THREE from 'three';
import {
  BULL_SPEED,
  BULLS,
  Meat,
  running,
} from '../sim/bull';
import { COW_SIGHT } from '../sim/cattle';
import { dist } from '../sim/math';
import type { Player, Sim } from '../sim/sim';

const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });
const HIDE = lambert(0x3a211b);
const DARK = lambert(0x1d1210);
const MUZZLE = lambert(0x8d6a5c);
const HORN = lambert(0xefe3c4);
const EYE = new THREE.MeshBasicMaterial({ color: 0xff4a2a });
const SHAFT = lambert(0xc9a26a);
const FEATHER = lambert(0xe8483a);
const FLESH = lambert(0xc0392f);
const FAT = lambert(0xf6d9c9);
const BONE = lambert(0xf3ead6);
const DUST = new THREE.MeshLambertMaterial({ color: 0xcdb083, transparent: true, opacity: 0.45, depthWrite: false, fog: false });
const ball = new THREE.SphereGeometry(1, 14, 10);
const shaftGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.6, 5).translate(0, 0.3, 0);
const featherGeo = new THREE.BoxGeometry(0.09, 0.16, 0.02).translate(0, 0.55, 0);
const puffGeo = new THREE.IcosahedronGeometry(1, 1);

function blob(mat: THREE.Material, at: [number, number, number], size: [number, number, number]): THREE.Mesh {
  const m = new THREE.Mesh(ball, mat);
  m.position.set(...at);
  m.scale.set(...size);
  m.castShadow = true;
  return m;
}

/** How high its legs turn. */
const HIP = 0.78;
const LEGS: [number, number][] = [[0.3, 0.62], [-0.3, 0.62], [0.24, -0.72], [-0.24, -0.72]];
/** The arrows drawn in a bull, at most. */
const ARROWS = 60;

export interface BullModel {
  root: THREE.Group;
  /** Goes up and down as it runs, and falls over. */
  body: THREE.Group;
  head: THREE.Group;
  /** Front left, front right, back left, back right. */
  legs: THREE.Group[];
  tail: THREE.Object3D;
  arrows: THREE.Group[];
}

/** A small bull, facing +z: about 1.9 m high, with a hump, and its head low between its horns. */
export function buildBull(): BullModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(
    blob(HIDE, [0, 1.12, -0.35], [0.5, 0.5, 0.85]),
    blob(HIDE, [0, 1.28, 0.45], [0.6, 0.62, 0.68]),
    blob(HIDE, [0, 1.62, 0.38], [0.36, 0.3, 0.5]),
    blob(DARK, [0, 1.02, 0.82], [0.42, 0.48, 0.34]),
  );
  const legs = LEGS.map(([x, z]) => {
    const leg = new THREE.Group();
    leg.position.set(x, HIP, z);
    leg.add(blob(HIDE, [0, -0.1, 0], [0.18, 0.32, 0.22]), blob(HIDE, [0, -0.42, 0], [0.095, 0.3, 0.1]), blob(DARK, [0, -0.7, 0.03], [0.11, 0.08, 0.13]));
    body.add(leg);
    return leg;
  });
  const head = new THREE.Group();
  head.position.set(0, 1.28, 1.05);
  head.add(
    blob(DARK, [0, 0, 0.12], [0.27, 0.3, 0.34]),
    blob(HIDE, [0, -0.14, 0.38], [0.2, 0.2, 0.26]),
    blob(MUZZLE, [0, -0.2, 0.58], [0.17, 0.13, 0.1]),
  );
  for (const s of [-1, 1]) {
    head.add(blob(EYE, [s * 0.2, 0.05, 0.34], [0.04, 0.045, 0.04]), blob(HIDE, [s * 0.36, 0.06, 0.02], [0.16, 0.07, 0.05]));
    // Out to the side, and then forward and up.
    const horn = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.18, 0.2, 0.08), new THREE.Vector3(s * 0.48, 0.24, 0.1), new THREE.Vector3(s * 0.66, 0.38, 0.28), new THREE.Vector3(s * 0.62, 0.62, 0.46)]);
    const points = horn.getPoints(6);
    points.slice(0, -1).forEach((a, i) => {
      const way = points[i + 1].clone().sub(a);
      const r = (k: number) => 0.085 * (1 - k / 6) + 0.008;
      const bit = new THREE.Mesh(new THREE.CylinderGeometry(r(i + 1), r(i), way.length() * 1.08, 7), HORN);
      bit.position.copy(a).addScaledVector(way, 0.5);
      bit.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
      bit.castShadow = true;
      head.add(bit);
    });
  }
  body.add(head);
  const tail = new THREE.Group();
  tail.position.set(0, 1.4, -1.15);
  tail.add(blob(HIDE, [0, -0.02, -0.25], [0.035, 0.035, 0.3]), blob(DARK, [0, -0.03, -0.58], [0.07, 0.07, 0.14]));
  body.add(tail);
  // All over its back and flanks, each in a place of its own.
  const arrows = Array.from({ length: ARROWS }, (_, i) => {
    const a = new THREE.Group();
    a.add(new THREE.Mesh(shaftGeo, SHAFT), new THREE.Mesh(featherGeo, FEATHER));
    const around = ((i * 0.618) % 1) * 2.6 - 1.3;
    const along = ((i * 0.377 + 0.2) % 1) * 1.7 - 1;
    const out = new THREE.Vector3(Math.sin(around), Math.cos(around), -0.25).normalize();
    a.position.set(Math.sin(around) * 0.42, 1.2 + Math.cos(around) * 0.44, along);
    a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    a.visible = false;
    body.add(a);
    return a;
  });
  return { root, body, head, legs, tail, arrows };
}

/** A big piece of meat on the bone. */
export function buildMeat(): THREE.Group {
  const g = new THREE.Group();
  const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 8), BONE);
  bone.rotation.z = Math.PI / 2;
  const meat = blob(FLESH, [0, 0, 0], [0.36, 0.24, 0.27]);
  const rim = blob(FAT, [0, 0.03, 0], [0.3, 0.235, 0.285]);
  g.add(bone, meat, rim);
  for (const s of [-1, 1]) for (const k of [-1, 1]) g.add(blob(BONE, [s * 0.53, 0, k * 0.055], [0.075, 0.08, 0.075]));
  return g;
}

const PUFFS = 26;
const PUFF_SECONDS = 3.2;
/** From afar, and from above, its dust stands this high (meters). */
const DUST_HIGH = 9;

interface View extends BullModel {
  stride: number;
  facing: number;
  shown: number;
  fallen: number;
  puffs: { mesh: THREE.Mesh; at: number; x: number; y: number; z: number }[];
}

export class BullViews {
  private readonly bulls = new Map<number, View>();
  private readonly meats = new Map<number, THREE.Group>();

  constructor(private readonly scene: THREE.Scene) {}

  private view(id: number, size: number, facing: number): View {
    let l = this.bulls.get(id);
    if (l) return l;
    const model = buildBull();
    model.root.scale.setScalar(size);
    this.scene.add(model.root);
    const puffs = Array.from({ length: PUFFS }, (_, i) => {
      const mesh = new THREE.Mesh(puffGeo, DUST);
      mesh.visible = false;
      this.scene.add(mesh);
      return { mesh, at: -(i / PUFFS) * PUFF_SECONDS - 99, x: 0, y: 0, z: 0 };
    });
    this.bulls.set(id, (l = { ...model, stride: 0, facing, shown: 0, fallen: 0, puffs }));
    return l;
  }

  /** Call every frame. `all`: show what players cannot see too (debug mode). */
  update(sim: Sim, me: Player, time: number, dt: number, all: boolean) {
    for (const b of sim.bulls) {
      const size = BULLS[b.size].scale;
      const l = this.view(b.id, size, b.facing);
      const alive = running(b);
      const sees = all || sim.canSeeCow(me, b);
      l.shown += ((sees ? 1 : 0) - l.shown) * Math.min(1, dt * 5);
      l.fallen += ((alive ? 0 : 1) - l.fallen) * Math.min(1, dt * 5);
      const pace = Math.hypot(b.vel.x, b.vel.z) / BULL_SPEED;
      l.stride += (pace * 15 * dt) / Math.sqrt(size);
      l.facing += Math.atan2(Math.sin(b.facing - l.facing), Math.cos(b.facing - l.facing)) * Math.min(1, dt * 8);
      const ground = sim.world.groundAt(b.pos);
      l.root.visible = l.shown > 0.02;
      l.root.position.set(b.pos.x, ground, b.pos.z);
      l.root.rotation.y = l.facing;
      l.root.scale.setScalar(size * Math.max(0.01, l.shown));
      // A gallop: front legs together, hind legs together, and the body rocks between them.
      const s = Math.sin(l.stride);
      l.body.position.y = Math.abs(Math.cos(l.stride)) * 0.2 * pace + l.fallen * 0.42;
      l.body.rotation.set(s * 0.11 * pace, 0, (l.fallen * Math.PI) / 2);
      l.legs.forEach((leg, i) => (leg.rotation.x = Math.sin(l.stride + (i < 2 ? 0 : 2.4) + (i % 2) * 0.35) * 0.95 * pace));
      l.head.rotation.x = 0.3 + s * 0.14 * pace;
      l.tail.rotation.x = 0.5 * pace + s * 0.25 * pace - (1 - pace) * 1.2;
      l.arrows.forEach((a, i) => (a.visible = i < b.arrows.length));
      const high = (sees && me.ride && dist(me.pos, b.pos) > COW_SIGHT) || all;
      l.puffs.forEach((p, i) => {
        if (time - p.at > PUFF_SECONDS && alive && sees && Math.floor(time * (PUFFS / PUFF_SECONDS)) % PUFFS === i) Object.assign(p, { at: time, x: b.pos.x - Math.sin(b.facing) * size + Math.random() - 0.5, y: ground, z: b.pos.z - Math.cos(b.facing) * size + Math.random() - 0.5 });
        const age = (time - p.at) / PUFF_SECONDS;
        p.mesh.visible = age >= 0 && age < 1;
        if (!p.mesh.visible) return;
        const r = Math.sin(Math.PI * Math.min(1, age * 1.15 + 0.05)) * (high ? 1.5 + 3 * age : 0.4 + 0.7 * age) * size;
        p.mesh.scale.setScalar(Math.max(0.01, r));
        p.mesh.position.set(p.x, p.y + 0.2 + age * (high ? DUST_HIGH : 1), p.z);
      });
    }
    for (const [id, l] of this.bulls) {
      if (sim.bulls.some((b) => b.id === id)) continue;
      for (const o of [l.root, ...l.puffs.map((p) => p.mesh)]) this.scene.remove(o);
      this.bulls.delete(id);
    }
    this.drawMeat(sim, me, time);
  }

  private drawMeat(sim: Sim, me: Player, time: number) {
    const cut = (m: Meat) => sim.players.find((p) => p.pickTarget === m.id);
    for (const m of sim.meats) {
      let g = this.meats.get(m.id);
      if (!g) {
        this.meats.set(m.id, (g = buildMeat()));
        this.scene.add(g);
      }
      g.visible = !me.ghost;
      // It hangs over the ground and turns, and shrinks to what is left while someone cuts it.
      const by = cut(m);
      g.position.set(m.pos.x, sim.world.groundAt(m.pos) + 0.45 + (by ? 0 : Math.sin(time * 2.5 + m.id) * 0.07), m.pos.z);
      g.rotation.y = by ? g.rotation.y : time * 0.9 + m.id;
      g.scale.setScalar(by ? 1 - 0.55 * Math.min(1, sim.pickFraction(by)) : 1);
    }
    if (this.meats.size === sim.meats.length) return;
    for (const [id, g] of this.meats) {
      if (sim.meats.some((m) => m.id === id)) continue;
      this.scene.remove(g);
      this.meats.delete(id);
    }
  }
}
