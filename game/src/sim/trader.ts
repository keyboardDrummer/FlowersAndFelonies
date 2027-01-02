/**
 * What bots do with crates of goods (see crates.ts). Between two games, a bot now and then brings a crate from a town close by to
 * another one, if that pays about as well as playing. And the aggressive ones rob whoever carries one, and
 * those who come across a crate on the ground may take it.
 */
import {
  type BotBrain,
  killer,
  lean,
  type Lean,
} from './ai';
import { Crate, CRATE_DOOR, CRATE_REACH } from './crates';
import { dist, Rng, within } from './math';
import type { Vec2 } from './math';
import type { Shack } from './shacks';
import type { Player, PlayerInput, Sim } from './sim';
import { WALK_SPEED } from './skills';

/** The chance that it goes for a crate when it picks something new to do and one is worth it. Trading is for peaceful bots. */
export const TRADE_WISH: Lean = { peaceful: 0.5, aggressive: 0.2 };
/** The chance that it robs someone it sees with a crate (one roll per crate). A loner needs to share with nobody. */
export const BANDIT_WISH: Lean = { peaceful: 0.03, aggressive: { solo: 0.45, team: 0.3 } };
/** The chance that someone who kills for a crate is killed for it in turn, by their victim or for the law: 51 of 91 such kills among bots (2027-01-02). */
const LAW_RISK = 0.55;
/** It thinks about it this often (seconds). */
const LOOK_EVERY = 1;
/** It fetches a crate from a square at most this far (meters), brings it at most this far, and picks up one from the ground from this far. */
const FETCH = 80;
const HAUL = 260;
const LOOSE = 30;
/** It must earn this much a minute of walking, times what risky games pay there. */
const WAGE = 55;
/** It goes after someone with a crate this close (meters), for this long (seconds) at most, and no further than this. */
const ROB_SIGHT = 30;
const ROB_SECONDS = 20;
const ROB_RANGE = 40;
/** On top of the walk (seconds), before it gives up on a crate. */
const PATIENCE = 12;

/** The bots on their way to a crate: no two go for the same one. */
const claims = new WeakMap<Crate, { by: number; until: number }>();

export class Trader {
  /** The crate it goes to fetch, and until when it tries. */
  job: { crate: Crate; until: number } | null = null;
  /** Whether it trades and robs (off: to measure what that does). */
  on = true;
  /** The town it brings its crate to. */
  private to: Shack | null = null;
  private lookAt: number;
  private prey: { id: number; until: number } | null = null;
  /** One roll per crate: whether it goes for it, off someone or off the ground. */
  private readonly rolls = new Map<number, boolean>();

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

  private greed(c: Crate): boolean {
    let wants = this.rolls.get(c.id);
    if (wants === undefined) {
      if (this.rolls.size > 50) this.rolls.clear();
      this.rolls.set(c.id, (wants = this.rng.next() < lean(BANDIT_WISH, this.brain.personality)));
    }
    return wants;
  }

  /** Whether q carries a crate, or drives a wagon with some, that it could take from them: someone it sees, not of its own town in a war. */
  private robbable(q: Player, range: number): boolean {
    const { sim, me } = this;
    return (q.crate !== null || !!q.ride) && q !== me && !q.ghost && within(q.pos, me.pos, range) && !(q.village && q.village === me.village) && sim.cargoOf(q).length > 0 && sim.killPays(me, q) && sim.canSeePlayer(me, q);
  }

  /** Whether what q brings along is worth killing them for: whoever comes after it for that takes up to this much of its coins, those for the crates included. */
  private worthRobbing(q: Player): boolean {
    const { sim, me } = this;
    const gain = sim.cargoOf(q).reduce((sum, c) => sum + Math.max(0, ...sim.crateBuyers(c).map((t) => sim.cratePay(c, t.pos))), 0);
    return gain > LAW_RISK * Math.min(Math.max(0, me.coins) + gain, sim.payAt(q.pos).revenge);
  }

  /** Whom it is out to rob. */
  get mark(): Player | undefined {
    return this.prey ? this.sim.player(this.prey.id) : undefined;
  }

  /** Whether it is out to rob someone now: with a weapon that kills. */
  robs(free: boolean): boolean {
    const { sim, me } = this;
    if (!this.on || !free || !sim.crates.length || !killer(me.item) || me.ride || me.ritual) {
      this.prey = null;
      return false;
    }
    if (this.prey) {
      const q = this.mark;
      if (q && sim.time < this.prey.until && this.robbable(q, ROB_RANGE)) return true;
      this.prey = null;
      // Its crate lies there now, perhaps.
      this.lookAt = sim.time;
      return false;
    }
    if (sim.crates.every((c) => c.carrier === null && c.wagon === null)) return false;
    let best: Player | undefined;
    for (const q of sim.players) if (this.robbable(q, ROB_SIGHT) && this.worthRobbing(q) && this.greed(sim.cargoOf(q)[0]) && (!best || dist(q.pos, me.pos) < dist(best.pos, me.pos))) best = q;
    if (!best) return false;
    this.prey = { id: best.id, until: sim.time + ROB_SECONDS };
    this.job = null;
    return true;
  }

  /** Whether another bot is on its way to this crate. */
  private claimed(c: Crate): boolean {
    const by = claims.get(c);
    return !!by && by.by !== this.me.id && by.until > this.sim.time;
  }

  /** The best town to bring a crate to from here, and what that earns for every second it takes, the walk to the crate included. */
  private best(c: Crate): { town: Shack; rate: number } | undefined {
    const { sim, me } = this;
    const walk = me.crate === c.id ? 0 : dist(me.pos, c.pos);
    let best: { town: Shack; rate: number } | undefined;
    for (const town of sim.crateBuyers(c)) {
      if (!sim.canGetTo(me, town.pos)) continue;
      const way = Math.max(1, dist(me.crate === c.id ? me.pos : c.pos, town.pos) - CRATE_DOOR);
      if (way > HAUL) continue;
      const rate = sim.cratePay(c, town.pos) / ((walk + way * 1.15) / WALK_SPEED);
      if (!best || rate > best.rate) best = { town, rate };
    }
    return best;
  }

  private take(c: Crate): boolean {
    const { sim, me } = this;
    const until = sim.time + PATIENCE + (1.3 * dist(me.pos, c.pos)) / WALK_SPEED;
    this.job = { crate: c, until };
    claims.set(c, { by: me.id, until });
    return true;
  }

  /** Whether it goes to fetch a crate: `free` when it has nothing better to do, `between` when it is choosing what to do next. */
  wants(free: boolean, between: boolean): boolean {
    const { sim, me } = this;
    if (!this.on || !free || !sim.crates.length || me.ride) {
      this.job = null;
      return false;
    }
    if (this.job) {
      const { crate, until } = this.job;
      if (sim.time < until && !sim.crateHeld(crate) && sim.crates.includes(crate)) return true;
      this.job = null;
    }
    if (!between && sim.time < this.lookAt) return false;
    this.lookAt = sim.time + LOOK_EVERY;
    // One on the ground, or on a wagon that nobody drives, was lost or taken from someone: finders keepers.
    for (const c of sim.crates)
      if (c.slot === null && within(c.pos, me.pos, LOOSE) && !sim.crateHeld(c) && sim.canGetTo(me, c.pos) && !this.claimed(c) && this.greed(c) && this.best(c)) return this.take(c);
    if (!between || this.rng.next() >= lean(TRADE_WISH, this.brain.personality)) return false;
    let pick: { crate: Crate; rate: number } | undefined;
    for (const c of sim.crates) {
      if (c.carrier !== null || c.slot === null || !within(c.pos, me.pos, FETCH) || !sim.canGetTo(me, c.pos) || this.claimed(c)) continue;
      const b = this.best(c);
      if (b && b.rate * 60 >= WAGE * sim.world.zoneAt(b.town.pos).multiplier.competitiveRisky && (!pick || b.rate > pick.rate)) pick = { crate: c, rate: b.rate };
    }
    return !!pick && this.take(pick.crate);
  }

  /** Puts its crate down to have its hands free. It comes back for it, if that still lies there. */
  putDown(input: PlayerInput) {
    if (this.me.crate !== null) this.rolls.set(this.me.crate, true);
    this.press(input);
  }

  /** A fresh press each time: E still held from before does nothing. */
  private press(input: PlayerInput): null {
    input.interact = input.haul = !this.me.input.interact;
    return null;
  }

  /** Fetches the crate, or brings it to a town. Returns where it wants to walk to, if anywhere. */
  work(input: PlayerInput): Vec2 | null {
    const { sim, me } = this;
    const crate = sim.crateOf(me);
    if (crate) {
      this.job = null;
      if (!this.to || !sim.shacks.includes(this.to) || this.to.id === crate.from) this.to = this.best(crate)?.town ?? null;
      // Nowhere to go with it, or a duel or a quest that needs both hands: down it goes.
      return !this.to || me.quest || me.duel ? this.press(input) : this.to.pos;
    }
    this.to = null;
    const c = this.job?.crate;
    if (!c) return null;
    if (dist(me.pos, c.pos) > CRATE_REACH - 0.5) return c.pos;
    return this.press(input);
  }
}
