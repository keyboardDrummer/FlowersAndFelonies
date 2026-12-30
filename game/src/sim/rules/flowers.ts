/** The flower hunt: blooms that travel over the map, and picking what grows in them. */
import {
  add,
  along,
  dist,
  dot,
  fromHeading,
  len,
  norm,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
  wrap,
} from '../math';
import { MUSHROOM_PICK_TIME } from '../mushrooms';
import type { Sim, SimOptions } from '../sim';
import { hiddenSightRange, sightRange, WALK_SPEED } from '../skills';
import { OnSim } from './onSim';
import type { Player } from './types';

export const PICK_RANGE = 1.6;
export const PICK_TIME = 2;
/**
 * Flower hunt: flowers grow in blooms, areas that travel over the map. Nothing marks a bloom but its
 * flowers, so you find one by looking around, with the Sixth sense, or by noticing where others are picking.
 */
export const BLOOM_COUNT = 6;
export const BLOOM_RADIUS = 20;
/**
 * Meters per second. Flowers only grow on ground a bloom newly reaches, so it has to move on briskly to have enough of
 * them, but well below walking speed, so that pickers keep up with it.
 */
export const BLOOM_SPEED = 1.5;
/** Blooms repel each other: one that comes this close to another (between their middles) turns away from it, so they never overlap. */
export const BLOOM_GAP = 2 * BLOOM_RADIUS + 5;
/**
 * The other games (pigeon shoots, keep-up fields) push blooms away too, but softly: a bloom heads for open land,
 * as far from them as it can find, and turns away from a game it comes close to. Where the map is crowded it may
 * still pass through one. This is the room it keeps between its edge and the edge of a game.
 */
export const BLOOM_GAME_GAP = 5;
/** A game only turns a bloom that has kept its course this long, so one hemmed in by games does not dither. */
export const BLOOM_GAME_TURN_SECONDS = 20;
/**
 * As a bloom travels, one flower sprouts every this many seconds on the ground its front edge has just reached, and nowhere
 * else: what is picked or trampled does not grow back. That keeps up with four to five players, however many there are;
 * more of them share the same flowers, so each earns less (see balanceGuide.md and blooms.test.ts).
 */
export const FLOWER_GROW_SECONDS = 0.9;
/** How many flowers a bloom nobody picks in has: what sprouts in the time it takes to pass over a place. It starts with as many. */
export const BLOOM_FLOWERS = Math.round((Math.PI * BLOOM_RADIUS) / 2 / BLOOM_SPEED / FLOWER_GROW_SECONDS);
/** As the game starts; later every bush the front edge reaches hides a flower. */
export const HIDDEN_FLOWER_SHARE = 0.4;
/** How long a flower that is picked or withered, or trampled, is kept (it shrinks, or lies there flat). */
const FLOWER_GONE_SECONDS = 1;
const FLOWER_TRAMPLED_SECONDS = 20;
/** Coins for every flower picked, paid to whoever picks it. */
export const COINS_PER_FLOWER = 20;
export const ARENA_REST_SECONDS = 3;
export const TRAMPLE_RADIUS = 0.6;
export type FlowerState = 'growing' | 'picked' | 'trampled' | 'withered';
export interface Flower {
  id: number;
  bloomId: number;
  pos: Vec2;
  hidden: boolean;
  color: number;
  state: FlowerState;
  by: number | null;
  /** When it was picked, trampled or withered. */
  endedAt: number | null;
}
/**
 * An area where flowers grow, traveling in a straight line from one place to the next.
 * Where it is follows from the time (see bloomPos), so guests need no updates while it moves.
 */
export interface Bloom {
  id: number;
  from: Vec2;
  to: Vec2;
  leftAt: number;
  arrivesAt: number;
  /** When the next flower sprouts at its front edge. */
  growsAt: number;
}
/** The middle of a bloom at a given time. */
export function bloomPos(b: Bloom, t: number): Vec2 {
  const k = Math.min(1, Math.max(0, (t - b.leftAt) / Math.max(1e-6, b.arrivesAt - b.leftAt)));
  return along(b.from, b.to, k);
}
const FLOWER_COLORS = [0xff5fa2, 0xffd23f, 0xb084ff, 0xff7b39, 0x6ad1ff, 0xffffff];

export class FlowerRules extends OnSim {
  static readonly lists = {
    blooms: 'copied',
    flowers: 'shared',
  } as const;
  static readonly ids = {
    nextFlowerId: (sim: Sim) => [...sim.flowers, ...sim.mushrooms].map((f) => f.id),
  };

  readonly flowers: Flower[] = [];
  /** Where flowers grow. Only the host moves them; players never get to see more of them than their flowers. */
  readonly blooms: Bloom[] = [];
  /** Mushrooms count along, so that Player.pickTarget is never ambiguous. */
  nextFlowerId = 1;
  bloomRng!: Rng;

  /** The blooms and their flowers, as the game starts. */
  setUpBlooms(this: Sim, seed: number, opts: SimOptions) {
    const { world } = this;
    // Blooms start anywhere, with their flowers. Their own random numbers too.
    this.bloomRng = new Rng(seed * 49979687 + 29);
    for (const { zone, region } of world.regions) {
      for (let i = 0; i < (opts.blooms ?? zone.games.blooms ?? BLOOM_COUNT); i++) {
        const apart = (c: Vec2) => this.blooms.every((b) => dist(b.from, c) >= BLOOM_GAP);
        const from =
          this.bloomSite(v(0, 0), 0, world.halfSize * 1.4, (c) => apart(c) && this.gameRoom(c) >= 0, region) ??
          this.bloomSite(v(0, 0), 0, world.halfSize * 1.4, apart, region) ??
          world.findLand(this.bloomRng, v(0, 0), 0, world.halfSize, region);
        const b: Bloom = { id: this.blooms.length + 1, from, to: from, leftAt: this.time, arrivesAt: this.time, growsAt: this.time + FLOWER_GROW_SECONDS };
        this.blooms.push(b);
        this.sendBloom(b);
        for (let k = 0; k < BLOOM_FLOWERS; k++) this.growFlower(b, false);
      }
    }
  }

  flower(this: Sim, id: number): Flower | undefined {
    return this.flowers.find((f) => f.id === id);
  }

  growingFlowers(this: Sim): Flower[] {
    return this.flowers.filter((f) => f.state === 'growing');
  }

  /** The bloom a player is in, if any. */
  bloomOf(this: Sim, p: Player): Bloom | undefined {
    if (p.ghost) return undefined;
    return this.blooms.find((b) => within(p.pos, bloomPos(b, this.time), BLOOM_RADIUS));
  }

  /** How far a player is with what they are picking, 0 to 1. */
  pickFraction(this: Sim, p: Player): number {
    return p.pickProgress / (this.picksMushroom(p) ? MUSHROOM_PICK_TIME : PICK_TIME);
  }

  /** What a player can perceive: the same rule for humans (rendering) and AI (decisions). */
  canSee(this: Sim, p: Player, f: Flower): boolean {
    if (f.state !== 'growing' || p.ghost) return false;
    if (p.sense && p.sense.flowerId === f.id && p.sense.until > this.time) return true;
    const range = f.hidden ? hiddenSightRange(p.skills) : sightRange(p.skills);
    return within(p.pos, f.pos, range) || (!f.hidden && this.spies(p, f.pos));
  }

  /** The growing flowers near enough for a player to see, and maybe some more: canSee says which. */
  flowersAbout(this: Sim, p: Player): Flower[] {
    // (Binoculars and the Sixth sense show flowers far away.)
    if (p.ride?.spying || p.sense) return this.growingFlowers();
    return this.near.flowers.within(p.pos, Math.max(sightRange(p.skills), hiddenSightRange(p.skills))).filter((f) => f.state === 'growing');
  }

  /** The nearest growing flower, however far, if there is one. */
  nearestFlower(this: Sim, at: Vec2): Flower | undefined {
    let best: Flower | undefined;
    for (const f of this.growingFlowers()) if (!best || dist(at, f.pos) < dist(at, best.pos)) best = f;
    return best;
  }

  pick(this: Sim, p: Player, dt: number) {
    let target = p.pickTarget !== null ? this.flower(p.pickTarget) : undefined;
    if (!target || target.state !== 'growing' || dist(p.pos, target.pos) > PICK_RANGE) {
      target = undefined;
      let bestD = Infinity;
      for (const f of this.near.flowers.within(p.pos, PICK_RANGE)) {
        if (f.state !== 'growing') continue;
        const d = dist(p.pos, f.pos);
        if (d <= PICK_RANGE && d < bestD && this.canSee(p, f)) {
          target = f;
          bestD = d;
        }
      }
      p.pickProgress = 0;
    }
    if (!target) {
      p.pickTarget = null;
      return;
    }
    p.pickTarget = target.id;
    p.pickProgress += dt;
    if (p.pickProgress >= PICK_TIME) this.completePick(p, target);
  }

  completePick(this: Sim, p: Player, f: Flower) {
    p.pickTarget = null;
    p.pickProgress = 0;
    f.by = p.id;
    f.state = 'picked';
    f.endedAt = this.time;
    p.stats.picked++;
    const pay = this.payAt(f.pos).flower;
    this.award(p, pay);
    this.log('pick', `${p.name} picked a flower (+${pay})`, 'good', [p.id], f.pos);
  }

  trample(this: Sim) {
    for (const p of this.players) {
      if (p.ghost || this.aloft(p) || !this.isRushing(p) || len(p.vel) < WALK_SPEED + 0.3) continue;
      for (const f of this.near.flowers.within(p.pos, TRAMPLE_RADIUS)) {
        if (f.state !== 'growing' || f.hidden) continue;
        f.state = 'trampled';
        f.by = p.id;
        f.endedAt = this.time;
        p.stats.trampled++;
        this.log('trample', `${p.name} trampled a flower`, 'bad', [p.id], f.pos);
      }
    }
  }

  /** Moves the blooms on, withers the flowers they leave behind, and grows new ones on the ground they reach. */
  stepBlooms(this: Sim) {
    const { time, flowers } = this;
    for (let i = flowers.length - 1; i >= 0; i--) {
      const f = flowers[i];
      if (f.state === 'growing') {
        const b = this.blooms.find((x) => x.id === f.bloomId);
        if (b && within(f.pos, bloomPos(b, time), BLOOM_RADIUS)) continue;
        f.state = 'withered';
        f.endedAt = time;
      } else if (time - (f.endedAt ?? 0) > (f.state === 'trampled' ? FLOWER_TRAMPLED_SECONDS : FLOWER_GONE_SECONDS)) flowers.splice(i, 1);
    }
    for (const b of this.blooms) {
      const toward = (away: Vec2) => dot(sub(b.to, b.from), away) < 0;
      if (
        time >= b.arrivesAt ||
        this.bloomsNear(b).some(toward) ||
        (time - b.leftAt >= BLOOM_GAME_TURN_SECONDS && this.gamesNear(b).some(toward))
      )
        this.sendBloom(b);
      // (Counting on from growsAt, not from now, keeps the pace the same at any step length.)
      // Where the front edge has no room (water, a boulder), nothing grows.
      for (; time >= b.growsAt; b.growsAt += FLOWER_GROW_SECONDS) this.growFlower(b, true);
    }
  }

  /** For each other bloom that is too close to this one: the direction away from it. */
  bloomsNear(this: Sim, b: Bloom): Vec2[] {
    const at = bloomPos(b, this.time);
    return this.blooms
      .filter((o) => o !== b)
      .map((o) => sub(at, bloomPos(o, this.time)))
      .filter((d) => len(d) < BLOOM_GAP)
      .map(norm);
  }

  /** How much room a bloom with its middle here keeps from the nearest game (below 0: closer than BLOOM_GAME_GAP). */
  gameRoom(this: Sim, c: Vec2): number {
    return this.gameArenas().reduce((m, a) => Math.min(m, dist(c, a.center) - a.radius - BLOOM_RADIUS - BLOOM_GAME_GAP), Infinity);
  }

  /** For each game too close to this bloom: the direction away from it. */
  gamesNear(this: Sim, b: Bloom): Vec2[] {
    const at = bloomPos(b, this.time);
    return this.gameArenas()
      .filter((a) => dist(at, a.center) < a.radius + BLOOM_RADIUS + BLOOM_GAME_GAP)
      .map((a) => norm(sub(at, a.center)));
  }

  /** How far a trip goes through games: the room lacking, summed over points along the way. */
  tripCrowding(this: Sim, from: Vec2, to: Vec2): number {
    let sum = 0;
    for (let k = 1; k <= 10; k++) sum += Math.max(0, -this.gameRoom(wrap(add(from, scale(sub(to, from), k / 10)))));
    return sum;
  }

  /**
   * Sends a bloom from where it is to its next place: away from blooms and games close by, not where another bloom
   * is headed, and of a few such places the one whose way there passes the fewest games. In a mixed world it stays in its zone.
   */
  sendBloom(this: Sim, b: Bloom) {
    const from = bloomPos(b, this.time);
    const region = this.world.regionOf(from);
    const blooms = this.bloomsNear(b);
    const near = [...blooms, ...this.gamesNear(b)];
    const others = this.blooms.filter((o) => o !== b);
    const away = (dirs: Vec2[]) => (c: Vec2) => dirs.every((d) => dot(norm(sub(c, from)), d) > 0.2);
    const clear = away(near);
    const best = (minDist: number, ok: (c: Vec2) => boolean): Vec2 | undefined => {
      let pick: Vec2 | undefined;
      let worst = Infinity;
      for (let i = 0; i < 8 && worst > 0; i++) {
        const c = this.bloomSite(from, minDist, 140, ok, region);
        if (!c) break;
        const crowd = this.tripCrowding(from, c);
        if (crowd < worst) [pick, worst] = [c, crowd];
      }
      return pick;
    };
    b.to =
      best(60, (c) => clear(c) && others.every((o) => dist(o.to, c) >= BLOOM_GAP)) ??
      best(30, clear) ??
      // Hemmed in by games: at least away from the blooms.
      best(30, away(blooms)) ??
      // No good place that way: just move off.
      wrap(add(from, scale(norm((blooms.length ? blooms : near).reduce(add, v(0, 0))), 40)));
    b.from = from;
    b.leftAt = this.time;
    b.arrivesAt = this.time + Math.max(1, dist(b.from, b.to) / BLOOM_SPEED);
  }

  /** A good place for a bloom that also passes this test, if one is found. */
  bloomSite(this: Sim, near: Vec2, minDist: number, maxDist: number, ok: (c: Vec2) => boolean, region?: number): Vec2 | undefined {
    for (let attempt = 0; attempt < 40; attempt++) {
      const a = this.world.findArenaSite(this.bloomRng, near, minDist, maxDist, 0, region);
      if (!a) return undefined;
      if (ok(a.center)) return a.center;
    }
    return undefined;
  }

  /**
   * Grows one flower, hidden in a bush or in the open, if there is room: on the ground the front edge of the bloom reached
   * since the last one sprouted, or (as the game starts) anywhere in the bloom.
   */
  growFlower(this: Sim, b: Bloom, atFront: boolean) {
    const rng = this.bloomRng;
    const c = bloomPos(b, this.time);
    const ahead = norm(sub(b.to, b.from));
    const step = BLOOM_SPEED * FLOWER_GROW_SECONDS;
    const others = this.growingFlowers();
    let pos: Vec2 | undefined;
    let hidden = false;
    // A bush counts as reached once its middle is a meter inside.
    const before = sub(c, scale(ahead, step));
    const bushes = this.world
      .bushesNear(c, BLOOM_RADIUS - 1)
      .filter((x) => !(atFront && within(x.pos, before, BLOOM_RADIUS - 1)) && !others.some((f) => dist(f.pos, x.pos) < x.radius));
    // (The front reaches a bush only now and then, so it hides a flower in each one it can.)
    if (bushes.length && (atFront || rng.next() < HIDDEN_FLOWER_SHARE)) {
      const bush = rng.pick(bushes);
      const at = wrap(add(bush.pos, scale(fromHeading(rng.range(0, Math.PI * 2)), rng.range(0, bush.radius * 0.4))));
      if (!this.world.blocked(at) && !this.nearInteraction(at)) {
        pos = at;
        hidden = true;
      }
    }
    const spot = () => {
      if (!atFront) return add(c, scale(fromHeading(rng.range(0, Math.PI * 2)), Math.sqrt(rng.next()) * (BLOOM_RADIUS - 1)));
      const side = rng.range(-1, 1) * (BLOOM_RADIUS - 1);
      const front = Math.sqrt(BLOOM_RADIUS ** 2 - side ** 2) - rng.next() * step;
      return add(c, add(scale(ahead, front), scale(v(-ahead.z, ahead.x), side)));
    };
    pos ??= this.openSpot(spot, others);
    if (!pos) return;
    this.flowers.push({ id: this.nextFlowerId++, bloomId: b.id, pos, hidden, color: rng.pick(FLOWER_COLORS), state: 'growing', by: null, endedAt: null });
  }

  /** Open ground among the spots it is given, if there is any (a bloom may be crossing a stream). */
  openSpot(this: Sim, spot: () => Vec2, flowers: Flower[]): Vec2 | undefined {
    const w = this.world;
    for (let attempt = 0; attempt < 40; attempt++) {
      const p = wrap(spot());
      if (w.blocked(p) || w.obstaclesNear(p, 0.8).length > 0) continue;
      if (w.bushesNear(p, 2).some((b) => dist(b.pos, p) < b.radius + 0.6)) continue;
      if (flowers.some((f) => dist(f.pos, p) < 2.5) || this.nearInteraction(p)) continue;
      return p;
    }
    return undefined;
  }
}
