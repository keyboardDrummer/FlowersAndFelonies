import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  DECOR_COLORS,
  Decoration,
  DECORATIONS,
  DecorKind,
} from '../sim/decorations';
import type { Vec2 } from '../sim/math';

/**
 * How decorations look (what they are is in ../sim/decorations.ts). There can be hundreds, so all of a kind are drawn at once: each
 * kind is a few joined shapes, drawn as often as there are of it. A shape is painted, or gets the colour its builder chose.
 */

/** What a part of a model is: painted, in the chosen colour, giving light in that colour, or turning in that colour. */
type Layer = 'painted' | 'dyed' | 'glow' | 'spin';

const WOOD = 0x8a5a2e;
const DARK = 0x4a3020;
const PLANK = 0xb07a40;
const STONE = 0xb5b2aa;
const LEAF = 0x3f8f3a;
const LEAF_LIGHT = 0x58ab48;
const IRON = 0x2f3238;
const SKIN = 0xf0c49a;
const SNOW = 0xf7fbff;
const STRAW = 0xe3c15f;
const WATER = 0x6fc6ee;

/** Puts the shapes of one model together, by layer. */
class Parts {
  readonly layers = new Map<Layer, THREE.BufferGeometry[]>();
  /** Where the turning part turns around, and how fast. */
  hub = new THREE.Vector3();

  /** A shape at a place; `paint` is its own colour, and in the chosen colour how bright. */
  add(layer: Layer, geo: THREE.BufferGeometry, paint: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    const c = layer === 'painted' ? new THREE.Color(paint) : new THREE.Color(paint, paint, paint);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const list = this.layers.get(layer);
    if (list) list.push(g);
    else this.layers.set(layer, [g]);
    return this;
  }
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (top: number, bottom: number, h: number, n = 10) => new THREE.CylinderGeometry(top, bottom, h, n);
const ball = (r: number, n = 10) => new THREE.SphereGeometry(r, n, Math.max(5, Math.round(n * 0.7)));
const cone = (r: number, h: number, n = 10) => new THREE.ConeGeometry(r, h, n);

/** A flower: petals in the chosen colour around a yellow heart, looking up and a bit outward. */
function flower(p: Parts, x: number, y: number, z: number, size: number, shade = 1) {
  p.add('dyed', new THREE.IcosahedronGeometry(size, 0), shade, x, y, z, 0.3, x * 9, 0.2, 1, 0.6, 1);
  p.add('painted', ball(size * 0.42, 5), 0xffe27a, x, y + size * 0.5, z);
}

/** Every kind, its front to +z, standing on the ground. */
const BUILD: Record<DecorKind, (p: Parts) => void> = {
  stone(p) {
    p.add('dyed', new THREE.IcosahedronGeometry(0.34, 1), 1, 0, 0.04, 0, 0, 0.4, 0, 1, 0.36, 0.8);
    p.add('painted', new THREE.TorusGeometry(0.15, 0.025, 4, 14), 0xffffff, 0, 0.15, 0, Math.PI / 2, 0, 0, 1, 0.8, 1);
  },
  planter(p) {
    p.add('painted', box(0.9, 0.3, 0.42), PLANK, 0, 0.15, 0);
    for (const x of [-0.42, 0.42]) p.add('painted', box(0.08, 0.36, 0.48), DARK, x, 0.18, 0);
    p.add('painted', box(0.78, 0.05, 0.34), 0x4b3524, 0, 0.3, 0);
    for (let i = 0; i < 7; i++) {
      const x = -0.33 + i * 0.11;
      const z = i % 2 ? 0.08 : -0.08;
      const y = 0.46 + ((i * 7) % 4) * 0.035;
      p.add('painted', cone(0.09, 0.24, 5), i % 2 ? LEAF : LEAF_LIGHT, x, 0.4, z);
      flower(p, x, y, z, 0.085, i % 3 ? 1 : 0.85);
    }
  },
  gnome(p) {
    p.add('painted', cyl(0.13, 0.2, 0.34, 10), 0x3f6fb5, 0, 0.25, 0);
    p.add('painted', cyl(0.185, 0.185, 0.05, 10), DARK, 0, 0.2, 0);
    for (const x of [-0.09, 0.09]) p.add('painted', ball(0.08, 8), DARK, x, 0.06, 0.05, 0, 0, 0, 1, 0.8, 1.5);
    for (const x of [-0.18, 0.18]) p.add('painted', cyl(0.045, 0.05, 0.24, 6), 0x3f6fb5, x, 0.3, 0.05, -0.5, 0, x * 2);
    p.add('painted', ball(0.13, 10), SKIN, 0, 0.5, 0);
    p.add('painted', ball(0.035, 6), 0xe79a78, 0, 0.5, 0.135);
    for (const x of [-0.05, 0.05]) p.add('painted', ball(0.016, 5), 0x111111, x, 0.54, 0.118);
    p.add('painted', cone(0.125, 0.27, 8), 0xffffff, 0, 0.37, 0.085, Math.PI - 0.15, 0, 0, 1, 1, 0.55);
    p.add('dyed', cone(0.155, 0.42, 10), 1, 0, 0.76, -0.01, -0.08);
  },
  pinwheel(p) {
    p.add('painted', cyl(0.025, 0.035, 1.35, 6), 0xf4ead2, 0, 0.67, 0);
    p.add('painted', ball(0.05, 8), 0xffd54a, 0, 1.3, 0.11);
    p.hub.set(0, 1.3, 0.07);
    for (let i = 0; i < 4; i++) {
      // Each vane is folded: one bright half and one in the shade. They go around the hub.
      const a = (i / 4) * Math.PI * 2;
      for (const [turn, bright] of [[0.2, 1], [-0.2, 0.72]]) {
        const vane = new THREE.ConeGeometry(0.15, 0.36, 3).translate(0, 0.2, 0);
        p.add('spin', vane, bright, 0, 0, 0, 0, 0, a + turn, 1, 1, 0.16);
      }
    }
  },
  lantern(p) {
    p.add('painted', cyl(0.13, 0.16, 0.1, 8), IRON, 0, 0.05, 0);
    p.add('painted', cyl(0.035, 0.05, 1.45, 8), IRON, 0, 0.8, 0);
    p.add('painted', cyl(0.15, 0.09, 0.07, 6), IRON, 0, 1.52, 0);
    p.add('glow', cyl(0.13, 0.1, 0.28, 6), 1, 0, 1.69, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      p.add('painted', box(0.018, 0.29, 0.018), IRON, Math.sin(a) * 0.125, 1.69, Math.cos(a) * 0.125);
    }
    p.add('painted', cone(0.2, 0.17, 6), IRON, 0, 1.91, 0);
    p.add('painted', ball(0.035, 6), IRON, 0, 2.01, 0);
  },
  flag(p) {
    p.add('painted', cyl(0.1, 0.13, 0.12, 8), STONE, 0, 0.06, 0);
    p.add('painted', cyl(0.03, 0.045, 2.9, 7), 0xf4ead2, 0, 1.5, 0);
    p.add('painted', ball(0.07, 8), 0xffd54a, 0, 2.98, 0);
    // The cloth hangs in waves, and ends in two points.
    for (let i = 0; i < 6; i++) p.add('dyed', box(0.17, 0.62 - (i > 4 ? 0.1 : 0), 0.025), i % 2 ? 0.86 : 1, 0.11 + i * 0.16, 2.58 - i * 0.025, 0, 0, i % 2 ? 0.35 : -0.35, 0);
    p.add('painted', cyl(0.12, 0.12, 0.04, 14), 0xffffff, 0.45, 2.55, 0, Math.PI / 2, 0, 0);
  },
  bench(p) {
    for (const x of [-0.55, 0.55]) {
      p.add('painted', box(0.08, 0.44, 0.44), IRON, x, 0.22, 0);
      p.add('painted', box(0.07, 0.5, 0.06), IRON, x, 0.66, -0.23, -0.15);
      p.add('painted', box(0.07, 0.05, 0.42), IRON, x, 0.64, 0);
    }
    for (let i = 0; i < 3; i++) p.add('dyed', box(1.3, 0.05, 0.13), i % 2 ? 0.9 : 1, 0, 0.46, -0.14 + i * 0.15);
    for (let i = 0; i < 2; i++) p.add('dyed', box(1.3, 0.13, 0.045), i % 2 ? 0.9 : 1, 0, 0.67 + i * 0.17, -0.22 - i * 0.03, -0.15);
  },
  topiary(p) {
    p.add('dyed', cyl(0.34, 0.25, 0.42, 10), 1, 0, 0.21, 0);
    p.add('painted', cyl(0.37, 0.37, 0.06, 10), 0xfaf6ee, 0, 0.41, 0);
    p.add('painted', cyl(0.05, 0.06, 1.2, 6), WOOD, 0, 0.9, 0);
    for (const [r, y] of [[0.4, 0.78], [0.3, 1.3], [0.19, 1.7]]) p.add('painted', new THREE.IcosahedronGeometry(r, 1), y > 1 && y < 1.5 ? LEAF_LIGHT : LEAF, 0, y, 0, y, y, 0);
  },
  snowman(p) {
    p.add('painted', ball(0.46, 12), SNOW, 0, 0.38, 0);
    p.add('painted', ball(0.33, 12), SNOW, 0, 0.95, 0);
    p.add('painted', ball(0.23, 12), SNOW, 0, 1.38, 0);
    p.add('painted', cone(0.045, 0.28, 6), 0xff8c2e, 0, 1.38, 0.33, Math.PI / 2);
    for (const x of [-0.08, 0.08]) p.add('painted', ball(0.028, 6), 0x111111, x, 1.46, 0.2);
    for (let i = 0; i < 3; i++) p.add('painted', ball(0.03, 6), 0x111111, 0, 0.82 + i * 0.13, 0.32 - Math.abs(i - 1) * 0.02);
    for (const s of [-1, 1]) p.add('painted', cyl(0.015, 0.025, 0.55, 5), DARK, s * 0.5, 1.12, 0, 0, 0, -s * 1.05);
    p.add('painted', cyl(0.27, 0.27, 0.03, 14), 0x23252b, 0, 1.56, 0);
    p.add('painted', cyl(0.17, 0.17, 0.26, 14), 0x23252b, 0, 1.69, 0);
    p.add('dyed', new THREE.TorusGeometry(0.21, 0.06, 6, 14), 1, 0, 1.2, 0, Math.PI / 2);
    p.add('dyed', box(0.1, 0.36, 0.05), 0.9, 0.12, 1.03, 0.31, -0.15, 0, 0.1);
  },
  scarecrow(p) {
    p.add('painted', cyl(0.04, 0.05, 1.5, 6), WOOD, 0, 0.75, 0);
    p.add('painted', cyl(0.03, 0.03, 1.3, 6), WOOD, 0, 1.2, 0, 0, 0, Math.PI / 2);
    p.add('dyed', cyl(0.17, 0.25, 0.6, 8), 1, 0, 1.02, 0);
    for (const s of [-1, 1]) {
      p.add('dyed', cyl(0.07, 0.1, 0.46, 7), 0.88, s * 0.36, 1.2, 0, 0, 0, s * Math.PI / 2);
      for (let i = 0; i < 3; i++) p.add('painted', cone(0.03, 0.2, 4), STRAW, s * 0.65, 1.2 + (i - 1) * 0.04, 0, 0, 0, -s * (Math.PI / 2) + (i - 1) * 0.4);
    }
    for (let i = 0; i < 6; i++) p.add('painted', cone(0.05, 0.24, 4), STRAW, Math.sin(i) * 0.16, 0.66, Math.cos(i) * 0.16, Math.PI);
    p.add('painted', box(0.12, 0.12, 0.02), 0xfaf6ee, 0.08, 0.95, 0.225, -0.13, 0, 0.2);
    p.add('painted', ball(0.18, 9), 0xe9d3a4, 0, 1.52, 0);
    for (const x of [-0.065, 0.065]) p.add('painted', ball(0.026, 5), 0x111111, x, 1.56, 0.16);
    p.add('painted', box(0.13, 0.015, 0.02), 0x7a3a1e, 0, 1.45, 0.17);
    p.add('painted', cyl(0.32, 0.34, 0.03, 12), STRAW, 0, 1.64, 0, 0.06);
    p.add('painted', cone(0.18, 0.28, 10), STRAW, 0, 1.78, 0, 0.06);
  },
  birdbath(p) {
    p.add('painted', cyl(0.24, 0.32, 0.12, 12), STONE, 0, 0.06, 0);
    p.add('painted', cyl(0.09, 0.14, 0.75, 10), STONE, 0, 0.48, 0);
    p.add('painted', cyl(0.46, 0.14, 0.2, 16), STONE, 0, 0.93, 0);
    p.add('dyed', new THREE.TorusGeometry(0.45, 0.04, 6, 20), 1, 0, 1.03, 0, Math.PI / 2);
    p.add('painted', cyl(0.42, 0.42, 0.02, 16), WATER, 0, 1.035, 0);
    // A bird of stone on the rim: it scares nobody, and nobody hunts it.
    p.add('painted', ball(0.09, 8), 0xd9d6cd, 0.36, 1.16, 0.1, 0, 0.6, 0, 1, 0.9, 1.4);
    p.add('painted', ball(0.06, 8), 0xd9d6cd, 0.42, 1.26, 0.19);
    p.add('painted', cone(0.02, 0.07, 5), 0xffb03a, 0.455, 1.25, 0.25, Math.PI / 2, 0, -0.5);
  },
  arch(p) {
    const n = 15;
    for (const z of [-0.18, 0.18]) {
      for (const x of [-1.15, 1.15]) p.add('painted', cyl(0.05, 0.06, 1.65, 6), 0xf4ead2, x, 0.82, z);
      p.add('painted', new THREE.TorusGeometry(1.15, 0.05, 5, 16, Math.PI), 0xf4ead2, 0, 1.65, z);
    }
    // Leaves all along it, with flowers in between.
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const up = k < 0.25 ? k * 4 : k > 0.75 ? (1 - k) * 4 : 1;
      const a = Math.min(1, Math.max(0, (k - 0.25) * 2)) * Math.PI;
      const x = -1.15 * Math.cos(a);
      const y = up < 1 ? 0.3 + up * 1.35 : 1.65 + 1.15 * Math.sin(a);
      p.add('painted', new THREE.IcosahedronGeometry(0.2, 0), i % 2 ? LEAF : LEAF_LIGHT, x, y, 0, i, i * 2, 0, 1, 1, 1.35);
      flower(p, x + (i % 2 ? 0.08 : -0.08), y + 0.08, 0.25, 0.1);
      flower(p, x + (i % 2 ? -0.08 : 0.08), y, -0.25, 0.1, 0.88);
    }
  },
  fountain(p) {
    p.add('painted', cyl(0.86, 0.92, 0.42, 20), STONE, 0, 0.21, 0);
    p.add('dyed', cyl(0.935, 0.935, 0.14, 20), 1, 0, 0.23, 0);
    p.add('painted', new THREE.TorusGeometry(0.82, 0.08, 6, 24), 0xd3d0c6, 0, 0.43, 0, Math.PI / 2);
    p.add('painted', cyl(0.76, 0.76, 0.02, 20), WATER, 0, 0.425, 0);
    p.add('painted', cyl(0.1, 0.17, 0.85, 10), STONE, 0, 0.8, 0);
    p.add('painted', cyl(0.42, 0.12, 0.16, 16), STONE, 0, 1.22, 0);
    p.add('painted', cyl(0.38, 0.38, 0.02, 16), WATER, 0, 1.3, 0);
    p.add('dyed', ball(0.1, 9), 1, 0, 1.4, 0);
    // The water: up out of the top, and over the edge of the bowl.
    p.add('painted', cone(0.05, 0.42, 6), 0xdaf3ff, 0, 1.68, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      p.add('painted', cyl(0.018, 0.035, 0.88, 5), 0xc4ebfb, Math.sin(a) * 0.45, 0.86, Math.cos(a) * 0.45);
      p.add('painted', ball(0.07, 6), 0xffffff, Math.sin(a) * 0.45, 0.43, Math.cos(a) * 0.45, 0, 0, 0, 1, 0.35, 1);
    }
  },
};

interface Model {
  parts: { layer: Layer; geometry: THREE.BufferGeometry }[];
  hub: THREE.Vector3;
}
const models = new Map<DecorKind, Model>();
/** The shapes of a kind, made when it is first seen. */
function modelOf(kind: DecorKind): Model {
  let m = models.get(kind);
  if (!m) {
    const p = new Parts();
    BUILD[kind](p);
    m = { hub: p.hub, parts: [...p.layers].map(([layer, geos]) => ({ layer, geometry: mergeGeometries(geos) })) };
    models.set(kind, m);
  }
  return m;
}

const MATERIALS: Record<Layer, THREE.Material> = {
  painted: new THREE.MeshLambertMaterial({ vertexColors: true }),
  dyed: new THREE.MeshLambertMaterial({ vertexColors: true }),
  spin: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const PALETTE = DECOR_COLORS.map((c) => new THREE.Color(c.color));

/** One on its own: for a picture, or where one is about to stand. Its shapes are shared: do not dispose them. */
export function decorModel(kind: DecorKind, color: number): THREE.Group {
  const { parts, hub } = modelOf(kind);
  const g = new THREE.Group();
  for (const { layer, geometry } of parts) {
    const m = new THREE.InstancedMesh(geometry, MATERIALS[layer], 1);
    m.setMatrixAt(0, new THREE.Matrix4());
    if (layer !== 'painted') m.setColorAt(0, PALETTE[color]);
    if (layer === 'spin') m.position.copy(hub);
    g.add(m);
  }
  return g;
}

/** Further than this from the viewer they are not drawn (meters), and they are sorted out again once the viewer went this far. */
const SEEN = 130;
const RESORT = 6;
/** One that is put down pops up this fast (seconds). */
const POP = 0.35;

interface Batch {
  meshes: { layer: Layer; mesh: THREE.InstancedMesh }[];
  room: number;
  /** Those that turn, for the next frames. */
  spins: { x: number; y: number; z: number; turn: number; id: number }[];
}

/** All the decorations in the world. */
export class DecorView {
  private readonly batches = new Map<DecorKind, Batch>();
  private readonly known = new Map<number, { d: Decoration; since: number }>();
  private drawn = '';
  private from: Vec2 = { x: Infinity, z: 0 };
  private popping = false;

  constructor(
    private readonly scene: THREE.Scene,
    /** The height of the ground, and the copy of a spot on the wrap-around map to draw at. */
    private readonly ground: (p: Vec2) => number,
    private readonly near: (p: Vec2) => Vec2,
  ) {}

  /** Call every frame. Returns those that broke since the last one. */
  update(all: readonly Decoration[], viewer: Vec2, time: number): Decoration[] {
    const gone: Decoration[] = [];
    const key = `${all.length}/${all.length ? all[all.length - 1].id : 0}`;
    const changed = key !== this.drawn;
    if (changed) {
      const first = this.drawn === '';
      this.drawn = key;
      const live = new Set(all.map((d) => d.id));
      for (const [id, { d }] of this.known) {
        if (live.has(id)) continue;
        gone.push(d);
        this.known.delete(id);
      }
      for (const d of all) if (!this.known.has(d.id)) this.known.set(d.id, { d, since: first ? -Infinity : time });
    }
    if (changed || this.popping || Math.hypot(viewer.x - this.from.x, viewer.z - this.from.z) > RESORT) this.sort(viewer, time);
    this.spin(time);
    return gone;
  }

  private sort(viewer: Vec2, time: number) {
    this.from = { ...viewer };
    this.popping = false;
    const by = new Map<DecorKind, { d: Decoration; at: Vec2; size: number }[]>();
    for (const { d, since } of this.known.values()) {
      const at = this.near(d.pos);
      if (Math.hypot(at.x - viewer.x, at.z - viewer.z) > SEEN) continue;
      const k = Math.min(1, (time - since) / POP);
      if (k < 1) this.popping = true;
      const list = by.get(d.kind);
      // It overshoots a little.
      const one = { d, at, size: k < 1 ? Math.max(0.01, k * (1 + 0.6 * (1 - k))) : 1 };
      if (list) list.push(one);
      else by.set(d.kind, [one]);
    }
    const o = new THREE.Object3D();
    for (const { id: kind } of DECORATIONS) {
      const list = by.get(kind) ?? [];
      const b = this.batch(kind, list.length);
      if (!b) continue;
      b.spins = [];
      for (const { layer, mesh } of b.meshes) {
        mesh.count = list.length;
        mesh.visible = list.length > 0;
        list.forEach(({ d, at, size }, i) => {
          const y = this.ground(d.pos);
          if (layer === 'spin') b.spins.push({ x: at.x, y, z: at.z, turn: d.turn, id: d.id });
          o.position.set(at.x, y, at.z);
          o.rotation.set(0, d.turn, 0);
          o.scale.setScalar(size);
          o.updateMatrix();
          mesh.setMatrixAt(i, o.matrix);
          if (layer !== 'painted') mesh.setColorAt(i, PALETTE[d.color]);
        });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        // (Left out of the picture as a whole, when none of them is in it.)
        mesh.computeBoundingSphere();
      }
    }
  }

  private readonly place = new THREE.Matrix4();
  private readonly turner = new THREE.Matrix4();

  /** Pinwheels turn, each at its own pace. */
  private spin(time: number) {
    for (const [kind, b] of this.batches) {
      if (!b.spins.length) continue;
      const { hub } = modelOf(kind);
      for (const { layer, mesh } of b.meshes) {
        if (layer !== 'spin') continue;
        b.spins.forEach((s, i) => {
          this.place.makeRotationY(s.turn);
          this.place.setPosition(s.x + Math.sin(s.turn) * hub.z, s.y + hub.y, s.z + Math.cos(s.turn) * hub.z);
          this.turner.makeRotationZ(-time * (2 + ((s.id * 0.618) % 1) * 2.5));
          mesh.setMatrixAt(i, this.place.multiply(this.turner));
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  /** The meshes of a kind, with room for this many. None as long as there never was one. */
  private batch(kind: DecorKind, n: number): Batch | undefined {
    const had = this.batches.get(kind);
    if (had ? had.room >= n : !n) return had;
    for (const { mesh } of had?.meshes ?? []) {
      this.scene.remove(mesh);
      mesh.dispose();
    }
    const room = Math.max(16, n * 2);
    const meshes = modelOf(kind).parts.map(({ layer, geometry }) => {
      const mesh = new THREE.InstancedMesh(geometry, MATERIALS[layer], room);
      mesh.castShadow = layer !== 'glow' && kind !== 'stone';
      mesh.receiveShadow = layer !== 'glow';
      this.scene.add(mesh);
      return { layer, mesh };
    });
    const made: Batch = { meshes, room, spins: [] };
    this.batches.set(kind, made);
    return made;
  }
}

/** What flies off one that breaks. */
export const decorChips = (d: Decoration): number[] => [DECOR_COLORS[d.color].color, DECOR_COLORS[d.color].color, d.kind === 'snowman' ? SNOW : d.kind === 'fountain' || d.kind === 'birdbath' ? STONE : PLANK, 0xffffff];

let pictures: Map<string, string> | null = null;
/** A small picture of every kind in one colour, drawn once per colour with a little offscreen renderer. */
export function decorPictures(color: number): Map<string, string> {
  pictures ??= new Map();
  if (pictures.has(`stone${color}`)) return pictures;
  let r: THREE.WebGLRenderer;
  try {
    r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return pictures;
  }
  r.setPixelRatio(1);
  r.setSize(128, 128);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(2, 3, 4);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
  for (const { id } of DECORATIONS) {
    const m = decorModel(id, color);
    m.rotation.y = 0.45;
    scene.add(m);
    const all = new THREE.Box3().setFromObject(m);
    const c = all.getCenter(new THREE.Vector3());
    const d = (all.getSize(new THREE.Vector3()).length() / 2) * 0.92 / Math.sin((cam.fov * Math.PI) / 360);
    cam.position.set(c.x, c.y + d * 0.28, c.z + d * 0.96);
    cam.lookAt(c);
    r.render(scene, cam);
    pictures.set(`${id}${color}`, r.domElement.toDataURL());
    scene.remove(m);
    for (const x of m.children) (x as THREE.InstancedMesh).dispose();
  }
  r.dispose();
  r.forceContextLoss();
  return pictures;
}
