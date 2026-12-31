/**
 * Running a shop: setting its prices (the numbers are in ../shops.ts), and its upkeep (those are in ../../buildings/building.ts).
 * The upkeep comes straight out of the owner's pocket (or their guild's, if it shares that), wherever they are, also as a ghost. When they cannot pay they are warned, and
 * the shop falls apart after SHOP_GRACE unless they have the coins by then. Shops that belong to nobody have no upkeep.
 * Hovels have an upkeep like that too, only less.
 */
import {
  duesEvery,
  duesOf,
  HOVELS_PER_DUE,
  isShop,
  Shack,
  shackSpec,
  SHOP_GRACE,
} from '../shacks';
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

  /** What the owner of a building pays for its upkeep each time: for a shop less in a town with many hovels at work. */
  duesFor(this: Sim, s: Shack): number {
    const dues = duesOf(s.kind);
    return isShop(s.kind) && dues ? Math.max(1, dues - Math.floor(this.hovelsAtWork(s.village) / HOVELS_PER_DUE)) : dues;
  }

  stepShopUpkeep(this: Sim) {
    for (const s of [...this.shacks]) {
      if (!duesOf(s.kind) || s.owner < 0 || this.time < (s.dueAt ?? Infinity)) continue;
      const dues = this.duesFor(s);
      // (An owner who left the game cannot pay either, but a member of a saved world still does while away.)
      const owner = this.account(s.owner);
      if (owner && this.canPay(owner, dues, 'upkeep')) {
        this.spend(owner, dues, 'upkeep');
        s.dueAt = this.time + duesEvery(s.kind);
        delete s.fallsAt;
        continue;
      }
      const name = `${s.ownerName}'s ${shackSpec(s.kind).name.toLowerCase()}`;
      if (s.fallsAt === undefined) {
        s.fallsAt = this.time + SHOP_GRACE;
        this.log('upkeepLow', `${name} falls apart in ${SHOP_GRACE} s: there ${dues === 1 ? 'is no coin' : `are no ${dues} coins`} for its upkeep`, 'bad', [s.owner], s.pos);
      } else if (this.time >= s.fallsAt) {
        this.shacks.splice(this.shacks.indexOf(s), 1);
        this.log('upkeepOut', `${name} fell apart: its upkeep was not paid`, 'bad', [s.owner], s.pos);
      }
    }
  }
}
