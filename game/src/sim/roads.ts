/**
 * Roads: a player builds waypoints, and pays by the meter for roads to waypoints that are there already. The living
 * are faster on a road, whoever built it. A road is there as long as the waypoints at both its ends are, so
 * bringing one down (or lightning) takes its roads with it.
 *
 * Roads curve. One leaves a waypoint straight ahead, back, left or right (whichever is closest to where it is going),
 * so a waypoint in the middle of a road makes no corner, and turning it shapes the curve. In between, a road
 * bends around trees and boulders. It cannot cross a river, except over a bridge that is close to its way.
 *
 * Boulders and bushes that are still on a road (or on the paving of a waypoint) are gone for as long as it is there.
 *
 * A teleporter is a waypoint too (see shacks.ts): roads run to it just the same.
 *
 * Only the waypoints are in the game's state: where a road runs follows from the two at its ends and the land, so every
 * browser works it out for itself.
 */
import {
  add,
  dist,
  dot,
  fromHeading,
  heading,
  len,
  norm,
  onMap,
  onMapX,
  onMapZ,
  scale,
  sub,
  v,
  Vec2,
  within,
} from './math';
import {
  ROAD_HALF_WIDTH,
  ROAD_LINKS,
  ROAD_MAX,
  ROAD_SPEED,
  roadCost,
  WAYPOINT_RADIUS,
} from '../buildings/waypoint';
import { TOWN_PAVED } from '../buildings/townSquare';
import {
  GatePass,
  isWaypoint,
  Shack,
  shackBody,
} from './shacks';
import {
  crossing,
  wallDist,
  wallMiddle,
  WallNet,
} from './walls';
import { BUSH_MAX, TRUNK_MAX, World } from './world';

export {
  ROAD_HALF_WIDTH,
  ROAD_LINKS,
  ROAD_MAX,
  ROAD_METER_COST,
  ROAD_SPEED,
  roadCost,
} from '../buildings/waypoint';

/** About how far apart the points along a road are. */
const STEP = 1.5;
/** A road takes a bridge if that makes its way at most this much longer: this many times, and this many meters on top. */
const BRIDGE_DETOUR = 1.3;
const BRIDGE_EXTRA = 8;

/** One end of a road. */
export type RoadEnd = Pick<Shack, 'pos' | 'turn'>;

export interface Road {
  /** Along its middle. */
  points: Vec2[];
  length: number;
  /** Why it cannot be built, in a few words; null when it can. */
  problem: string | null;
}

/** Of the four ways a road can leave a waypoint, the one closest to a direction. */
function arm(turn: number, dir: Vec2): Vec2 {
  const quarter = Math.PI / 2;
  return fromHeading(turn + Math.round((heading(dir) - turn) / quarter) * quarter);
}

/** A smooth curve from a to b that leaves along `da` and arrives along `db`; without its last point. */
function curve(a: Vec2, da: Vec2, b: Vec2, db: Vec2): Vec2[] {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(d / STEP));
  const p = add(a, scale(da, d / 3));
  const q = add(b, scale(db, -d / 3));
  return Array.from({ length: n }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    const [k0, k1, k2, k3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return v(k0 * a.x + k1 * p.x + k2 * q.x + k3 * b.x, k0 * a.z + k1 * p.z + k2 * q.z + k3 * b.z);
  });
}

/** Whether a road can lie here: no part of it in a river. */
const dry = (w: World, p: Vec2, side: Vec2) => [0, 0.6, -0.6].every((k) => !w.blocked(onMap(add(p, scale(side, k)))));

/** The way across a road at point i. */
function across(points: Vec2[], i: number): Vec2 {
  const a = points[Math.max(0, i - 1)];
  const b = points[Math.min(points.length - 1, i + 1)];
  const d = norm(v(b.x - a.x, b.z - a.z));
  return v(-d.z, d.x);
}

/** The bridge to take from a to b as its two ends in order, if one is close to the way. */
function bridgeEnds(w: World, a: Vec2, b: Vec2): [Vec2, Vec2] | undefined {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  let best: [Vec2, Vec2] | undefined;
  let shortest = d * BRIDGE_DETOUR + BRIDGE_EXTRA;
  for (const br of w.bridges) {
    const c = add(a, sub(br.center, a));
    // A little past the bridge, so the road is straight before it turns.
    const half = scale(br.dir, br.length / 2 + 0.5);
    const ends: [Vec2, Vec2] = dot(half, sub(b, a)) >= 0 ? [sub(c, half), add(c, half)] : [add(c, half), sub(c, half)];
    const total = Math.hypot(ends[0].x - a.x, ends[0].z - a.z) + br.length + 1 + Math.hypot(b.x - ends[1].x, b.z - ends[1].z);
    if (total >= shortest) continue;
    shortest = total;
    best = ends;
  }
  return best;
}
/** A road that goes straight through several gates and a bridge, in this order. */
function layThrough(w: World, from: Vec2, turn: number, to: Vec2, toTurn: number, all: [Vec2, Vec2][]): Vec2[] {
  const points: Vec2[] = [];
  const fixed: boolean[] = [];
  let at = from;
  let way = arm(turn, sub(all[0][0], from));
  for (const [e, f] of all) {
    const over = norm(sub(f, e));
    const before = curve(at, way, e, over);
    const through = curve(e, over, f, over);
    points.push(...before, ...through);
    fixed.push(...before.map((_, i) => i === 0 && at !== from), ...through.map(() => true));
    [at, way] = [f, over];
  }
  const after = curve(at, way, to, scale(arm(toTurn, sub(at, to)), -1));
  return bend(w, [...points, ...after, to], [...fixed, ...after.map((_, i) => i === 0), false]);
}

/** Moves the points of a road off the trees and boulders they run into, and evens that out along the road. `fixed` points stay. */
function bend(w: World, base: Vec2[], fixed: boolean[]): Vec2[] {
  const n = base.length;
  const sides = base.map((_, i) => across(base, i));
  // How far each point is moved sideways; and for each tree or boulder on the way, which side the road passes it on.
  let off = new Array<number>(n).fill(0);
  const passes = new Map<object, number>();
  const at = (i: number) => add(base[i], scale(sides[i], off[i]));
  let clear = true;
  for (let round = 0; round < 40; round++) {
    clear = true;
    for (let i = 1; i < n - 1; i++) {
      if (fixed[i]) continue;
      const p = at(i);
      for (const o of w.obstaclesNear(onMap(p), ROAD_HALF_WIDTH, true)) {
        const rel = sub(p, o.pos);
        const lateral = dot(rel, sides[i]);
        let side = passes.get(o);
        if (side === undefined) passes.set(o, (side = lateral >= 0 ? 1 : -1));
        const need = o.radius + ROAD_HALF_WIDTH + 0.1;
        const ahead = rel.x * sides[i].z - rel.z * sides[i].x;
        const want = Math.sqrt(Math.max(0, need * need - ahead * ahead));
        if (lateral * side >= want) continue;
        off[i] += side * want - lateral;
        clear = false;
      }
    }
    if (clear) break;
    // Not after the last push: the evening out may bring the road back under a tree.
    if (round < 39) off = off.map((o, i) => (i === 0 || i === n - 1 || fixed[i] ? 0 : o * 0.5 + (off[i - 1] + off[i + 1]) * 0.25));
  }
  return base.map((_, i) => at(i));
}

/** A road goes straight for this far (meters) on both sides of a gate. */
const GATE_STRAIGHT = 2.5;
/** The middle of a road keeps this far from the posts of a gate, and this far from walls. */
const POST_ROOM = 0.9;
/** A road goes through gates that make its way at most this much longer: this many times, and this many meters on top. */
const GATE_DETOUR = 1.5;
const GATE_EXTRA = 12;
/** So many ways through gates it tries. */
const GATE_TRIES = 6;

/** Whether walls stop this road: it can pass only through the middle of a gate. */
function walled(points: Vec2[], net: WallNet): boolean {
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    for (const x of net.near(q, STEP + 1)) {
      const t = crossing(x, p, q);
      if (!x.gate) {
        if (t !== null || wallDist(x, q) < POST_ROOM) return true;
      } else if (t !== null) {
        const at = add(p, scale(sub(q, p), t));
        if (Math.min(dist(at, x.a), dist(at, x.b)) < POST_ROOM) return true;
      }
    }
  }
  return false;
}

/** The road from a to b as planRoad has it, or if walls are in the way of that, one that goes through the gates in them. */
function planPast(w: World, a: RoadEnd, b: RoadEnd, buildings: readonly Shack[], net: WallNet | null): Road & { via: GatePass[] } {
  const direct = { ...planRoad(w, a, b, buildings), via: [] };
  if (!net?.any || direct.problem === 'too far away' || !walled(direct.points, net)) return direct;
  const far = dist(a.pos, b.pos);
  const longest = far * GATE_DETOUR + GATE_EXTRA;
  const middle = add(a.pos, scale(sub(b.pos, a.pos), 0.5));
  const gates = net.near(middle, longest / 2).filter((x) => x.gate).map(wallPass);
  const ways: { via: GatePass[]; length: number }[] = [];
  for (const g of gates) {
    const [to, from] = [dist(a.pos, g.at), dist(g.at, b.pos)];
    ways.push({ via: [g], length: to + from });
    // (Out of one town and into another.)
    for (const h of gates) if (h !== g) ways.push({ via: [g, h], length: to + dist(g.at, h.at) + dist(h.at, b.pos) });
  }
  for (const { via } of ways.filter((x) => x.length <= longest).sort((x, y) => x.length - y.length).slice(0, GATE_TRIES)) {
    const road = planRoad(w, a, b, buildings, via);
    if (!road.problem && !walled(road.points, net)) return { ...road, via };
  }
  return { ...direct, problem: 'a wall is in the way: a road takes a gate' };
}
const wallPass = (g: { a: Vec2; b: Vec2 }): GatePass => {
  const d = sub(g.b, g.a);
  return { at: wallMiddle(g), turn: heading(v(d.z, -d.x)) };
};

/** Where a road from a to b runs, through these gates, and whether it can be built. Buildings on the way (but for waypoints) stop it. */
export function planRoad(w: World, a: RoadEnd, b: RoadEnd, buildings: readonly Shack[] = [], via: readonly GatePass[] = []): Road {
  const from = a.pos;
  const way = sub(b.pos, from);
  const to = add(from, way);
  if (len(way) > ROAD_MAX) return { points: [from, to], length: len(way), problem: 'too far away' };
  /** Straight through each gate, from the side it comes from. */
  const passes: [Vec2, Vec2][] = [];
  for (const g of via) {
    const before = passes.length ? passes[passes.length - 1][1] : from;
    const at = add(before, sub(g.at, before));
    const half = scale(fromHeading(g.turn), GATE_STRAIGHT);
    passes.push(dot(half, sub(at, before)) >= 0 ? [sub(at, half), add(at, half)] : [add(at, half), sub(at, half)]);
  }
  const lay = (crossed?: [Vec2, Vec2]) => {
    const all = crossed ? [...passes, crossed] : passes;
    if (all.length !== 1) {
      const far = (p: Vec2) => Math.hypot(p.x - from.x, p.z - from.z);
      if (all.length) return layThrough(w, from, a.turn, to, b.turn, [...all].sort((x, y) => far(x[0]) - far(y[0])));
    }
    const [ends] = all;
    if (!ends) {
      const line = curve(from, arm(a.turn, way), to, scale(arm(b.turn, scale(way, -1)), -1));
      return bend(w, [...line, to], [...line.map(() => false), false]);
    }
    const [e, f] = ends;
    const over = norm(sub(f, e));
    const before = curve(from, arm(a.turn, sub(e, from)), e, over);
    const bridge = curve(e, over, f, over);
    const after = curve(f, over, to, scale(arm(b.turn, sub(f, to)), -1));
    return bend(w, [...before, ...bridge, ...after, to], [...before.map(() => false), ...bridge.map(() => true), ...after.map((_, i) => i === 0), false]);
  };
  const wet = (points: Vec2[]) =>
    points.some((p, i) => {
      const side = across(points, i);
      const next = points[i + 1];
      return !dry(w, p, side) || (next && !dry(w, v((p.x + next.x) / 2, (p.z + next.z) / 2), side));
    });
  let points = lay();
  let river = wet(points);
  if (river) {
    const ends = bridgeEnds(w, from, to);
    const over = ends && lay(ends);
    if (over && !wet(over)) {
      points = over;
      river = false;
    }
  }
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  const solid = buildings.filter((s) => !isWaypoint(s.kind)).map(shackBody);
  const problem = river
    ? `a ${w.streamKindAt((from.x + to.x) / 2) === 'canyon' ? 'canyon' : 'river'} is in the way`
    : points.some((p) => w.treesNear(onMap(p), 0.5 + TRUNK_MAX).some((t) => within(t.pos, onMap(p), 0.5 + t.trunkRadius)))
      ? 'trees are in the way'
      : points.some((p) => solid.some((s) => within(s.pos, p, s.radius + ROAD_HALF_WIDTH - 0.3)))
        ? 'a building is in the way'
        : null;
  return { points, length, problem };
}

/** A road that is there, and the waypoints at its ends. */
export interface BuiltRoad extends Road {
  id: string;
  from: Shack;
  to: Shack;
  /** How far along the road each of its points is. */
  at: number[];
  /** All of it is within `radius` of this point. */
  middle: Vec2;
  radius: number;
}

/** How far along a road each of its points is. */
function along(points: Vec2[]): number[] {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + dist(points[i - 1], points[i]));
  return at;
}

/** The point of a road that is closest to p (the first, if there are more), by its place in the list. */
function nearest(points: Vec2[], p: Vec2): number {
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = dist(points[i], p);
    if (d < least) [best, least] = [i, d];
  }
  return best;
}

/** Side of the squares that roads are sorted into, to find what is close to a spot quickly. */
const CELL = 4;

/** All the roads there are. */
export class RoadNet {
  readonly roads: BuiltRoad[] = [];
  /** Goes up whenever a waypoint or road comes or goes. */
  version = 0;
  /** The ids of the waypoints these roads are for. */
  private ids: number[] = [];
  /** How many buildings there were at the last look, and the id of the last one. */
  private seen = 0;
  private last: number | undefined;
  /** Pieces of road (and waypoints: from and to are the same), by the square they are in. */
  private readonly cells = new Map<string, { a: Vec2; b: Vec2; r: number }[]>();

  constructor(private readonly world: World) {
    world.clear(new Set());
  }

  /** Brings the roads up to date with the buildings there are now. Quick when no waypoint came or went. */
  update(shacks: readonly Shack[]): this {
    // This is asked many times a step. New buildings get a higher id and go at the end, so as many of them with the same last one are the same ones.
    const last = shacks.at(-1)?.id;
    if (shacks.length === this.seen && last === this.last) return this;
    this.seen = shacks.length;
    this.last = last;
    let n = 0;
    let same = true;
    for (const s of shacks) if (isWaypoint(s.kind) && s.id !== this.ids[n++]) same = false;
    if (same && n === this.ids.length) return this;
    this.ids = shacks.filter((s) => isWaypoint(s.kind)).map((s) => s.id);
    this.version++;
    const old = new Map(this.roads.map((r) => [r.id, r]));
    const points = new Map(shacks.filter((s) => isWaypoint(s.kind)).map((s) => [s.id, s]));
    this.roads.length = 0;
    this.cells.clear();
    for (const from of points.values()) {
      this.addPiece(from.pos, from.pos, WAYPOINT_RADIUS);
      for (const id of from.links ?? []) {
        const to = points.get(id);
        if (!to) continue;
        const name = `${from.id}-${id}`;
        let road = old.get(name);
        if (!road) {
          const plan = planRoad(this.world, from, to, [], from.via?.[id]);
          const middle = onMap(plan.points[plan.points.length >> 1]);
          road = { ...plan, id: name, from, to, at: along(plan.points), middle, radius: Math.max(...plan.points.map((p) => dist(p, middle))) };
        }
        this.roads.push(road);
        for (let i = 1; i < road.points.length; i++) this.addPiece(road.points[i - 1], road.points[i], ROAD_HALF_WIDTH);
      }
    }
    this.clearLand([...points.values()]);
    return this;
  }

  /** Takes the boulders and bushes off the roads and the paving of these waypoints, and puts back those that no road is on any more. */
  private clearLand(waypoints: readonly Shack[]) {
    const w = this.world;
    const gone = new Set<Vec2>();
    const clear = (a: Vec2, b: Vec2, r: number) => {
      const middle = scale(add(a, b), 0.5);
      const reach = dist(a, b) / 2 + r;
      const on = (o: { pos: Vec2; radius: number }) => wallDist({ a, b }, o.pos) < r + o.radius;
      for (const o of w.obstaclesNear(middle, reach, true)) if (w.isBoulder(o.pos) && on(o)) gone.add(o.pos);
      for (const o of w.bushesNear(middle, reach + BUSH_MAX, true)) if (on(o)) gone.add(o.pos);
    };
    for (const s of waypoints) clear(s.pos, s.pos, s.kind === 'town' ? TOWN_PAVED : WAYPOINT_RADIUS);
    for (const { points } of this.roads) for (let i = 1; i < points.length; i++) clear(points[i - 1], points[i], ROAD_HALF_WIDTH);
    w.clear(gone);
  }

  /**
   * The way from a to b along the roads, if that is quicker than going straight: the points to walk to, from where it gets on a road
   * to where it leaves the last one, and how far it is, counted in meters off the road. Rivers and trees on the way there and
   * from there are left to whoever walks.
   */
  route(a: Vec2, b: Vec2): { points: Vec2[]; length: number } | null {
    const direct = dist(a, b);
    if (!this.roads.length || direct < 12) return null;
    /** A way to somewhere: over which piece of which road, after which way before that. */
    interface Stop {
      cost: number;
      line: Line;
      i: number;
      k: number;
      before?: Stop;
    }
    /** Per road: how far each of its points is along it, and its points closest to a and b. */
    // (Only roads that can be on a way that is quicker: even all by road, the way over any point of it is too long for the others.)
    const most = (direct - 3) * ROAD_SPEED;
    const close = this.roads.filter((r) => dist(a, r.middle) + dist(b, r.middle) - 2 * r.radius < most);
    if (!close.length) return null;
    const lines = close.map((r) => ({ r, at: r.at, on: nearest(r.points, a), off: nearest(r.points, b) }));
    type Line = (typeof lines)[number];
    const ride = (l: Line, i: number, k: number) => Math.abs(l.at[i] - l.at[k]) / ROAD_SPEED;
    const piece = (l: Line, i: number, k: number) => (i <= k ? l.r.points.slice(i, k + 1) : l.r.points.slice(k, i + 1).reverse()).map(onMap);
    /** At least this much further from a waypoint to b. */
    const rest = (s: Shack) => dist(s.pos, b) / ROAD_SPEED;
    const best = new Map<number, Stop>();
    let found: Stop | undefined;
    let least = direct - 3;
    const reach = (to: Shack, cost: number, line: Line, i: number, k: number, before?: Stop) => {
      if (cost >= (best.get(to.id)?.cost ?? direct) || cost + rest(to) > least + 1e-6) return false;
      best.set(to.id, { cost, line, i, k, before });
      return true;
    };
    const arrive = (cost: number, line: Line, i: number, k: number, before?: Stop) => {
      if (cost >= least) return;
      least = cost;
      found = { cost, line, i, k, before };
    };
    for (const l of lines) {
      const walk = dist(a, l.r.points[l.on]);
      if (walk >= direct) continue;
      arrive(walk + ride(l, l.on, l.off) + dist(l.r.points[l.off], b), l, l.on, l.off);
      reach(l.r.from, walk + ride(l, l.on, 0), l, l.on, 0);
      reach(l.r.to, walk + ride(l, l.on, l.at.length - 1), l, l.on, l.at.length - 1);
    }
    const open = new Set(best.keys());
    while (open.size) {
      const id = [...open].reduce((x, y) => (best.get(y)!.cost < best.get(x)!.cost ? y : x));
      open.delete(id);
      const s = best.get(id)!;
      for (const l of lines) {
        const end = l.at.length - 1;
        const i = l.r.from.id === id ? 0 : l.r.to.id === id ? end : -1;
        if (i < 0) continue;
        arrive(s.cost + ride(l, i, l.off) + dist(l.r.points[l.off], b), l, i, l.off, s);
        const other = i ? l.r.from : l.r.to;
        if (reach(other, s.cost + ride(l, 0, end), l, i, end - i, s)) open.add(other.id);
      }
    }
    if (!found) return null;
    const pieces: Vec2[][] = [];
    for (let s: Stop | undefined = found; s; s = s.before) pieces.unshift(piece(s.line, s.i, s.k));
    return { points: pieces.flat(), length: least };
  }

  /** The waypoints you can get to along roads from this one, itself included, by id. */
  joined(id: number): Set<number> {
    const found = new Set([id]);
    for (const at of found)
      for (const r of this.roads) {
        if (r.from.id === at) found.add(r.to.id);
        else if (r.to.id === at) found.add(r.from.id);
      }
    return found;
  }

  /** Per town square: the others at the end of its roads. For this version of the network. */
  private readonly ends = new Map<number, Shack[]>();
  private endsFor = -1;
  /** The town squares you can get to along roads from this one without passing through another. */
  towns(id: number): Shack[] {
    if (this.endsFor !== this.version) this.ends.clear();
    this.endsFor = this.version;
    const known = this.ends.get(id);
    if (known) return known;
    const seen = new Set([id]);
    const towns: Shack[] = [];
    const open = [id];
    while (open.length) {
      const at = open.pop()!;
      for (const r of this.roads) {
        const other = r.from.id === at ? r.to : r.to.id === at ? r.from : undefined;
        if (!other || seen.has(other.id)) continue;
        seen.add(other.id);
        if (other.kind === 'town') towns.push(other);
        else open.push(other.id);
      }
    }
    this.ends.set(id, towns);
    return towns;
  }

  private cell(x: number, z: number) {
    return `${Math.floor(onMapX(x) / CELL)},${Math.floor(onMapZ(z) / CELL)}`;
  }

  /** Puts a piece in every square within a square's reach of it. */
  private addPiece(a: Vec2, b: Vec2, r: number) {
    const mid = v((a.x + b.x) / 2, (a.z + b.z) / 2);
    const keys = new Set<string>();
    for (let dx = -CELL; dx <= CELL; dx += CELL / 2) for (let dz = -CELL; dz <= CELL; dz += CELL / 2) keys.add(this.cell(mid.x + dx, mid.z + dz));
    for (const k of keys) {
      const list = this.cells.get(k);
      if (list) list.push({ a, b, r });
      else this.cells.set(k, [{ a, b, r }]);
    }
  }

  /** Whether a spot is on a road or waypoint, or within `margin` (at most a meter) of one. */
  on(p: Vec2, margin = 0): boolean {
    if (!this.cells.size) return false;
    const list = this.cells.get(this.cell(p.x, p.z));
    return !!list && list.some(({ a, b, r }) => {
      const ab = v(b.x - a.x, b.z - a.z);
      const ap = sub(p, a);
      const l2 = dot(ab, ab);
      const t = l2 > 0 ? Math.max(0, Math.min(1, dot(ap, ab) / l2)) : 0;
      return Math.hypot(ap.x - ab.x * t, ap.z - ab.z * t) <= r + margin;
    });
  }
}

/** A waypoint a new one could get a road to, and that road. */
export interface RoadOption extends Road {
  to: Shack;
  cost: number;
  /** The gates it goes through. */
  via: GatePass[];
}

/** The waypoints in reach of a new one, the nearest first, with the road to each. */
export function roadOptions(w: World, at: RoadEnd, shacks: readonly Shack[], net: WallNet | null = null): RoadOption[] {
  return shacks
    .filter((s) => isWaypoint(s.kind) && within(s.pos, at.pos, ROAD_MAX))
    .sort((a, b) => dist(a.pos, at.pos) - dist(b.pos, at.pos))
    .slice(0, ROAD_LINKS)
    .map((to) => {
      const road = planPast(w, at, to, shacks, net);
      return { ...road, to, cost: roadCost(road.length) };
    });
}
