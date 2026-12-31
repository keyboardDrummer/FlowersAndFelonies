/** Reading monuments, and giving coins to their builders (the numbers are in ../monuments.ts). */
import { dist } from '../math';
import { Donation, isDonation, MONUMENT_REACH } from '../monuments';
import { Shack, shackRadius } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

export class MonumentRules extends OnSim {
  static readonly orders = {
    donate: (x: unknown) => (isDonation(x) ? { to: x.to, amount: x.amount } : undefined),
  };

  /** The monument a living player stands at, if any: the nearest whose plate they can read. */
  monumentAt(this: Sim, p: Player): Shack | undefined {
    if (p.ghost || p.ride) return undefined;
    let best: Shack | undefined;
    let bestD = MONUMENT_REACH;
    for (const s of this.shacks) {
      if (!s.monument) continue;
      const d = dist(p.pos, s.pos) - shackRadius(s);
      if (d <= bestD) [best, bestD] = [s, d];
    }
    return best;
  }

  /** Why p cannot donate to this monument, in a few words; null when they can. */
  donateProblem(this: Sim, p: Player, s: Shack, amount = 1): string | null {
    if (s.owner === p.id) return 'it is your own';
    if (!this.belongs(s.owner)) return `${s.ownerName} has left the game`;
    return p.coins < amount ? 'you do not have the coins' : null;
  }

  /** Coins in a monument's donation box: they go to its builder at once, wherever they are. */
  donate(this: Sim, p: Player, d: Donation) {
    const s = this.monumentAt(p);
    if (!isDonation(d) || !s?.monument || s.id !== d.to || this.donateProblem(p, s, d.amount)) return;
    p.coins -= d.amount;
    this.receive(this.account(s.owner)!, d.amount);
    s.monument.donated += d.amount;
    this.log('donate', `${p.name} donated ${d.amount} coins to ${s.ownerName}'s monument`, 'good', [p.id, s.owner], s.pos);
  }
}
