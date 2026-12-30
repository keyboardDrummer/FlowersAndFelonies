/**
 * What is close to a spot, without going through everything on the map: so that a bigger map with more on it takes no more work
 * for each player.
 */
import {
  Vec2,
  within,
  wrapX,
  wrapZ,
} from './math';
import type {
  BallField,
  Flower,
  Player,
  ShootSpot,
  Totem,
} from './rules';
import type { Shack } from './shacks';
import type { Sim } from './sim';
import { Storm, stormPos } from './storm';
import type { Arena } from './world';

/** Cells are at least this wide (meters). */
const CELL = 16;

/**
 * Nothing further away than this matters to anyone (meters): it is just more than the longest way between two spots of one zone,
 * so that in a zone of its own everything counts. Without it, everybody would keep an eye on everybody, however big the world.
 */
export const REGION = 230;

/**
 * Finds things by where they are. It looks where each thing is once, when it is first asked something after `open`: from then until
 * `close` things may move by a little (`slack`), but whatever goes further must be told (`moved`). While it is closed anything can
 * happen, so then it goes through the whole list.
 */
export class Places<T extends object> {
  /** For tests: compare every answer with what going through the whole list gives. */
  static check = false;

  private slack = -1;
  private stale = true;
  private count = 0;
  /** The furthest any of them reaches. */
  private widest = 0;
  private last: T | undefined = undefined;
  private readonly nx: number;
  private readonly nz: number;
  /** The first thing in each cell, and for each thing the next one in its cell (its number in the list; -1: none). */
  private readonly head: Int32Array;
  private next = new Int32Array(64);
  private found = new Int32Array(64);

  constructor(
    private readonly list: () => readonly T[],
    /** Where a thing is. */
    private readonly at: (x: T) => Vec2,
    private readonly sizeX: number,
    private readonly sizeZ: number,
    /** How far a thing reaches around that, for `around`. */
    private readonly reach: (x: T) => number = () => 0,
  ) {
    this.nx = Math.max(1, Math.floor(sizeX / CELL));
    this.nz = Math.max(1, Math.floor(sizeZ / CELL));
    this.head = new Int32Array(this.nx * this.nz);
  }

  open(slack: number) {
    this.slack = slack;
    this.stale = true;
  }

  close() {
    this.slack = -1;
  }

  /** Something went further than `slack`. */
  moved() {
    this.stale = true;
  }

  /** Everything at most r from p, in the order of the list. */
  within(p: Vec2, r: number): T[] {
    const list = this.list();
    const { at } = this;
    const { nx, nz, sizeX, sizeZ, head } = this;
    const far = r + this.slack;
    const spanX = Math.min(nx, Math.ceil((2 * far * nx) / sizeX) + 1);
    const spanZ = Math.min(nz, Math.ceil((2 * far * nz) / sizeZ) + 1);
    if (this.slack < 0 || list.length < 8 || spanX * spanZ * 2 > nx * nz) return list.filter((x) => within(at(x), p, r));
    this.look(list);
    // (Where the cells to look in start; past the edge of the map they go on at the other side.)
    const x0 = spanX === nx ? 0 : Math.floor(((wrapX(p.x) + sizeX / 2 - far) * nx) / sizeX) + nx;
    const z0 = spanZ === nz ? 0 : Math.floor(((wrapZ(p.z) + sizeZ / 2 - far) * nz) / sizeZ) + nz;
    const { next, found } = this;
    let n = 0;
    for (let j = 0; j < spanZ; j++) {
      const row = ((z0 + j) % nz) * nx;
      for (let i = 0; i < spanX; i++) for (let k = head[row + ((x0 + i) % nx)]; k >= 0; k = next[k]) if (within(at(list[k]), p, r)) found[n++] = k;
    }
    if (n > 1) {
      if (n > 24) found.subarray(0, n).sort();
      else
        for (let i = 1; i < n; i++) {
          const k = found[i];
          let j = i - 1;
          for (; j >= 0 && found[j] > k; j--) found[j + 1] = found[j];
          found[j + 1] = k;
        }
    }
    const out: T[] = [];
    for (let i = 0; i < n; i++) out.push(list[found[i]]);
    if (Places.check) {
      const all = list.filter((x) => within(at(x), p, r));
      if (all.length !== out.length || all.some((x, i) => x !== out[i])) throw new Error(`Places: found ${out.length} things within ${r} m of (${p.x}, ${p.z}) instead of ${all.length}: something moved without telling it`);
    }
    return out;
  }

  /** Everything that reaches to within this margin of p, in the order of the list. */
  around(p: Vec2, margin: number): T[] {
    const list = this.list();
    const { at, reach } = this;
    const near = (x: T) => within(p, at(x), reach(x) + margin);
    if (this.slack < 0 || list.length < 8) return list.filter(near);
    this.look(list);
    return this.within(p, this.widest + margin).filter(near);
  }

  /** Works out where everything is, if that is not known. */
  private look(list: readonly T[]) {
    if (!this.stale && this.count === list.length && this.last === list[list.length - 1]) return;
    const { nx, nz, sizeX, sizeZ, head } = this;
    const n = list.length;
    if (this.next.length < n) {
      this.next = new Int32Array(2 * n);
      this.found = new Int32Array(2 * n);
    }
    const { next } = this;
    head.fill(-1);
    this.widest = 0;
    for (let k = 0; k < n; k++) {
      const { x, z } = this.at(list[k]);
      this.widest = Math.max(this.widest, this.reach(list[k]));
      const i = Math.min(nx - 1, Math.floor(((wrapX(x) + sizeX / 2) * nx) / sizeX));
      const j = Math.min(nz - 1, Math.floor(((wrapZ(z) + sizeZ / 2) * nz) / sizeZ));
      next[k] = head[j * nx + i];
      head[j * nx + i] = k;
    }
    this.count = n;
    this.last = list[n - 1];
    this.stale = false;
  }
}

/** What a game keeps track of the places of. */
export class Nearby {
  readonly players: Places<Player>;
  readonly totems: Places<Totem>;
  readonly shacks: Places<Shack>;
  readonly flowers: Places<Flower>;
  readonly fields: Places<BallField>;
  readonly ranges: Places<ShootSpot>;
  readonly storms: Places<Storm>;
  private readonly all: Pick<Places<object>, 'open' | 'close'>[];
  /** What was worked out since `open` (see once). */
  private readonly known = new Map<string, unknown>();
  private opened = false;

  constructor(sim: Sim) {
    const { sizeX, sizeZ } = sim.world;
    const pos = (x: { pos: Vec2 }) => x.pos;
    const center = (x: { arena: Arena }) => x.arena.center;
    const radius = (x: { arena: Arena }) => x.arena.radius;
    this.players = new Places(() => sim.players, pos, sizeX, sizeZ);
    this.totems = new Places(() => sim.totems, pos, sizeX, sizeZ);
    this.shacks = new Places(() => sim.shacks, pos, sizeX, sizeZ);
    this.flowers = new Places(() => sim.flowers, pos, sizeX, sizeZ);
    this.fields = new Places(() => sim.fields, center, sizeX, sizeZ, radius);
    this.ranges = new Places(() => sim.ranges, center, sizeX, sizeZ, radius);
    this.storms = new Places(() => sim.storms, (s) => stormPos(s, sim.time), sizeX, sizeZ);
    this.all = [this.players, this.totems, this.shacks, this.flowers, this.fields, this.ranges, this.storms];
  }

  /** From now until `close` things move at most this far (meters), or tell it (see Places). */
  open(slack: number) {
    for (const x of this.all) x.open(slack);
    this.known.clear();
    this.opened = true;
  }

  close() {
    for (const x of this.all) x.close();
    this.opened = false;
  }

  /** The keep-up fields a spot is on, or at most this far outside. */
  fieldsAt(p: Vec2, margin: number): BallField[] {
    return this.fields.around(p, margin);
  }

  /** The pigeon shoots a spot is in, or at most this far outside. */
  rangesAt(p: Vec2, margin: number): ShootSpot[] {
    return this.ranges.around(p, margin);
  }

  /** Something about the whole world that is the same for everyone who asks, and does not change while bots decide what to do: worked out for the first of them only. */
  once<V>(what: string, find: () => V): V {
    if (!this.opened) return find();
    if (!this.known.has(what)) this.known.set(what, find());
    return this.known.get(what) as V;
  }
}
