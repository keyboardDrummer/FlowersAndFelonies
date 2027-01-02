/** Crates of goods that towns trade (the numbers, and the idea, are in ../crates.ts). */
import {
  Crate,
  CRATE_DOOR,
  CRATE_EVERY,
  CRATE_LIES,
  CRATE_MAKERS,
  CRATE_REACH,
  CRATE_SHOPS,
  CRATE_STACK,
  crateName,
  CRATES_WAIT,
  crateWorth,
  GOODS,
  goodsOf,
  HOVELS_PER_CRATE,
  slotPos,
} from '../crates';
import { BIKE_REACH } from '../bike';
import {
  dist,
  isPos,
  Vec2,
  within,
} from '../math';
import { isShop, Shack, TOWN_REACH } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** Supply and demand are looked at this often (seconds). */
const SUPPLY_EVERY = 1;
const takeFirst = (c: Crate) => c.slot ?? (c.wagon === null ? -1 : -2);

export class CrateRules extends OnSim {
  static readonly lists = {
    crates: 'shared',
  } as const;
  static readonly ids = {
    nextCrateId: (sim: Sim) => sim.crates.map((c) => c.id),
  };

  static readonly kept = ['crateWantedAt', 'crateWork', 'supplyAt'];
  static readonly mends = {
    crates: (x: Partial<Crate>): Crate | undefined =>
      isPos(x.pos) && GOODS.includes(x.goods as (typeof GOODS)[number]) && x.from !== undefined
        ? { town: '', made: x.pos, to: -1, slot: null, carrier: null, wagon: null, until: 0, ...(x as Pick<Crate, 'id' | 'goods' | 'from' | 'pos'>) }
        : undefined,
  };

  readonly crates: Crate[] = [];
  nextCrateId = 1;
  /** How often a town puts one out (a field, so tests and measurements can change it; Infinity: no crates). */
  crateEvery = CRATE_EVERY;
  /** When supply and demand are looked at next. */
  private supplyAt = 0;
  /** Who just put a crate down and still holds E: that press does nothing else. */
  readonly unloading = new Set<number>();
  /** When a town wants the next crate from another: by the ids of the squares, of who makes it and who wants it. */
  readonly crateWantedAt = new Map<string, number>();
  /** How far the hovels of each town (by the id of its square) are with the next crate: at 1 it is done. */
  readonly crateWork = new Map<number, number>();

  /** The crate p carries, if any. */
  crateOf(this: Sim, p: Player): Crate | undefined {
    return p.crate === null ? undefined : this.crates.find((c) => c.id === p.crate);
  }

  /** The crate p can take right now: of a stack, one from the top. Those on a wagon come last, and only with nobody on it. */
  takeableCrate(this: Sim, p: Player): Crate | undefined {
    if (!this.crates.length || p.ghost || p.bones || p.ride || p.crown || p.action || p.crate !== null || this.isStunned(p)) return undefined;
    let best: Crate | undefined;
    for (const c of this.crates)
      if (c.carrier === null && within(p.pos, c.pos, c.wagon === null ? CRATE_REACH : BIKE_REACH) && (!best || takeFirst(c) > takeFirst(best)) && (c.wagon === null || !(this.crateHeld(c) || this.wallBetween(p.pos, c.pos)))) best = c;
    return best;
  }

  /** What a crate pays at a spot. */
  cratePay(this: Sim, c: Crate, at: Vec2): number {
    return crateWorth(c, at, this.payAt(at).crate);
  }

  /** The towns that buy a crate: the one it is meant for. If that is gone, any but the one that made it. */
  crateBuyers(this: Sim, c: Crate): Shack[] {
    const towns = this.shacks.filter((s) => s.kind === 'town' && s.id !== c.from);
    const meant = towns.find((s) => s.id === c.to);
    return meant ? [meant] : towns;
  }

  /** Whether a town takes part in trade: it has the shops for it. */
  trades(this: Sim, t: Shack): boolean {
    return this.shacks.filter((s) => s.owner >= 0 && isShop(s.kind) && within(s.pos, t.pos, TOWN_REACH)).length >= CRATE_SHOPS;
  }

  /** The towns that want the goods of this one: those it has a road to, without another town on the way. */
  tradePartners(this: Sim, t: Shack): Shack[] {
    return this.trades(t) ? this.roads.towns(t.id).filter((x) => this.trades(x)) : [];
  }

  /** How many hovels it takes to make all that other towns want of the goods of this one. */
  hovelsWanted(this: Sim, t: Shack): number {
    return this.tradePartners(t).length * HOVELS_PER_CRATE;
  }

  takeCrate(this: Sim, p: Player, c: Crate) {
    c.carrier = p.id;
    c.wagon = null;
    c.slot = null;
    c.until = null;
    p.crate = c.id;
    p.kite = null;
    p.combo = null;
    p.glide = 0;
    p.pickTarget = null;
    p.pickProgress = 0;
    // E has to be let go before it puts the crate down again.
    this.grabbing.add(p.id);
    this.log('crate', `${p.name} picked up a ${crateName(c)}`, 'info', [p.id], p.pos);
  }

  /** Puts down what p carries, or loses it. */
  dropCrate(this: Sim, p: Player, lost: boolean) {
    const c = this.crateOf(p);
    p.crate = null;
    if (!c) return;
    c.carrier = null;
    c.pos = { ...p.pos };
    c.until = this.time + CRATE_LIES;
    this.log('crateDrop', `${p.name} ${lost ? 'lost' : 'put down'} a ${crateName(c)}`, lost ? 'bad' : 'info', [p.id], p.pos);
  }

  /** Pays p for a crate they brought to the town that wants it. */
  sellCrate(this: Sim, p: Player, c: Crate, town: Shack) {
    const pay = this.cratePay(c, town.pos);
    if (p.crate === c.id) p.crate = null;
    this.crates.splice(this.crates.indexOf(c), 1);
    this.award(p, pay, 'trade');
    this.payMakers(c, pay);
    this.log('crateSold', `${p.name} sold a ${crateName(c)} in ${town.town} (+${pay})`, 'good', [p.id], p.pos);
  }

  /** The people of the hovels that made a crate get their part, each hovel as much, when it is sold for this. */
  payMakers(this: Sim, c: Crate, pay: number) {
    const hovels = this.hovelsOf(c.town);
    for (const id of new Set(hovels.map((h) => h.owner))) {
      const owner = this.player(id);
      if (owner) this.award(owner, Math.round((pay * CRATE_MAKERS * hovels.filter((h) => h.owner === id).length) / hovels.length), 'buildings');
    }
  }

  /** A town puts out a crate for another, if there is room on the stack. */
  makeCrate(this: Sim, t: Shack, to: Shack): boolean {
    const waiting = this.crates.filter((c) => c.from === t.id && c.slot !== null);
    if (waiting.length >= CRATE_STACK || waiting.filter((c) => c.to === to.id).length >= CRATES_WAIT) return false;
    const mine = this.crates.find((c) => c.from === t.id);
    const goods = mine?.goods ?? goodsOf(t.town ?? '', this.crates.map((c) => c.goods));
    let slot = 0;
    while (waiting.some((c) => c.slot === slot)) slot++;
    this.crates.push({ id: this.nextCrateId++, goods, town: t.town ?? '', from: t.id, made: { ...t.pos }, to: to.id, pos: slotPos(t, slot), slot, carrier: null, wagon: null, until: null });
    return true;
  }

  /** The hovels of each town work on the next crate, and it goes to whoever waited longest for one: no demand, no crate. */
  private stepSupply(this: Sim, towns: Shack[]) {
    const wanted = new Set<string>();
    for (const t of towns) {
      const work = Math.min(1, (this.crateWork.get(t.id) ?? 0) + ((this.hovelsFor(t.town) / HOVELS_PER_CRATE) * SUPPLY_EVERY) / this.crateEvery);
      this.crateWork.set(t.id, work);
      let first: { to: Shack; at: number; key: string } | undefined;
      for (const to of this.tradePartners(t)) {
        const key = `${t.id}-${to.id}`;
        wanted.add(key);
        // (A new road: they want the first soon, but not at once.)
        if (!this.crateWantedAt.has(key)) this.crateWantedAt.set(key, this.time + this.crateEvery / 2);
        const at = this.crateWantedAt.get(key)!;
        if (at > this.time || (first && first.at <= at)) continue;
        if (this.crates.filter((c) => c.from === t.id && c.slot !== null && c.to === to.id).length < CRATES_WAIT) first = { to, at, key };
      }
      if (work < 1 - 1e-6 || !first || !this.makeCrate(t, first.to)) continue;
      this.crateWork.set(t.id, 0);
      this.crateWantedAt.set(first.key, this.time + this.crateEvery);
    }
    for (const key of this.crateWantedAt.keys()) if (!wanted.has(key)) this.crateWantedAt.delete(key);
    for (const id of this.crateWork.keys()) if (!towns.some((t) => t.id === id)) this.crateWork.delete(id);
  }

  stepCrates(this: Sim) {
    if (this.crateEvery === Infinity) return;
    const towns = this.shacks.filter((s) => s.kind === 'town');
    if (this.time >= this.supplyAt) {
      this.supplyAt = this.time + SUPPLY_EVERY;
      this.stepSupply(towns);
    }
    for (const c of [...this.crates]) {
      if (c.carrier !== null) {
        const p = this.player(c.carrier);
        if (!p || p.crate !== c.id) {
          // (They left the game: see removePlayer. This is only for when something went wrong.)
          c.carrier = null;
          c.until = this.time + CRATE_LIES;
          // (A stone does not make them drop it: to rob someone, you have to kill them.)
        } else if (p.ghost || p.bones || p.ride || p.crown) this.dropCrate(p, !p.ride && !p.crown);
        else {
          const town = towns.some((t) => dist(p.pos, t.pos) <= CRATE_DOOR) ? this.crateBuyers(c).find((t) => dist(p.pos, t.pos) <= CRATE_DOOR) : undefined;
          if (town) this.sellCrate(p, c, town);
        }
      } else if (c.wagon !== null) this.stepOnWagon(c, towns);
      else if (c.slot !== null) {
        // Its square came down: what was on it lies there for whoever wants it.
        if (!towns.some((t) => t.id === c.from)) {
          c.slot = null;
          c.until = this.time + CRATE_LIES;
        }
      } else if (this.time >= (c.until ?? 0)) this.crates.splice(this.crates.indexOf(c), 1);
    }
  }
}
