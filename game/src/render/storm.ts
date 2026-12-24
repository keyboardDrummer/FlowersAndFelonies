/**
 * How storms look: a gray cloud with rain falling from it, a glowing mark on the ground where the next bolt
 * will land, the bolt itself, a jagged streak of light with a flash, and the glass it leaves behind.
 */
import * as THREE from 'three';
import type { Mover } from './viewCone';
import { Rng, Vec2 } from '../sim/math';
import {
  Glass,
  Storm,
  STORM_HEIGHT,
  StormKind,
  stormPos,
  STORMS,
  STRIKE_RADIUS,
  STRIKE_WARNING,
} from '../sim/storm';

/** Per square meter under the cloud. */
const RAIN = 900 / (Math.PI * 20 * 20);
const RAIN_SPEED = 20;
const DROP_LENGTH = 1.1;
const BOLT_SECONDS = 0.35;

const PUFF_GEO = new THREE.IcosahedronGeometry(1, 2);
/** Its top and its belly, how many puffs those have, and how big they are: a light storm is a small pale cloud, a big one wide and dark. */
const cloudMat = (color: number) => new THREE.MeshLambertMaterial({ color });
const CLOUDS: Record<StormKind, { top: THREE.Material; belly: THREE.Material; puffs: number; size: [number, number] }> = {
  light: { top: cloudMat(0xaab0b8), belly: cloudMat(0x9299a3), puffs: 9, size: [3, 5] },
  big: { top: cloudMat(0x7b818b), belly: cloudMat(0x60666f), puffs: 24, size: [5.5, 10] },
};
const RAIN_MAT = new THREE.LineBasicMaterial({ color: 0xc4d0de, transparent: true, opacity: 0.6, depthWrite: false });
/** How far the mark of a bolt floats above the ground, so the ground does not poke through it. */
const MARK_LIFT = 0.2;
const MARK_RIM = 0.3;
const BOLT_GEO = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
/** Lightning glass: a few pale blue shards sticking out of the ground, glowing a little so they are seen in the rain. */
const SHARD_GEO = new THREE.OctahedronGeometry(1, 0);
const SHARD_MAT = new THREE.MeshLambertMaterial({ color: 0x9fe4ff, emissive: 0x2a7fa8, transparent: true, opacity: 0.85 });

interface StormView {
  /** How far the cloud reaches. */
  radius: number;
  root: THREE.Group;
  rain: THREE.LineSegments;
  /** Each drop's place under the cloud (x, z) and how far it has fallen (0 at the cloud, 1 at the ground). */
  drops: Float32Array;
  ground: number | null;
  mark: THREE.Group;
  /** The spot the mark is shaped for. */
  markAt: Vec2 | null;
}

/** A flat ring (or disc, from 0) in rows of about a meter, fine enough to follow the ground. */
function markGeometry(inner: number, outer: number): THREE.BufferGeometry {
  return new THREE.RingGeometry(inner, outer, 48, Math.max(1, Math.ceil(outer - inner))).rotateX(-Math.PI / 2);
}

/** Lays a mark over the ground around `at`: the ground hides nothing of it, while trees and hills in front do. */
export function drape(geo: THREE.BufferGeometry, at: Vec2, surface: (p: Vec2) => number) {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const base = surface(at);
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, surface({ x: at.x + pos.getX(i), z: at.z + pos.getZ(i) }) - base + MARK_LIFT);
  }
  pos.needsUpdate = true;
  geo.computeBoundingSphere();
}

interface Bolt {
  group: THREE.Group;
  life: number;
}

export class StormViews {
  private readonly views = new Map<number, StormView>();
  private readonly bolts: Bolt[] = [];
  private readonly glassViews = new Map<number, THREE.Group>();
  /** The flash of a bolt: always in the scene, so a bolt does not change the lights (which would stall a frame). */
  private readonly flash = new THREE.PointLight(0xdfe9ff, 0, 90, 1.2);
  private flashLife = 0;
  private readonly rng = new Rng(77);

  constructor(private readonly scene: THREE.Scene) {
    scene.add(this.flash);
  }

  /**
   * Draws the storms. `near` gives the copy of a spot nearest the viewer, `ground` the ground's height there,
   * and `surface` that of the ground or the water over it.
   */
  update(
    storms: Storm[], simTime: number, dt: number,
    near: (p: Vec2) => Vec2, ground: (p: Vec2) => number, surface: (p: Vec2) => number,
  ) {
    for (const s of storms) {
      let sv = this.views.get(s.id);
      if (!sv) this.views.set(s.id, (sv = this.make(s.kind)));
      const c = stormPos(s, simTime);
      const at = near(c);
      // The cloud keeps its height smoothly, over hills and dales.
      const g = ground(c);
      sv.ground = sv.ground === null ? g : sv.ground + (g - sv.ground) * Math.min(1, dt * 0.8);
      sv.root.position.set(at.x, sv.ground, at.z);
      sv.root.rotation.y += dt * 0.02;
      this.rain(sv, dt);
      // The mark of the coming bolt: brighter and faster as it comes.
      sv.mark.visible = !!s.strike;
      if (s.strike) {
        const k = Math.min(1, Math.max(0, 1 - (s.strike.at - simTime) / STRIKE_WARNING));
        const mp = near(s.strike.pos);
        sv.mark.position.set(mp.x, surface(s.strike.pos), mp.z);
        const pulse = 0.5 + 0.5 * Math.sin(simTime * (10 + 30 * k));
        const [fill, ring] = sv.mark.children as THREE.Mesh[];
        if (sv.markAt?.x !== s.strike.pos.x || sv.markAt.z !== s.strike.pos.z) {
          sv.markAt = { ...s.strike.pos };
          for (const m of [fill, ring]) drape(m.geometry, sv.markAt, surface);
        }
        (fill.material as THREE.MeshBasicMaterial).opacity = 0.15 + 0.35 * k * pulse;
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.5 * pulse;
      }
    }
    for (const [id, sv] of this.views) {
      if (storms.some((s) => s.id === id)) continue;
      this.scene.remove(sv.root, sv.mark);
      sv.rain.geometry.dispose();
      for (const m of sv.mark.children as THREE.Mesh[]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
      this.views.delete(id);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.group);
        b.group.traverse((o) => {
          if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose();
        });
        this.bolts.splice(i, 1);
        continue;
      }
      // It flickers.
      b.group.visible = b.life > BOLT_SECONDS * 0.6 || Math.random() > 0.4;
    }
    this.flashLife = Math.max(0, this.flashLife - dt);
    this.flash.intensity = this.flashLife > 0 ? 900 * (this.flashLife / 0.2) * (Math.random() > 0.3 ? 1 : 0.3) : 0;
  }

  /** A bolt lands at this spot (already the copy nearest the viewer), on ground this high. */
  strike(at: Vec2, groundY: number) {
    const group = new THREE.Group();
    group.position.set(at.x, groundY, at.z);
    const top = new THREE.Vector3(this.rng.range(-6, 6), STORM_HEIGHT - 2, this.rng.range(-6, 6));
    const bottom = new THREE.Vector3();
    const mat = () => new THREE.MeshBasicMaterial({ color: 0xf2f7ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const zigzag = (from: THREE.Vector3, to: THREE.Vector3, steps: number, width: number, wander: number) => {
      let prev = from.clone();
      for (let i = 1; i <= steps; i++) {
        const next = from.clone().lerp(to, i / steps);
        if (i < steps) next.add(new THREE.Vector3(this.rng.range(-wander, wander), 0, this.rng.range(-wander, wander)));
        const seg = new THREE.Mesh(BOLT_GEO, mat());
        seg.position.copy(prev).lerp(next, 0.5);
        seg.scale.set(width, prev.distanceTo(next), width);
        seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), next.clone().sub(prev).normalize());
        group.add(seg);
        prev = next;
      }
    };
    zigzag(top, bottom, 10, 0.12, 1.6);
    // A couple of forks that peter out.
    for (let k = 0; k < 2; k++) {
      const from = top.clone().lerp(bottom, this.rng.range(0.2, 0.6));
      const to = from.clone().add(new THREE.Vector3(this.rng.range(-5, 5), -this.rng.range(4, 8), this.rng.range(-5, 5)));
      zigzag(from, to, 4, 0.06, 1);
    }
    this.scene.add(group);
    this.bolts.push({ group, life: BOLT_SECONDS });
    this.flash.position.set(at.x, groundY + 6, at.z);
    this.flashLife = 0.2;
  }

  /** Draws the glass lying about. `time` is the clock that makes it sparkle; it blinks in its last seconds. */
  glass(list: Glass[], simTime: number, time: number, near: (p: Vec2) => Vec2, ground: (p: Vec2) => number) {
    for (const g of list) {
      let view = this.glassViews.get(g.id);
      if (!view) this.glassViews.set(g.id, (view = this.makeGlass(g.id)));
      const at = near(g.pos);
      view.position.set(at.x, ground(g.pos), at.z);
      view.rotation.y = time * 0.6 + g.id;
      view.visible = g.until - simTime > 3 || Math.sin(time * 12) > -0.3;
    }
    for (const [id, view] of this.glassViews) {
      if (list.some((g) => g.id === id)) continue;
      this.scene.remove(view);
      this.glassViews.delete(id);
    }
  }

  private makeGlass(id: number): THREE.Group {
    const group = new THREE.Group();
    const rng = new Rng(id * 31 + 7);
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(SHARD_GEO, SHARD_MAT);
      const a = (i / 4) * Math.PI * 2 + rng.range(0, 1);
      const d = i === 0 ? 0 : rng.range(0.1, 0.25);
      const h = i === 0 ? 0.32 : rng.range(0.14, 0.24);
      shard.position.set(Math.cos(a) * d, h * 0.7, Math.sin(a) * d);
      shard.scale.set(0.07, h, 0.07);
      shard.rotation.set(rng.range(-0.4, 0.4), 0, rng.range(-0.4, 0.4));
      group.add(shard);
    }
    this.scene.add(group);
    return group;
  }

  /** What moves, for the blind spot behind you. */
  movers(): Mover[] {
    return [
      ...[...this.views.values()].flatMap((sv) => [
        { object: sv.root, reach: sv.radius + 10, height: STORM_HEIGHT + 10 },
        { object: sv.mark, reach: STRIKE_RADIUS },
      ]),
      ...this.bolts.map((b) => ({ object: b.group, reach: 12, height: STORM_HEIGHT })),
      ...[...this.glassViews.values()].map((object) => ({ object, reach: 1 })),
    ];
  }

  private make(kind: StormKind): StormView {
    const { radius } = STORMS[kind];
    const cloud = CLOUDS[kind];
    const bellies = Math.round(cloud.puffs * 0.38);
    const root = new THREE.Group();
    const rng = this.rng;
    // A wide heap of dark puffs, flat underneath.
    for (let i = 0; i < cloud.puffs; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = radius * 0.8 * Math.sqrt(rng.next());
      const r = rng.range(...cloud.size);
      const puff = new THREE.Mesh(PUFF_GEO, i < bellies ? cloud.belly : cloud.top);
      puff.position.set(Math.cos(a) * d, STORM_HEIGHT + (i < bellies ? 0 : rng.range(1.5, 4)), Math.sin(a) * d);
      puff.scale.set(r * 1.2, r * 0.45, r);
      // Its shadow darkens the ground under it: what you see of the cloud from below.
      puff.castShadow = true;
      root.add(puff);
    }
    const count = Math.round(RAIN * Math.PI * radius * radius);
    const drops = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = rng.range(0, Math.PI * 2);
      const d = radius * Math.sqrt(rng.next());
      drops[i * 3] = Math.cos(a) * d;
      drops[i * 3 + 1] = Math.sin(a) * d;
      drops[i * 3 + 2] = rng.next();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
    const rain = new THREE.LineSegments(geo, RAIN_MAT);
    rain.frustumCulled = false;
    root.add(rain);
    const mark = new THREE.Group();
    const markMat = (opacity: number) =>
      new THREE.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    mark.add(
      new THREE.Mesh(markGeometry(0, STRIKE_RADIUS), markMat(0.2)),
      new THREE.Mesh(markGeometry(STRIKE_RADIUS - MARK_RIM, STRIKE_RADIUS), markMat(0.8)),
    );
    mark.renderOrder = 5;
    for (const m of mark.children) m.renderOrder = 5;
    this.scene.add(root, mark);
    return { radius, root, rain, drops, ground: null, mark, markAt: null };
  }

  private rain(sv: StormView, dt: number) {
    const pos = sv.rain.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const fall = (RAIN_SPEED * dt) / STORM_HEIGHT;
    for (let i = 0; i < sv.drops.length / 3; i++) {
      let k = sv.drops[i * 3 + 2] + fall;
      if (k > 1) k -= 1;
      sv.drops[i * 3 + 2] = k;
      const x = sv.drops[i * 3];
      const z = sv.drops[i * 3 + 1];
      const y = STORM_HEIGHT * (1 - k);
      arr.set([x, y, z, x - 0.15, y + DROP_LENGTH, z], i * 6);
    }
    pos.needsUpdate = true;
  }
}
