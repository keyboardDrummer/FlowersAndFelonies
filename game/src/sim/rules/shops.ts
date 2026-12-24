/** Running a shop: setting its prices, and filling its shelves (the numbers are in ../shops.ts). */
import { within } from '../math';
import { isShop, Shack } from '../shacks';
import {
  cleanLevel,
  priceAt,
  RESTOCK_SECONDS,
  SHELF,
  soldOut,
  TEND_RANGE,
} from '../shops';
import type { Sim, SimOptions } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

export class ShopRules extends OnSim {
  static readonly orders = {
    setPrice: (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined),
  };

  /** Seconds it takes to put one of the goods on a shelf (0: shelves are always full, to measure what they do). */
  restockSeconds = RESTOCK_SECONDS;
  /** How long each owner has been at the next of the goods. */
  private readonly restocking = new Map<number, number>();

  setUpShops(this: Sim, _seed: number, opts: SimOptions) {
    this.restockSeconds = opts.restock ?? RESTOCK_SECONDS;
  }

  /** What something costs at the shop p stands at, if it usually costs this much. */
  askedPrice(this: Sim, p: Player, list: number): number {
    return priceAt(list, this.shackAt(p)?.price ?? 1);
  }

  /** The owner of a shop, standing at it, sets its prices: this many times the usual ones. */
  setPrice(this: Sim, p: Player, level: number) {
    const s = this.shackAt(p);
    if (s && s.owner === p.id && !p.ghost) s.price = cleanLevel(s.kind, level);
  }

  /** The shops of a player that they can fill from where they are. */
  tending(this: Sim, p: Player): Shack[] {
    if (p.ghost || p.ride) return [];
    return this.shacks.filter((s) => s.owner === p.id && isShop(s.kind) && within(s.pos, p.pos, TEND_RANGE));
  }

  /** Something was sold: one less on the shelf. */
  takeStock(this: Sim, s: Shack) {
    if (s.owner < 0 || !this.restockSeconds) return;
    s.stock--;
    if (s.stock > 0) return;
    s.emptySince = this.time;
    this.log('soldOut', `${s.ownerName}'s ${s.kind === 'fun' ? 'market' : 'shop'} is sold out`, 'bad', [s.owner], s.pos);
  }

  stepShops(this: Sim, dt: number) {
    const { restocking } = this;
    for (const p of this.players) {
      const empty = this.shacks.some((s) => s.owner === p.id) ? this.tending(p).filter((s) => s.stock < SHELF) : [];
      if (!empty.length) {
        restocking.delete(p.id);
        continue;
      }
      const t = (restocking.get(p.id) ?? 0) + dt;
      if (t < this.restockSeconds) {
        restocking.set(p.id, t);
        continue;
      }
      restocking.set(p.id, t - this.restockSeconds);
      const s = empty.reduce((a, b) => (b.stock < a.stock ? b : a));
      s.stock++;
      delete s.emptySince;
    }
    // Its owner has left the game: once everything is sold, it closes.
    for (const s of [...this.shacks]) if (soldOut(s) && !this.player(s.owner)) this.shacks.splice(this.shacks.indexOf(s), 1);
  }
}
