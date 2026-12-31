/**
 * Revival totems that players build: a ghost at one comes back to life, if its owner lets them and it has a life left. The owner
 * says who may use it and sets the price, and gets all of it (the numbers are in ../../buildings/revivalTotem.ts).
 */
import { dist } from '../math';
import {
  cleanFee,
  LIFE_EVERY,
  REVIVER_FEE,
  REVIVER_FOR,
  REVIVER_LIVES,
  REVIVER_REACH,
  ReviverFor,
  Shack,
} from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** Coming back at a revival totem: which one (id), and the price the ghost saw. If it is dearer by now, nothing happens. */
export interface ComeBackOrder {
  at: number;
  fee: number;
}
/** What the owner wants of it. */
export interface ReviverOrder {
  whom?: ReviverFor;
  fee?: number;
}

export const livesOf = (s: Shack) => s.lives ?? REVIVER_LIVES;
export const whomOf = (s: Shack): ReviverFor => s.whom ?? 'all';
/** What the owner asks. */
export const reviverFee = (s: Shack) => s.fee ?? REVIVER_FEE;

export class ReviverRules extends OnSim {
  static readonly orders = {
    comeBack: (x: unknown): ComeBackOrder | undefined => {
      const o = x as ComeBackOrder | undefined;
      return Number.isInteger(o?.at) && Number.isInteger(o?.fee) ? { at: o!.at, fee: o!.fee } : undefined;
    },
    setReviver: (x: unknown): ReviverOrder | undefined => {
      const o = (typeof x === 'object' && x ? x : {}) as ReviverOrder;
      const whom = REVIVER_FOR.find((f) => f === o.whom);
      const fee = typeof o.fee === 'number' && Number.isFinite(o.fee) ? cleanFee(o.fee) : undefined;
      return whom || fee !== undefined ? { ...(whom ? { whom } : {}), ...(fee !== undefined ? { fee } : {}) } : undefined;
    },
  };

  /** The revival totem of a player that someone on foot stands at, living or a ghost, if any: the nearest. */
  reviverAt(this: Sim, p: Player): Shack | undefined {
    if (p.ride || p.bones) return undefined;
    let best: Shack | undefined;
    for (const s of this.shacks) if (s.kind === 'reviver' && dist(s.pos, p.pos) <= REVIVER_REACH && (!best || dist(s.pos, p.pos) < dist(best.pos, p.pos))) best = s;
    return best;
  }

  /** Whether its owner lets p use it. (When they left the game, anyone may.) */
  mayComeBack(this: Sim, p: Player, s: Shack): boolean {
    if (s.owner === p.id || !this.belongs(s.owner)) return true;
    const whom = whomOf(s);
    return whom === 'all' || (whom === 'guild' && p.guild !== undefined && p.guild === s.guild);
  }

  /** What it costs p. */
  comeBackCost(this: Sim, p: Player, s: Shack): number {
    return s.owner === p.id || !this.belongs(s.owner) ? 0 : reviverFee(s);
  }

  /** Why p cannot come back to life at this one now, in a few words; null when they can. */
  comeBackProblem(this: Sim, p: Player, s: Shack): string | null {
    if (!this.mayComeBack(p, s)) return whomOf(s) === 'guild' ? `it is only for the guild of ${s.ownerName}` : `it is only for ${s.ownerName}`;
    if (livesOf(s) < 1) return 'it has no lives left for now';
    const cost = this.comeBackCost(p, s);
    return !this.canPay(p, cost, 'fees') ? `it costs ${cost} coins` : null;
  }

  comeBackAt(this: Sim, p: Player, o: ComeBackOrder) {
    const s = p.ghost ? this.reviverAt(p) : undefined;
    if (!s || s.id !== o.at || this.comeBackProblem(p, s)) return;
    const cost = this.comeBackCost(p, s);
    if (cost > o.fee) return;
    if (cost) {
      this.spend(p, cost, 'fees');
      this.shareOut(this.account(s.owner)!, cost, 'buildings');
      s.sales += cost;
      s.earned += cost;
    }
    if (livesOf(s) === REVIVER_LIVES) s.lifeAt = this.time + LIFE_EVERY;
    s.lives = livesOf(s) - 1;
    const foe = this.player(p.revengeOn ?? -1);
    this.revive(p, s);
    // As at any revival totem: they leave their revenge to whoever wants to take it.
    if (foe) this.placeLawTotem(p, foe, s.pos);
    const whose = s.owner === p.id ? 'their own' : `${s.ownerName}'s`;
    this.log('revive', `${p.name} came back to life at ${whose} revival totem${cost ? ` (+${cost} for ${s.ownerName})` : ''}`, 'info', [p.id, s.owner], s.pos);
  }

  /** The owner, alive and standing at it, says who may use it and for how much. */
  setReviver(this: Sim, p: Player, o: ReviverOrder) {
    const s = p.ghost ? undefined : this.reviverAt(p);
    if (!s || s.owner !== p.id) return;
    if (o.whom) s.whom = o.whom;
    if (o.fee !== undefined) s.fee = cleanFee(o.fee);
  }

  /** They get their lives back one by one, and are of the guild their owner is in now. */
  stepRevivers(this: Sim) {
    for (const s of this.shacks) {
      if (s.kind !== 'reviver') continue;
      if (livesOf(s) < REVIVER_LIVES && this.time >= (s.lifeAt ?? 0)) {
        s.lives = livesOf(s) + 1;
        s.lifeAt = this.time + LIFE_EVERY;
      }
      const owner = this.player(s.owner);
      if (owner && s.guild !== owner.guild) s.guild = owner.guild;
    }
  }
}
