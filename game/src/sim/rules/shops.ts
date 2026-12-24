/** Running a shop: setting its prices (the numbers are in ../shops.ts). */
import { cleanLevel, priceAt } from '../shops';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

export class ShopRules extends OnSim {
  static readonly orders = {
    setPrice: (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined),
  };

  /** What something costs at the shop p stands at, if it usually costs this much. */
  askedPrice(this: Sim, p: Player, list: number): number {
    return priceAt(list, this.shackAt(p)?.price ?? 1);
  }

  /** The owner of a shop, standing at it, sets its prices: this many times the usual ones. */
  setPrice(this: Sim, p: Player, level: number) {
    const s = this.shackAt(p);
    if (s && s.owner === p.id && !p.ghost) s.price = cleanLevel(s.kind, level);
  }
}
