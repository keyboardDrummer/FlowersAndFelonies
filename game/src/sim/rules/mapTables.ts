/**
 * Map tables: whoever stands at one can pay to see the big map (one zone wide) on it, for as long as they stay. The owner sets the
 * price, and gets all of it (the numbers are in ../../buildings/mapTable.ts).
 */
import { dist } from '../math';
import {
  cleanFee,
  MAP_FEE,
  MAP_TABLE_REACH,
  Shack,
} from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** Looking at a map table: which one (id), and the price the player saw. If it is dearer by now, nothing happens. */
export interface MapOrder {
  table: number;
  fee: number;
}

/** What the owner of a table asks for a look. */
export const feeOf = (s: Shack) => s.fee ?? MAP_FEE;

export class MapTableRules extends OnSim {
  static readonly orders = {
    readMap: (x: unknown): MapOrder | undefined => {
      const o = x as MapOrder | undefined;
      return Number.isInteger(o?.table) && Number.isInteger(o?.fee) ? { table: o!.table, fee: o!.fee } : undefined;
    },
    stopMap: (x: unknown) => x === true || undefined,
    setFee: (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? cleanFee(x) : undefined),
  };

  /** The map table a living player on foot stands at, if any: the nearest. */
  mapTableAt(this: Sim, p: Player): Shack | undefined {
    if (p.ghost || p.ride || p.bones) return undefined;
    let best: Shack | undefined;
    for (const s of this.shacks) if (s.kind === 'crystal' && dist(s.pos, p.pos) <= MAP_TABLE_REACH && (!best || dist(s.pos, p.pos) < dist(best.pos, p.pos))) best = s;
    return best;
  }

  /** What a look costs p: nothing in their own table, or when its owner has left the game and nobody could be paid. */
  mapCost(this: Sim, p: Player, s: Shack): number {
    return s.owner === p.id || !this.belongs(s.owner) ? 0 : feeOf(s);
  }

  /** p pays the owner of the table they stand at, and sees the map on it until they walk away or stop. */
  readMap(this: Sim, p: Player, o: MapOrder) {
    const s = this.mapTableAt(p);
    if (!s || s.id !== o.table || p.readingMap === s.id) return;
    const cost = this.mapCost(p, s);
    if (cost > o.fee || !this.canPay(p, cost, 'fees')) return;
    p.readingMap = s.id;
    if (!cost) return;
    this.spend(p, cost, 'fees');
    this.shareOut(this.account(s.owner)!, cost, 'buildings');
    s.sales += cost;
    s.earned += cost;
    this.log('readMap', `${p.name} looked at ${s.ownerName}'s map table (+${cost} for ${s.ownerName})`, 'info', [p.id, s.owner], s.pos);
  }

  /** The owner of a table, standing at it, sets what a look costs. */
  setFee(this: Sim, p: Player, fee: number) {
    const s = this.mapTableAt(p);
    if (s && s.owner === p.id) s.fee = cleanFee(fee);
  }

  /** The look ends when p walks away, dies or gets on something, and when the table comes down. */
  stepMapLook(this: Sim, p: Player) {
    if (p.readingMap !== undefined && this.mapTableAt(p)?.id !== p.readingMap) delete p.readingMap;
  }
}
