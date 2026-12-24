/** Storm kites: together, players pull a storm where they want it (the numbers are in ../kites.ts). */
import {
  helps,
  KITE_LEG,
  KITE_METERS,
  KITE_REACH,
  KITE_STRING,
  Pull,
  pullOf,
} from '../kites';
import {
  add,
  dist,
  len,
  scale,
  within,
  wrap,
} from '../math';
import type { Sim } from '../sim';
import { Storm, STORM_SPEED, stormPos } from '../storm';
import { OnSim } from './onSim';
import type { Player, PlayerInput } from './types';

/** A pulled storm changes course at most this often (seconds): guests are told each time. */
const STEER_EVERY = 0.25;

export class KiteRules extends OnSim {
  static readonly orders = {
    kite: (x: unknown) => (x ? true : undefined),
  };

  /** How far each flier has helped to pull a storm since they were last paid (meters), by player id. */
  private readonly kiteMeters = new Map<number, number>();
  private steeredAt = 0;

  /** The storm someone could fly a kite at from where they are: the closest. */
  kiteStorm(this: Sim, p: Player): Storm | undefined {
    if (p.ghost || p.ride || p.crown) return undefined;
    let best: Storm | undefined;
    const d = (s: Storm) => dist(p.pos, stormPos(s, this.time));
    for (const s of this.storms) if (d(s) <= KITE_REACH && (!best || d(s) < d(best))) best = s;
    return best;
  }

  /** Everyone with a kite up at a storm. */
  fliers(this: Sim, s: Storm): Player[] {
    return this.players.filter((p) => p.kite === s.id);
  }

  /** What the kites at a storm do to it. */
  pull(this: Sim, s: Storm): Pull {
    return pullOf(stormPos(s, this.time), this.fliers(s).map((p) => p.pos));
  }

  /** Puts a kite up, or takes it down: also as soon as they do something else with their hands, are hit, or the storm is too far. */
  stepKite(this: Sim, p: Player, input: PlayerInput) {
    if (p.kite === null) {
      const s = input.kite && !p.action && !this.isStunned(p) ? this.kiteStorm(p) : undefined;
      if (!s) return;
      p.kite = s.id;
      p.sneaking = false;
      this.log('kite', `${p.name} flies a kite at the storm`, 'info', [p.id], p.pos);
      return;
    }
    const s = this.storms.find((x) => x.id === p.kite);
    const hands = input.kite || input.interact || input.use || input.block || !!p.action || !!p.ritual;
    if (!s || hands || p.ghost || p.ride || p.crown || this.isStunned(p) || !within(p.pos, stormPos(s, this.time), KITE_STRING)) p.kite = null;
  }

  /** Storms go where the kites pull them, and pay whoever helps. */
  stepKites(this: Sim, dt: number) {
    const steer = this.time >= this.steeredAt + STEER_EVERY;
    if (steer) this.steeredAt = this.time;
    for (const s of this.storms) {
      const { sum, moves } = this.pull(s);
      if (!moves) continue;
      const c = stormPos(s, this.time);
      if (steer) {
        s.from = c;
        s.to = wrap(add(c, scale(sum, KITE_LEG / len(sum))));
        s.leftAt = this.time;
        s.arrivesAt = this.time + KITE_LEG / STORM_SPEED;
      }
      for (const p of this.fliers(s)) {
        if (!helps(c, sum, p.pos)) continue;
        const m = (this.kiteMeters.get(p.id) ?? 0) + STORM_SPEED * dt;
        this.kiteMeters.set(p.id, m % KITE_METERS);
        if (m < KITE_METERS) continue;
        this.award(p, this.pay.kite);
        this.log('kitePull', `${p.name} helped to pull the storm (+${this.pay.kite})`, 'good', [p.id], p.pos);
      }
    }
  }
}
