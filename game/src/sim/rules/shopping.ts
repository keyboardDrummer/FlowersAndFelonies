/** Buying and wearing things: clothes, weapons and boots. */
import {
  Boot,
  BOOT_LIFE,
  bootSpec,
  isBoot,
} from '../boots';
import {
  cosmetic,
  price,
  Slot,
  withArticle,
} from '../cosmetics';
import { dist, within } from '../math';
import { Shack, shackFor } from '../shacks';
import { ownerCut, priceAt } from '../shops';
import type { Sim } from '../sim';
import { FREE_TRACK, track } from '../tracks';
import {
  GRAB_RANGE,
  isWeapon,
  Weapon,
  weaponSpec,
  weaponWithArticle,
} from '../weapons';
import { DroppedWeapon } from './combat';
import { PICK_RANGE } from './flowers';
import { staminaCap } from './movement';
import { OnSim } from './onSim';
import type { Player } from './types';

/**
 * Shops sell clothes and accessories for coins. Only ghosts can see and use them:
 * dying is when you go shopping. Coins are also your score: buying anything lowers it.
 */
export class ShoppingRules extends OnSim {
  static readonly orders = {
    buy: (x: unknown) => (typeof x === 'string' ? x : undefined),
    wear: (x: unknown) => (typeof x === 'string' ? x : undefined),
    arm: (x: unknown) => (isWeapon(x) ? x : undefined),
    boots: (x: unknown) => (isBoot(x) ? x : undefined),
  };

  /** The market (the shack with clothes and songs) a player stands at, if any: living or a ghost. */
  shopAt(this: Sim, p: Player): Shack | undefined {
    const s = this.shackAt(p);
    return s?.kind === 'fun' ? s : undefined;
  }

  /** What an item costs this player now, at the market they stand at (or this one): dearer with every item they already own. */
  priceFor(this: Sim, p: Player, id: string, at: Shack | undefined = this.shopAt(p)): number {
    const list = this.listPrice(p, id);
    return Number.isFinite(list) ? priceAt(list, at?.price ?? 1) : Infinity;
  }

  /** What an item costs this player at the usual prices. */
  listPrice(this: Sim, p: Player, id: string): number {
    const c = cosmetic(id) ?? (id === FREE_TRACK ? undefined : track(id));
    return c ? price(c, p.owned.length) : Infinity;
  }

  /** Whether the player can buy an item right now. */
  canBuy(this: Sim, p: Player, id: string): boolean {
    return !!this.shopAt(p) && !p.owned.includes(id) && p.coins >= this.priceFor(p, id);
  }

  /**
   * The weapon on the ground that E picks up right now, if any: the nearest in reach of a kind that
   * they do not have already. Totems, markers, ball posts and flowers go first; riders must get off.
   */
  grabbable(this: Sim, p: Player): DroppedWeapon | undefined {
    if (p.ghost || p.ride || p.action || p.ritual || p.pickTarget !== null) return undefined;
    let best: DroppedWeapon | undefined;
    let bestD = GRAB_RANGE;
    for (const d of this.dropped) {
      const gap = dist(p.pos, d.pos);
      if (gap > bestD || this.hasWeapon(p, d.weapon) || d.until <= this.time) continue;
      best = d;
      bestD = gap;
    }
    if (!best || this.usableTotem(p) || this.servable(p)) return undefined;
    if (this.growingFlowers().some((f) => within(p.pos, f.pos, PICK_RANGE) && this.canSee(p, f))) return undefined;
    return best;
  }

  /** Whether the player can buy this weapon right now: at a shack that sells it, with the coins. (One they have already: a new one.) */
  canArm(this: Sim, p: Player, id: Weapon): boolean {
    const w = weaponSpec(id);
    return !!w && this.shackAt(p)?.kind === shackFor(id) && p.coins >= this.askedPrice(p, w.price);
  }

  /** Whether the player can buy these boots right now: at a cobbler, with the coins. (The same kind again: a new pair.) */
  canShoe(this: Sim, p: Player, id: Boot): boolean {
    const b = bootSpec(id);
    return !!b && b.price > 0 && this.shackAt(p)?.kind === 'boots' && p.coins >= this.askedPrice(p, b.price);
  }

  buy(this: Sim, p: Player, id: string) {
    if (!this.canBuy(p, id)) return;
    const cost = this.priceFor(p, id);
    const list = this.listPrice(p, id);
    p.coins -= cost;
    p.owned.push(id);
    const c = cosmetic(id);
    if (c) p.outfit = { ...p.outfit, [c.slot]: id };
    const what = c ? withArticle(c) : `the song ${track(id)!.name}`;
    const owner = this.payBuilder(p, list);
    const share = owner ? ` (+${owner.share} for ${owner.player.name})` : '';
    this.log('buy', `${p.name} bought ${what}${share}`, 'good', owner ? [p.id, owner.player.id] : [p.id], p.pos);
  }

  /**
   * Buys a weapon at a shack that sells it, new: it comes to hand, and what was there goes on your back (see carry). It is yours until it breaks or
   * you die. The sword lent to someone empty-handed for a duel stays in hand until the duel is over.
   */
  arm(this: Sim, p: Player, id: Weapon) {
    if (!this.canArm(p, id)) return;
    const w = weaponSpec(id)!;
    p.coins -= this.askedPrice(p, w.price);
    this.carry(p, id, w.uses);
    this.sold(p, w.price, weaponWithArticle(id));
  }

  /** Picks a weapon up from the ground. Someone with two leaves the one in hand in its place. */
  grab(this: Sim, p: Player, d: DroppedWeapon) {
    this.grabbing.add(p.id);
    this.dropped.splice(this.dropped.indexOf(d), 1);
    const left = this.makesRoom(p, d.weapon);
    if (left) this.dropWeapon(left, p.carriedUses, d.pos);
    this.carry(p, d.weapon, d.uses);
    this.log('grab', `${p.name} picked up ${weaponWithArticle(d.weapon)}`, 'info', [p.id], p.pos);
  }

  /** Buys boots at a cobbler: a new pair, with a full stamina bar. They last BOOT_LIFE seconds, or until you die. */
  shoe(this: Sim, p: Player, id: Boot) {
    if (!this.canShoe(p, id)) return;
    const b = bootSpec(id)!;
    p.coins -= this.askedPrice(p, b.price);
    if (p.boots !== id) p.glide = 0;
    p.boots = id;
    p.bootsUntil = this.time + BOOT_LIFE;
    p.stamina = staminaCap(p);
    p.exhausted = false;
    this.sold(p, b.price, b.name.toLowerCase());
  }

  /**
   * p bought something at the shack they stand at: its builder gets their share in coins. (Nothing
   * for what they buy themselves: that would give back part of their own price.)
   */
  sold(this: Sim, p: Player, list: number, what: string) {
    const owner = this.payBuilder(p, list);
    this.log('arm', `${p.name} bought ${what}${owner ? ` (+${owner.share} for ${owner.player.name})` : ''}`, 'info', owner ? [p.id, owner.player.id] : [p.id], p.pos);
  }

  /**
   * p bought something that usually costs this much at the shack they stand at. Pays its builder what is left of the price
   * after the goods are paid for. Returns who got how much, if anyone got anything.
   */
  payBuilder(this: Sim, p: Player, list: number): { player: Player; share: number } | undefined {
    const shack = this.shackAt(p);
    this.sideWith(p, shack);
    const owner = !shack || shack.owner === p.id ? undefined : this.player(shack.owner);
    if (!shack || !owner) return undefined;
    // It adds up over sales, and is paid in whole coins. (The bit extra is for rounding errors.)
    const before = Math.floor(shack.earned + 1e-6);
    shack.earned += ownerCut(shack.kind, list, shack.price) * this.townBoost(shack);
    const share = Math.floor(shack.earned + 1e-6) - before;
    shack.sales += priceAt(list, shack.price);
    owner.coins += share;
    return share ? { player: owner, share } : undefined;
  }

  /** Puts on an item you own, or takes it off if you already wear it. */
  wear(this: Sim, p: Player, id: string) {
    const c = cosmetic(id);
    if (!c || !p.owned.includes(id) || !this.shopAt(p)) return;
    const slot: Slot = c.slot;
    const outfit = { ...p.outfit };
    if (outfit[slot] === id) delete outfit[slot];
    else outfit[slot] = id;
    p.outfit = outfit;
  }
}
