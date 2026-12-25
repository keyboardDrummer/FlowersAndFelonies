/**
 * How bots fly kites (see kites.ts). A bot with a shop in a village that a storm is heading for tries to pull it away from there,
 * and bots around come to help whoever stands there with a kite and needs more of them, human or bot, on the same side. They
 * never aim a storm at someone else's shops.
 */
import type { BotBrain } from './ai';
import { helps, KITE_LEG, kiteReach } from './kites';
import {
  add,
  angleDiff,
  dist,
  fromHeading,
  heading,
  Rng,
  scale,
  sub,
  Vec2,
  within,
  wrap,
} from './math';
import { isShop, Shack } from './shacks';
import { VILLAGE_LINK } from './shops';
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
const standAt = (s: Storm) => STORMS[s.kind].radius + STAND;

interface Job {
  storm: Storm;
  /** Which way the storm must go (radians). */
  way: number;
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
    const left = Math.min(s.arrivesAt - sim.time, THREAT_SOON[s.kind]);
    for (let t = 0; t <= left + 5; t += 5) {
      const at = t === 0 ? c : stormPos(s, sim.time + Math.min(t, left));
      if (shops.some((x) => within(x.pos, at, room))) return true;
    }
    return false;
  }

  /** The way to pull a storm: away from its shops, the shorter walk first, and along with who is pulling already. */
  private wayOut(s: Storm): number {
    const { sim, me } = this;
    const c = stormPos(s, sim.time);
    const shops = this.shops();
    const mates = sim.fliers(s).filter((p) => p !== me);
    let best = 0;
    let most = -Infinity;
    for (let i = 0; i < 12; i++) {
      const way = (i * Math.PI) / 6;
      const to = wrap(add(c, scale(fromHeading(way), KITE_LEG * 1.5)));
      const stand = wrap(add(c, scale(fromHeading(way), standAt(s))));
      const score =
        Math.min(60, ...shops.map((x) => dist(x.pos, to))) - 0.5 * dist(me.pos, stand) + (sim.world.isWater(stand) ? -20 : 0) + 15 * mates.filter((p) => helps(c, fromHeading(way), p.pos)).length;
      if (score > most) [best, most] = [way, score];
    }
    return best;
  }

  private start(storm: Storm, way: number, mate?: number) {
    const { sim, me } = this;
    const walk = (1.5 * dist(me.pos, stormPos(storm, sim.time))) / 4 + 5;
    this.job = { storm, way, mate, patience: sim.time + walk + ALONE[storm.kind], until: sim.time + walk + TIRED };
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
        this.start(s, this.wayOut(s));
        return true;
      }
      if (!within(me.pos, c, HELPER_COMES[s.kind])) continue;
      const { moves } = sim.pull(s);
      for (const p of sim.fliers(s)) {
        if (this.asked.has(p.id)) continue;
        const side = sub(p.pos, c);
        if (sim.fliers(s).filter((q) => helps(c, side, q.pos)).length >= CREW[s.kind] + (moves ? 0 : 1)) continue;
        this.asked.add(p.id);
        if (this.rng.next() >= HELPFUL * this.brain.personality.teamwork) continue;
        // (Not if that brings the storm to a shop of its own.)
        const to = wrap(add(p.pos, scale(fromHeading(heading(side)), KITE_LEG)));
        if (this.shops().some((x) => within(x.pos, to, STORMS[s.kind].radius + THREAT + 10))) continue;
        this.start(s, heading(side), p.id);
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
    // A helper stays on the side of whom it helps.
    const mate = job.mate === undefined ? undefined : sim.player(job.mate);
    if (mate) job.way = heading(sub(mate.pos, c));
    const from = sub(me.pos, c);
    const turn = angleDiff(job.way, heading(from));
    const d = dist(me.pos, c);
    if (me.kite === null && Math.abs(turn) < 0.6 && d < kiteReach(job.storm) - 1) input.kite = true;
    // Not everyone in the same spot: a little to its own side.
    const own = job.way + (((me.id * 0.6180339887) % 1) - 0.5) * 0.5;
    if (Math.abs(turn) > 0.8 && d < stand + 15) {
      // Around the storm, not through it.
      return wrap(add(c, scale(fromHeading(heading(from) + Math.sign(turn) * 0.6), stand + 4)));
    }
    const ahead = me.kite === null ? 0 : STORMS[job.storm.kind].speed;
    const spot = wrap(add(c, scale(fromHeading(own), stand + ahead)));
    return dist(me.pos, spot) > 1 ? spot : null;
  }
}
