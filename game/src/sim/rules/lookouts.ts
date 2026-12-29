/**
 * Lookouts on watchtowers: up on the deck, looking through the binoculars, and blowing the horn (the numbers are in
 * ../../buildings/watchtower.ts). Who is on a tower is kept with the players, as for a zeppelin (Player.ride).
 */
import type { Ride } from '../bike';
import {
  add,
  angleDiff,
  dist,
  heading,
  isPos,
  sub,
  v,
  Vec2,
  within,
  wrap,
} from '../math';
import {
  FLARE_SECONDS,
  HORN_EVERY,
  Shack,
  SPY_HALF,
  SPY_RANGE,
  TOWER_DECK,
  TOWER_PLACES,
  TOWER_REACH,
} from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player, PlayerInput } from './types';

/** Where a lookout pointed when they blew the horn. It stays where it is: what was seen there may walk on. */
/** Whoever blows the horn counts the devils they see this close to the spot (meters). */
export const HORN_COUNT = 15;

export interface Flare {
  /** How many devils the lookout saw there. */
  seen?: number;
  id: number;
  pos: Vec2;
  /** The tower (id), and where that stands. */
  tower: number;
  from: Vec2;
  /** When the horn was blown, and when the light goes out. */
  at: number;
  until: number;
}

/** What the ride of someone on a tower has for a vehicle: bikes and zeppelins have ids above 0. */
export const towerRide = (s: Pick<Shack, 'id'>) => -s.id;

export class LookoutRules extends OnSim {
  static readonly lists = {
    flares: 'shared',
  } as const;
  static readonly mends = {
    flares: (x: Partial<Flare>): Flare | undefined => (isPos(x.pos) && isPos(x.from) && [x.id, x.tower, x.at, x.until].every(Number.isFinite) ? (x as Flare) : undefined),
  };
  static readonly ids = {
    nextFlareId: (sim: Sim) => sim.flares.map((f) => f.id),
  };
  static readonly orders = {
    spy: (x: unknown) => (typeof x === 'boolean' ? x : undefined),
    horn: (x: unknown): Vec2 | undefined => {
      const at = x as Vec2 | undefined;
      return Number.isFinite(at?.x) && Number.isFinite(at?.z) ? { x: at!.x, z: at!.z } : undefined;
    },
  };

  readonly flares: Flare[] = [];
  nextFlareId = 1;

  /** The watchtower a player is on, or on the ladder of. */
  towerOf(this: Sim, p: Player): Shack | undefined {
    return p.ride && p.ride.vehicle < 0 ? this.shacks.find((s) => s.id === -p.ride!.vehicle) : undefined;
  }

  /** Whether a player stands on the deck of a watchtower. */
  onLookout(this: Sim, p: Player): boolean {
    return !!p.ride && p.ride.vehicle < 0 && p.ride.phase === 'riding';
  }

  towerDeck(this: Sim, s: Shack): number {
    return this.world.groundAt(s.pos) + TOWER_DECK;
  }

  /** The watchtower whose ladder a player can climb now, and the place on the deck they would get. */
  climbable(this: Sim, p: Player): { tower: Shack; place: number } | undefined {
    // (As for zeppelins: a noble would be out of reach of nearly everyone up there, and be paid for it.)
    if (p.ghost || p.bones || p.ride || p.jumpY > 0 || p.quest?.kind === 'survival') return undefined;
    for (const tower of this.shacks) {
      if (tower.kind !== 'watchtower' || !within(p.pos, tower.pos, TOWER_REACH) || this.wallBetween(p.pos, tower.pos)) continue;
      const place = TOWER_PLACES.findIndex((_, i) => !this.players.some((q) => q.ride?.vehicle === towerRide(tower) && q.ride.place === i));
      if (place >= 0) return { tower, place };
    }
    return undefined;
  }

  /** Someone on a tower or its ladder: up, looking around, or down. If it was brought down, they drop to the ground, unharmed. */
  stepLookout(this: Sim, p: Player, r: Ride, input: PlayerInput) {
    const s = this.towerOf(p);
    p.vel = v(0, 0);
    if (!s) {
      p.ride = null;
      if (r.phase === 'on') return;
      p.action = null;
      p.pos = this.landing(p.pos);
      p.jumpY = TOWER_DECK;
      return;
    }
    if (r.phase === 'on') {
      if (dist(p.pos, s.pos) > TOWER_REACH + 1) p.ride = null;
      else if (this.time >= r.end) {
        p.ride = { ...r, phase: 'riding' };
        p.pos = wrap(add(s.pos, TOWER_PLACES[r.place ?? 0]));
      }
    } else if (r.phase === 'off') {
      if (this.time >= r.end) this.comeDown(p, s);
    } else {
      if (input.spy !== undefined && !p.action && !!r.spying !== input.spy) p.ride = { ...r, spying: input.spy };
      if (input.horn) this.blowHorn(p, s, input.horn);
    }
  }

  /** How long until the horn of this tower can be blown again (seconds). */
  hornWait(this: Sim, s: Shack): number {
    return Math.max(0, ...this.flares.filter((f) => f.tower === s.id).map((f) => f.at + HORN_EVERY - this.time));
  }

  /** A lookout warns everyone around about what they see through the binoculars. */
  blowHorn(this: Sim, p: Player, s: Shack, at: Vec2) {
    if (!this.spies(p, at) || this.hornWait(s) > 0) return;
    const seen = this.players.filter((q) => q !== p && !q.ghost && q.quest?.kind === 'devil' && within(q.pos, at, HORN_COUNT) && this.canSeePlayer(p, q)).length;
    this.flares.push({ id: this.nextFlareId++, seen, pos: wrap(at), tower: s.id, from: { ...s.pos }, at: this.time, until: this.time + FLARE_SECONDS });
    this.log('horn', `${p.name} blew the horn of the watchtower`, 'bad', [p.id], s.pos);
    this.hornNews(p, s.pos, at, seen);
  }

  /** Whether a player has this spot in their binoculars. (What stands in between does not count.) */
  spies(this: Sim, p: Player, at: Vec2): boolean {
    if (!p.ride?.spying) return false;
    return within(p.pos, at, SPY_RANGE) && Math.abs(angleDiff(heading(sub(at, p.pos)), p.facing)) <= SPY_HALF;
  }

  stepFlares(this: Sim) {
    for (let i = this.flares.length - 1; i >= 0; i--) if (this.time >= this.flares[i].until) this.flares.splice(i, 1);
  }
}
