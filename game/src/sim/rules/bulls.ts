/** Bull chases (the numbers are in ../bull.ts). */
import {
  Bull,
  BULL_AIM,
  BULL_AIM_OFF,
  BULL_EVERY,
  BULL_FIRST,
  BULL_HEIGHT,
  BULL_HIT,
  BULL_MAX,
  BULL_RADIUS,
  BULL_SIZES,
  BULL_SPEED,
  BULLS,
  BullSize,
  isBullSize,
  Meat,
  MEAT_LIES,
  MEAT_SECONDS,
  running,
  stuckFor,
} from '../bull';
import { HERD_AT_FLARE } from '../cattle';
import { PLAYER_RADIUS } from '../constants';
import {
  add,
  dist,
  dot,
  fromHeading,
  heading,
  isPos,
  len,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
} from '../math';
import { WayField } from '../nav';
import type { Sim, SimOptions } from '../sim';
import type { Arrow } from './combat';
import { PICK_RANGE } from './flowers';
import { OnSim } from './onSim';
import type { Player } from './types';

/** Its way across the land: this many places, by turns on the west and the east side, this far from the middle (share of the width). */
const STOPS = 7;
const ASIDE = { min: 0.12, max: 0.3 };
/** It is at a place when it is this close (meters). */
const THERE = 8;
/** How fast it turns to where it wants to go (per second). */
const TURNS = 5;
/** Ways longer than any between two places (steps). */
const FAR = 1200;

export class BullRules extends OnSim {
  static readonly lists = {
    bulls: 'glided',
    meats: 'shared',
  } as const;
  static readonly ids = {
    nextBullId: (sim: Sim) => sim.bulls.map((b) => b.id),
  };
  static readonly mends = {
    bulls: (x: Partial<Bull>): Bull | undefined => (isPos(x.pos) && isBullSize(x.size) ? (x as Bull) : undefined),
    meats: (x: Partial<Meat>): Meat | undefined => (isPos(x.pos) && [x.id, x.until].every(Number.isFinite) ? (x as Meat) : undefined),
  };
  static readonly kept = ['bullAt'];

  readonly bulls: Bull[] = [];
  /** Their ids are of one series with flowers and mushrooms (see nextFlowerId). */
  readonly meats: Meat[] = [];
  nextBullId = 1;
  /** When the next bull comes in each strip of the world that has them (by strip). */
  readonly bullAt = new Map<number, number>();
  private bullRng!: Rng;
  /** The ways to the stops of each bull. */
  private readonly bullFields = new Map<number, WayField[]>();

  setUpBulls(this: Sim, seed: number, opts: SimOptions) {
    this.bullRng = new Rng(seed * 67867967 + 19);
    this.world.strips.forEach((zone, k) => {
      if (opts.bulls ?? zone.games.bulls) this.bullAt.set(k, this.time + BULL_FIRST);
    });
  }

  /** Whether a horn blown at this spot is about a bull. */
  bullNear(this: Sim, at: Vec2): Bull | undefined {
    return this.bulls.find((b) => running(b) && within(b.pos, at, HERD_AT_FLARE));
  }

  /** A bull comes in at one side of the land, on its way to the other. `size`, `stops`: this one, here (for tests and playtests). */
  startBull(this: Sim, strip: number, size?: BullSize, stops?: Vec2[]): Bull {
    const { bullRng: rng } = this;
    this.bullAt.set(strip, this.time + BULL_MAX + BULL_EVERY); // (set again when it is gone)
    const route = stops ?? this.routeAcross(rng, strip, STOPS, (i) => (i % 2 ? 1 : -1) * rng.range(ASIDE.min, ASIDE.max));
    const way = heading(sub(route[1], route[0]));
    const bull: Bull = {
      id: this.nextBullId++,
      size: size ?? this.nextSize(),
      pos: { ...route[0] },
      vel: v(0, 0),
      facing: way,
      state: 'run',
      stops: route,
      at: 1,
      since: this.time,
      arrows: [],
      hunters: [],
      until: 0,
    };
    this.bulls.push(bull);
    return bull;
  }

  private nextSize(this: Sim): BullSize {
    let r = this.bullRng.next() * BULL_SIZES.reduce((n, s) => n + BULLS[s].often, 0);
    return BULL_SIZES.find((s) => (r -= BULLS[s].often) <= 0) ?? 'small';
  }

  stepBulls(this: Sim, dt: number) {
    const { time, bulls, meats } = this;
    for (const [strip, at] of this.bullAt) {
      if (time < at) continue;
      // (Whoever takes over as host does not know when the next one is due, only which are there.)
      if (bulls.some((b) => running(b) && this.world.stripAt(b.stops[0]) === strip)) this.bullAt.set(strip, time + BULL_EVERY);
      else this.startBull(strip);
    }
    for (let i = meats.length - 1; i >= 0; i--) if (time >= meats[i].until) meats.splice(i, 1);
    for (let i = bulls.length - 1; i >= 0; i--) {
      const b = bulls[i];
      if (running(b) ? this.runOn(b, dt) : time < b.until) continue;
      bulls.splice(i, 1);
      this.bullFields.delete(b.id);
      if (!running(b)) continue;
      this.nextBull(b);
      if (b.hunters.length) this.log('bullGone', `The ${BULLS[b.size].name} got away`, 'bad', b.hunters, b.pos);
    }
  }

  /** One is gone: the next waits a while, in the strip it came in (on its way around a town it may stray over a border). */
  private nextBull(this: Sim, b: Bull) {
    this.bullAt.set(this.world.stripAt(b.stops[0]), this.time + BULL_EVERY);
  }

  /** Runs a bull on. Returns false when it is gone. */
  private runOn(this: Sim, b: Bull, dt: number): boolean {
    const last = b.stops.length - 1;
    if (b.arrows.some((t) => this.time >= t)) b.arrows = b.arrows.filter((t) => this.time < t);
    while (b.at < last && within(b.pos, b.stops[b.at], THERE)) b.at++;
    if (this.time - b.since > BULL_MAX || (b.at === last && within(b.pos, b.stops[last], THERE))) return false;
    let fields = this.bullFields.get(b.id);
    if (!fields) this.bullFields.set(b.id, (fields = []));
    fields[b.at] ??= new WayField(this.world, b.stops[b.at], FAR, b.pos);
    const way = fields[b.at].from(b.pos, 8);
    // (No way there: on to the next.)
    if (!len(way)) {
      if (b.at === last) return false;
      b.at++;
    }
    const k = Math.min(1, dt * TURNS);
    const vel = add(scale(b.vel, 1 - k), scale(way, BULL_SPEED * k));
    // It does not slow down in a turn.
    b.vel = len(b.vel) > BULL_SPEED * 0.8 && len(vel) > 0.1 ? scale(vel, BULL_SPEED / len(vel)) : vel;
    if (len(b.vel) > 0.2) b.facing = heading(b.vel);
    this.moveCow(b, dt);
    this.shoveAside(b);
    return true;
  }

  /** Whoever stands in its way is pushed aside, unharmed. */
  private shoveAside(this: Sim, b: Bull) {
    const r = BULL_RADIUS * BULLS[b.size].scale + PLAYER_RADIUS;
    for (const p of this.players) {
      if (p.ghost || !within(p.pos, b.pos, r) || this.aloft(p) || this.onLookout(p) || p.ride?.seat === 'passenger') continue;
      const off = sub(p.pos, b.pos);
      const right = v(Math.cos(b.facing), -Math.sin(b.facing));
      const out = onMap(add(p.pos, scale(right, (dot(off, right) >= 0 ? 1 : -1) * Math.max(0.05, r - Math.abs(dot(off, right))))));
      if (!this.world.blocked(out)) p.pos = this.alongWalls(p.pos, out);
    }
  }

  /** The bull that an arrow from close by goes for: the one nearest to the line of the shot. */
  bullAhead(this: Sim, p: Player): Bull | undefined {
    const dir = fromHeading(p.facing);
    let best: Bull | undefined;
    let off = BULL_AIM_OFF;
    for (const b of this.bulls) {
      if (!running(b) || !within(p.pos, b.pos, BULL_AIM)) continue;
      const rel = sub(b.pos, p.pos);
      const side = Math.abs(rel.x * dir.z - rel.z * dir.x);
      if (dot(rel, dir) <= 0 || side > off * BULLS[b.size].scale) continue;
      best = b;
      off = side;
    }
    return best;
  }

  /** Where an arrow this fast meets a bull. */
  bullMeets(this: Sim, from: Vec2, b: Bull, speed: number): Vec2 {
    let at = b.pos;
    for (let k = 0; k < 3; k++) at = add(b.pos, scale(b.vel, dist(from, at) / speed));
    return at;
  }

  /** An arrow stays in a bull for a while, and one too many at once brings it down. A stone does nothing to it. */
  shotHitsBull(this: Sim, a: Arrow, ground: number): boolean {
    const b = this.bulls.find((x) => running(x) && within(x.pos, a.pos, BULL_HIT * BULLS[x.size].scale) && a.y <= ground + BULL_HEIGHT * BULLS[x.size].scale);
    if (!b) return false;
    const by = this.player(a.owner);
    if (a.stone || !by) return true;
    b.arrows = [...b.arrows, this.time + stuckFor(a.weapon)];
    if (!b.hunters.includes(by.id)) b.hunters = [...b.hunters, by.id];
    this.log('bullHit', `${by.name} hit the ${BULLS[b.size].name}`, 'info', [by.id], b.pos);
    if (b.arrows.length >= BULLS[b.size].arrows) this.killBull(by, b);
    return true;
  }

  /** It falls, and its meat lies around it. */
  killBull(this: Sim, by: Player, b: Bull) {
    const { meat, name, scale: size } = BULLS[b.size];
    b.state = 'dead';
    b.vel = v(0, 0);
    b.until = this.time + MEAT_LIES;
    this.nextBull(b);
    const r = 1.2 * size + 1.2;
    for (let i = 0; i < meat; i++) {
      const at = onMap(add(b.pos, scale(fromHeading(b.facing + ((i + 0.5) / meat) * 2 * Math.PI), r)));
      const free = !this.world.blocked(at) && !this.world.obstaclesNear(at, 0.3).length && !this.wallBetween(b.pos, at);
      this.meats.push({ id: this.nextFlowerId++, pos: free ? at : this.world.findLand(this.bullRng, b.pos, 1, r + 2), until: b.until });
    }
    const others = b.hunters.filter((id) => id !== by.id);
    this.log('bullDown', `${by.name}${others.length ? ` and ${others.length} other${others.length === 1 ? '' : 's'}` : ''} brought down a ${name}: ${meat} pieces of meat`, 'good', [by.id, ...others], b.pos);
  }

  /** Whether what a player is busy with is a piece of meat. */
  cutsMeat(this: Sim, p: Player): boolean {
    return p.pickTarget !== null && this.meats.some((m) => m.id === p.pickTarget);
  }

  /** The piece of meat a player can cut now: the one they are at, or else the nearest that nobody is at. */
  meatBy(this: Sim, p: Player): Meat | undefined {
    if (!this.meats.length || p.ghost || p.bones || p.ride) return undefined;
    const near = this.meats.filter((m) => within(p.pos, m.pos, PICK_RANGE));
    return (
      near.find((m) => m.id === p.pickTarget) ??
      near.filter((m) => !this.players.some((q) => q !== p && !q.ghost && q.pickTarget === m.id)).sort((a, b) => dist(p.pos, a.pos) - dist(p.pos, b.pos))[0]
    );
  }

  cutMeat(this: Sim, p: Player, m: Meat, dt: number) {
    if (p.pickTarget !== m.id) p.pickProgress = 0;
    p.pickTarget = m.id;
    p.pickProgress += dt;
    if (p.pickProgress < MEAT_SECONDS) return;
    this.meats.splice(this.meats.indexOf(m), 1);
    p.pickTarget = null;
    p.pickProgress = 0;
    const pay = this.payAt(m.pos).meat;
    this.award(p, pay);
    this.log('meat', `${p.name} has a piece of meat (+${pay})`, 'good', [p.id], m.pos);
  }
}
