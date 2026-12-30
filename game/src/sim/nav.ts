import {
  dist,
  fromHeading,
  v,
  Vec2,
  wrapDX,
  wrapDZ,
} from './math';
import { PLAYER_RADIUS } from './constants';
import type { WallNet } from './walls';
import { World } from './world';

const blocks = new WeakMap<World, Uint8Array>();

/** Per square meter of a world: 1 where nobody can walk, because of the land: streams, boulders and trees. Worked out once. */
export function landBlocks(world: World): Uint8Array {
  let blocked = blocks.get(world);
  if (blocked) return blocked;
  const { sizeX: nx, sizeZ: nz, halfX, halfZ } = world;
  blocked = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (world.blocked(v(i - halfX, j - halfZ))) blocked[j * nx + i] = 1;
  const circle = (c: Vec2, r: number) => {
    for (let j = Math.floor(c.z - r); j <= Math.ceil(c.z + r); j++) {
      for (let i = Math.floor(c.x - r); i <= Math.ceil(c.x + r); i++) {
        if (Math.hypot(i - c.x, j - c.z) > r) continue;
        blocked![((((j + halfZ) % nz) + nz) % nz) * nx + ((((i + halfX) % nx) + nx) % nx)] = 1;
      }
    }
  };
  for (const b of world.boulders) circle(b.pos, b.radius + PLAYER_RADIUS + 0.2);
  for (const t of world.trees) circle(t.pos, t.trunkRadius + PLAYER_RADIUS);
  blocks.set(world, blocked);
  return blocked;
}

/**
 * Grid path finding for AI players, so they can cross the landscape: around
 * boulders and trees, over bridges, and never into a stream. The grid wraps
 * around with the map, so a path can cross the edge. The land never changes; the walls that players build do (see WallNet).
 */
export class NavGrid {
  readonly cell = 1;
  /** Cells east-west and north-south (a mixed world is longer east-west). */
  readonly nx: number;
  readonly nz: number;
  private readonly halfX: number;
  private readonly halfZ: number;
  /** 1 = blocked by the land. */
  private readonly blocked: Uint8Array;
  private readonly cost: Float32Array;
  private readonly g: Float32Array;
  private readonly from: Int32Array;
  private readonly seen: Uint32Array;
  /** The search (stamp) that is done with a cell. */
  private readonly closed: Uint32Array;
  private stamp = 0;

  constructor(
    world: World,
    /** The walls there are now, if any. */
    private readonly walls: () => WallNet | null = () => null,
  ) {
    this.halfX = world.halfX;
    this.halfZ = world.halfZ;
    this.nx = world.sizeX;
    this.nz = world.sizeZ;
    const N = this.nx * this.nz;
    this.blocked = landBlocks(world);
    this.cost = new Float32Array(N);
    this.g = new Float32Array(N);
    this.from = new Int32Array(N);
    this.seen = new Uint32Array(N);
    this.closed = new Uint32Array(N);
    for (let j = 0; j < this.nz; j++) {
      for (let i = 0; i < this.nx; i++) {
        const p = v(i - this.halfX, j - this.halfZ);
        const idx = j * this.nx + i;
        // Steep ground costs more, so paths prefer the easy way around a hill.
        const dh = Math.abs(world.terrainAt(p.x + 1, p.z) - world.terrainAt(p.x - 1, p.z)) +
          Math.abs(world.terrainAt(p.x, p.z + 1) - world.terrainAt(p.x, p.z - 1));
        this.cost[idx] = 1 + dh * 0.6;
      }
    }
  }

  private index(x: number, z: number) {
    const { nx, nz } = this;
    const i = (((Math.round(x) + this.halfX) % nx) + nx) % nx;
    const j = (((Math.round(z) + this.halfZ) % nz) + nz) % nz;
    return j * nx + i;
  }

  isBlocked(p: Vec2) {
    const c = this.index(p.x, p.z);
    return this.blocked[c] === 1 || !!this.walls()?.cells?.[c];
  }

  /**
   * Whether a straight walk from a to b stays on walkable cells. `shut`: the gates that are closed to who walks (left out: all of
   * them; null: a ghost, whom no wall stops).
   */
  clearLine(a: Vec2, b: Vec2, shut?: ReadonlySet<number> | null) {
    const cells = shut === null ? null : this.walls()?.cells;
    const d = dist(a, b);
    const steps = Math.ceil(d / 0.5);
    const dx = wrapDX(b.x - a.x);
    const dz = wrapDZ(b.z - a.z);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const c = this.index(a.x + dx * t, a.z + dz * t);
      if (this.blocked[c] === 1) return false;
      const w = cells ? cells[c] : 0;
      if (w && (w < 0 || !shut || shut.has(w))) return false;
    }
    return true;
  }

  /** The walkable cell closest to p, on the same side of any wall. */
  private nearestFree(p: Vec2, shut?: ReadonlySet<number> | null): number {
    const net = shut === null ? null : this.walls();
    const cells = net?.cells;
    const free = (c: number) => !this.blocked[c] && (!cells || !cells[c] || (cells[c] > 0 && !!shut && !shut.has(cells[c])));
    let idx = this.index(p.x, p.z);
    if (free(idx)) return idx;
    for (let r = 1; r < 8; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          idx = this.index(p.x + dx, p.z + dz);
          if (free(idx) && !(cells && net!.between(p, v(Math.round(p.x) + dx, Math.round(p.z) + dz)))) return idx;
        }
      }
    }
    return -1;
  }

  /** A* from a to b. Returns waypoints (smoothed), ending at b, or null if unreachable. `shut`: see clearLine. */
  findPath(a: Vec2, b: Vec2, shut?: ReadonlySet<number> | null, maxExpand = 60000): Vec2[] | null {
    if (this.clearLine(a, b, shut)) return [b];
    const start = this.nearestFree(a, shut);
    const goal = this.nearestFree(b, shut);
    if (start < 0 || goal < 0) return null;
    const { nx: n, nz, blocked } = this;
    const built = shut === null ? null : this.walls()?.cells;
    const stops = (c: number) => {
      if (blocked[c] === 1) return true;
      if (!built) return false;
      const w = built[c];
      return w !== 0 && (w < 0 || !shut || shut.has(w));
    };
    const gx = goal % n;
    const gz = Math.floor(goal / n);
    const h = (x: number, z: number) => {
      const dx = Math.abs(wrapDX(x - gx));
      const dz = Math.abs(wrapDZ(z - gz));
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    this.stamp++;
    const heap = new MinHeap();
    this.g[start] = 0;
    this.from[start] = -1;
    this.seen[start] = this.stamp;
    heap.push(start, h(start % n, Math.floor(start / n)));
    let expanded = 0;
    let found = false;
    while (heap.size > 0) {
      const cur = heap.pop();
      if (cur === goal) {
        found = true;
        break;
      }
      if (this.closed[cur] === this.stamp) continue;
      this.closed[cur] = this.stamp;
      if (++expanded > maxExpand) break;
      const cx = cur % n;
      const cz = Math.floor(cur / n);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const x = (cx + dx + n) % n;
          const z = (cz + dz + nz) % nz;
          const nb = z * n + x;
          if (stops(nb)) continue;
          // No cutting corners past blocked cells.
          if (dx && dz && (stops(cz * n + x) || stops(z * n + cx))) continue;
          const step = (dx && dz ? 1.414 : 1) * (this.cost[nb] + this.cost[cur]) * 0.5;
          const ng = this.g[cur] + step;
          if (this.seen[nb] === this.stamp && ng >= this.g[nb]) continue;
          this.seen[nb] = this.stamp;
          this.g[nb] = ng;
          this.from[nb] = cur;
          heap.push(nb, ng + h(x, z));
        }
      }
    }
    if (!found) return null;
    const cells: Vec2[] = [];
    for (let c = goal; c !== -1; c = this.from[c]) cells.push(v((c % n) - this.halfX, Math.floor(c / n) - this.halfZ));
    cells.reverse();
    cells[cells.length - 1] = b;
    // String-pulling: keep only the corners needed to stay on walkable ground.
    const out: Vec2[] = [];
    let anchor = a;
    let i = 0;
    while (i < cells.length) {
      let j = cells.length - 1;
      while (j > i && !this.clearLine(anchor, cells[j], shut)) j--;
      out.push(cells[j]);
      anchor = cells[j];
      i = j + 1;
    }
    return out;
  }
}

/**
 * The way to one place from anywhere around: how many steps each cell is from it, over land and bridges. Many can follow one
 * field, each from where it is, for hardly any work.
 */
export class WayField {
  private readonly steps: Uint16Array;

  constructor(
    private readonly world: World,
    to: Vec2,
    /** How far around it goes (steps). */
    reach = 400,
  ) {
    const { sizeX: nx, sizeZ: nz } = world;
    const blocked = landBlocks(world);
    this.steps = new Uint16Array(nx * nz).fill(0xffff);
    let edge = [this.cell(Math.round(to.x), Math.round(to.z))];
    this.steps[edge[0]] = 0;
    for (let n = 1; n < reach && edge.length; n++) {
      const next: number[] = [];
      for (const c of edge) {
        const x = c % nx;
        const z = (c - x) / nx;
        for (const nb of [z * nx + ((x + 1) % nx), z * nx + ((x + nx - 1) % nx), ((z + 1) % nz) * nx + x, ((z + nz - 1) % nz) * nx + x]) {
          if (blocked[nb] || this.steps[nb] !== 0xffff) continue;
          this.steps[nb] = n;
          next.push(nb);
        }
      }
      edge = next;
    }
  }

  private cell(x: number, z: number): number {
    const { sizeX: nx, sizeZ: nz, halfX, halfZ } = this.world;
    return ((((z + halfZ) % nz) + nz) % nz) * nx + ((((x + halfX) % nx) + nx) % nx);
  }

  /** Which way to go from here (a direction of length 1), or nowhere if there is no way. */
  from(p: Vec2, ahead = 5): Vec2 {
    let x = Math.round(p.x);
    let z = Math.round(p.z);
    if (this.steps[this.cell(x, z)] === 0xffff) {
      // Right at the water, at a tree or on the edge of a bridge: to open land close by, on this side, as far along as there is.
      let way = v(0, 0);
      let least = 0xffff;
      for (let r = 1; r <= 3; r++) {
        for (let k = 0; k < 16; k++) {
          const to = fromHeading((k / 16) * Math.PI * 2);
          const steps = this.steps[this.cell(Math.round(p.x + to.x * r), Math.round(p.z + to.z * r))];
          if (steps >= least) continue;
          let dry = true;
          for (let f = 0.5; f <= r && dry; f += 0.5) dry = !this.world.blocked(v(p.x + to.x * f, p.z + to.z * f));
          if (!dry) continue;
          least = steps;
          way = to;
        }
      }
      return way;
    }
    const free = (i: number, j: number) => this.steps[this.cell(i, j)] !== 0xffff;
    let way = v(0, 0);
    for (let i = 0; i < ahead; i++) {
      let best = this.steps[this.cell(x, z)];
      let to: [number, number] | undefined;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const s = this.steps[this.cell(x + dx, z + dz)];
          // (No cutting corners.)
          if (s >= best || (dx && dz && !(free(x + dx, z) && free(x, z + dz)))) continue;
          best = s;
          to = [x + dx, z + dz];
        }
      }
      if (!to) break;
      [x, z] = to;
      // As far ahead as it can walk to straight.
      const [ox, oz] = [x - p.x, z - p.z];
      const far = Math.hypot(ox, oz);
      let clear = true;
      for (let k = 0.5; k < far && clear; k += 0.5) clear = free(Math.round(p.x + (ox * k) / far), Math.round(p.z + (oz * k) / far));
      if (far > 0.01 && (clear || i === 0)) way = v(ox / far, oz / far);
      if (!clear) break;
    }
    return way;
  }
}

class MinHeap {
  private items: number[] = [];
  private keys: number[] = [];
  get size() {
    return this.items.length;
  }
  push(item: number, key: number) {
    const it = this.items;
    const ks = this.keys;
    // Room at the end; what is bigger on the way up moves down into it.
    let i = it.length;
    it.push(item);
    ks.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (ks[p] <= key) break;
      it[i] = it[p];
      ks[i] = ks[p];
      i = p;
    }
    it[i] = item;
    ks[i] = key;
  }
  pop(): number {
    const it = this.items;
    const ks = this.keys;
    const top = it[0];
    const item = it.pop()!;
    const key = ks.pop()!;
    const n = it.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        let min = key;
        if (l < n && ks[l] < min) min = ks[(m = l)];
        if (r < n && ks[r] < min) min = ks[(m = r)];
        if (m === i) break;
        it[i] = it[m];
        ks[i] = min;
        i = m;
      }
      it[i] = item;
      ks[i] = key;
    }
    return top;
  }
}
