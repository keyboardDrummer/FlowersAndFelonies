/**
 * Lookouts on watchtowers: up on the deck, looking through the binoculars, marking what they see there
 * on the map tables of the town, and blowing the horn (the numbers are in
 * ../../buildings/watchtower.ts). Who is on a tower is kept with the players, as for a zeppelin (Player.ride).
 */
import { running } from '../bull';
import { alive } from '../herding';
import type { Ride } from '../bike';
import {
  add,
  angleDiff,
  dist,
  heading,
  isPos,
  onMap,
  sub,
  v,
  Vec2,
  within,
} from '../math';
import {
  FLARE_SECONDS,
  HORN_EVERY,
  MARK_SECONDS,
  Shack,
  SPY_HALF,
  SPY_RANGE,
  TOWER_DECK,
  TOWER_PLACES,
  TOWER_REACH,
} from '../shacks';
import type { Sim } from '../sim';
import { townAt } from '../shops';
import { OnSim } from './onSim';
import { isTotemKind } from './totems';
import type { Player, PlayerInput, TotemKind } from './types';

/** Where a lookout pointed when they blew the horn. It stays where it is: what was seen there may walk on. */
export interface Flare {
  id: number;
  pos: Vec2;
  /** The tower (id), and where that stands. */
  tower: number;
  from: Vec2;
  /** When the horn was blown, and when the light goes out. */
  at: number;
  until: number;
}

/** What lookouts mark: players, and the games that a map shows only to who sees them. */
export const MARKED = ['player', 'flower', 'deer', 'cow', 'bull', 'meat', 'mushroom', 'totem'] as const;
/** Someone or something a lookout saw, for the map tables of the town by the tower. It stays where it was last seen. */
export interface Mark {
  id: number;
  kind: (typeof MARKED)[number];
  /** Its id, among those of its kind. */
  of: number;
  /** The town square (id) of that town. */
  town: number;
  pos: Vec2;
  /** When it was last seen there. */
  at: number;
  /** A player who was a skeleton then: nobody can tell who that is. */
  bones?: true;
  /** The color of a flower, and the kind of a totem. */
  color?: number;
  totem?: TotemKind;
}
type Sight = Pick<Mark, 'kind' | 'of' | 'pos' | 'bones' | 'color' | 'totem'>;
/** How often it is checked what the lookouts see (seconds). */
const MARK_EVERY = 0.5;
/** The eyes of a lookout are this far above the deck, and this far up is the middle of who they look at (meters). */
const LOOKOUT_EYES = 1.6;
const BODY_MIDDLE = 1.1;

/** What the ride of someone on a tower has for a vehicle: bikes and zeppelins have ids above 0. */
export const towerRide = (s: Pick<Shack, 'id'>) => -s.id;

export class LookoutRules extends OnSim {
  static readonly lists = {
    flares: 'shared',
    marks: 'shared',
  } as const;
  static readonly mends = {
    flares: (x: Partial<Flare>): Flare | undefined => (isPos(x.pos) && isPos(x.from) && [x.id, x.tower, x.at, x.until].every(Number.isFinite) ? (x as Flare) : undefined),
    marks: (x: Partial<Mark>): Mark | undefined => (isPos(x.pos) && [x.id, x.of, x.town, x.at].every(Number.isFinite) && MARKED.includes(x.kind!) && (x.kind !== 'totem' || isTotemKind(x.totem)) ? (x as Mark) : undefined),
  };
  static readonly ids = {
    nextFlareId: (sim: Sim) => sim.flares.map((f) => f.id),
    nextMarkId: (sim: Sim) => sim.marks.map((m) => m.id),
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
  readonly marks: Mark[] = [];
  nextMarkId = 1;
  markCheckAt = 0;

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
        p.pos = onMap(add(s.pos, TOWER_PLACES[r.place ?? 0]));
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
    this.flares.push({ id: this.nextFlareId++, pos: onMap(at), tower: s.id, from: { ...s.pos }, at: this.time, until: this.time + FLARE_SECONDS });
    this.log('horn', `${p.name} blew the horn of the watchtower`, 'bad', [p.id], s.pos);
    this.hornNews(p, s.pos, at);
  }

  /** Whether a player has this spot in their binoculars. (What stands in between does not count.) */
  spies(this: Sim, p: Player, at: Vec2): boolean {
    if (!p.ride?.spying) return false;
    return within(p.pos, at, SPY_RANGE) && Math.abs(angleDiff(heading(sub(at, p.pos)), p.facing)) <= SPY_HALF;
  }

  /** Whether a lookout sees another player through the binoculars: not behind a tree, rock or hill, nor one who sneaks unseen. */
  spiesPlayer(this: Sim, p: Player, q: Player): boolean {
    if (q === p || q.ghost || this.shareRide(p, q) || !this.spies(p, q.pos) || !this.canSeePlayer(p, q)) return false;
    return this.clearView(p.pos, this.footing(p) + LOOKOUT_EYES, q.pos, this.footing(q) + BODY_MIDDLE);
  }

  /** Whether no crown of a tree, boulder or hill is between two points. (Crowns as in World.perchSpot, a bit smaller: one sees past their edge.) */
  clearView(this: Sim, from: Vec2, fromY: number, to: Vec2, toY: number): boolean {
    const w = this.world;
    const d = sub(to, from);
    const flat = Math.hypot(d.x, d.z);
    const rise = toY - fromY;
    for (let m = 2; m < flat - 1; m += 2) {
      const k = m / flat;
      if (w.terrainAt(from.x + d.x * k, from.z + d.z * k) > fromY + rise * k) return false;
    }
    const all = flat * flat + rise * rise;
    // (How high the ground is there is worked out only for what stands in the way.)
    const hides = (c: Vec2, up: number, r: number) => {
      const [x, z] = [c.x - from.x, c.z - from.z];
      if (Math.abs(x * d.z - z * d.x) > r * flat) return false;
      const y = w.terrainAt(c.x, c.z) + up - fromY;
      const k = Math.max(0, Math.min(1, (x * d.x + z * d.z + y * rise) / all));
      return (x - d.x * k) ** 2 + (z - d.z * k) ** 2 + (y - rise * k) ** 2 < r * r;
    };
    for (const t of w.trees) {
      const r = t.height * (t.blossom ? 0.42 : 0.38);
      if (hides(t.pos, t.height * 0.45 + r * 0.7, r * 0.85)) return false;
    }
    return !w.boulders.some((b) => !w.cleared.has(b.pos) && hides(b.pos, b.height * 0.4, b.radius * 0.8));
  }

  /** All that a lookout sees through the binoculars and that belongs on the map. */
  spied(this: Sim, p: Player): Sight[] {
    const eyes = this.footing(p) + LOOKOUT_EYES;
    const clear = (x: { pos: Vec2 }, up: number) => this.spies(p, x.pos) && this.clearView(p.pos, eyes, x.pos, this.world.groundAt(x.pos) + up);
    return [
      ...this.players.filter((q) => this.spiesPlayer(p, q)).map((q): Sight => ({ kind: 'player', of: q.id, pos: q.pos, ...(q.bones ? { bones: true } : {}) })),
      ...this.flowers.filter((f) => this.canSee(p, f) && clear(f, 0.5)).map((f): Sight => ({ kind: 'flower', of: f.id, pos: f.pos, color: f.color })),
      ...this.deer.filter((d) => alive(d) && clear(d, 0.8)).map((d): Sight => ({ kind: 'deer', of: d.id, pos: d.pos })),
      ...this.cattle.filter((c) => c.state !== 'dead' && clear(c, 1)).map((c): Sight => ({ kind: 'cow', of: c.id, pos: c.pos })),
      ...this.bulls.filter((b) => running(b) && clear(b, 1)).map((b): Sight => ({ kind: 'bull', of: b.id, pos: b.pos })),
      ...this.meats.filter((m) => clear(m, 0.3)).map((m): Sight => ({ kind: 'meat', of: m.id, pos: m.pos })),
      ...this.mushrooms.filter((m) => this.canSeeMushroom(p, m) && clear(m, 0.3)).map((m): Sight => ({ kind: 'mushroom', of: m.id, pos: m.pos })),
      ...this.totems.filter((t) => this.canSeeTotem(p, t) && clear(t, 1.5)).map((t): Sight => ({ kind: 'totem', of: t.id, pos: t.pos, totem: t.kind })),
    ];
  }

  /** Lookouts mark what they see for the town by their tower, and marks go out in time. */
  stepMarks(this: Sim) {
    if (this.time < this.markCheckAt) return;
    this.markCheckAt = this.time + MARK_EVERY;
    for (const p of this.players) {
      const tower = p.ride?.spying ? this.towerOf(p) : undefined;
      const town = tower && this.watchedTown(tower.pos);
      if (!town) continue;
      for (const x of this.spied(p)) {
        const old = this.marks.findIndex((m) => m.kind === x.kind && m.of === x.of && m.town === town.id);
        const mark: Mark = { ...x, id: old < 0 ? this.nextMarkId++ : this.marks[old].id, town: town.id, pos: { ...x.pos }, at: this.time };
        if (old < 0) this.marks.push(mark);
        else this.marks[old] = mark;
      }
    }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i];
      if (this.time >= m.at + MARK_SECONDS || (m.kind === 'player' && !this.player(m.of))) this.marks.splice(i, 1);
    }
  }

  /** What is marked on a map table: whoever and whatever was spotted from a watchtower of the town it is in. */
  marksOn(this: Sim, table: Shack): Mark[] {
    const town = townAt(this.shacks, table.pos);
    return town ? this.marks.filter((m) => m.town === town.id) : [];
  }

  /** How much a lookout sees now and marks; undefined when there is no map table in a town by the tower to show them. */
  marking(this: Sim, p: Player): number | undefined {
    const tower = this.towerOf(p);
    const town = tower && this.watchedTown(tower.pos);
    if (!town || !this.shacks.some((s) => s.kind === 'crystal' && townAt(this.shacks, s.pos) === town)) return undefined;
    return this.marks.filter((m) => m.town === town.id && this.time - m.at <= MARK_EVERY * 2 && this.spies(p, m.pos)).length;
  }

  stepFlares(this: Sim) {
    for (let i = this.flares.length - 1; i >= 0; i--) if (this.time >= this.flares[i].until) this.flares.splice(i, 1);
  }
}
