import {
  dist,
  fromHeading,
  v,
  Vec2,
} from './math';
import { PLAYER_RADIUS } from './constants';
import type { WallNet } from './walls';
import { Boulder, World } from './world';

const blocks = new WeakMap<World, Uint8Array>();

/** Per square meter of a world: 1 where nobody can walk, because of the land: streams, boulders and trees. Worked out once, and kept up to date with the boulders that roads clear. */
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
  const roomFor = (b: Boulder) => b.radius + PLAYER_RADIUS + 0.2;
  for (const b of world.boulders) if (!world.cleared.has(b.pos)) circle(b.pos, roomFor(b));
  for (const t of world.trees) circle(t.pos, t.trunkRadius + PLAYER_RADIUS);
  const biggest = Math.max(0, ...world.boulders.map(roomFor));
  const boulders = new Map(world.boulders.map((b) => [b.pos, b]));
  world.onCleared.push((changed) => {
    for (const pos of changed) {
      const boulder = boulders.get(pos);
      if (!boulder) continue; // (a bush: one can walk through those)
      const r = Math.ceil(roomFor(boulder));
      for (let j = Math.floor(pos.z) - r; j <= Math.ceil(pos.z) + r; j++) {
        for (let i = Math.floor(pos.x) - r; i <= Math.ceil(pos.x) + r; i++) {
          if (i < -halfX || i >= nx - halfX || j < -halfZ || j >= nz - halfZ) continue;
          const c = v(i, j);
          const solid = world.obstaclesNear(c, biggest).some((o) => {
            const b = boulders.get(o.pos);
            return dist(o.pos, c) <= (b ? roomFor(b) : o.radius + PLAYER_RADIUS);
          });
          blocked![(j + halfZ) * nx + i + halfX] = solid || world.blocked(c) ? 1 : 0;
        }
      }
    }
  });
  blocks.set(world, blocked);
  return blocked;
}

/**
 * Grid path finding for AI players, so they can cross the landscape: around
 * boulders and trees, over bridges, and never into a stream or the sea (so never off the edge of the grid). The land changes only where roads clear boulders; the walls that players build come and go too (see WallNet).
 */
export class NavGrid {
  readonly cell = 1;
  /** Cells east-west and north-south. */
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
  private readonly heap = new MinHeap();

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
    let i = Math.round(x) + this.halfX;
    let j = Math.round(z) + this.halfZ;
    // (Nearly always on the map already: the remainder of a division is slow.)
    if (i < 0 || i >= nx) i = ((i % nx) + nx) % nx;
    if (j < 0 || j >= nz) j = ((j % nz) + nz) % nz;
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
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const { blocked } = this;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const c = this.index(a.x + dx * t, a.z + dz * t);
      if (blocked[c] === 1) return false;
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
    const { nx: n, nz, blocked, cost, g, from, seen, closed, heap } = this;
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
      const dx = x > gx ? x - gx : gx - x;
      const dz = z > gz ? z - gz : gz - z;
      return dx > dz ? dx + 0.414 * dz : dz + 0.414 * dx;
    };
    const stamp = ++this.stamp;
    heap.clear();
    g[start] = 0;
    from[start] = -1;
    seen[start] = stamp;
    heap.push(start, h(start % n, Math.floor(start / n)));
    let expanded = 0;
    let found = false;
    while (heap.size > 0) {
      const cur = heap.pop();
      if (cur === goal) {
        found = true;
        break;
      }
      if (closed[cur] === stamp) continue;
      closed[cur] = stamp;
      if (++expanded > maxExpand) break;
      const cx = cur % n;
      const cz = (cur - cx) / n;
      const gCur = g[cur];
      const costCur = cost[cur];
      const west = cx === 0 ? n - 1 : cx - 1;
      const east = cx === n - 1 ? 0 : cx + 1;
      // Whether it is blocked to the west and the east.
      const w = stops(cz * n + west);
      const e = stops(cz * n + east);
      for (let dz = -1; dz <= 1; dz++) {
        const z = dz === 0 ? cz : dz < 0 ? (cz === 0 ? nz - 1 : cz - 1) : cz === nz - 1 ? 0 : cz + 1;
        const row = z * n;
        const ahead = dz !== 0 && stops(row + cx);
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0) {
            if (dz === 0 || ahead) continue;
          } else if (dx < 0 ? w : e) {
            // Blocked itself, or, going diagonally, it would cut a corner past a blocked cell.
            continue;
          } else if (ahead) continue;
          const x = dx === 0 ? cx : dx < 0 ? west : east;
          const nb = row + x;
          const ng = gCur + (dx && dz ? 1.414 : 1) * (cost[nb] + costCur) * 0.5;
          if (seen[nb] === stamp && ng >= g[nb]) continue;
          if (dx && dz && stops(nb)) continue;
          seen[nb] = stamp;
          g[nb] = ng;
          from[nb] = cur;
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

/** How much further than its start a way for one goes, for when they are pushed back (steps). */
const PAST = 60;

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
    /** If it is for one who comes from here: no further than a little past them, as a big world takes long. */
    from?: Vec2,
    /** What walls there are (see WallNet.cells): it goes around those, and through no gate. Left out: as if there were none. */
    built?: Int32Array | null,
  ) {
    const { sizeX: nx, sizeZ: nz } = world;
    const blocked = landBlocks(world);
    this.steps = new Uint16Array(nx * nz).fill(0xffff);
    let edge = [this.cell(Math.round(to.x), Math.round(to.z))];
    this.steps[edge[0]] = 0;
    const start = from && this.cell(Math.round(from.x), Math.round(from.z));
    for (let n = 1; n < reach && edge.length; n++) {
      const next: number[] = [];
      for (const c of edge) {
        // (All around the map is the sea, so this never leaves it.)
        for (const nb of [c + 1, c - 1, c + nx, c - nx]) {
          if (blocked[nb] || built?.[nb] || this.steps[nb] !== 0xffff) continue;
          this.steps[nb] = n;
          next.push(nb);
        }
      }
      edge = next;
      if (start !== undefined && this.steps[start] === n) reach = Math.min(reach, n + PAST);
    }
  }

  private cell(x: number, z: number): number {
    const { sizeX: nx, sizeZ: nz, halfX, halfZ } = this.world;
    return Math.max(0, Math.min(nz - 1, z + halfZ)) * nx + Math.max(0, Math.min(nx - 1, x + halfX));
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
          // (In small steps: a cow that heads for a line that cuts a corner of the bank never gets there.)
          for (let f = 0.1; f <= r && dry; f += 0.2) dry = !this.world.blocked(v(p.x + to.x * f, p.z + to.z * f));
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
      // (And by the water itself, in small steps: a line over free squares can still cut a corner of the bank, or the gap beside a bridge.)
      for (let k = 0.1; k < far && clear; k += 0.2) clear = !this.world.blocked(v(p.x + (ox * k) / far, p.z + (oz * k) / far));
      if (far > 0.01 && (clear || i === 0)) way = v(ox / far, oz / far);
      if (!clear) break;
    }
    return way;
  }
}

/** What has the lowest key comes out first. It is used again for the next search, so that it needs no new memory. */
class MinHeap {
  size = 0;
  private items = new Int32Array(4096);
  private keys = new Float64Array(4096);
  clear() {
    this.size = 0;
  }
  private grow() {
    const { items, keys } = this;
    this.items = new Int32Array(items.length * 2);
    this.items.set(items);
    this.keys = new Float64Array(keys.length * 2);
    this.keys.set(keys);
  }
  push(item: number, key: number) {
    if (this.size === this.items.length) this.grow();
    const it = this.items;
    const ks = this.keys;
    // Room at the end; what is bigger on the way up moves down into it.
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      const kp = ks[p];
      if (kp <= key) break;
      it[i] = it[p];
      ks[i] = kp;
      i = p;
    }
    it[i] = item;
    ks[i] = key;
  }
  pop(): number {
    const it = this.items;
    const ks = this.keys;
    const top = it[0];
    const n = --this.size;
    if (n > 0) {
      const item = it[n];
      const key = ks[n];
      let i = 0;
      for (;;) {
        let m = i * 2 + 1;
        if (m >= n) break;
        let min = ks[m];
        if (m + 1 < n && ks[m + 1] < min) min = ks[++m];
        if (min >= key) break;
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
