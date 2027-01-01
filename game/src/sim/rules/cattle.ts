/** Cattle drives and fences (the numbers are in ../cattle.ts). */
import {
  atMost1,
  Cow,
  COW_BOLT_RANGE,
  COW_BOLT_SECONDS,
  COW_BOLTS,
  COW_BRIDGE,
  COW_COPIES,
  COW_CROWDS,
  COW_DRIVEN,
  COW_FOLLOW_DELAY,
  COW_FOLLOWS,
  COW_FORGETS,
  COW_HEIGHT,
  COW_HIT,
  COW_HOME,
  COW_LENGTH,
  COW_LIES,
  COW_MINDS,
  COW_MINDS_HARD,
  COW_NERVES,
  COW_RADIUS,
  COW_ROAMS,
  COW_ROOM,
  COW_SCARE,
  COW_SIGHT,
  COW_STANDS,
  COW_WILD,
  crossesFence,
  drivable,
  Drove,
  DROVE_EVERY,
  DROVE_FIRST,
  DROVE_MAX,
  DROVE_SIZE,
  DROVER_SECONDS,
  Fence,
  FENCE_AHEAD,
  FENCE_COST,
  FENCE_JOIN,
  FENCE_LENGTH,
  FENCE_SAME,
  FENCE_SECONDS,
  HERD_AT_FLARE,
  KARMA_PER_COW,
  NERVOUS,
  NERVOUS_TOO,
  onFence,
  onHoof,
  TOWER_SEES,
  WILD_NEAR,
  WILD_SCARES,
} from '../cattle';
import {
  add,
  angleDiff,
  dist,
  dot,
  fromHeading,
  heading,
  isPos,
  len,
  norm,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
} from '../math';
import { WayField } from '../nav';
import { Shack, shackBody } from '../shacks';
import type { Sim, SimOptions } from '../sim';
import { WALL_HALF } from '../walls';
import { OnSim } from './onSim';
import { weaponClass } from '../weapons';
import type { Arrow } from './combat';
import type { Player } from './types';

/** Each cow makes up its mind this often (seconds). */
const COW_THINKS = 0.12;
/** The stops of a drove across the land: this many, no closer to a town than this (meters). */
const STOPS = 5;
const STOP_ROOM = 35;
/** The first and the last are this far from the edge of the map: the sea takes up the rest (meters). */
const SHORE = 30;
/** AI players strike only with no cow this close in front of them, and shoot only with none this far along the way (meters). */
const BLOW_ROOM = 5;
const SHOT_ROOM = 45;
/** Players do not see a drove appear: none is this close (meters). */
const COMES_UNSEEN = 50;

export class CattleRules extends OnSim {
  static readonly lists = {
    cattle: 'glided',
    droves: 'shared',
    fences: 'shared',
  } as const;
  static readonly ids = {
    nextCowId: (sim: Sim) => sim.cattle.map((c) => c.id),
    nextDroveId: (sim: Sim) => sim.droves.map((d) => d.id),
    nextFenceId: (sim: Sim) => sim.fences.map((f) => f.id),
  };
  static readonly orders = {
    fence: (x: unknown) => (x ? true : undefined),
  };
  static readonly mends = {
    fences: (x: Partial<Fence>): Fence | undefined => (isPos(x.a) && isPos(x.b) && [x.id, x.until].every(Number.isFinite) ? (x as Fence) : undefined),
  };
  static readonly kept = ['droveAt'];

  readonly cattle: Cow[] = [];
  readonly droves: Drove[] = [];
  readonly fences: Fence[] = [];
  nextCowId = 1;
  nextDroveId = 1;
  nextFenceId = 1;
  /** When the next drove comes in each strip of the world that has them (by strip). */
  readonly droveAt = new Map<number, number>();
  private droveRng!: Rng;
  /** The ways to the stops of each drove. */
  private readonly droveFields = new Map<number, WayField[]>();

  setUpCattle(this: Sim, seed: number, opts: SimOptions) {
    this.droveRng = new Rng(seed * 86028121 + 71);
    this.world.strips.forEach((zone, k) => {
      if (opts.droves ?? zone.games.droves) this.droveAt.set(k, this.time + DROVE_FIRST);
    });
  }

  /** Whether herds can come to this part of the world. */
  cattleLand(this: Sim, at: Vec2): boolean {
    return !!this.world.zoneAt(at).games.droves;
  }

  /** Whether a horn blown at this spot is about a herd. */
  herdAt(this: Sim, at: Vec2): boolean {
    return this.cattle.some((c) => onHoof(c) && within(c.pos, at, HERD_AT_FLARE));
  }

  /** The stables of the zone around here: without one, no herd comes. */
  stablesNear(this: Sim, at: Vec2): Shack[] {
    const strip = this.world.stripAt(at);
    return this.shacks.filter((s) => s.kind === 'stable' && this.world.stripAt(s.pos) === strip);
  }

  /** Whether a player sees a cow, or at least its dust: from a watchtower or a zeppelin much further than from the ground. */
  canSeeCow(this: Sim, p: Player, c: Pick<Cow, 'pos'>): boolean {
    return !p.ghost && (within(p.pos, c.pos, this.aloft(p) || this.onLookout(p) ? TOWER_SEES : COW_SIGHT) || this.spies(p, c.pos));
  }

  /** Whether the screen and the map tell a player about a cow: close by, or in their binoculars. Dust in the distance they have to spot themselves. */
  noticesCow(this: Sim, p: Player, c: Pick<Cow, 'pos'>): boolean {
    return !p.ghost && ((within(p.pos, c.pos, COW_SIGHT) && !this.onLookout(p)) || this.spies(p, c.pos));
  }

  stepCattle(this: Sim, dt: number) {
    for (let i = this.fences.length - 1; i >= 0; i--) if (this.time >= this.fences[i].until) this.fences.splice(i, 1);
    for (const p of this.players) if (p.input.fence) this.fenceOff(p);
    const stables = this.shacks.filter((s) => s.kind === 'stable');
    for (const [strip, at] of this.droveAt) {
      if (!stables.some((s) => this.world.stripAt(s.pos) === strip)) {
        // The first herd comes a while after someone has built one.
        this.droveAt.set(strip, Math.max(at, this.time + DROVE_FIRST));
        continue;
      }
      if (this.time < at) continue;
      // (Whoever takes over as host does not know when the next one is due, only which are there.)
      if (this.droves.some((d) => this.world.stripAt(d.stops[0]) === strip)) this.droveAt.set(strip, this.time + DROVE_EVERY);
      else this.startDrove(strip);
    }
    if (!this.cattle.length && !this.droves.length) return;
    const minds = this.players.filter((p) => !p.ghost && !p.bones && !this.aloft(p) && !this.onLookout(p));
    for (const d of [...this.droves]) this.stepDrove(d, dt, minds, stables);
    // (Those that came home stand at the stable for a while, and dead ones lie there.)
    for (let i = this.cattle.length - 1; i >= 0; i--) if (!onHoof(this.cattle[i]) && this.time >= this.cattle[i].until) this.cattle.splice(i, 1);
  }

  /** A drove comes in at one side of the land, on its way to the other. `at`: here instead (for tests and playtests). */
  startDrove(this: Sim, strip: number, stops?: Vec2[]): Drove | undefined {
    const { world: w, droveRng: rng } = this;
    this.droveAt.set(strip, this.time + DROVE_MAX + DROVE_EVERY); // (set again when it is gone)
    const route = stops ?? this.routeAcross(rng, strip, STOPS, () => rng.range(-0.2, 0.2));
    const drove: Drove = { id: this.nextDroveId++, stops: route, since: this.time, town: null, home: 0, drovers: {}, owed: {} };
    const way = heading(sub(route[1], route[0]));
    const nervous = rng.range(NERVOUS.min, NERVOUS.max);
    for (let i = 0; i < DROVE_SIZE; i++) {
      const pos = w.findLand(rng, route[0], 0, 11);
      this.cattle.push({ id: this.nextCowId++, drove: drove.id, pos, vel: v(0, 0), facing: way, state: 'roam', at: 1, nerves: rng.next() < nervous ? rng.range(COW_NERVES.min, COW_NERVES.max) : null, until: 0, pushed: -99 });
    }
    this.droves.push(drove);
    return drove;
  }

  /** From the north side of a strip to the south side, or the other way: past the towns, not through them. `aside`: how far from the middle each stop is (share of the width). */
  routeAcross(this: Sim, rng: Rng, strip: number, stops: number, aside: (stop: number) => number): Vec2[] {
    const { world: w } = this;
    const H = w.stripWidth / 2 - SHORE;
    const south = rng.next() < 0.5;
    const { x: middle, z: across } = w.middleOf(strip);
    const towns = this.shacks.filter((s) => s.kind === 'town').map((s) => s.pos);
    return Array.from({ length: stops }, (_, i) => {
      const z = across + (-H + (2 * H * i) / (stops - 1)) * (south ? 1 : -1);
      let best = v(middle, z);
      let most = -Infinity;
      for (let k = 0; k < 12; k++) {
        const p = w.findLand(rng, v(middle + aside(i) * w.stripWidth, z), 0, 8);
        const people = i === 0 ? Math.min(COMES_UNSEEN, ...this.players.map((q) => dist(q.pos, p))) : COMES_UNSEEN;
        const room = Math.min(STOP_ROOM, ...towns.map((t) => dist(t, p)), ...this.shacks.map((s) => dist(s.pos, p) * 2));
        if (room + people <= most) continue;
        most = room + people;
        best = p;
      }
      return best;
    });
  }

  private stepDrove(this: Sim, d: Drove, dt: number, minds: Player[], stables: Shack[]) {
    const cows = this.cattle.filter((c) => c.drove === d.id && onHoof(c));
    const tired = this.time - d.since > DROVE_MAX;
    const gone = new Set<Cow>();
    if (cows.length) {
      const near = minds.filter((p) => cows.some((c) => within(c.pos, p.pos, COW_MINDS.run + 2)));
      for (const c of cows) {
        // (Not all at the same moment.)
        if (Math.floor((this.time + c.id * 0.017) / COW_THINKS) !== Math.floor((this.time - dt + c.id * 0.017) / COW_THINKS)) this.cowThinks(d, c, cows, tired ? [] : near, tired);
        this.moveCow(c, dt);
        const stable = tired || !drivable(c) ? undefined : stables.find((s) => within(s.pos, c.pos, COW_HOME));
        if (stable) this.cowHome(d, c, stable);
        else if (c.at === d.stops.length - 1 && within(c.pos, d.stops[c.at], 9)) gone.add(c);
      }
    }
    if (gone.size) for (let i = this.cattle.length - 1; i >= 0; i--) if (gone.has(this.cattle[i])) this.cattle.splice(i, 1);
    if (this.cattle.some((c) => c.drove === d.id && onHoof(c))) return;
    this.droves.splice(this.droves.indexOf(d), 1);
    this.droveFields.delete(d.id);
    this.droveAt.set(this.world.stripAt(d.stops[0]), this.time + DROVE_EVERY);
    if (d.home) this.log('cattle', `The herd is home: ${d.home} cows for ${d.town}`, 'good', Object.keys(d.drovers).map(Number));
  }

  /** Where a cow wants to go now. */
  private cowThinks(this: Sim, d: Drove, c: Cow, herd: Cow[], near: Player[], tired: boolean) {
    const { time } = this;
    if (c.state === 'wild') {
      // First off, out of the crowd; then on its way, whoever is there.
      if (time < c.until) return;
      c.vel = add(scale(c.vel, 0.55), scale(atMost1(this.wayFor(d, c)), COW_WILD * 0.45));
      if (len(c.vel) > 0.2) c.facing = heading(c.vel);
      return;
    }
    let push = v(0, 0);
    let pushed = false;
    let crowded = false;
    for (const p of near) {
      const off = sub(c.pos, p.pos);
      const far = len(off);
      const speed = len(p.vel);
      const runs = speed > 5;
      const from = d.hard ? COW_MINDS_HARD : COW_MINDS;
      const minds = p.sneaking ? from.sneak : runs ? from.run : from.walk;
      if (far >= minds) continue;
      this.takeOn(d, c, herd);
      push = add(push, scale(norm(off), 1.4 * (1 - far / minds) + 0.3));
      pushed = true;
      if (far < COW_CROWDS) crowded = true;
      d.drovers[p.id] = time;
      if (runs && far < COW_BOLT_RANGE) this.cowBolts(c, off);
    }
    if (crowded && c.nerves) {
      c.nerves = Math.max(0, c.nerves - COW_THINKS);
      if (!c.nerves) return this.breakOut(c, herd);
    }
    if (c.state === 'bolt') {
      if (time < c.until) return;
      c.state = 'roam';
    }
    if (pushed) c.pushed = time;
    let apart = v(0, 0);
    let along = v(0, 0);
    let together = v(0, 0);
    let mates = 0;
    for (const m of herd) {
      if (m === c) continue;
      const off = sub(c.pos, m.pos);
      const far = len(off);
      if (far < COW_ROOM) apart = add(apart, scale(far > 0.01 ? norm(off) : fromHeading(c.id), 1 - far / COW_ROOM));
      if (far > COW_FOLLOWS) continue;
      mates++;
      along = add(along, m.vel);
      together = sub(together, off);
      c.pushed = Math.max(c.pushed, m.pushed - COW_FOLLOW_DELAY);
    }
    if (mates) {
      along = scale(along, 1 / mates / COW_DRIVEN);
      together = scale(together, 1 / mates / COW_FOLLOWS);
    }
    const driven = time - c.pushed < COW_FORGETS && !tired;
    let want = add(add(scale(push, 1.6), scale(apart, 1.6)), add(scale(together, 0.45), scale(along, driven ? COW_COPIES : 0.4)));
    if (!driven) want = add(want, this.wayFor(d, c));
    if (len(want) < 0.12) {
      c.vel = v(0, 0);
      return;
    }
    want = driven ? this.roundWater(c, atMost1(want)) : atMost1(want); // (its own way goes over the bridges)
    const speed = tired ? COW_BOLTS * 0.7 : driven || !mates ? COW_DRIVEN : COW_ROAMS; // (one that lags behind hurries)
    // It turns rather than jumps about.
    const vel = add(scale(c.vel, 0.55), scale(want, speed * 0.45));
    c.vel = vel;
    if (len(vel) > 0.2) c.facing = heading(vel);
  }

  /** Someone pushes a cow of a drove that nobody drove lately: whether a challenge goes on here decides how hard it is from now on. */
  private takeOn(this: Sim, d: Drove, c: Cow, herd: Cow[]) {
    for (const id in d.drovers) if (this.time - d.drovers[id] <= DROVER_SECONDS) return;
    const was = d.hard;
    d.hard = this.challenged(c.pos);
    const rng = this.droveRng;
    if (d.hard && !was) for (const m of herd) if (m.nerves === null && rng.next() < NERVOUS_TOO) m.nerves = rng.range(COW_NERVES.min, COW_NERVES.max);
  }

  /** A nervous cow has had enough: it runs out of the herd, and unsettles those around it. */
  private breakOut(this: Sim, c: Cow, herd: Cow[]) {
    const near = herd.filter((m) => m !== c && drivable(m) && within(m.pos, c.pos, WILD_NEAR));
    // (Never all of their nerves: they do not all go at once.)
    for (const m of near) if (m.nerves) m.nerves = Math.max(COW_THINKS, m.nerves - WILD_SCARES);
    const off = near.reduce((sum, m) => add(sum, sub(c.pos, m.pos)), v(0, 0));
    c.state = 'wild';
    c.until = this.time + COW_BOLT_SECONDS;
    c.facing = len(off) > 0.01 ? heading(off) : c.facing;
    c.vel = scale(fromHeading(c.facing), COW_BOLTS);
  }

  /** Which way it goes on by itself: downhill on the field of its next stop. */
  private wayFor(this: Sim, d: Drove, c: Cow): Vec2 {
    const last = d.stops.length - 1;
    while (c.at < last && within(c.pos, d.stops[c.at], 14)) c.at++;
    let fields = this.droveFields.get(d.id);
    if (!fields) this.droveFields.set(d.id, (fields = []));
    fields[c.at] ??= new WayField(this.world, d.stops[c.at]);
    return fields[c.at].from(c.pos);
  }

  /** Cows do not go into water: pushed at a stream they make for a bridge close by, if it is not the wrong way. */
  private roundWater(this: Sim, c: Cow, want: Vec2): Vec2 {
    const w = this.world;
    const way = norm(want);
    const wet = [2, 4].some((k) => w.blocked(onMap(add(c.pos, scale(way, k)))));
    if (!wet || w.bridgeAt(c.pos)) return want;
    let to: Vec2 | undefined;
    let best = COW_BRIDGE;
    for (const b of w.bridges) {
      if (!within(b.center, c.pos, COW_BRIDGE + b.length)) continue;
      // The end on this side.
      const side = dot(sub(c.pos, b.center), b.dir) >= 0 ? 1 : -1;
      const end = onMap(add(b.center, scale(b.dir, (side * b.length) / 2)));
      const off = sub(end, c.pos);
      if (len(off) >= best || dot(norm(off), way) < -0.3 || -side * dot(b.dir, way) < 0) continue;
      best = len(off);
      to = best < 1.5 ? b.center : end;
    }
    return to ? add(scale(want, 0.25), norm(sub(to, c.pos))) : want;
  }

  /** A cow that is scared runs, right through a fence. */
  cowBolts(this: Sim, c: Cow, away: Vec2) {
    if (!drivable(c)) return;
    c.state = 'bolt';
    c.until = this.time + COW_BOLT_SECONDS;
    c.pushed = this.time;
    c.facing = heading(away);
    c.vel = scale(fromHeading(c.facing), COW_BOLTS);
  }

  /** A stone makes a cow bolt, and those right by it. An arrow kills it. */
  shotHitsCow(this: Sim, a: Arrow, ground: number): boolean {
    if (a.y > ground + COW_HEIGHT) return false;
    const c = this.cattle.find((x) => x.state !== 'dead' && within(x.pos, a.pos, COW_HIT));
    const by = c && this.player(a.owner);
    if (!c) return false;
    if (!a.stone && by) this.killCow(by, c);
    else for (const x of this.cattle) if (within(x.pos, a.pos, 3)) this.cowBolts(x, sub(x.pos, sub(a.pos, a.dir)));
    return true;
  }

  /** Whether a blow this way reaches a cow. */
  blowReaches(this: Sim, p: Player, c: Cow, way: number, range: number, arc: number, least = 0): boolean {
    const d = dist(p.pos, c.pos);
    return c.state !== 'dead' && d - COW_LENGTH <= range && d >= least && Math.abs(angleDiff(heading(sub(c.pos, p.pos)), way)) <= arc && !this.wallBetween(p.pos, c.pos);
  }

  /** Killing a cow pays nothing: it costs karma, and those around it run. */
  killCow(this: Sim, by: Player, c: Cow) {
    c.state = 'dead';
    c.vel = v(0, 0);
    c.until = this.time + COW_LIES;
    for (const x of this.cattle) if (within(x.pos, c.pos, COW_SCARE)) this.cowBolts(x, sub(x.pos, by.pos));
    const coins = Math.min(by.coins, KARMA_PER_COW);
    by.coins -= coins;
    this.log('karma', `${by.name} killed a cow and lost karma${coins ? `: −${coins} coins` : ''}`, 'bad', [by.id], c.pos);
  }

  /** Whether p would kill a cow with an attack this way (AI players mind that). */
  cowInTheWay(this: Sim, p: Player, way: number): boolean {
    if (!this.cattle.length || !p.item || p.item === 'slingshot' || p.item === 'shield') return false;
    if (weaponClass(p.item) !== 'bow') return this.cattle.some((c) => this.blowReaches(p, c, way, BLOW_ROOM, 1.4));
    const dir = fromHeading(way);
    return this.cattle.some((c) => {
      const off = sub(c.pos, p.pos);
      const ahead = dot(off, dir);
      return c.state !== 'dead' && ahead > 0 && ahead < SHOT_ROOM && Math.abs(off.x * dir.z - off.z * dir.x) < COW_HIT + 0.05 * ahead + 0.6;
    });
  }

  /** Moves a cow on, or another animal: along the bank, around trees and houses, and through a fence only when it runs. */
  moveCow(this: Sim, c: Pick<Cow, 'pos' | 'vel'> & { state: string }, dt: number, radius = COW_RADIUS) {
    if (!c.vel.x && !c.vel.z) return;
    const w = this.world;
    const step = scale(c.vel, dt);
    // Along the bank, if it cannot go straight on.
    let to: Vec2 | undefined;
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI]) {
      const [s, k] = [Math.sin(turn), Math.cos(turn)];
      const p = onMap(add(c.pos, v(step.x * k + step.z * s, step.z * k - step.x * s)));
      if (w.blocked(p) && !w.blocked(c.pos)) continue;
      to = p;
      break;
    }
    if (!to) {
      c.vel = v(0, 0);
      return;
    }
    const from = c.pos;
    let pos = this.alongWalls(from, to, radius + WALL_HALF);
    for (let i = this.fences.length - 1; i >= 0; i--) {
      const f = this.fences[i];
      if (!within(f.a, pos, FENCE_LENGTH + 1)) continue;
      const on = onFence(f, pos);
      const crosses = crossesFence(f, from, pos);
      if (!crosses && dist(on, pos) >= COW_RADIUS) continue;
      if (c.state !== 'roam') {
        this.fences.splice(i, 1);
        this.log('fence', `A ${'prey' in c ? 'wolf' : c.state === 'run' ? 'bull' : 'cow'} ran through a fence`, 'bad', [], on);
        continue;
      }
      // Back to the side it came from.
      const off = sub(crosses ? from : pos, on);
      pos = len(off) > 0.01 ? onMap(add(on, scale(norm(off), COW_RADIUS))) : from;
    }
    // (Between two pieces that meet it might slip through.)
    if (this.fences.some((f) => within(f.a, pos, FENCE_LENGTH + 1) && crossesFence(f, from, pos))) pos = from;
    for (const o of [...w.obstaclesNear(pos, radius), ...this.shacks.filter((s) => within(s.pos, pos, 6)).map(shackBody)]) {
      const r = o.radius + radius;
      const off = sub(pos, o.pos);
      if (len(off) >= r) continue;
      const side = norm(v(-c.vel.z, c.vel.x));
      const out = norm(add(off, scale(side, dot(off, side) >= 0 ? 0.2 : -0.2)));
      pos = onMap(add(o.pos, scale(out, r)));
    }
    c.pos = w.blocked(pos) && !w.blocked(from) ? from : pos;
  }

  /** A cow at a stable: everyone who drove the herd shares its pay. By itself it only passes through. */
  private cowHome(this: Sim, d: Drove, c: Cow, stable: Shack) {
    const drovers = this.drovers(d);
    if (!drovers.length) return;
    c.state = 'home';
    c.until = this.time + COW_STANDS;
    c.vel = v(0, 0);
    d.home++;
    d.town = this.watchedTown(stable.pos)?.town ?? `the stable of ${stable.ownerName}`;
    const share = this.coopPay('cow', stable.pos, !!d.hard) / drovers.length;
    for (const p of drovers) {
      const owed = (d.owed[p.id] ?? 0) + share + 1e-9;
      const coins = Math.floor(owed);
      d.owed[p.id] = owed - coins;
      if (coins) this.award(p, coins);
    }
  }

  /** Who drove this herd lately. */
  drovers(this: Sim, d: Drove): Player[] {
    return this.players.filter((p) => !p.ghost && this.time - (d.drovers[p.id] ?? -Infinity) <= DROVER_SECONDS);
  }

  // ---- fences ------------------------------------------------------------------------

  /** Where a piece of fence would go that a player puts up now: across, in front of them, joined to one that ends there. */
  fenceSpot(this: Sim, p: Player): { a: Vec2; b: Vec2 } {
    const way = fromHeading(p.facing);
    const at = add(p.pos, scale(way, FENCE_AHEAD));
    const half = scale(v(way.z, -way.x), FENCE_LENGTH / 2);
    let [a, b] = [onMap(add(at, half)), onMap(sub(at, half))];
    const ends = this.fences.flatMap((f) => [f.a, f.b]);
    const join = (p: Vec2) => ends.filter((e) => within(e, p, FENCE_JOIN)).sort((x, y) => dist(x, p) - dist(y, p))[0];
    const [ja, jb] = [join(a), join(b)];
    if (ja && jb && ja !== jb && dist(ja, jb) > 1) [a, b] = [{ ...ja }, { ...jb }];
    else if (ja && (!jb || dist(ja, a) <= dist(jb, b))) [a, b] = [{ ...ja }, onMap(add(ja, scale(norm(sub(b, ja)), FENCE_LENGTH)))];
    else if (jb) [a, b] = [onMap(add(jb, scale(norm(sub(a, jb)), FENCE_LENGTH))), { ...jb }];
    return { a, b };
  }

  /** The piece of fence right in front of a player: they take that down instead. */
  fenceAhead(this: Sim, p: Player): Fence | undefined {
    const at = onMap(add(p.pos, scale(fromHeading(p.facing), FENCE_AHEAD)));
    return this.fences.find((f) => within(onMap(add(f.a, scale(sub(f.b, f.a), 0.5))), at, FENCE_SAME));
  }

  canFence(this: Sim, p: Player): boolean {
    return !p.ghost && !p.bones && !p.ride && p.crate === null;
  }

  private fenceOff(this: Sim, p: Player) {
    if (!this.canFence(p)) return;
    const had = this.fenceAhead(p);
    if (had) {
      this.fences.splice(this.fences.indexOf(had), 1);
      return;
    }
    if (!this.canPay(p, FENCE_COST, 'gear')) return;
    this.spend(p, FENCE_COST, 'gear');
    const { a, b } = this.fenceSpot(p);
    this.fences.push({ id: this.nextFenceId++, a, b, until: this.time + FENCE_SECONDS });
    this.log('fence', `${p.name} put up a fence`, 'info', [p.id], p.pos);
  }
}
