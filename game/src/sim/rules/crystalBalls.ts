/**
 * Crystal balls: whoever stands at one can pay to see the whole map in it, for as long as they stay. The owner sets the
 * price, and gets all of it (the numbers are in ../../buildings/crystalBall.ts).
 */
import { dist } from '../math';
import {
  BALL_FEE,
  BALL_REACH,
  cleanFee,
  Shack,
} from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** Looking into a crystal ball: which one (id), and the price the player saw. If it is dearer by now, nothing happens. */
export interface ScryOrder {
  ball: number;
  fee: number;
}

/** What the owner of a ball asks for a look. */
export const feeOf = (s: Shack) => s.fee ?? BALL_FEE;

export class CrystalBallRules extends OnSim {
  static readonly orders = {
    scry: (x: unknown): ScryOrder | undefined => {
      const o = x as ScryOrder | undefined;
      return Number.isInteger(o?.ball) && Number.isInteger(o?.fee) ? { ball: o!.ball, fee: o!.fee } : undefined;
    },
    stopScry: (x: unknown) => x === true || undefined,
    setFee: (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? cleanFee(x) : undefined),
  };

  /** The crystal ball a living player on foot stands at, if any: the nearest. */
  ballAt(this: Sim, p: Player): Shack | undefined {
    if (p.ghost || p.ride || p.bones) return undefined;
    let best: Shack | undefined;
    for (const s of this.shacks) if (s.kind === 'crystal' && dist(s.pos, p.pos) <= BALL_REACH && (!best || dist(s.pos, p.pos) < dist(best.pos, p.pos))) best = s;
    return best;
  }

  /** What a look costs p: nothing in their own ball, or when its owner has left the game and nobody could be paid. */
  scryCost(this: Sim, p: Player, s: Shack): number {
    return s.owner === p.id || !this.belongs(s.owner) ? 0 : feeOf(s);
  }

  /** p pays the owner of the ball they stand at, and sees the map in it until they walk away or stop. */
  scry(this: Sim, p: Player, o: ScryOrder) {
    const s = this.ballAt(p);
    if (!s || s.id !== o.ball || p.scrying === s.id) return;
    const cost = this.scryCost(p, s);
    if (cost > o.fee || !this.canPay(p, cost, 'fees')) return;
    p.scrying = s.id;
    if (!cost) return;
    this.spend(p, cost, 'fees');
    this.shareOut(this.account(s.owner)!, cost, 'buildings');
    s.sales += cost;
    s.earned += cost;
    this.log('scry', `${p.name} looked into ${s.ownerName}'s crystal ball (+${cost} for ${s.ownerName})`, 'info', [p.id, s.owner], s.pos);
  }

  /** The owner of a ball, standing at it, sets what a look costs. */
  setFee(this: Sim, p: Player, fee: number) {
    const s = this.ballAt(p);
    if (s && s.owner === p.id) s.fee = cleanFee(fee);
  }

  /** The look ends when p walks away, dies or gets on something, and when the ball comes down. */
  stepScry(this: Sim, p: Player) {
    if (p.scrying !== undefined && this.ballAt(p)?.id !== p.scrying) delete p.scrying;
  }
}
