/** Putting decorations down, and breaking them (what they are, and the numbers, are in ../decorations.ts). */
import { PLAYER_RADIUS } from '../constants';
import {
  cleanDecor,
  DECOR_GAP,
  DECOR_HIT_HEIGHT,
  DECOR_MAX,
  DECOR_REACH,
  DECOR_TOTAL,
  Decoration,
  DecorKind,
  DecorOrder,
  decorSpec,
  decorWidth,
} from '../decorations';
import {
  add,
  dist,
  fromHeading,
  norm,
  onMap,
  scale,
  sub,
  Vec2,
  within,
} from '../math';
import { isWaypoint, shackBody, WAYPOINT_RADIUS } from '../shacks';
import { ROCK_COMES_BACK } from '../shacks';
import type { Sim } from '../sim';
import { WALL_HALF } from '../walls';
import { Weapon } from '../weapons';
import { Buckets } from '../world';
import { Arrow } from './combat';
import { OnSim } from './onSim';
import { ghostOnly } from './totems';
import type { Player } from './types';

/** Room for someone to walk between two solid things. */
const PASSAGE = 2 * PLAYER_RADIUS + 0.1;
/** The most the ground may differ in height under one. */
const SLOPE = 0.6;
/** How many are looked at each tick, to see whether something was built on their spot. */
const SWEEP = 10;

export class DecorRules extends OnSim {
  static readonly lists = {
    decorations: 'still',
  } as const;
  static readonly ids = {
    nextDecorId: (sim: Sim) => sim.decorations.map((d) => d.id),
  };
  static readonly mends = {
    decorations: (x: Partial<Decoration>): Decoration | undefined => {
      const d = cleanDecor(x);
      return d && { id: x.id!, ...d, owner: x.owner ?? -1 };
    },
  };
  static readonly orders = {
    decorate: cleanDecor,
  };

  /** All that stand, the oldest first. Seen by everyone, ghosts too; ghosts float through them. */
  readonly decorations: Decoration[] = [];
  nextDecorId = 1;
  decorSweep = 0;
  /** The same by where they are, and for which list that was made: it only changes at its end, or gets shorter. */
  decorGrid: { of: string; at: Buckets<Decoration> } | null = null;

  /** Those with their middle within r of p. */
  decorNear(this: Sim, p: Vec2, r: number): Decoration[] {
    const all = this.decorations;
    if (!all.length) return [];
    const of = `${all.length}/${all[all.length - 1].id}`;
    if (this.decorGrid?.of !== of) {
      this.decorGrid = { of, at: new Buckets(this.world.sizeX, this.world.sizeZ) };
      for (const d of all) this.decorGrid.at.add(d.pos, d);
    }
    return this.decorGrid.at.around(p, r).filter((d) => within(d.pos, p, r));
  }

  /** What was built (or came up) so close to this spot that one cannot stand there, if anything. */
  decorBlocked(this: Sim, c: Vec2, radius: number, roads = this.roads): string | null {
    for (const s of this.shacks) {
      const body = shackBody(s);
      if (within(body.pos, c, body.radius + radius + 0.1) || (isWaypoint(s.kind) && within(s.pos, c, WAYPOINT_RADIUS + radius))) return 'too close to a building';
    }
    if (roads.on(c, radius)) return 'a road is in the way';
    if (this.wallNear(c, radius + WALL_HALF)) return 'too close to a wall';
    // (Totems only ghosts can see do not count: that would give them away.)
    if (this.totems.some((t) => t.readyAt <= this.time && !ghostOnly(t.kind) && within(t.pos, c, 0.6 + radius))) return 'too close to a totem';
    return null;
  }

  /** Why one of this kind cannot stand here, in a few words; null when it can. (p, if given, is not in the way.) */
  decorSpotProblem(this: Sim, kind: DecorKind, c: Vec2, p?: Player): string | null {
    const w = this.world;
    const { radius } = decorSpec(kind);
    // Solid ones leave room to walk past, so nobody can be walled in or out with them.
    const room = radius ? radius + PASSAGE : 0.1;
    if (this.fields.some((f) => within(f.arena.center, c, f.arena.radius))) return 'a game is played here';
    if (this.golfHere(c, radius + 3)) return 'a golf hole is here';
    const blocked = this.decorBlocked(c, room);
    if (blocked) return blocked;
    for (const d of this.decorNear(c, 3)) {
      const other = decorSpec(d.kind).radius;
      if (within(d.pos, c, radius && other ? radius + other + PASSAGE : DECOR_GAP)) return 'too close to another decoration';
    }
    if (w.obstaclesNear(c, room).length) return 'something is in the way';
    if (w.obstaclesNear(c, room, true).length) return ROCK_COMES_BACK;
    if (radius && this.players.some((q) => q !== p && !q.ghost && within(q.pos, c, radius + PLAYER_RADIUS))) return 'someone is in the way';
    let lo = w.terrainAt(c.x, c.z);
    let hi = lo;
    for (let i = 0; i < 4; i++) {
      const q = add(c, scale(fromHeading((i * Math.PI) / 2), Math.max(0.4, radius)));
      if (w.isWater(q)) return `too close to the ${w.waterName(q)}`;
      const h = w.terrainAt(q.x, q.z);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return hi - lo > SLOPE ? 'too steep' : null;
  }

  /** Why p cannot put this down there now, in a few words; null when they can. */
  decorProblem(this: Sim, p: Player, kind: DecorKind, at: Vec2): string | null {
    if (p.ghost) return 'ghosts cannot build';
    if (p.ride) return 'get off first';
    const { cost } = decorSpec(kind);
    if (!this.canPay(p, cost, 'monuments')) return `it costs ${cost} coins`;
    if (this.decorCount(p) >= DECOR_MAX) return `you have ${DECOR_MAX} standing: break one first`;
    if (!within(p.pos, at, DECOR_REACH + 0.5)) return 'too far away';
    return this.decorSpotProblem(kind, at, p);
  }

  /** How many of this player stand. */
  decorCount(this: Sim, p: Player): number {
    return this.decorations.reduce((n, d) => n + (d.owner === p.id ? 1 : 0), 0);
  }

  /** Puts one down, if they can pay for it and there is room. */
  decorate(this: Sim, p: Player, o: DecorOrder) {
    if (this.decorProblem(p, o.kind, o.pos)) return;
    const { article, cost } = decorSpec(o.kind);
    this.spend(p, cost, 'monuments');
    const d = this.placeDecor(o, p);
    this.log('decor', `${p.name} put down ${article} (−${cost})`, 'good', [p.id], d.pos);
  }

  /** Puts one on the map, whatever is there. */
  placeDecor(this: Sim, o: DecorOrder, owner?: Player): Decoration {
    const d: Decoration = { id: this.nextDecorId++, kind: o.kind, color: o.color, pos: onMap(o.pos), turn: o.turn, owner: owner?.id ?? -1 };
    this.decorations.push(d);
    if (this.decorations.length > DECOR_TOTAL) {
      const left = this.decorations.findIndex((x) => !this.belongs(x.owner));
      this.decorations.splice(Math.max(0, left), 1);
    }
    return d;
  }

  /** One hit of anything breaks it, also its owner's. It pays nobody anything. */
  breakDecor(this: Sim, d: Decoration, by?: Player, weapon?: Weapon) {
    const i = this.decorations.indexOf(d);
    if (i < 0) return;
    this.decorations.splice(i, 1);
    this.log('decorDown', `${by?.name ?? 'Someone'} broke ${decorSpec(d.kind).article}`, 'info', by ? [by.id] : [], d.pos, undefined, weapon);
  }

  /** An arrow or a stone breaks those it flies through, and flies on: they are no cover. */
  shotBreaksDecor(this: Sim, a: Arrow, ground: number) {
    if (!this.decorations.length || a.y > ground + 3.2) return;
    for (const d of this.decorNear(a.pos, 1.2)) {
      if (a.y < ground + Math.max(decorSpec(d.kind).height, DECOR_HIT_HEIGHT) && within(d.pos, a.pos, decorWidth(d.kind))) this.breakDecor(d, this.player(a.owner), a.weapon);
    }
  }

  /** Solid ones push the living out; who rides goes right through, and breaks them. In a keep-up game they are in nobody's way. */
  bumpDecor(this: Sim, p: Player) {
    if (!this.decorations.length) return;
    for (const d of this.decorNear(p.pos, 1 + PLAYER_RADIUS)) {
      const { radius } = decorSpec(d.kind);
      const min = radius + PLAYER_RADIUS;
      const far = dist(d.pos, p.pos);
      if (!radius || far >= min || far < 1e-6) continue;
      if (p.ride) {
        this.breakDecor(d, p);
        continue;
      }
      if (this.fields.some((f) => within(f.arena.center, d.pos, f.arena.radius))) continue;
      const out = onMap(add(d.pos, scale(norm(sub(p.pos, d.pos)), min)));
      if (!this.world.blocked(out)) p.pos = out;
    }
  }

  /** What is built, or comes up, where one stands takes its place: a few are looked at each tick. */
  stepDecor(this: Sim) {
    const all = this.decorations;
    if (!all.length) return;
    const { roads } = this;
    for (let n = Math.min(SWEEP, all.length); n > 0 && all.length; n--) {
      this.decorSweep = (this.decorSweep + 1) % all.length;
      const d = all[this.decorSweep];
      if (this.decorBlocked(d.pos, decorSpec(d.kind).radius, roads)) this.breakDecor(d);
    }
  }
}
