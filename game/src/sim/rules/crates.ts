/** Crates of goods that towns trade (the numbers, and the idea, are in ../crates.ts). */
import {
  Crate,
  CRATE_DOOR,
  CRATE_EVERY,
  CRATE_LIES,
  CRATE_REACH,
  CRATE_SHOPS,
  CRATE_STACK,
  crateName,
  crateWorth,
  GOODS,
  goodsOf,
  slotPos,
} from '../crates';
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

export class CrateRules extends OnSim {
  static readonly lists = {
    crates: 'shared',
  } as const;
  static readonly ids = {
    nextCrateId: (sim: Sim) => sim.crates.map((c) => c.id),
  };

  static readonly kept = ['nextCrateAt'];
  static readonly mends = {
    crates: (x: Partial<Crate>): Crate | undefined =>
      isPos(x.pos) && GOODS.includes(x.goods as (typeof GOODS)[number]) && x.from !== undefined
        ? { town: '', made: x.pos, slot: null, carrier: null, until: 0, ...(x as Pick<Crate, 'id' | 'goods' | 'from' | 'pos'>) }
        : undefined,
  };

  readonly crates: Crate[] = [];
  nextCrateId = 1;
  /** How often a town puts one out (a field, so tests and measurements can change it; Infinity: no crates). */
  crateEvery = CRATE_EVERY;
  /** Who just put a crate down and still holds E: that press does nothing else. */
  readonly unloading = new Set<number>();
  /** When each town (by the id of its square) puts out the next. */
  readonly nextCrateAt = new Map<number, number>();

  /** The crate p carries, if any. */
  crateOf(this: Sim, p: Player): Crate | undefined {
    return p.crate === null ? undefined : this.crates.find((c) => c.id === p.crate);
  }

  /** The crate p can take right now: of a stack, one from the top. */
  takeableCrate(this: Sim, p: Player): Crate | undefined {
    if (!this.crates.length || p.ghost || p.bones || p.ride || p.crown || p.run || p.action || p.crate !== null || this.isStunned(p)) return undefined;
    let best: Crate | undefined;
    for (const c of this.crates)
      if (c.carrier === null && within(p.pos, c.pos, CRATE_REACH) && (!best || (c.slot ?? -1) > (best.slot ?? -1))) best = c;
    return best;
  }

  /** What a crate pays at a spot. */
  cratePay(this: Sim, c: Crate, at: Vec2): number {
    return crateWorth(c, at, this.payAt(at).crate);
  }

  /** The towns that buy a crate: all but the one that made it. */
  crateBuyers(this: Sim, c: Crate): Shack[] {
    return this.shacks.filter((s) => s.kind === 'town' && s.id !== c.from);
  }

  takeCrate(this: Sim, p: Player, c: Crate) {
    c.carrier = p.id;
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

  private sellCrate(this: Sim, p: Player, c: Crate, town: Shack) {
    const pay = this.cratePay(c, town.pos);
    p.crate = null;
    this.crates.splice(this.crates.indexOf(c), 1);
    this.award(p, pay);
    this.log('crateSold', `${p.name} sold a ${crateName(c)} in ${town.town} (+${pay})`, 'good', [p.id], p.pos);
  }

  /** A town puts out another crate, if it has the shops for it, room on the stack, and somewhere to send it. */
  makeCrate(this: Sim, t: Shack, towns: Shack[]) {
    const waiting = this.crates.filter((c) => c.from === t.id && c.slot !== null);
    if (waiting.length >= CRATE_STACK || towns.length < 2) return;
    if (this.shacks.filter((s) => s.owner >= 0 && isShop(s.kind) && within(s.pos, t.pos, TOWN_REACH)).length < CRATE_SHOPS) return;
    const mine = this.crates.find((c) => c.from === t.id);
    const goods = mine?.goods ?? goodsOf(t.town ?? '', this.crates.map((c) => c.goods));
    let slot = 0;
    while (waiting.some((c) => c.slot === slot)) slot++;
    this.crates.push({ id: this.nextCrateId++, goods, town: t.town ?? '', from: t.id, made: { ...t.pos }, pos: slotPos(t, slot), slot, carrier: null, until: null });
  }

  stepCrates(this: Sim) {
    if (this.crateEvery === Infinity) return;
    const towns = this.shacks.filter((s) => s.kind === 'town');
    for (const id of this.nextCrateAt.keys()) if (!towns.some((t) => t.id === id)) this.nextCrateAt.delete(id);
    for (const t of towns) {
      const at = this.nextCrateAt.get(t.id);
      if (at !== undefined && this.time < at) continue;
      this.nextCrateAt.set(t.id, this.time + this.crateEvery);
      if (at !== undefined) this.makeCrate(t, towns);
    }
    for (const c of [...this.crates]) {
      if (c.carrier !== null) {
        const p = this.player(c.carrier);
        if (!p || p.crate !== c.id) {
          // (They left the game: see removePlayer. This is only for when something went wrong.)
          c.carrier = null;
          c.until = this.time + CRATE_LIES;
        } else if (p.ghost || p.bones || p.ride || p.crown || this.isStunned(p)) this.dropCrate(p, !p.ride && !p.crown);
        else {
          const town = towns.find((t) => t.id !== c.from && dist(p.pos, t.pos) <= CRATE_DOOR);
          if (town) this.sellCrate(p, c, town);
        }
      } else if (c.slot !== null) {
        // Its square came down: what was on it lies there for whoever wants it.
        if (!towns.some((t) => t.id === c.from)) {
          c.slot = null;
          c.until = this.time + CRATE_LIES;
        }
      } else if (this.time >= (c.until ?? 0)) this.crates.splice(this.crates.indexOf(c), 1);
    }
  }
}
