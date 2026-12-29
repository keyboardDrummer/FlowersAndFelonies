import * as THREE from 'three';
import {
  add,
  dist,
  scale,
  sub,
  Vec2,
} from '../sim/math';
import {
  WALL_HALF,
  WALL_HEIGHT,
  wallHp,
  wallMiddle,
  WallOrder,
  WallPiece,
} from '../sim/walls';
import { PREVIEW } from '../buildings/models';

/**
 * How town walls and gates look (what they are is in ../sim/walls.ts): blocks of stone with battlements on top, and gates with two
 * doors that swing open to the inside. All blocks of all walls are one shape, drawn as often as needed.
 */

/** Drawn up to this far away (meters); worked out again when the viewer moved this far. */
const SEEN = 150;
const RESORT = 12;
/** Blocks are about this long, and this many of them make the height. Below the ground there is one more. */
const BLOCK = 1.05;
const COURSES = 4;
const POST = 0.85;
/** How fast the doors swing (times a second), and how far (radians). */
const SWING = 2.5;
const OPEN = 1.75;
const WOOD = new THREE.Color(0x7a4f2a);
const IRON = new THREE.Color(0x35383f);
/** The banner over a gate: open for everyone, or only for the people of the town. */
const BANNER = { open: new THREE.Color(0x4fae4a), town: new THREE.Color(0xc8452f) };
/** The stone of each zone. */
const STONE: Record<string, number> = { start: 0xb4ada0, average: 0xcfa676, warzone: 0x7c8794 };

const unit = new THREE.BoxGeometry(1, 1, 1);
const stoneMat = new THREE.MeshLambertMaterial();
const woodMat = new THREE.MeshLambertMaterial();
const glassMat = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.22, depthWrite: false });

/** A number from 0 to 1 that is always the same for a block. */
const speckle = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** A box: its middle, its size along the wall, up and across, and which way it is turned. */
interface Block {
  x: number;
  y: number;
  z: number;
  size: [number, number, number];
  turn: number;
  color: THREE.Color;
}

export class WallView {
  private readonly stone: Batch;
  private readonly wood: Batch;
  private readonly glass: Batch;
  /** The pieces to draw see-through, by id: they are between the camera and the player. */
  seeThrough: ReadonlySet<number> = new Set();
  private drawn = '';
  private from: Vec2 = { x: Infinity, z: 0 };
  /** How far each gate is open now, 0 to 1. */
  private readonly swings = new Map<number, number>();
  private gates: WallPiece[] = [];
  private last = 0;

  constructor(
    scene: THREE.Scene,
    private readonly ground: (p: Vec2) => number,
    private readonly near: (p: Vec2) => Vec2,
    private readonly zoneAt: (p: Vec2) => string,
  ) {
    this.stone = new Batch(scene, stoneMat);
    this.wood = new Batch(scene, woodMat);
    this.glass = new Batch(scene, glassMat, false);
  }

  /** Call every frame. */
  update(all: readonly WallPiece[], viewer: Vec2, time: number) {
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    if (!all.length && !this.drawn) return;
    let hp = 0;
    for (const w of all) hp += w.hp;
    const key = all.length ? `${all.length}/${all[all.length - 1].id}/${hp}/${[...this.seeThrough].join()}` : '';
    if (key !== this.drawn || Math.hypot(viewer.x - this.from.x, viewer.z - this.from.z) > RESORT) {
      this.drawn = key;
      this.from = { ...viewer };
      const seen = all.filter((w) => {
        const at = this.near(w.a);
        return Math.hypot(at.x - viewer.x, at.z - viewer.z) < SEEN;
      });
      this.gates = seen.filter((w) => w.gate);
      const color = new THREE.Color();
      const draw = (batch: Batch, some: WallPiece[]) => batch.draw(some.flatMap((w) => this.blocks(w, color.setHex(STONE[this.zoneAt(w.center)] ?? STONE.start))));
      draw(this.stone, seen.filter((w) => !this.seeThrough.has(w.id)));
      draw(this.glass, seen.filter((w) => this.seeThrough.has(w.id)));
    }
    // (Of a guest, the pieces are new objects whenever something about them changed.)
    const live = this.gates.length ? new Map(all.filter((w) => w.gate).map((w) => [w.id, w])) : null;
    const doors: Block[] = [];
    for (const { id } of this.gates) {
      const g = live!.get(id);
      if (!g) continue;
      const to = g.ajar ? 1 : 0;
      const was = this.swings.get(id) ?? to;
      const now = was + Math.sign(to - was) * Math.min(Math.abs(to - was), dt * SWING);
      this.swings.set(id, now);
      if (!this.seeThrough.has(id)) doors.push(...this.doors(g, now));
    }
    this.wood.draw(doors);
  }

  /** The stones of a piece: courses of blocks with battlements, or for a gate the posts and what lies across them. */
  private blocks(w: WallPiece | (WallOrder & { id: number; hp: number }), stone: THREE.Color): Block[] {
    const m = wallMiddle(w);
    const at = this.near(m);
    const ab = sub(w.b, w.a);
    const length = dist(w.a, w.b);
    const way = scale(ab, 1 / length);
    const turn = Math.atan2(-way.z, way.x);
    // The more it was hit, the darker and the more it crumbles.
    const worn = 1 - w.hp / wallHp(w.gate);
    const out: Block[] = [];
    const put = (along: number, y: number, size: [number, number, number], seed: number, across = 0) => {
      const shade = (0.88 + 0.2 * speckle(w.id * 7.1 + seed, along)) * (1 - 0.45 * worn);
      out.push({ x: at.x + way.x * along - way.z * across, y, z: at.z + way.z * along + way.x * across, size, turn, color: stone.clone().multiplyScalar(shade) });
    };
    const high = (along: number) => this.ground(add(m, scale(way, along)));
    const post = (along: number, height: number, seed: number) => put(along, high(along) + (height - 0.8) / 2, [POST, height + 0.8, POST], seed);
    if (w.gate) {
      for (const [side, seed] of [[-1, 1], [1, 2]]) {
        post((side * length) / 2, WALL_HEIGHT + 0.75, seed);
        put((side * length) / 2, high((side * length) / 2) + WALL_HEIGHT + 0.85, [POST + 0.22, 0.24, POST + 0.22], seed + 4);
      }
      put(0, (high(-length / 2) + high(length / 2)) / 2 + WALL_HEIGHT + 0.2, [length, 0.5, 0.62], 3);
      return out;
    }
    const n = Math.max(1, Math.round(length / BLOCK));
    const wide = length / n;
    const tall = WALL_HEIGHT / COURSES;
    for (let i = 0; i < n; i++) {
      const along = -length / 2 + (i + 0.5) * wide;
      const y = high(along);
      for (let c = -1; c < COURSES; c++) {
        // Every other course is moved half a block, as masons do.
        const shift = c % 2 ? wide / 4 : -wide / 4;
        const loose = worn * 0.16 * (speckle(w.id + i, c) - 0.5);
        put(along + (n > 1 ? shift * 0.5 : 0), y + (c + 0.5) * tall, [wide * 0.985, tall * 0.96, 2 * WALL_HALF + 0.05 * speckle(i, w.id + c)], i * 13 + c, loose);
      }
      if (i % 2 === 0 && worn < 0.7) put(along, y + WALL_HEIGHT + 0.22, [wide * 0.8, 0.5, 2 * WALL_HALF + 0.08], i + 50);
    }
    for (const [along, seed] of [[-length / 2, 90], [length / 2, 91]]) post(along, WALL_HEIGHT + 0.12, seed);
    return out;
  }

  private doors(g: WallPiece, swing: number): Block[] {
    const at = this.near(wallMiddle(g));
    const m = wallMiddle(g);
    const length = dist(g.a, g.b);
    const way = scale(sub(g.b, g.a), 1 / length);
    const turn = Math.atan2(-way.z, way.x);
    const wide = length / 2 - POST / 2;
    const out: Block[] = [];
    for (const side of [-1, 1]) {
      // It hangs on its post, and opens to the side of the town.
      const hinge = scale(way, side * (length / 2 - POST / 2));
      const y = this.ground(add(m, hinge));
      const door = turn + side * swing * OPEN;
      const dir = { x: Math.cos(door) * -side, z: -Math.sin(door) * -side };
      const plank = (along: number, up: number, size: [number, number, number], color: THREE.Color) =>
        out.push({ x: at.x + hinge.x + dir.x * along, y: y + up, z: at.z + hinge.z + dir.z * along, size, turn: door, color });
      for (let i = 0; i < 4; i++) plank((wide * (i + 0.5)) / 4, WALL_HEIGHT / 2 - 0.05, [wide / 4 - 0.03, WALL_HEIGHT - 0.1, 0.13], WOOD.clone().multiplyScalar(0.85 + 0.3 * speckle(g.id + i, side)));
      for (const up of [0.6, 2.2]) plank(wide / 2, up, [wide, 0.14, 0.19], IRON);
    }
    const top = (this.ground(g.a) + this.ground(g.b)) / 2 + WALL_HEIGHT + 0.2;
    out.push({ x: at.x, y: top - 0.1, z: at.z, size: [0.9, 0.9, 0.72], turn, color: g.open ? BANNER.open : BANNER.town });
    return out;
  }

  /** The see-through model of a piece you are about to build. */
  model(o: WallOrder, ok: boolean): THREE.Group {
    const group = new THREE.Group();
    for (const b of this.blocks({ ...o, id: 0, hp: wallHp(o.gate) }, new THREE.Color(0xffffff))) {
      const mesh = new THREE.Mesh(unit, ok ? PREVIEW.ok : PREVIEW.no);
      place(mesh, b);
      group.add(mesh);
    }
    return group;
  }
}

function place(o: THREE.Object3D, b: Block) {
  o.position.set(b.x, b.y, b.z);
  o.rotation.set(0, b.turn, 0);
  o.scale.set(...b.size);
}

/** Boxes of one material, any number of them. */
class Batch {
  private mesh: THREE.InstancedMesh | null = null;
  private readonly o = new THREE.Object3D();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly mat: THREE.Material,
    private readonly shadow = true,
  ) {}

  draw(blocks: Block[]) {
    if (blocks.length > (this.mesh?.instanceMatrix.count ?? 0)) {
      if (this.mesh) {
        this.scene.remove(this.mesh);
        this.mesh.dispose();
      }
      this.mesh = new THREE.InstancedMesh(unit, this.mat, Math.ceil(blocks.length * 1.5) + 16);
      this.mesh.castShadow = this.mesh.receiveShadow = this.shadow;
      this.scene.add(this.mesh);
    }
    const { mesh, o } = this;
    if (!mesh) return;
    mesh.count = blocks.length;
    mesh.visible = blocks.length > 0;
    if (!blocks.length) return;
    blocks.forEach((b, i) => {
      place(o, b);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, b.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
}
