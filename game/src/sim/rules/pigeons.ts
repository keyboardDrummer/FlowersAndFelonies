/** The pigeon shoots. */
import { CROWN_ROOM } from '../crown';
import {
  add,
  dist,
  fromHeading,
  len,
  norm,
  onMap,
  scale,
  sub,
  v,
  Vec2,
  within,
} from '../math';
import { ById } from '../layout';
import { SHACK_GAP } from '../shacks';
import type { Sim, SimOptions } from '../sim';
import { pigeonSightRange } from '../skills';
import { isMelee } from '../weapons';
import { Arena } from '../world';
import { Arrow } from './combat';
import { SLING_LEASH } from './duels';
import { BLOOM_RADIUS, bloomPos } from './flowers';
import { OnSim } from './onSim';
import type { EndReason, Player } from './types';

/** How many flocks of pigeons there are at once, each at its own hunt spot. */
export const SHOOT_SPOTS = 3;
export const PIGEONS_PER_SHOOT = 48;
/** A flock stays at a spot about this long (seconds, give or take a quarter), unless wiped out. */
export const FLOCK_STAY = 180;
/** After a flock is gone, the next one comes this much later, at least this far away. */
export const FLOCK_GAP = 20;
export const FLOCK_MOVE_MIN = 120;
/**
 * A flock settles this far from the blooms if it can (meters between their edges). Further is no better: the furthest place
 * of all is nearly always on the shore, where few players come.
 */
export const FLOCK_BLOOM_ROOM = 30;
/** A stone or arrow that passes this close to a pigeon (a near miss) spooks it; one further off does not. */
export const NEAR_MISS = 1.8;
/** A spooked pigeon takes those sitting this close with it up into the sky (not the whole flock). */
export const SPOOK_RADIUS = 6;
/**
 * A flock sits spread over the trees within this distance of its middle, one or two pigeons a tree: wide enough next to
 * SPOOK_RADIUS that a shot sends up only part of it, and players can split it up as they like.
 */
export const FLOCK_SPREAD = 16;
/** At most this many pigeons sit in one tree. */
export const PIGEONS_PER_TREE = 2;
/** Scattered, the pigeons circle high in the sky this long, out of reach, and then land in other trees. */
export const SKY_SECONDS = 4;
export const SKY_HEIGHT = 24;
/** How long the pigeons take to rise up there: slow at first. */
export const SKY_RISE = 2;
/** Scattered pigeons land again in trees at most this far from where they sat. */
export const LAND_NEAR = 10;
/** Shots let go within this long of the one that scattered the flock can still hit the pigeons as they take off: a volley. */
export const VOLLEY_WINDOW = 0.25;
/** A volley stone hits a pigeon taking off this much further off than one sitting still. */
export const VOLLEY_REACH = 1.8;
/** A pigeon sitting in a tree is the easy shot; one in flight pays far more. */
export const COINS_PER_PIGEON = 10;
export const COINS_PER_FLYING_PIGEON = 20;
/** Pigeons fly this fast (m/s) from tree to tree. */
export const PIGEON_SPEED = 8;
export const PIGEON_HIT_RADIUS = 0.6;
/** A sprinting player flushes perched pigeons this far away. */
export const STARTLE_SPRINT = 10;
/** Walking right under a tree flushes them too; standing still or creeping does not. */
export const STARTLE_WALK = 3.5;
/** Perched in a tree, flying (landing, or leaving), up in the sky after a scatter (out of reach), hit, or gone. */
export type PigeonState = 'perched' | 'flying' | 'sky' | 'hit' | 'fled';
export interface Perch {
  pos: Vec2;
  /** Height above sea level. */
  y: number;
}
export interface Pigeon {
  id: number;
  gameId: number;
  state: PigeonState;
  pos: Vec2;
  y: number;
  /** Index in world.trees of the tree it sits in or flies to. */
  tree: number;
  /** A flight goes from one perch to the next (or away, when leaving). */
  from: Perch;
  to: Perch;
  flyStart: number;
  flyEnd: number;
  leaving: boolean;
  /** Who hit it, and when (it tumbles down). */
  by: number | null;
  hitAt: number;
  /** Scattered in flight: the speed (m/s, flat) it had then, which it keeps for a moment as it climbs. */
  drift?: Vec2;
  /** Up in the sky: which scatter sent it there (only shots let go with that one can hit it as it takes off). */
  spook?: number;
}
/** Where a pigeon is at a given time: on its perch, or along its arcing flight. */
export function pigeonAt(pg: Pigeon, t: number): Perch {
  if (pg.state === 'sky') {
    // Off slowly at first (a volley can still catch it as it takes off), then faster, up to circle high over the spot.
    const k = Math.max(0, Math.min(1, (t - pg.flyStart) / SKY_RISE));
    const e = k * k * k;
    const a = t * 0.9 + pg.id * 2.4;
    const circle = onMap(add(pg.to.pos, v(Math.sin(a) * (6 + (pg.id % 5)), Math.cos(a) * (6 + (pg.id % 5)))));
    const along = pg.drift ? scale(pg.drift, Math.min(t - pg.flyStart, SKY_RISE) * (1 - e)) : v(0, 0);
    return {
      pos: onMap(add(add(pg.from.pos, along), scale(v(circle.x - pg.from.pos.x, circle.z - pg.from.pos.z), e))),
      y: pg.from.y + (pg.to.y + (pg.id % 4) - pg.from.y) * e,
    };
  }
  if (pg.state !== 'flying') return { pos: pg.pos, y: pg.y };
  const k = Math.max(0, Math.min(1, (t - pg.flyStart) / Math.max(0.01, pg.flyEnd - pg.flyStart)));
  const e = k * k * (3 - 2 * k);
  const hop = 1.5 + 0.08 * dist(pg.from.pos, pg.to.pos);
  return {
    pos: onMap(add(pg.from.pos, scale(sub(pg.to.pos, pg.from.pos), e))),
    y: pg.from.y + (pg.to.y - pg.from.y) * e + Math.sin(Math.PI * k) * hop,
  };
}
export interface ShootGame {
  id: number;
  arenaId: number;
  startedBy: number;
  timeLeft: number;
  pigeonIds: number[];
  /** Indices in world.trees of the trees in the hunt area. */
  trees: number[];
  /** Pigeons hit from this flock, and the coins they paid, per player id. */
  hits: Record<number, number>;
  earned: Record<number, number>;
  hit: number;
  fled: number;
  /** How often the flock was scattered, and when last (the volley window starts then). */
  scatters: number;
  scatterAt: number;
  /** Flying off for good. */
  leaving: boolean;
}
/** A place where pigeon shoots are played: a patch of trees with a pigeon totem. */
export interface ShootSpot {
  arena: Arena;
  game: ShootGame | null;
  freeAt: number;
}

export class PigeonRules extends OnSim {
  static readonly lists = {
    ranges: 'shared',
    pigeons: 'shared',
  } as const;
  static readonly ids = {
    nextPigeonId: (sim: Sim) => sim.pigeons.map((p) => p.id),
  };

  /** The pigeon shoot spots. Each moves somewhere else after its shoot. */
  readonly ranges: ShootSpot[] = [];
  readonly pigeons: Pigeon[] = [];
  private readonly pigeonsById = new ById<Pigeon>();
  nextPigeonId = 1;

  /** The hunt spots, as the game starts. */
  setUpShoots(this: Sim, _seed: number, opts: SimOptions) {
    const { world } = this;
    // The first pigeon shoot is not far from the start; the others anywhere.
    for (const { zone, region, home } of world.regions) {
      const shoots = opts.shootSpots ?? zone.games.shootSpots ?? SHOOT_SPOTS;
      for (let i = 0; i < shoots; i++) {
        const a =
          (home && i === 0 ? this.findShootSite(world.spawnPoint, 40, 130, undefined, region) : null) ?? this.findShootSite(v(0, 0), 0, world.halfSize * 1.4, undefined, region);
        if (a) this.ranges.push({ arena: a, game: null, freeAt: 0 });
      }
    }
  }

  /** The hunt spot with a flock whose area a player is in, if any. */
  rangeOf(this: Sim, p: Player): ShootSpot | undefined {
    if (p.ghost) return undefined;
    return this.ranges.find((r) => r.game && within(p.pos, r.arena.center, r.arena.radius + 4));
  }

  /**
   * Whether a player can hunt pigeons: alive, with the slingshot (or a bow) to shoot with. A melee weapon
   * (a blade or the shield) takes the slingshot's place, so with one of those you cannot.
   */
  canShootPigeons(this: Sim, p: Player): boolean {
    return !p.ghost && !isMelee(p.carried);
  }

  nearestRange(this: Sim, pos: Vec2, filter: (r: ShootSpot) => boolean = () => true): ShootSpot | undefined {
    let best: ShootSpot | undefined;
    let bestD = Infinity;
    for (const r of this.ranges) {
      if (!filter(r)) continue;
      const d = dist(pos, r.arena.center);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  pigeon(this: Sim, id: number): Pigeon | undefined {
    return this.pigeonsById.in(this.pigeons, id);
  }

  /** Pigeons still in play: on a branch, up in the sky after a scatter, or flying to another tree. */
  livePigeons(this: Sim): Pigeon[] {
    return this.pigeons.filter((pg) => pg.state === 'perched' || pg.state === 'sky' || (pg.state === 'flying' && !pg.leaving));
  }

  /**
   * Whether a player can see a pigeon. One sitting in a tree is hard to make out
   * among the leaves (Sight sets how far); one in flight is easy to spot.
   */
  canSeePigeon(this: Sim, p: Player, pg: Pigeon): boolean {
    if (p.ghost || pg.state === 'fled') return false;
    if (this.spies(p, pg.pos)) return true;
    const d = dist(p.pos, pg.pos);
    return pg.state === 'perched' ? d <= pigeonSightRange(p.skills) : d <= 70;
  }

  /**
   * Whether a low shot from one point toward another passes no tree trunk or boulder
   * on the way (the last couple of meters, up in the target's own tree, do not count).
   */
  clearShot(this: Sim, from: Vec2, to: Vec2): boolean {
    const d = dist(from, to);
    const dir = norm(sub(to, from));
    for (let s = 0.8; s < d - 2; s += 0.5) {
      if (this.world.obstaclesNear(add(from, scale(dir, s)), 0.15).length > 0) return false;
    }
    return true;
  }

  /** Whether a player is in, or close to, the area of a running pigeon shoot. */
  nearShoot(this: Sim, p: Player): boolean {
    return this.ranges.some((r) => r.game && within(p.pos, r.arena.center, r.arena.radius + SLING_LEASH));
  }

  // A flock of pigeons sits in the trees of a hunt spot: no totem, no start. A hit, or a shot that only just misses,
  // scatters the pigeons around it (within SPOOK_RADIUS) up into the sky for a while; only shots let go right with it (a volley) can still hit. Pigeons in the sky cannot
  // be hit. Then they land in other trees close by. After a few minutes the flock flies off; then (or once it is
  // wiped out) a new flock comes to another spot, far away.

  /** A new flock settles in the trees of a hunt spot. */
  spawnFlock(this: Sim, spot: ShootSpot) {
    const id = this.nextGameId++;
    const w = this.world;
    const trees = w.treesNear(spot.arena.center, spot.arena.radius - 2).map((t) => w.trees.indexOf(t));
    const pigeonIds: number[] = [];
    if (trees.length) {
      // Spread over the trees around a middle one, a pigeon or two a tree.
      const perches = this.flockPerches(trees, this.flockMiddle(trees), PIGEONS_PER_SHOOT);
      for (const { tree, perch } of perches) {
        const c: Pigeon = {
          id: this.nextPigeonId++,
          gameId: id,
          state: 'perched',
          pos: perch.pos,
          y: perch.y,
          tree,
          from: perch,
          to: perch,
          flyStart: 0,
          flyEnd: 0,
          leaving: false,
          by: null,
          hitAt: 0,
        };
        this.pigeons.push(c);
        pigeonIds.push(c.id);
      }
    }
    spot.game = {
      id,
      arenaId: spot.arena.id,
      startedBy: -1,
      timeLeft: FLOCK_STAY * this.rng.range(0.75, 1.25),
      pigeonIds,
      trees,
      hits: {},
      earned: {},
      hit: 0,
      fled: 0,
      scatters: 0,
      scatterAt: -Infinity,
      leaving: false,
    };
    this.log('flock', 'A flock of pigeons landed in the trees', 'info', [], spot.arena.center);
  }

  /** The middle tree of a new flock: of a few picked at random, the one with the most trees around it. */
  flockMiddle(this: Sim, trees: number[]): number {
    const w = this.world;
    let best = this.rng.pick(trees);
    let most = -1;
    for (let k = 0; k < 8; k++) {
      const t = this.rng.pick(trees);
      const n = trees.filter((o) => dist(w.trees[o].pos, w.trees[t].pos) <= FLOCK_SPREAD).length;
      if (n > most) [best, most] = [t, n];
    }
    return best;
  }

  /**
   * Perches for a flock: spread at random over the trees within FLOCK_SPREAD of a middle one, one pigeon a tree, then a
   * second (more only when there are too few trees; then the nearest trees beyond the spread too).
   */
  flockPerches(this: Sim, trees: number[], middle: number, n: number): { tree: number; perch: Perch }[] {
    const w = this.world;
    const at = w.trees[middle].pos;
    const near = [...trees].sort((a, b) => dist(w.trees[a].pos, at) - dist(w.trees[b].pos, at));
    const within = near.filter((t) => dist(w.trees[t].pos, at) <= FLOCK_SPREAD);
    const pool = within.length * PIGEONS_PER_TREE >= n ? within : near.slice(0, Math.max(within.length, Math.ceil(n / PIGEONS_PER_TREE)));
    const order = [...pool];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.range(0, i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const out: { tree: number; perch: Perch }[] = [];
    for (let i = 0; out.length < n && order.length; i++) {
      const tree = order[i % order.length];
      out.push({ tree, perch: w.perchSpot(w.trees[tree], this.rng.range(0, Math.PI * 2)) });
    }
    return out;
  }

  shootById(this: Sim, gameId: number): ShootGame | undefined {
    return this.ranges.find((r) => r.game?.id === gameId)?.game ?? undefined;
  }

  /** Whether a flock is in the sky right now (scattered, not yet landed). */
  inSky(this: Sim, g: ShootGame): boolean {
    return g.pigeonIds.some((id) => this.pigeon(id)?.state === 'sky');
  }

  /** The pigeons within SPOOK_RADIUS of a point fly up into the sky, from wherever each is: perched, or landing. Returns the id of this scatter (0: none went up). */
  scatter(this: Sim, r: ShootSpot, cause: Player | undefined, near: Vec2): number {
    const g = r.game!;
    const spook = g.id * 1000 + g.scatters + 1;
    let n = 0;
    for (const id of g.pigeonIds) {
      const c = this.pigeon(id);
      if (!c || (c.state !== 'perched' && c.state !== 'flying') || c.leaving) continue;
      const here = pigeonAt(c, this.time);
      if (dist(here.pos, near) > SPOOK_RADIUS) continue;
      n++;
      if (c.state === 'flying') {
        const next = pigeonAt(c, this.time + 0.05).pos;
        c.drift = v((next.x - here.pos.x) / 0.05, (next.z - here.pos.z) / 0.05);
      } else c.drift = undefined;
      c.state = 'sky';
      c.spook = spook;
      c.from = here;
      c.pos = here.pos;
      c.y = here.y;
      c.to = { pos: { ...r.arena.center }, y: this.world.groundAt(r.arena.center) + SKY_HEIGHT };
      c.flyStart = this.time;
      c.flyEnd = this.time + SKY_SECONDS;
    }
    if (n === 0) return 0;
    g.scatters++;
    g.scatterAt = this.time;
    this.log('flush', `${n} pigeon${n === 1 ? '' : 's'} flew up`, 'info', cause ? [cause.id] : [], near);
    return spook;
  }

  /** A pigeon in the sky lands again in a tree of its spot (the flock lands together, near one tree). */
  land(this: Sim, g: ShootGame, pigeons: Pigeon[]) {
    if (!g.trees.length) return;
    // Each lands not far from where it sat, in a tree with room (so the flock stays spread out, not in one clump).
    const w = this.world;
    const taken = new Map<number, number>();
    for (const id of g.pigeonIds) {
      const o = this.pigeon(id);
      if (o && (o.state === 'perched' || (o.state === 'flying' && !o.leaving)) && o.tree >= 0) taken.set(o.tree, (taken.get(o.tree) ?? 0) + 1);
    }
    pigeons.forEach((c) => {
      const from = c.from.pos;
      const room = (t: number) => (taken.get(t) ?? 0) < PIGEONS_PER_TREE;
      const near = g.trees.filter((t) => room(t) && dist(w.trees[t].pos, from) <= LAND_NEAR);
      const tree = near.length
        ? this.rng.pick(near)
        : [...g.trees].sort((a, b) => (room(b) ? 1 : 0) - (room(a) ? 1 : 0) || dist(w.trees[a].pos, from) - dist(w.trees[b].pos, from))[0];
      taken.set(tree, (taken.get(tree) ?? 0) + 1);
      const perch = w.perchSpot(w.trees[tree], this.rng.range(0, Math.PI * 2));
      const here = pigeonAt(c, this.time);
      c.state = 'flying';
      c.tree = tree;
      c.from = here;
      c.to = perch;
      c.flyStart = this.time;
      c.flyEnd = this.time + Math.max(1.2, Math.hypot(dist(here.pos, perch.pos), here.y - perch.y) / PIGEON_SPEED);
    });
  }

  /** The flock flies off for good, every pigeon from where it is. */
  flyOff(this: Sim, g: ShootGame) {
    g.leaving = true;
    const r = this.ranges.find((x) => x.game === g);
    const away = fromHeading(this.rng.range(0, Math.PI * 2));
    for (const id of g.pigeonIds) {
      const c = this.pigeon(id);
      if (!c || c.state === 'hit' || c.state === 'fled') continue;
      const here = pigeonAt(c, this.time);
      c.state = 'flying';
      c.leaving = true;
      c.from = here;
      c.to = { pos: onMap(add(r ? r.arena.center : here.pos, scale(away, 90))), y: here.y + 25 };
      c.flyStart = this.time;
      c.flyEnd = this.time + 6;
    }
    this.log('flockGone', 'A flock of pigeons flew off', 'info', [], r?.arena.center);
  }

  /** Moves pigeons along: flights land or leave, and a flock whose time in the sky is up lands (or flies off). */
  stepPigeons(this: Sim) {
    const landing = new Map<ShootGame, Pigeon[]>();
    for (const c of this.pigeons) {
      if (c.state === 'sky') {
        if (this.time < c.flyEnd) {
          const at = pigeonAt(c, this.time);
          c.pos = at.pos;
          c.y = at.y;
          continue;
        }
        const g = this.shootById(c.gameId);
        if (g) landing.set(g, [...(landing.get(g) ?? []), c]);
        continue;
      }
      if (c.state !== 'flying') continue;
      if (this.time < c.flyEnd) {
        const at = pigeonAt(c, this.time);
        c.pos = at.pos;
        c.y = at.y;
        continue;
      }
      if (c.leaving) {
        c.state = 'fled';
        const g = this.shootById(c.gameId);
        if (g) g.fled++;
      } else {
        c.state = 'perched';
        c.pos = { ...c.to.pos };
        c.y = c.to.y;
      }
    }
    for (const [g, pigeons] of landing) {
      if (this.flockDone(g)) this.flyOff(g);
      else this.land(g, pigeons);
    }
  }

  /** Whether a flock's time at this spot is up. */
  flockDone(this: Sim, g: ShootGame): boolean {
    return g.timeLeft <= 0;
  }

  /** Sprinting near the flock, or walking right under its tree, scatters it (with no volley to go with it). */
  startlePigeons(this: Sim) {
    for (const r of this.ranges) {
      const g = r.game;
      if (!g || g.leaving) continue;
      for (const p of this.players) {
        if (p.ghost || !within(p.pos, r.arena.center, r.arena.radius + STARTLE_SPRINT)) continue;
        const reach = this.isRushing(p) ? STARTLE_SPRINT : len(p.vel) > 1.5 ? STARTLE_WALK : 1.2;
        let startled: Pigeon | undefined;
        for (const id of g.pigeonIds) {
          const c = this.pigeon(id);
          if (c?.state !== 'perched' || !within(c.pos, p.pos, reach)) continue;
          startled = c;
          break;
        }
        // The one it startled, and those sitting near it.
        if (startled && this.scatter(r, p, startled.pos) > 0) this.log('flush', `${p.name} startled the pigeons`, 'info', [p.id], p.pos);
      }
    }
  }

  /**
   * A shot hit a pigeon of this flock, or only just missed one: the pigeons around it go up. Every other shot still in the air
   * that was let go within the volley window of this one (shooters who let go together) may still hit a pigeon as it
   * takes off.
   */
  shotScatters(this: Sim, a: Arrow, gameId: number) {
    const r = this.ranges.find((x) => x.game?.id === gameId);
    const g = r?.game;
    if (!r || !g || g.leaving) return;
    const spook = this.scatter(r, this.player(a.owner), a.pos);
    if (!spook) return;
    const at = a.firedAt ?? this.time;
    // (This shot too: brushing past one pigeon, it may still hit the next as it takes off.)
    for (const b of this.arrows) {
      if (Math.abs((b.firedAt ?? -Infinity) - at) <= VOLLEY_WINDOW + 1e-6) b.volleys = [...(b.volleys ?? []), spook];
    }
  }

  /**
   * A shot in flight: hits a pigeon it touches (in the sky only a volley shot can, as it takes off), and scatters the
   * flock with a hit or a near miss. A shot further off leaves them be.
   */
  shotNearPigeons(this: Sim, a: Arrow): boolean {
    let near: number | undefined;
    for (const c of this.pigeons) {
      // In the sky only a volley shot can hit it, while it takes off.
      if (c.state !== 'perched' && c.state !== 'flying' && !(c.state === 'sky' && c.spook !== undefined && !!a.volleys?.includes(c.spook))) continue;
      if (Math.abs(c.pos.x - a.pos.x) > NEAR_MISS || Math.abs(c.pos.z - a.pos.z) > NEAR_MISS) continue;
      const d = Math.hypot(dist(c.pos, a.pos), c.y - a.y);
      // (Taking off, it is a little off where it sat when the stone was aimed: a volley stone close by still counts.)
      const radius = c.state === 'sky' ? PIGEON_HIT_RADIUS * VOLLEY_REACH : PIGEON_HIT_RADIUS;
      if (d <= radius) {
        const gameId = c.gameId;
        this.hitPigeon(c, this.player(a.owner));
        this.shotScatters(a, gameId);
        return true;
      }
      if (d <= NEAR_MISS && c.state !== 'sky' && !c.leaving) near = c.gameId;
    }
    if (near !== undefined) this.shotScatters(a, near);
    return false;
  }

  hitPigeon(this: Sim, c: Pigeon, by: Player | undefined) {
    const flying = c.state === 'flying';
    c.state = 'hit';
    c.hitAt = this.time;
    c.by = by?.id ?? null;
    const g = this.shootById(c.gameId);
    let bonus = '';
    if (by) {
      const pay = this.payAt(c.pos)[flying ? 'flyingPigeon' : 'pigeon'];
      this.award(by, pay);
      by.stats.pigeons++;
      bonus = ` (+${pay})`;
      if (g) {
        g.hits[by.id] = (g.hits[by.id] ?? 0) + 1;
        g.earned[by.id] = (g.earned[by.id] ?? 0) + pay;
      }
    }
    if (g) g.hit++;
    this.log('pigeon', `${by ? by.name : 'Someone'} hit a ${flying ? 'flying ' : ''}pigeon${bonus}`, 'good', by ? [by.id] : [], c.pos, c.y);
  }

  /** A hunt spot: a new flock comes when it is time; a flock that is done flies off; an empty one is over. */
  updateShoot(this: Sim, r: ShootSpot, dt: number) {
    const g = r.game;
    if (!g) {
      if (this.time >= r.freeAt) this.spawnFlock(r);
      return;
    }
    g.timeLeft -= dt;
    const remaining = g.pigeonIds.some((id) => {
      const c = this.pigeon(id);
      return !!c && c.state !== 'hit' && c.state !== 'fled';
    });
    if (!remaining) this.endShoot(r, g.leaving ? 'time' : 'cleared');
    else if (!g.leaving && !this.inSky(g) && this.flockDone(g)) this.flyOff(g);
  }

  /** A flock is gone (wiped out, or flown off): a new one comes to another spot, far away, a little later. */
  endShoot(this: Sim, r: ShootSpot, reason: EndReason) {
    const g = r.game;
    if (!g) return;
    this.results.push({
      sport: 'pigeons',
      gameId: g.id,
      arenaId: r.arena.id,
      center: { ...r.arena.center },
      startedBy: g.startedBy,
      picks: { ...g.hits },
      earned: { ...g.earned },
      picked: g.hit,
      trampled: g.fled,
      reason,
      endedAt: this.time,
    });
    r.game = null;
    r.freeAt = this.time + FLOCK_GAP;
    for (let i = this.pigeons.length - 1; i >= 0; i--) {
      if (this.pigeons[i].gameId === g.id) this.pigeons.splice(i, 1);
    }
    const best = Object.entries(g.hits).sort((a, b) => b[1] - a[1])[0];
    const top = best ? this.player(Number(best[0])) : undefined;
    this.log(
      'end',
      `${reason === 'cleared' ? 'A flock of pigeons was wiped out' : 'A flock of pigeons is gone'}: ${g.hit} hit` + (top ? `. Best shot: ${top.name} (${best[1]})` : ''),
      'info',
      Object.keys(g.hits).map(Number),
      r.arena.center,
    );
    this.duelHands();
    this.moveRange(r);
  }

  /** A hunt spot moves to another patch of trees, far away (in a mixed world: in its own zone), for the next flock. */
  moveRange(this: Sim, r: ShootSpot) {
    const from = r.arena;
    const far = this.world.halfSize * 2;
    const region = this.world.regionOf(from.center);
    const next = this.findShootSite(from.center, FLOCK_MOVE_MIN, far, r, region) ?? this.findShootSite(from.center, 40, far, r, region);
    if (!next) return;
    r.arena = next;
    for (const t of this.totems) {
      if (dist(t.pos, next.center) < next.radius * 0.6) t.pos = this.findTotemSpot(undefined, this.rng, this.world.regionOf(t.pos));
    }
  }

  /**
   * A site for a hunt spot that keeps its distance from other game spots: of a few that would do, the first with enough
   * room from the blooms, or else the one furthest from them (blooms keep away from games; a flock moving on should not settle on top of one either).
   */
  findShootSite(this: Sim, near: Vec2, minDist: number, maxDist: number, self?: ShootSpot, region?: number): Arena | null {
    let best: Arena | null = null;
    let bestRoom = -Infinity;
    let found = 0;
    for (let attempt = 0; attempt < 240 && found < 30; attempt++) {
      const a = this.world.findShootSite(this.rng, near, minDist, maxDist, this.nextArenaId, region);
      if (!a) break;
      if (dist(a.center, near) < minDist) continue;
      if (this.shackNear(a.center, SHACK_GAP) || this.wallNear(a.center, a.radius + 1) || this.walledIn(a.center)) continue;
      if (this.ranges.some((r) => r !== self && dist(r.arena.center, a.center) < r.arena.radius + a.radius + 15)) continue;
      // A hunt needs trees and a keep-up field is open grass, so they barely overlap; keep the markers apart.
      if (this.fields.some((f) => dist(f.arena.center, a.center) < 15)) continue;
      if (this.crowns.some((h) => dist(h.known.pos, a.center) < (CROWN_ROOM + a.radius) * 0.65)) continue;
      found++;
      const room = Math.min(FLOCK_BLOOM_ROOM, ...this.blooms.map((b) => dist(bloomPos(b, this.time), a.center) - a.radius - BLOOM_RADIUS));
      if (room > bestRoom) {
        bestRoom = room;
        best = a;
      }
      if (room >= FLOCK_BLOOM_ROOM) break;
    }
    if (best) this.nextArenaId++;
    return best;
  }
}
