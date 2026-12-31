/** Building town walls and gates, going through them, and breaking them (what they are, and the numbers, are in ../walls.ts). */
import { PLAYER_RADIUS } from '../constants';
import { alive } from '../herding';
import {
  add,
  angleDiff,
  dist,
  heading,
  isPos,
  onMap,
  scale,
  sub,
  Vec2,
  within,
} from '../math';
import {
  isShop,
  Shack,
  shackBody,
  TOWN_REACH,
} from '../shacks';
import type { Sim } from '../sim';
import {
  cleanWall,
  closestOn,
  facingTown,
  GATE_CLEAR,
  GATE_NOTICE,
  looseEnds,
  ringGaps,
  sideOf,
  tidySpot,
  WALL_FAR,
  WALL_GRACE,
  WALL_HALF,
  WALL_HEIGHT,
  WALL_LENGTH,
  WALL_MAX,
  WALL_MIN,
  WALL_NEAR,
  WALL_REACH,
  WALL_RING,
  WALL_TOTAL,
  WALL_UPKEEP_EVERY,
  wallCost,
  wallDist,
  wallHp,
  wallMiddle,
  WallNet,
  WallOrder,
  WallPiece,
} from '../walls';
import { Weapon } from '../weapons';
import type { Arrow } from './combat';
import { OnSim } from './onSim';
import { ghostOnly } from './totems';
import type { Player } from './types';

/** The most the ground may differ in height from one end of a piece to the other. */
const SLOPE = 2.5;
/** The middle of someone walking stays this far from the middle line of a wall. */
const ROOM = WALL_HALF + PLAYER_RADIUS;
/** A road goes this far (meters) under a wall at most: its edge may. */
const ROAD_EDGE = -0.5;
/** How often it looks whether someone is shut in (seconds). */
const STUCK_CHECK = 0.5;
/** For so long (seconds) it goes by what it worked out about where someone can walk to. */
const WAY_KEPT = 0.5;
/** Someone who moved further than this in one step did not walk (meters). */
const LEAP = 2.5;

/** What you would build where you point, with why you cannot; or the piece that stands there already. */
export interface WallPlan {
  order: WallOrder | null;
  problem: string | null;
  there?: WallPiece;
}

export class WallRules extends OnSim {
  static readonly lists = {
    walls: 'shared',
  } as const;
  static readonly ids = {
    nextWallId: (sim: Sim) => sim.walls.map((w) => w.id),
  };
  static readonly mends = {
    walls: (x: Partial<WallPiece>, sim: Sim): WallPiece | undefined =>
      isPos(x.a) && isPos(x.b) && isPos(x.center) ? { hp: wallHp(x.gate), owner: -1, ownerName: 'Someone', dueAt: sim.time + WALL_UPKEEP_EVERY, ...(x as Pick<WallPiece, 'id' | 'a' | 'b' | 'center'>) } : undefined,
  };
  static readonly orders = {
    wall: cleanWall,
    /** Take down this piece (by id), at once. */
    unwall: (x: unknown) => (Number.isInteger(x) ? (x as number) : undefined),
    /** Leave this gate (by id) open for everyone, or not anymore. */
    turnGate: (x: unknown) => (Number.isInteger(x) ? (x as number) : undefined),
  };

  /** All pieces that stand, the oldest first. Ghosts go through them. */
  readonly walls: WallPiece[] = [];
  nextWallId = 1;
  private net: WallNet | null = null;
  /** Where the living were at the end of the last step, by id: walls keep them on the side they were on. */
  private readonly wallFrom = new Map<number, Vec2>();
  /** Where everyone can walk to, as worked out for the part of the land they were in. */
  private readonly ways = new Map<number, { part: number; until: number; version: number; parts: Set<number>; shut: Set<number> }>();
  private stuckCheckAt = 0;
  private herdsCheckedFor = 0;
  private crossings: { key: string; at: number[] } | null = null;

  /** What the walls there are now shut off. */
  get wallNet(): WallNet {
    const sim = this as unknown as Sim;
    return (this.net ??= new WallNet(sim.world)).update(sim.walls);
  }

  // ---- whose it is -------------------------------------------------------------

  /** The square of the town a piece was built for, if one stands there still (or again). */
  squareOf(this: Sim, center: Vec2): Shack | undefined {
    return this.shacks.find((s) => s.kind === 'town' && within(s.pos, center, TOWN_REACH));
  }

  /** Whether someone belongs to the town with its middle here: its square or a shop in it is theirs, or a piece of its walls; and where villages are at war, whoever sides with it. */
  belongsTo(this: Sim, p: Player, center: Vec2): boolean {
    if (p.bones) return false; // (Skeletons are nobody's neighbors.)
    if (this.walls.some((w) => w.owner === p.id && within(w.center, center, 1))) return true;
    if (this.shacks.some((s) => s.owner === p.id && (isShop(s.kind) || s.kind === 'town') && within(s.pos, center, TOWN_REACH))) return true;
    return !!p.village && p.village === this.squareOf(center)?.town;
  }

  /** Whether a gate opens for someone wherever they stand. */
  gateOpensFor(this: Sim, p: Player, g: WallPiece): boolean {
    return !!g.open || this.belongsTo(p, g.center);
  }

  /** Whether p decides about a piece: they built it, or the town square is theirs. */
  decidesOn(this: Sim, p: Player, w: WallPiece): boolean {
    return !p.ghost && (w.owner === p.id || this.squareOf(w.center)?.owner === p.id);
  }

  // ---- where one can walk ---------------------------------------------------------

  /** The parts of the land a player can walk to, and the gates that stay shut for them. */
  private wayOf(this: Sim, p: Player) {
    const net = this.wallNet;
    const part = net.regionAt(p.pos);
    let way = this.ways.get(p.id);
    // (Whom a gate opens for changes now and then: with a shop built, or when its owner turns it.)
    if (!way || way.part !== part || way.version !== net.version || this.time >= way.until) {
      way = { part, until: this.time + WAY_KEPT, version: net.version, ...net.reach(part, (g) => this.gateOpensFor(p, g)) };
      this.ways.set(p.id, way);
    }
    return way;
  }

  /** The gates that stay shut for p, by id; null: no wall stops them (see NavGrid.clearLine). */
  shutFor(this: Sim, p: Player): ReadonlySet<number> | null {
    return this.walls.length && !p.ghost ? this.wayOf(p).shut : null;
  }

  /** The gates that are closed at this moment, by id: a shot does not get through those. */
  closedGates(this: Sim): ReadonlySet<number> | null {
    if (!this.walls.length) return null;
    return new Set(this.walls.filter((w) => w.gate && !w.ajar).map((w) => w.id));
  }

  /** The closed gate that keeps p from a spot, the nearest one if there are more. */
  gateBefore(this: Sim, p: Player, to: Vec2): WallPiece | undefined {
    const net = this.wallNet;
    const { sides } = net.regions!;
    const { parts, shut } = this.wayOf(p);
    const part = net.regionAt(to);
    return this.walls
      .filter((w) => shut.has(w.id) && sides.get(w.id)?.inner.has(part) && [...sides.get(w.id)!.outer].some((l) => parts.has(l)))
      .sort((a, b) => wallDist(a, p.pos) - wallDist(b, p.pos))[0];
  }

  /** Whether a gate that stays shut for p is on this way. */
  shutOnWay(this: Sim, p: Player, points: readonly Vec2[]): boolean {
    const shut = this.shutFor(p);
    if (!shut?.size) return false;
    return points.some((q) => this.wallNet.near(q, 1.5).some((w) => shut.has(w.id)));
  }

  /** Whether walls and gates leave p a way to a spot. */
  canGetTo(this: Sim, p: Player, to: Vec2): boolean {
    if (!this.walls.length || p.ghost) return true;
    const net = this.wallNet;
    const part = net.regionAt(to);
    const { parts } = this.wayOf(p);
    return !part || parts.has(0) || parts.has(part);
  }

  /** Whether a spot has walls all around it. */
  walledIn(this: Sim, p: Vec2): boolean {
    if (!this.walls.length) return false;
    const net = this.wallNet;
    const part = net.regionAt(p);
    return part > 0 && !net.regions!.outside.has(part);
  }

  /** Whether a wall is within r of a spot. */
  wallNear(this: Sim, p: Vec2, r: number): boolean {
    return this.walls.length > 0 && this.wallNet.near(p, r).length > 0;
  }

  /** Whether a wall or a closed gate is between two spots. */
  wallBetween(this: Sim, p: Vec2, q: Vec2): boolean {
    return this.walls.length > 0 && !!this.wallNet.between(p, q);
  }

  // ---- building -----------------------------------------------------------------

  /** Where the roads cross the ring around a town square: headings from its middle. */
  private roadsOver(this: Sim, center: Vec2): number[] {
    const { roads } = this;
    const key = `${roads.version}/${center.x},${center.z}`;
    if (this.crossings?.key === key) return this.crossings.at;
    const at: number[] = [];
    for (const { points } of roads.roads)
      for (let i = 1; i < points.length; i++) {
        const [p, q] = [points[i - 1], points[i]];
        const [d, e] = [dist(p, center), dist(q, center)];
        if (d < WALL_RING === e < WALL_RING) continue;
        const h = heading(sub(add(p, scale(sub(q, p), (WALL_RING - d) / (e - d))), center));
        // (Two roads that go through close together share a gate.)
        if (!at.some((x) => Math.abs(angleDiff(x, h)) * WALL_RING < 1)) at.push(h);
      }
    this.crossings = { key, at };
    return at;
  }

  /** The pieces still missing from the ring around a town square. */
  ringGaps(this: Sim, square: Shack): WallOrder[] {
    return ringGaps(square.pos, this.walls, this.roadsOver(square.pos)).filter((o) => !this.allWet(o));
  }

  private allWet(this: Sim, { a, b }: WallOrder): boolean {
    return [0, 0.25, 0.5, 0.75, 1].every((t) => this.world.isWater(add(a, scale(sub(b, a), t))));
  }

  /** What p would build pointing at a spot: the piece of the ring there, or one that goes on from the end of a wall. */
  wallPlan(this: Sim, p: Player, at: Vec2, gate: boolean): WallPlan {
    const near = this.wallNet.near(at, 1).sort((x, y) => wallDist(x, at) - wallDist(y, at))[0];
    const there = near && this.walls.find((w) => w.id === near.id);
    let square: Shack | undefined;
    for (const s of this.shacks) if (s.kind === 'town' && (!square || dist(s.pos, at) < dist(square.pos, at))) square = s;
    if (!square || !within(square.pos, at, WALL_FAR + 2)) return { order: null, problem: 'walls go around a town square', there };
    const gaps = this.ringGaps(square);
    let order: WallOrder | undefined;
    if (Math.abs(dist(at, square.pos) - WALL_RING) < 5) {
      // (Of those within reach that fit, the closest: so walking along the ring closes it.)
      for (const o of gaps.filter((x) => wallDist(x, at) < 5.5).sort((x, y) => wallDist(x, at) - wallDist(y, at)))
        if (!this.wallSpotProblem(o)) {
          order = o;
          break;
        }
    }
    if (!order) {
      const ends = looseEnds(this.walls, at, WALL_MAX + 2);
      const from = ends.sort((x, y) => dist(x, at) - dist(y, at))[0];
      if (!from) {
        const blocked = gaps.find((o) => wallDist(o, at) < 2.7);
        return { order: blocked ?? null, problem: (blocked && this.wallSpotProblem(blocked)) ?? 'point at the ring around the town, or at the end of a wall', there };
      }
      const to = [...ends, ...gaps.flatMap((o) => [o.a, o.b])].filter((e) => within(e, at, 1.6) && dist(e, from) >= WALL_MIN && dist(e, from) <= WALL_MAX).sort((x, y) => dist(x, at) - dist(y, at))[0];
      const way = sub(at, from);
      order = { a: from, b: to ?? tidySpot(add(from, scale(way, Math.max(1.5, Math.min(WALL_LENGTH, dist(at, from))) / Math.max(0.01, dist(at, from))))) };
    }
    order = { ...facingTown(order, square.pos), ...(gate || order.gate ? { gate: true as const } : {}) };
    // The piece that closes a ring without a gate is one.
    if (!order.gate && !this.wallSpotProblem(order) && this.wallNet.wouldTrap(order)) order = { ...order, gate: true };
    return { order, problem: this.wallProblem(p, order), there };
  }

  /** Why p cannot build this now, in a few words; null when they can. */
  wallProblem(this: Sim, p: Player, o: WallOrder): string | null {
    if (p.ghost) return 'ghosts cannot build';
    if (p.ride) return 'get off first';
    const cost = wallCost(o.gate);
    if (!this.canPay(p, cost, 'building')) return `it costs ${cost} coins`;
    if (!within(p.pos, wallMiddle(o), WALL_REACH)) return 'too far away';
    const bad = this.wallSpotProblem(o);
    if (bad) return bad;
    const { pos: center, town } = this.townFor(o)!;
    // Whoever built a piece can go through the gates: not something for a stranger to get for a few coins.
    if (this.walls.some((w) => w.gate && !w.open && within(w.center, center, 1)) && !this.belongsTo(p, center)) return `only people of ${town} build here now that a gate is closed`;
    if (this.players.some((q) => !q.ghost && !this.aloft(q) && wallDist(o, q.pos) < ROOM + 0.05)) return 'someone is in the way';
    return this.wallNet.wouldTrap(o) ? 'it would shut people in: leave a gate' : null;
  }

  /** The town a piece here is for: the nearest, if that is close enough. */
  private townFor(this: Sim, o: WallOrder): Shack | undefined {
    const m = wallMiddle(o);
    let best: Shack | undefined;
    for (const s of this.shacks) if (s.kind === 'town' && within(s.pos, m, WALL_FAR) && (!best || dist(s.pos, m) < dist(best.pos, m))) best = s;
    return best;
  }

  /** Why this piece cannot stand here, whoever builds it; null when it can. */
  wallSpotProblem(this: Sim, o: WallOrder): string | null {
    const w = this.world;
    const length = dist(o.a, o.b);
    const along = Array.from({ length: 9 }, (_, i) => add(o.a, scale(sub(o.b, o.a), i / 8)));
    const middle = wallMiddle(o);
    if (length < WALL_MIN || length > WALL_MAX) return 'too short or too long';
    if (!this.townFor(o)) return 'walls go around a town square';
    if (this.walls.length >= WALL_TOTAL) return 'there are too many walls already';
    if (this.shacks.some((s) => s.kind === 'town' && along.some((q) => within(q, s.pos, WALL_NEAR)))) return 'walls go around a town, not across it';
    // (Its ends may touch others; the rest of it stays clear of them.)
    if (this.wallNet.near(middle, WALL_MAX).some((x) => along.slice(2, 7).some((q) => wallDist(x, q) < 0.4) || wallDist(o, wallMiddle(x)) < 0.4)) return 'there is a wall already';
    if ([...this.fields, ...this.ranges].some((g) => along.some((q) => within(q, g.arena.center, g.arena.radius + 0.5)))) return 'a game is played here';
    if (this.golfHere(middle, 5)) return 'a golf hole is here';
    for (const s of this.shacks) {
      const body = shackBody(s);
      if (wallDist(o, body.pos) < body.radius + WALL_HALF + 2 * PLAYER_RADIUS + 0.1) return 'too close to a building';
    }
    if (this.totems.some((t) => t.readyAt <= this.time && !ghostOnly(t.kind) && wallDist(o, t.pos) < 1.8)) return 'too close to a totem';
    if (along.some((q) => w.bridgeAt(q))) return 'a bridge is in the way';
    const wet = along.filter((q) => w.isWater(q)).length;
    if (wet === along.length || (o.gate && wet)) return `the ${w.waterName(middle)} is in the way`;
    const height = along.filter((q) => !w.isWater(q)).map((q) => w.terrainAt(q.x, q.z));
    if (Math.max(...height) - Math.min(...height) > SLOPE) return 'too steep';
    // (Only the middle has to be free, wide enough to walk through: a tree may stand against its posts. Otherwise a road close by a tree would keep a ring open for good.)
    if (o.gate && along.slice(3, 6).some((q) => w.obstaclesNear(q, PLAYER_RADIUS + 0.3).length)) return 'a tree or a rock is in the way of a gate';
    if ((o.gate ? [o.a, o.b] : along).some((q) => this.roads.on(q, ROAD_EDGE))) return o.gate ? 'a gate goes in the middle of the road' : 'a road is in the way: that takes a gate';
    return null;
  }

  /** Builds a piece, if p can pay for it and it fits. */
  buildWall(this: Sim, p: Player, order: WallOrder) {
    if (this.wallProblem(p, order)) return;
    this.spend(p, wallCost(order.gate), 'building');
    const w = this.placeWall(order, this.townFor(order)!.pos, p);
    this.log('build', `${p.name} built ${w.gate ? 'a gate' : 'a piece of wall'} (−${wallCost(w.gate)})`, 'good', [p.id], wallMiddle(w));
  }

  /** Puts a piece on the map, whatever is there. A new gate stands open for everyone. */
  placeWall(this: Sim, order: WallOrder, center: Vec2, owner?: Player): WallPiece {
    const { a, b, gate } = facingTown({ ...order, a: tidySpot(order.a), b: tidySpot(order.b) }, center);
    const w: WallPiece = {
      id: this.nextWallId++, a, b, center: { ...center }, ...(gate ? { gate, open: true, ajar: true } : {}), hp: wallHp(gate),
      owner: owner?.id ?? -1, ownerName: owner?.name ?? 'Someone', dueAt: this.time + WALL_UPKEEP_EVERY,
    };
    this.walls.push(w);
    return w;
  }

  private removeWall(this: Sim, w: WallPiece) {
    this.walls.splice(this.walls.indexOf(w), 1);
  }

  /** Takes down a piece at once. Nothing is paid back. */
  takeDownWall(this: Sim, p: Player, id: number) {
    const w = this.walls.find((x) => x.id === id);
    if (!w || !this.decidesOn(p, w) || wallDist(w, p.pos) > WALL_REACH) return;
    this.removeWall(w);
    this.log('wallDown', `${p.name} took down ${w.gate ? 'a gate' : 'a piece of wall'}`, 'info', [p.id], wallMiddle(w));
  }

  /** The gate p stands at, if any. */
  gateBy(this: Sim, p: Player): WallPiece | undefined {
    if (p.ghost || !this.walls.length) return undefined;
    const g = this.wallNet.near(p.pos, GATE_NOTICE).filter((w) => w.gate).sort((x, y) => wallDist(x, p.pos) - wallDist(y, p.pos))[0];
    // (Of a guest, the pieces are new objects whenever something about them changed.)
    return g && this.walls.find((w) => w.id === g.id);
  }

  /** The gate at hand that p decides about, if any. */
  gateToTurn(this: Sim, p: Player): WallPiece | undefined {
    if (p.ghost || p.ride || !this.walls.length) return undefined;
    const g = this.gateBy(p);
    return g && this.decidesOn(p, g) ? g : undefined;
  }

  /** Leaves a gate open for everyone, or only for the people of the town. */
  turnGate(this: Sim, p: Player, id: number) {
    const g = this.gateToTurn(p);
    if (!g || g.id !== id) return;
    g.open = !g.open;
    this.ways.clear();
    this.log('gate', `${p.name} ${g.open ? 'left a gate open for everyone' : 'closed a gate to strangers'}`, 'info', [p.id], wallMiddle(g));
  }

  // ---- breaking -------------------------------------------------------------------

  /** A blow or an arrow hits a piece; at the last one it comes down. That pays nobody. Your own you cannot harm: you can take it down (see takeDownWall). */
  hitWall(this: Sim, w: WallPiece, by: Player | undefined, weapon: Weapon) {
    if (by && by.id === w.owner) return;
    w.hp--;
    const what = `${w.ownerName}'s ${w.gate ? 'gate' : 'wall'}`;
    if (w.hp > 0) {
      this.log('wallHit', `${by?.name ?? 'Someone'} hit ${what}`, 'bad', [...(by ? [by.id] : []), w.owner], wallMiddle(w), undefined, weapon);
      return;
    }
    this.removeWall(w);
    this.log('wallDown', `${by?.name ?? 'Someone'} broke ${what}`, 'bad', [...(by ? [by.id] : []), w.owner], wallMiddle(w), undefined, weapon);
  }

  /** A strike lands on the nearest piece in reach. */
  strikeWall(this: Sim, p: Player, range: number, arc: number, weapon: Weapon) {
    if (!this.walls.length) return;
    const reached = this.wallNet
      .near(p.pos, range + WALL_HALF)
      .filter((w) => !w.ajar && w.owner !== p.id && Math.abs(angleDiff(heading(sub(closestOn(w, p.pos), p.pos)), p.facing)) <= arc)
      .sort((x, y) => wallDist(x, p.pos) - wallDist(y, p.pos));
    if (reached[0]) this.hitWall(reached[0], p, weapon);
  }

  /** An arrow (or a stone, which does no harm) that flew from here to where it is now stops at a wall, if it was lower than that. */
  shotHitsWall(this: Sim, a: Arrow, from: Vec2): boolean {
    if (!this.walls.length) return false;
    const w = this.wallNet.between(from, a.pos);
    if (!w || a.y > this.world.terrainAt(a.pos.x, a.pos.z) + WALL_HEIGHT) return false;
    if (!a.stone) this.hitWall(w, this.player(a.owner), a.weapon ?? 'bow');
    return true;
  }

  // ---- going through -----------------------------------------------------------------

  /** Where someone (or a deer) ends up who goes from one spot to another a step away: walls and closed gates stop them, and they slide along. */
  alongWalls(this: Sim, from: Vec2, to: Vec2, room = ROOM): Vec2 {
    if (!this.walls.length) return to;
    const net = this.wallNet;
    let p = to;
    for (let i = 0; i < 4; i++) {
      const cut = net.between(from, p);
      const w = cut ?? net.near(p, room - 1e-3).filter((x) => !x.ajar).sort((x, y) => wallDist(x, p) - wallDist(y, p))[0];
      if (!w) return p === to ? to : onMap(p);
      const c = closestOn(w, p);
      const off = sub(p, c);
      const far = Math.hypot(off.x, off.z);
      if (cut || far < 1e-6) {
        // Back to the side it came from.
        const ab = sub(w.b, w.a);
        const k = ((sideOf(w, from) >= 0 ? 1 : -1) * room) / Math.hypot(ab.x, ab.z);
        p = add(c, { x: ab.z * k, z: -ab.x * k });
      } else p = add(c, scale(off, room / far));
    }
    // A corner that is too narrow: it stays where it was.
    return net.between(from, p) || net.near(p, room - 0.05).some((x) => !x.ajar) ? { ...from } : onMap(p);
  }

  /** After everyone moved: walls keep the living on their side. */
  stopAtWalls(this: Sim) {
    if (!this.walls.length) {
      if (this.wallFrom.size) this.wallFrom.clear();
      return;
    }
    for (const p of this.players) {
      const from = this.wallFrom.get(p.id);
      if (!p.ghost && !this.aloft(p)) {
        const at = this.alongWalls(from && within(from, p.pos, LEAP) ? from : p.pos, p.pos);
        if (at !== p.pos) p.pos = this.world.blocked(at) ? { ...(from ?? p.pos) } : at;
      }
      this.wallFrom.set(p.id, { ...p.pos });
    }
  }

  stepWalls(this: Sim) {
    if (!this.walls.length) return;
    this.swingGates();
    this.payForWalls();
    if (this.time >= this.stuckCheckAt) {
      this.stuckCheckAt = this.time + STUCK_CHECK;
      this.letOut();
    }
    const { version } = this.wallNet;
    if (version === this.herdsCheckedFor) return;
    this.herdsCheckedFor = version;
    // Deer that get shut in are gone: their herd comes back somewhere else, as after a hunt.
    for (let i = this.deer.length - 1; i >= 0; i--) if (alive(this.deer[i]) && this.walledIn(this.deer[i].pos)) this.deer.splice(i, 1);
  }

  /** A gate opens when someone who may go through comes close: the people of the town, and whoever is inside and wants out. While it is open, anyone can. */
  private swingGates(this: Sim) {
    for (const g of this.walls) {
      if (!g.gate) continue;
      const m = wallMiddle(g);
      let ajar = !!g.open;
      for (const p of ajar ? [] : this.players) {
        if (p.ghost || !within(p.pos, m, GATE_NOTICE + WALL_MAX / 2) || this.aloft(p)) continue;
        const d = wallDist(g, p.pos);
        if ((g.ajar && d < GATE_CLEAR) || (d < GATE_NOTICE && (sideOf(g, p.pos) > 0 || this.belongsTo(p, g.center)))) {
          ajar = true;
          break;
        }
      }
      if (ajar !== !!g.ajar) g.ajar = ajar;
    }
  }

  private payForWalls(this: Sim) {
    const short = new Map<number, Vec2>();
    const lost = new Map<number, Vec2>();
    for (const w of [...this.walls]) {
      if (this.time < w.dueAt || w.owner < 0) continue;
      // (Of a member of a saved world also while they are away, as for shops.)
      const owner = this.account(w.owner);
      if (owner && this.canPay(owner, 1, 'upkeep')) {
        this.spend(owner, 1, 'upkeep');
        w.dueAt = this.time + WALL_UPKEEP_EVERY;
        delete w.fallsAt;
      } else if (w.fallsAt === undefined) {
        w.fallsAt = this.time + WALL_GRACE;
        short.set(w.owner, wallMiddle(w));
      } else if (this.time >= w.fallsAt) {
        this.removeWall(w);
        lost.set(w.owner, wallMiddle(w));
      }
    }
    // (Told once, however many pieces it is about.)
    for (const [id, at] of short) this.log('upkeepLow', `Your walls fall apart in ${WALL_GRACE} s: there are no coins for their upkeep`, 'bad', [id], at);
    for (const [id, at] of lost) this.log('upkeepOut', 'Walls fell apart: their upkeep was not paid', 'bad', [id], at);
  }

  /** Nobody stays in a corner between walls and rocks with no way out (where no route goes either): they are put on the nearest ground that has one. */
  private letOut(this: Sim) {
    const net = this.wallNet;
    const regions = net.regions!;
    for (const p of this.players) {
      if (p.ghost || this.aloft(p)) continue;
      const part = net.regionAt(p.pos);
      if (part && regions.open.has(part)) continue;
      // (On a bridge, or against a tree far from any wall, there is nothing to it.)
      if (!part && !this.wallNear(p.pos, ROOM + 0.5)) continue;
      const out = this.nearestOpen(p.pos);
      if (!out) continue;
      p.pos = out;
      this.wallFrom.set(p.id, { ...out });
    }
  }

  private nearestOpen(this: Sim, from: Vec2): Vec2 | undefined {
    const net = this.wallNet;
    const { open } = net.regions!;
    let best: Vec2 | undefined;
    for (let r = 1; r <= 12 && !best; r++)
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const q = onMap({ x: Math.round(from.x) + dx, z: Math.round(from.z) + dz });
          if (!net.walkable(q) || !open.has(net.regionAt(q)) || (best && dist(q, from) >= dist(best, from))) continue;
          best = q;
        }
    return best;
  }
}
