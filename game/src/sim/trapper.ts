/**
 * How bots use traps (see rules/traps.ts). One that buys a weapon at a smithy may take a trap along. It lays it in the path of whoever
 * comes to kill it, or where it stands still over something: the shop it guards, or its hiding place with the crown. A bot that sees
 * a trap walks around it, but it does not notice every one. In a zone where bots attack nobody, they lay none.
 */
import type { BotBrain, Lean } from './ai';
import { killer, lean } from './ai';
import {
  dist,
  Rng,
  sub,
  within,
} from './math';
import type { Player, PlayerInput, Sim } from './sim';
import { Trap, TRAP_PRICE } from './rules/traps';

/** The chance that a bot buys a trap when it buys a weapon at a smithy, and with how many times its price in coins left. */
export const TRAP_WISH: Lean = { peaceful: 0.25, aggressive: { solo: 0.7, team: 0.35 } };
const TRAP_RESERVE = 2;
/** It lays its trap for someone who comes at it from this near to this far (meters), at least this fast (m/s)... */
const FOE_NEAR = 5;
const FOE_FAR = 16;
const FOE_SPEED = 2;
/** ...unless anyone else is this close, who might step into it. */
const FRIENDS_NEAR = 6;
/** Where it guards or hides something, it lays it after standing still for this long (seconds). */
const SETTLED = 3;
/** It looks around for that this often (seconds). */
const LOOK_EVERY = 0.25;

export class Trapper {
  private lookAt = 0;
  /** The traps it has come across, and whether it noticed them. */
  private readonly noticed = new Map<number, boolean>();
  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
  ) {}

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** Whether it takes a trap along, now that it buys something for this much where they sell them. */
  buys(price: number): boolean {
    const { sim, me } = this;
    if (me.trap || me.coins - price < TRAP_PRICE * (1 + TRAP_RESERVE) || !sim.world.zoneAt(me.pos).botsFight) return false;
    return this.rng.next() < lean(TRAP_WISH, this.brain.personality);
  }

  /** Whether it walks around this trap: it sees it, and noticed it (one roll of its reflex for each). */
  avoids(t: Trap): boolean {
    const { sim, me } = this;
    if (t.owner === me.id || !sim.seesTrap(me, t)) return false;
    let seen = this.noticed.get(t.id);
    if (seen === undefined) {
      for (const id of this.noticed.keys()) if (!sim.traps.some((x) => x.id === id)) this.noticed.delete(id);
      this.noticed.set(t.id, (seen = this.rng.next() < (this.brain.personality.reflex ?? 0.7)));
    }
    return seen;
  }

  /** Lays its trap if this is the moment. `settled`: it is somewhere it means to stay. */
  work(input: PlayerInput, settled: boolean) {
    const { sim, me } = this;
    if (!me.trap || me.ghost || sim.time < this.lookAt) return;
    this.lookAt = sim.time + LOOK_EVERY;
    if (!sim.world.zoneAt(me.pos).botsFight || sim.trapProblem(me)) return;
    if (settled && me.stillFor > SETTLED) {
      input.layTrap = true;
      return;
    }
    const foe = sim.players.find((q) => this.comesFor(q));
    if (foe && !sim.players.some((q) => q !== me && q !== foe && !q.ghost && within(q.pos, me.pos, FRIENDS_NEAR))) input.layTrap = true;
  }

  /** Whether q is out to kill it, and on their way with something to do it with up close. */
  private comesFor(q: Player): boolean {
    const { sim, me } = this;
    if (q === me || q.ghost || q.ride || !killer(q.item) || !within(q.pos, me.pos, FOE_FAR) || sim.samePack(q, me)) return false;
    const after = q.quest?.kind === 'devil' || sim.revengeFoe(q) === me || sim.duelFoe(q) === me || me.quest?.kind === 'survival';
    const d = dist(q.pos, me.pos);
    const to = sub(me.pos, q.pos);
    return after && d > FOE_NEAR && (q.vel.x * to.x + q.vel.z * to.z) / d > FOE_SPEED && sim.canSeePlayer(me, q);
  }
}
