/**
 * What the aggressive bots do about a human who walks into a place that is full already: pack hunters show an
 * angry emoji, and a lone wolf shoots a stone at them, or kills them if it carries a weapon that can. They keep at it, now and then, until the human leaves or
 * the crowd thins out. Someone who was there before the crowd is left in peace.
 */
import { BLOOM_COMFORT, BotBrain, FULL, botType, killer } from './ai';
import { CROWN_LEASH } from './crown';
import { Vec2, dist, within } from './math';
import { BLOOM_RADIUS, Player, Sim, bloomPos } from './sim';
import { shotStats } from './weapons';

/** A newcomer has this long (seconds) to walk on through before anyone minds. */
export const CROWD_GRACE = 2;
/** The bots who mind react one after the other, spread over this long (seconds). */
const REACTION_SPREAD = 2;
/** A pack hunter shows its anger again after this long (seconds). */
export const ANGRY_EVERY = 8;
/** All lone wolves together shoot at one newcomer at most this often (seconds). */
export const STONE_EVERY = 6;
/** Bots further than this (meters) from the newcomer do not bother. */
const ANGRY_RANGE = 25;

/** A place where players share what there is to earn. */
interface Place {
  key: string;
  center: Vec2;
  radius: number;
  /** With this many players in it, there is no room for another. */
  full: number;
}

interface Visit {
  since: number;
  /** They walked in while it was full already. */
  intruding: boolean;
  /** When each bot reacts (again). */
  next: Map<number, number>;
  /** No stone before this time. */
  stoneAt: number;
}

export class Manners {
  /** The visits of each human (by id) to the places they are in now (by key): places can overlap. */
  private readonly visits = new Map<number, Map<string, Visit>>();
  /** Where each human was the last time. */
  private readonly before = new Map<number, Vec2>();

  constructor(private readonly sim: Sim) {}

  /** The places a spot is in. */
  private placesAt(pos: Vec2): Place[] {
    const { sim } = this;
    const places: Place[] = [];
    for (const f of sim.fields) places.push({ key: `b${f.arena.id}`, center: f.arena.center, radius: f.arena.radius + 4, full: FULL.ball });
    for (const c of sim.crowns) if (sim.hasCrown(c)) places.push({ key: `c${c.arena.id}`, center: c.arena.center, radius: c.arena.radius + CROWN_LEASH, full: FULL.crown });
    for (const r of sim.ranges) if (r.game) places.push({ key: `s${r.game.id}`, center: r.arena.center, radius: r.arena.radius + 4, full: FULL.shoot });
    for (const b of sim.blooms) places.push({ key: `f${b.id}`, center: bloomPos(b, sim.time), radius: BLOOM_RADIUS, full: BLOOM_COMFORT });
    return places.filter((x) => within(pos, x.center, x.radius));
  }

  /** Called a few times a second. */
  update(brains: BotBrain[]) {
    const { sim } = this;
    for (const id of this.before.keys()) {
      if (sim.player(id)) continue;
      this.before.delete(id);
      this.visits.delete(id);
    }
    for (const h of sim.players) {
      if (!h.isHuman) continue;
      this.watch(h, brains);
      this.before.set(h.id, { ...h.pos });
    }
  }

  private watch(h: Player, brains: BotBrain[]) {
    const places = h.ghost ? [] : this.placesAt(h.pos);
    const visits = this.visits.get(h.id) ?? new Map<string, Visit>();
    this.visits.set(h.id, visits);
    for (const key of visits.keys()) if (!places.some((x) => x.key === key)) visits.delete(key);
    for (const place of places) this.visit(h, place, visits, brains);
  }

  private visit(h: Player, place: Place, visits: Map<string, Visit>, brains: BotBrain[]) {
    const { sim } = this;
    const others = sim.players.filter((q) => q !== h && !q.ghost && within(q.pos, place.center, place.radius)).length;
    let visit = visits.get(place.key);
    if (!visit) {
      // A game that starts around someone, or a bloom that drifts over them, is not something they walked into.
      const was = this.before.get(h.id);
      // (The bloom moves too, so someone at its edge a moment ago may look just inside it now.)
      const walkedIn = !!was && dist(was, h.pos) > 0.2 && !within(was, place.center, place.radius - 1);
      visit = { since: sim.time, intruding: walkedIn && others >= place.full, next: new Map(), stoneAt: 0 };
      visits.set(place.key, visit);
    }
    if (!visit.intruding || others < place.full || sim.time < visit.since + CROWD_GRACE) return;

    const upset = brains
      .filter((b) => b.canScold(h) && within(b.player.pos, place.center, place.radius) && dist(b.player.pos, h.pos) <= ANGRY_RANGE)
      .sort((a, b) => dist(a.player.pos, h.pos) - dist(b.player.pos, h.pos));
    for (const b of upset) {
      const { player: p } = b;
      let next = visit.next.get(p.id);
      // Each takes its own time, from its id.
      if (next === undefined) visit.next.set(p.id, (next = sim.time + ((p.id * 0.6180339887) % 1) * REACTION_SPREAD));
      if (sim.time < next) continue;
      const wolf = botType(b.personality) === 'lone wolf';
      // (With a shield it can do neither: it only looks angry.)
      if (wolf && killer(p.item)) {
        if (!b.rage) b.attack(h);
      } else if (wolf && p.item === 'slingshot') {
        if (sim.time < visit.stoneAt || !sim.canBeStunned(h) || dist(p.pos, h.pos) > shotStats('slingshot').maxRange * 0.7) continue;
        if (!b.slingAt(h)) continue;
        visit.stoneAt = sim.time + STONE_EVERY;
      } else if (sim.canShow(p, h)) b.show('angry', h);
      else continue;
      visit.next.set(p.id, sim.time + ANGRY_EVERY);
    }
  }
}
