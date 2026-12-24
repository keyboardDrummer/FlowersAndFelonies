/** Running a shop: setting its prices (the numbers are in ../shops.ts). */
import type { Shack } from '../shacks';
import { cleanLevel, priceAt, villages } from '../shops';
import type { Sim } from '../sim';
import { newVillageName } from '../villageNames';
import { OnSim } from './onSim';
import type { Player } from './types';

export class ShopRules extends OnSim {
  static readonly orders = {
    setPrice: (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined),
  };

  /**
   * A new shop in a village takes on its name, and one that makes a village gets it a new one. The shops remember it, so the name
   * stays as long as any of them stands, whoever owns them. Where two villages grow together, the older name stays.
   */
  nameVillage(this: Sim, s: Shack) {
    const all = villages(this.shacks);
    const v = all.find((x) => x.shops.includes(s));
    if (!v) return;
    // (A village that was cut in two: the other half has the name now.)
    const elsewhere = new Set(this.shacks.filter((x) => !v.shops.includes(x)).map((x) => x.village));
    const name = v.shops.find((x) => x.village && !elsewhere.has(x.village))?.village ?? newVillageName(s.id, this.world.seed, elsewhere);
    for (const x of v.shops) x.village = name;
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
}
