/**
 * Town walls: pieces that join into a ring around a town, with gates between them. They stop walking, and shots below their top.
 *
 * They are no buildings (see ../buildings): those are round, and much of the game goes through all of them all the time, while a
 * single ring already has some 35 pieces. Here is what a piece is, where the pieces of a ring go, and the map of what walls shut
 * off (WallNet), which route finding uses. What they do in the game is in rules/walls.ts, and how they look in ../render/walls.ts.
 */
import {
  add,
  dist,
  dot,
  fromHeading,
  heading,
  onMap,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import { landBlocks } from './nav';
import { Buckets, World } from './world';

/** What a piece costs (coins). A ring with two gates is about four shops: for a few players together. */
export const WALL_COST = 40;
export const GATE_COST = 150;
/** Hits they take. A sword strikes about 1.4 times a second: some 40 seconds for a wall, and half of that for a gate. */
export const WALL_HP = 56;
export const GATE_HP = 28;
/** Every piece costs its builder one coin this often (seconds): a whole ring about as much as one shop. */
export const WALL_UPKEEP_EVERY = 270;
/** When they cannot pay, it falls apart this much later (seconds), unless they can by then. */
export const WALL_GRACE = 60;

/** How high a wall is (meters), above the ground on both sides: a jump gets nobody over it. */
export const WALL_HEIGHT = 3;
/** Half its thickness. */
export const WALL_HALF = 0.3;
/** About how long a piece is, and the least and most it can be. */
export const WALL_LENGTH = 4;
export const WALL_MIN = 0.8;
export const WALL_MAX = 4.8;
/** The ring around a town is this far from the middle of its square: just outside the reach of the town. */
export const WALL_RING = 22;
/** Walls keep this far from any town square, and are at most this far from their own. */
export const WALL_NEAR = 20.4;
export const WALL_FAR = 36;
/** You build a piece at most this far away. */
export const WALL_REACH = 8;
/** As many pieces as there can be on the map. */
export const WALL_TOTAL = 800;

/** Who may go through is this close to a gate when it opens (meters)... */
export const GATE_NOTICE = 3.5;
/** ...and it does not close on anyone this close to it. */
export const GATE_CLEAR = 1;

/** Ends this close together (meters) are joined. */
export const WALL_JOIN = 0.35;

export interface WallPiece {
  id: number;
  /** Its ends, in this order: the town is on the side where sideOf is more than 0. */
  a: Vec2;
  b: Vec2;
  /** The middle of the town square it was built for: that stays, also when the square comes down. */
  center: Vec2;
  gate?: true;
  /** A gate only: it stands open for everyone. Otherwise it opens for who belongs to the town, and for anyone who wants out. */
  open?: boolean;
  /** A gate only: it is open right now. */
  ajar?: boolean;
  hp: number;
  owner: number;
  ownerName: string;
  /** When its upkeep is due; and, if that was not paid, when it falls apart. */
  dueAt: number;
  fallsAt?: number;
}

/** An order for a piece. */
export type WallOrder = Pick<WallPiece, 'a' | 'b' | 'gate'>;

export const wallCost = (gate: unknown) => (gate ? GATE_COST : WALL_COST);
export const wallHp = (gate: unknown) => (gate ? GATE_HP : WALL_HP);

const isSpot = (p: unknown): p is Vec2 => Number.isFinite((p as Vec2 | undefined)?.x) && Number.isFinite((p as Vec2).z);
/** To the hundredths that guests get, so that a piece is in the same place for everyone. */
export const tidySpot = (p: Vec2): Vec2 => {
  const w = onMap(p);
  return { x: Math.round(w.x * 100) / 100, z: Math.round(w.z * 100) / 100 };
};

/** Only what belongs in an order; nothing if it makes no sense. */
export function cleanWall(x: unknown): WallOrder | undefined {
  const o = x as WallOrder | undefined;
  return isSpot(o?.a) && isSpot(o.b) ? { a: tidySpot(o.a), b: tidySpot(o.b), ...(o.gate ? { gate: true as const } : {}) } : undefined;
}

// ---- shapes -------------------------------------------------------------------

type Line = Pick<WallPiece, 'a' | 'b'>;

export const wallMiddle = ({ a, b }: Line): Vec2 => onMap(add(a, scale(sub(b, a), 0.5)));
/** The point of a piece closest to p. */
export function closestOn({ a, b }: Line, p: Vec2): Vec2 {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  return add(a, scale(ab, l2 > 0 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0));
}
/** How far p is from the middle line of a piece. */
export const wallDist = (w: Line, p: Vec2) => dist(p, closestOn(w, p));
/** Which side of a piece p is on: more than 0 on the side of the town. */
export const sideOf = ({ a, b }: Line, p: Vec2) => {
  const ab = sub(b, a);
  const ap = sub(p, a);
  return ab.z * ap.x - ab.x * ap.z;
};
/** How far along the way from p to q (0 to 1) it crosses the middle line of a piece; null when it does not. */
export function crossing(w: Line, p: Vec2, q: Vec2): number | null {
  const d = sub(q, p);
  const e = sub(w.b, w.a);
  const r = sub(w.a, p);
  const n = d.x * e.z - d.z * e.x;
  if (Math.abs(n) < 1e-9) return null;
  const t = (r.x * e.z - r.z * e.x) / n;
  const u = (r.x * d.z - r.z * d.x) / n;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
/** The same line, with its ends in the order that a piece has them. */
export const facingTown = (o: WallOrder, center: Vec2): WallOrder => (sideOf(o, center) >= 0 ? o : { ...o, a: o.b, b: o.a });

// ---- where the pieces of a ring go ---------------------------------------------

const TURN = Math.PI * 2;
const positive = (a: number) => ((a % TURN) + TURN) % TURN;

/**
 * The pieces still missing from the ring around a town square, given what stands there and where roads cross it (headings from
 * the middle): each road gets a gate with the road through the middle of it, and what is left in between is divided evenly.
 * Building any of them leaves the others where they were, so it does not matter who builds which first.
 */
export function ringGaps(center: Vec2, walls: readonly WallPiece[], roads: readonly number[]): WallOrder[] {
  const at = (h: number) => tidySpot(add(center, scale(fromHeading(h), WALL_RING)));
  const wide = 2 * Math.asin(WALL_LENGTH / 2 / WALL_RING);
  /** The parts of the ring that are taken: from which heading, how far on. */
  const taken: { from: number; wide: number; gate?: true }[] = [];
  for (const w of walls) {
    if (!within(w.center, center, 1)) continue;
    const [p, q] = [sub(w.a, center), sub(w.b, center)];
    if ([p, q].some((x) => Math.abs(Math.hypot(x.x, x.z) - WALL_RING) > WALL_JOIN)) continue;
    const [h, k] = [heading(p), heading(q)];
    const on = positive(k - h);
    taken.push(on < Math.PI ? { from: positive(h), wide: on } : { from: positive(k), wide: TURN - on });
  }
  const free = (from: number, w: number) => taken.every((t) => positive(from - t.from) >= t.wide - 1e-3 && positive(t.from - from) >= w - 1e-3);
  const gates: WallOrder[] = [];
  for (const h of roads) {
    // Where a wall is in the way of a gate right in the middle of the road, one a bit to the side does as well.
    for (const off of [0, 0.02, -0.02, 0.04, -0.04]) {
      const from = positive(h + off - wide / 2);
      if (!free(from, wide)) continue;
      taken.push({ from, wide, gate: true });
      gates.push({ a: at(from), b: at(from + wide), gate: true });
      break;
    }
  }
  const step = (from: number, room: number): WallOrder[] => {
    const length = (w: number) => 2 * WALL_RING * Math.sin(w / 2);
    if (room < Math.PI && length(room) < WALL_JOIN) return [];
    // (With one of them built, the rest is divided into just as many as are left. None is longer than WALL_MAX.)
    const n = Math.max(1, Math.round(room / wide), Math.ceil(room / wide / 1.15));
    return Array.from({ length: n }, (_, i) => ({ a: at(from + (i * room) / n), b: at(from + ((i + 1) * room) / n) }));
  };
  if (!taken.length) return step(0, TURN);
  taken.sort((s, t) => s.from - t.from);
  return [
    ...gates,
    ...taken.flatMap((t, i) => {
      const next = taken[(i + 1) % taken.length];
      const room = taken.length === 1 ? TURN - t.wide : positive(next.from - t.from) - t.wide;
      return room > 1e-3 ? step(t.from + t.wide, room) : [];
    }),
  ];
}

/** The ends that no other piece is joined to: there a wall can go on. */
export function looseEnds(walls: readonly WallPiece[], near: Vec2, r: number): Vec2[] {
  const close = walls.filter((w) => within(wallMiddle(w), near, r + WALL_MAX));
  return close.flatMap((w) => [w.a, w.b].filter((e) => within(e, near, r) && !close.some((x) => x !== w && (within(x.a, e, WALL_JOIN) || within(x.b, e, WALL_JOIN)))));
}

// ---- what walls shut off ----------------------------------------------------------

/** Cells whose middle is this close to the line of a piece are not for walking. More than 0.71 leaves no way through anywhere. */
const BAND = 0.9;
/** A corner of at most this many cells, say between a wall and a boulder, is no place to be in: who ends up there is let out (see stepWalls). */
const NOOK = 12;

/** The land divided into parts that walls (and rivers) keep apart. */
export interface Regions {
  /** Per cell: which part it is in; 0: nobody can walk there. */
  of: Int32Array;
  /** Per gate: the parts on the side of the town, and on the other side. */
  sides: Map<number, { inner: Set<number>; outer: Set<number> }>;
  /** The parts outside all walls. (More than one, where rivers keep them apart.) */
  outside: Set<number>;
  /** Those, and the parts that one can get out of, by gates that let everyone out. */
  open: Set<number>;
  /** Whether someone could get shut in: a part, bigger than a nook, with no way out. */
  trap: boolean;
}

export class WallNet {
  /** Goes up whenever a piece comes or goes. */
  version = 0;
  private seen = '';
  private walls: readonly WallPiece[] = [];
  private byPlace!: Buckets<WallPiece>;
  /** Per cell: 0: no wall, -1: a wall, otherwise the id of a gate. */
  private band: Int32Array | null = null;
  private parts: { version: number; land: number; regions: Regions } | null = null;
  private tried: { key: string; trap: boolean } | null = null;

  constructor(private readonly world: World) {}

  /** Brings it up to date with the pieces there are now. Quick when none came or went. */
  update(walls: readonly WallPiece[]): this {
    // New pieces get a higher id and go at the end, so as many of them with the same last one are the same ones.
    const seen = walls.length ? `${walls.length}/${walls[walls.length - 1].id}` : '';
    // (Guests get new objects for pieces that changed, in a list that stays the same.)
    this.walls = walls;
    if (seen === this.seen) return this;
    this.seen = seen;
    this.version++;
    this.byPlace = new Buckets(this.world.sizeX, this.world.sizeZ);
    for (const w of walls) this.byPlace.add(wallMiddle(w), w);
    this.band = null;
    return this;
  }

  get any(): boolean {
    return this.walls.length > 0;
  }

  /** The pieces that come within r of p. */
  near(p: Vec2, r: number): WallPiece[] {
    if (!this.walls.length) return [];
    return this.byPlace.around(p, r + WALL_MAX / 2).filter((w) => within(p, wallMiddle(w), r + WALL_MAX / 2) && wallDist(w, p) <= r);
  }

  /** The first piece that is in the way from p to q: a gate that is open now is not. */
  between(p: Vec2, q: Vec2): WallPiece | undefined {
    if (!this.walls.length) return undefined;
    const middle = add(p, scale(sub(q, p), 0.5));
    let best: WallPiece | undefined;
    let first = Infinity;
    for (const w of this.near(middle, dist(p, q) / 2 + 0.01)) {
      if (w.ajar) continue;
      const t = crossing(w, p, q);
      if (t !== null && t < first) [best, first] = [w, t];
    }
    return best;
  }

  private mark(band: Int32Array, w: Line, as: number) {
    const { sizeX: nx, sizeZ: nz, halfX, halfZ } = this.world;
    const m = wallMiddle(w);
    const r = Math.ceil(dist(w.a, w.b) / 2 + BAND);
    for (let j = Math.round(m.z) - r; j <= Math.round(m.z) + r; j++)
      for (let i = Math.round(m.x) - r; i <= Math.round(m.x) + r; i++) {
        if (wallDist(w, { x: i, z: j }) > BAND) continue;
        band[((((j + halfZ) % nz) + nz) % nz) * nx + ((((i + halfX) % nx) + nx) % nx)] = as;
      }
  }

  private lay(walls: readonly (Line & { id: number; gate?: true })[]): Int32Array {
    const band = new Int32Array(this.world.sizeX * this.world.sizeZ);
    // Walls last: right next to one, a gate gives no room.
    for (const w of walls) if (w.gate) this.mark(band, w, w.id);
    for (const w of walls) if (!w.gate) this.mark(band, w, -1);
    return band;
  }

  /** Per cell what stands there (see band), or null when there are no walls. */
  get cells(): Int32Array | null {
    if (!this.walls.length) return null;
    return (this.band ??= this.lay(this.walls));
  }

  /** The parts the walls make now. */
  get regions(): Regions | null {
    if (!this.walls.length) return null;
    // (Roads clear boulders, which can be part of a ring.)
    const land = this.world.clearedVersion;
    if (this.parts?.version !== this.version || this.parts.land !== land) this.parts = { version: this.version, land, regions: this.divide(this.cells!, this.walls) };
    return this.parts.regions;
  }

  /** Whether another piece here would shut people in: a part of the land with no gate to get out by. */
  wouldTrap(o: WallOrder): boolean {
    // It can only close something off when it touches something in two places.
    const n = Math.max(1, Math.ceil(dist(o.a, o.b)));
    let touches = 0;
    for (let i = 0; i <= n; i++) if (this.touches(add(o.a, scale(sub(o.b, o.a), i / n)))) touches++;
    if (touches < 2) return false;
    const key = `${this.version}/${this.world.clearedVersion}/${o.a.x},${o.a.z},${o.b.x},${o.b.z},${o.gate ?? ''}`;
    if (this.tried?.key !== key) {
      const all = [...this.walls, { ...o, id: 1e9 }];
      this.tried = { key, trap: this.divide(this.lay(all), all).trap };
    }
    return this.tried.trap;
  }

  /** Whether these pieces, all together with those that stand, would close off this spot, and shut nobody in. */
  wouldEnclose(orders: readonly WallOrder[], at: Vec2): boolean {
    const all = [...this.walls, ...orders.map((o, i) => ({ ...o, id: 1e9 + i }))];
    const r = this.divide(this.lay(all), all);
    // (The middle of a town may have something on it: any ground around it will do.)
    const parts = new Set(Array.from({ length: 12 }, (_, i) => r.of[this.cell(at.x + Math.sin(i) * 6, at.z + Math.cos(i) * 6)]));
    parts.delete(0);
    return !r.trap && parts.size > 0 && ![...parts].some((l) => r.outside.has(l));
  }

  private touches(p: Vec2): boolean {
    if (this.near(p, 2.5).length) return true;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (landBlocks(this.world)[this.cell(p.x + dx, p.z + dz)]) return true;
    return false;
  }

  private cell(x: number, z: number): number {
    const { sizeX: nx, sizeZ: nz, halfX, halfZ } = this.world;
    return ((((Math.round(z) + halfZ) % nz) + nz) % nz) * nx + ((((Math.round(x) + halfX) % nx) + nx) % nx);
  }

  private divide(band: Int32Array, walls: readonly (Line & { id: number; gate?: true })[]): Regions {
    const { sizeX: nx, sizeZ: nz, halfX, halfZ } = this.world;
    const land = landBlocks(this.world);
    const of = new Int32Array(nx * nz);
    const queue = new Int32Array(nx * nz);
    const size: number[] = [0];
    for (let c = 0; c < of.length; c++) {
      if (of[c] || land[c] || band[c]) continue;
      const label = size.length;
      let n = 0;
      let k = 0;
      of[c] = label;
      queue[n++] = c;
      while (k < n) {
        const at = queue[k++];
        const x = at % nx;
        const row = at - x;
        const near = [row + (x + 1 === nx ? 0 : x + 1), row + (x === 0 ? nx - 1 : x - 1), at + nx < of.length ? at + nx : x, at >= nx ? at - nx : of.length - nx + x];
        for (const nb of near) {
          if (of[nb] || land[nb] || band[nb]) continue;
          of[nb] = label;
          queue[n++] = nb;
        }
      }
      size.push(n);
    }
    // Which parts were one before there were walls: those on both sides of a piece, or of several in a row.
    const root = size.map((_, i) => i);
    const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
    const sides: Regions['sides'] = new Map();
    for (const w of walls) {
      const ab = sub(w.b, w.a);
      const n = Math.max(1, Math.ceil(dist(w.a, w.b)));
      const out = { x: -ab.z / dist(w.a, w.b), z: ab.x / dist(w.a, w.b) };
      const found = { inner: new Set<number>(), outer: new Set<number>() };
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const p = add(w.a, scale(ab, t));
        for (const d of [1.3, 1.9]) {
          for (const side of [-1, 1]) {
            const q = add(p, scale(out, side * d));
            const l = of[((((Math.round(q.z) + halfZ) % nz) + nz) % nz) * nx + ((((Math.round(q.x) + halfX) % nx) + nx) % nx)];
            // (Not past the ends of a gate: there it may be around the corner.)
            if (l && (!w.gate || (t > 0.2 && t < 0.8))) found[side < 0 ? 'inner' : 'outer'].add(l);
          }
        }
      }
      const all = [...found.inner, ...found.outer];
      for (const l of all) root[find(l)] = find(all[0]);
      if (w.gate) sides.set(w.id, found);
    }
    // The biggest of those is outside; everywhere else there must be a way out, through gates away from the town.
    const biggest = new Map<number, number>();
    for (let l = 1; l < size.length; l++) {
      const r = find(l);
      if (size[l] > (size[biggest.get(r) ?? 0] ?? 0)) biggest.set(r, l);
    }
    const outside = new Set(biggest.values());
    const open = new Set(outside);
    for (let more = true; more; ) {
      more = false;
      for (const { inner, outer } of sides.values()) {
        if (![...outer].some((l) => open.has(l))) continue;
        for (const l of inner) if (!open.has(l)) more = !!open.add(l);
      }
    }
    return { of, sides, outside, open, trap: size.some((n, l) => n > NOOK && !open.has(l)) };
  }

  /** The part a spot is in; right against a wall or a tree, that next to it on this side. 0: none. */
  regionAt(p: Vec2): number {
    const r = this.regions;
    if (!r) return 0;
    const { sizeX: nx, sizeZ: nz, halfX, halfZ } = this.world;
    const at = (x: number, z: number) => r.of[((((Math.round(z) + halfZ) % nz) + nz) % nz) * nx + ((((Math.round(x) + halfX) % nx) + nx) % nx)];
    const here = at(p.x, p.z);
    if (here) return here;
    for (let d = 1; d <= 4; d++) {
      let best = 0;
      let least = Infinity;
      for (let dz = -d; dz <= d; dz++)
        for (let dx = -d; dx <= d; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
          const q = { x: Math.round(p.x) + dx, z: Math.round(p.z) + dz };
          const l = at(q.x, q.z);
          const far = dist(p, q);
          if (l && far < least && !this.crossed(p, q)) [best, least] = [l, far];
        }
      if (best) return best;
    }
    return 0;
  }

  /** Whether one can stand on the cell at p. */
  walkable(p: Vec2): boolean {
    const c = this.cell(p.x, p.z);
    return !landBlocks(this.world)[c] && !this.cells?.[c];
  }

  /** Whether any piece, open gates too, is between two spots close together. */
  private crossed(p: Vec2, q: Vec2): boolean {
    return this.near(p, dist(p, q) + 0.1).some((w) => crossing(w, p, q) !== null);
  }

  /**
   * Where someone in this part (see regionAt) can walk to, who can open these gates: the parts, and the gates that stay shut for them. Anyone can
   * go out through any gate. (Where a ring is not closed, out and in are the same part: then they walk around instead.)
   */
  reach(from: number, opens: (gate: WallPiece) => boolean): { parts: Set<number>; shut: Set<number> } {
    const regions = this.regions;
    const parts = new Set([from]);
    const gates = this.walls.filter((w) => w.gate);
    const shut = new Set(gates.filter((g) => !opens(g)).map((g) => g.id));
    if (!regions || !from) return { parts, shut };
    for (let more = true; more; ) {
      more = false;
      for (const g of gates) {
        const s = regions.sides.get(g.id);
        if (!s) continue;
        const inside = [...s.inner].some((l) => parts.has(l));
        const outside = [...s.outer].some((l) => parts.has(l));
        if (shut.has(g.id) ? !inside || outside : !inside && !outside) continue;
        shut.delete(g.id);
        for (const l of [...s.inner, ...s.outer]) if (!parts.has(l)) more = !!parts.add(l);
      }
    }
    return { parts, shut };
  }
}
