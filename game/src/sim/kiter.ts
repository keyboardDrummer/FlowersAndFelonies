/**
 * How bots fly kites (see kites.ts). A bot with a shop in a village that a storm is heading for goes there, and bots around come
 * to help whoever has a kite up and needs more of them, human or bot. All of them do the same there, whoever owns the shops:
 * they pull the storm away from the village nearest to it, and around any other behind that (see `wayOut`).
 */
import type { BotBrain } from './ai';
import { helps, KITE_LEG, kiteReach } from './kites';
import {
  add,
  angleDiff,
  dist,
  fromHeading,
  heading,
  onMap,
  Rng,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import { isShop, Shack } from './shacks';
import { VILLAGE_LINK, villages } from './shops';
import type { Player, PlayerInput, Sim } from './sim';
import {
  Storm,
  StormKind,
  stormPos,
  STORMS,
} from './storm';

/** It looks for storms this often (seconds). */
const LOOK_EVERY = 3;
/** The owner of a shop comes from this far away (meters), and someone who helps from this far: further for a storm that takes a team. */
const OWNER_COMES = 120;
const HELPER_COMES: Record<StormKind, number> = { light: 60, big: 120 };
/** A storm whose edge will pass this close to a shop is a threat to it (meters)... */
const THREAT = 4;
/** ...if it is there within this long (seconds): a team needs longer to come together. It is pulled until it passes this much further away (meters). */
const THREAT_SOON: Record<StormKind, number> = { light: 60, big: 90 };
const CLEAR = 15;
/** It looks this often which way the storm must go now (seconds). */
const AIM_EVERY = 1;
/** Ways this far to either side of straight away from the nearest village still lead away from it (radians). */
const AWAY = (75 * Math.PI) / 180;
/** A way is as good as one this much closer to other shops (meters): when it leads straight away from the nearest village, instead of past it... */
const STRAIGHT = 15;
/** ...and for each kite that pulls that way already, so that a team does not change its mind all the time. */
const ALONG = 4;
/** With this many kites on one side nobody else is needed, as long as the storm follows: for a team, one more than it takes. */
const CREW: Record<StormKind, number> = { light: 1, big: 5 };
/** The chance a bot goes to help, times its teamwork: decided once for each time a kite goes up. */
const HELPFUL = 0.9;
/** It gives up when the storm has not followed for this long (seconds, on top of the walk there), and after this long in any case; then it leaves storms alone for a while. */
const ALONE: Record<StormKind, number> = { light: 35, big: 60 };
const TIRED = 150;
const REST = 60;
/** Where it stands: this far from the edge, just outside the cloud. */
const STAND = 3.5;
/** From inside town walls, or for shops there, it takes this much longer (seconds): by a gate. */
const BY_GATE = 15;
const standAt = (s: Storm) => STORMS[s.kind].radius + STAND;

interface Job {
  storm: Storm;
  /** Which way the storm must go (radians). */
  way: number;
  /** When it looks again which way that is. */
  aimAt: number;
  /** Whose kite it came for, if it only helps. */
  mate?: number;
  /** It gives up at this time if the storm does not follow by then; and at this time in any case. */
  patience: number;
  until: number;
}

export class Kiter {
  job: Job | null = null;
  /** Whether it flies kites (off: to measure what they do). */
  on = true;
  private lookAt: number;
  /** The shops it looks after, and until when it goes by that list. */
  private guarded: { shops: Shack[]; until: number } = { shops: [], until: 0 };
  /** The fliers it has thought about helping, by player id. */
  private readonly asked = new Set<number>();
  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
  ) {
    this.lookAt = brain.sim.time + rng.range(0, LOOK_EVERY);
  }

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** Its own shops, and those of its neighbours in the same village. */
  private shops(): Shack[] {
    const { sim, guarded } = this;
    if (sim.time < guarded.until) return guarded.shops;
    const mine = this.brain.keeper.shops();
    const near = (x: Shack) => mine.some((s) => s === x || within(s.pos, x.pos, VILLAGE_LINK));
    const shops = mine.length ? sim.shacks.filter((x) => x.owner >= 0 && isShop(x.kind) && near(x)) : mine;
    this.guarded = { shops, until: sim.time + LOOK_EVERY };
    return shops;
  }

  /** Whether a storm heading this way comes close to one of the shops it looks after soon. */
  private threatens(s: Storm, margin = THREAT): boolean {
    const { sim } = this;
    const shops = this.shops();
    if (!shops.length) return false;
    const c = stormPos(s, sim.time);
    const room = STORMS[s.kind].radius + margin;
    const left = Math.min(s.arrivesAt - sim.time, THREAT_SOON[s.kind] + (sim.walledIn(this.me.pos) ? BY_GATE : 0));
    for (let t = 0; t <= left + 5; t += 5) {
      const at = t === 0 ? c : stormPos(s, sim.time + Math.min(t, left));
      if (shops.some((x) => within(x.pos, at, room))) return true;
    }
    return false;
  }

  /**
   * The way to pull a storm: away from the village nearest to it (a shop on its own counts as one), and of the ways that lead away
   * from there, one that stays clear of all other shops. It has nothing to do with who asks, so everyone at a storm pulls the
   * same way. Undefined when there are no shops.
   */
  private wayOut(s: Storm): number | undefined {
    const { sim } = this;
    const c = stormPos(s, sim.time);
    const shops = sim.shacks.filter((x) => x.owner >= 0 && isShop(x.kind));
    if (!shops.length) return undefined;
    const nearest = shops.reduce((a, b) => (dist(b.pos, c) < dist(a.pos, c) ? b : a));
    const village = villages(sim.shacks).find((x) => x.shops.includes(nearest));
    const others = shops.filter((x) => x !== nearest && !village?.shops.includes(x));
    const away = heading(sub(c, village?.center ?? nearest.pos));
    const fliers = sim.fliers(s);
    const room = STORMS[s.kind].radius + CLEAR;
    let best = away;
    let most = -Infinity;
    for (let i = -5; i <= 5; i++) {
      const way = away + (i / 5) * AWAY;
      const dir = fromHeading(way);
      // How close it comes to other shops on the way: also when it goes on after the last kite is down.
      let clear = room;
      for (const far of [0.5, 1, 1.5]) {
        const to = onMap(add(c, scale(dir, KITE_LEG * far)));
        for (const x of others) clear = Math.min(clear, dist(x.pos, to));
      }
      const score = clear + STRAIGHT * Math.cos(way - away) + ALONG * fliers.filter((p) => helps(c, dir, p.pos)).length;
      if (score > most) [best, most] = [way, score];
    }
    return best;
  }

  private start(storm: Storm, way: number, mate?: number) {
    const { sim, me } = this;
    const walk = (1.5 * dist(me.pos, stormPos(storm, sim.time))) / 4 + 5 + (sim.walledIn(me.pos) ? BY_GATE : 0);
    this.job = { storm, way, aimAt: sim.time + AIM_EVERY, mate, patience: sim.time + walk + ALONE[storm.kind], until: sim.time + walk + TIRED };
  }

  /** Whether it is off to a storm with its kite, or should be. `free`: whether it can leave what it is doing. */
  wants(free: boolean): boolean {
    const { sim, me } = this;
    if (!sim.storms.length || !this.on) return false;
    const job = this.job;
    if (job) {
      const { sum, moves } = sim.pull(job.storm);
      const c = stormPos(job.storm, sim.time);
      if (me.kite !== null && moves && helps(c, sum, me.pos)) job.patience = sim.time + ALONE[job.storm.kind];
      const needed = job.mate === undefined ? this.threatens(job.storm, THREAT + CLEAR) : sim.fliers(job.storm).some((p) => p.id === job.mate);
      if (free && needed && sim.time < Math.min(job.patience, job.until)) return true;
      this.job = null;
      this.lookAt = sim.time + (needed ? REST : LOOK_EVERY);
      return false;
    }
    if (sim.time < this.lookAt) return false;
    this.lookAt = sim.time + LOOK_EVERY;
    if (!free) return false;
    for (const id of this.asked) if ((sim.player(id)?.kite ?? null) === null) this.asked.delete(id);
    for (const s of sim.storms) {
      const c = stormPos(s, sim.time);
      if (within(me.pos, c, OWNER_COMES) && this.threatens(s)) {
        this.start(s, this.wayOut(s)!);
        return true;
      }
      if (!within(me.pos, c, HELPER_COMES[s.kind])) continue;
      const { moves } = sim.pull(s);
      for (const p of sim.fliers(s)) {
        if (this.asked.has(p.id)) continue;
        // It helps to get the storm away from the nearest village, also when that is not where the other one pulls it.
        const way = this.wayOut(s) ?? heading(sub(p.pos, c));
        const side = fromHeading(way);
        if (sim.fliers(s).filter((q) => helps(c, side, q.pos)).length >= CREW[s.kind] + (moves ? 0 : 1)) continue;
        this.asked.add(p.id);
        if (this.rng.next() >= HELPFUL * this.brain.personality.teamwork) continue;
        this.start(s, way, p.id);
        return true;
      }
    }
    return false;
  }

  /** Flies its kite, or walks to where it can. Returns where it wants to walk to, if anywhere. */
  work(input: PlayerInput): Vec2 | null {
    const { sim, me, job } = this;
    if (!job) return null;
    const c = stormPos(job.storm, sim.time);
    const stand = standAt(job.storm);
    if (sim.time >= job.aimAt) {
      job.aimAt = sim.time + AIM_EVERY;
      // (Without any shops it stays on the side of whom it helps.)
      const mate = job.mate === undefined ? undefined : sim.player(job.mate);
      job.way = this.wayOut(job.storm) ?? (mate ? heading(sub(mate.pos, c)) : job.way);
    }
    const from = sub(me.pos, c);
    const turn = angleDiff(job.way, heading(from));
    const d = dist(me.pos, c);
    if (me.kite === null && Math.abs(turn) < 0.6 && d < kiteReach(job.storm) - 1) input.kite = true;
    // On the wrong side by now: its kite comes down until it is around the storm.
    if (me.kite !== null && Math.abs(turn) > Math.PI / 2) input.kite = true;
    // Not everyone in the same spot: a little to its own side.
    const own = job.way + (((me.id * 0.6180339887) % 1) - 0.5) * 0.5;
    if (Math.abs(turn) > 0.8 && d < stand + 15) {
      // Around the storm, not through it.
      return onMap(add(c, scale(fromHeading(heading(from) + Math.sign(turn) * 0.6), stand + 4)));
    }
    const ahead = me.kite === null ? 0 : STORMS[job.storm.kind].speed;
    const spot = onMap(add(c, scale(fromHeading(own), stand + ahead)));
    return dist(me.pos, spot) > 1 ? spot : null;
  }
}
