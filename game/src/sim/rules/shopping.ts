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
import { dist, Vec2, within } from '../math';
import { Shack, shackFor } from '../shacks';
import { ownerCut, priceAt, soldOut } from '../shops';
import type { Sim } from '../sim';
import { FREE_TRACK, track } from '../tracks';
import {
  DROPPED_SECONDS,
  GRAB_RANGE,
  isWeapon,
  Weapon,
  WEAPON_LIFE,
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

  /** Whether the shop p stands at has something left to sell. */
  openAt(this: Sim, p: Player): boolean {
    const s = this.shackAt(p);
    return !!s && !soldOut(s);
  }

  /** Whether the player can buy an item right now. */
  canBuy(this: Sim, p: Player, id: string): boolean {
    return !!this.shopAt(p) && this.openAt(p) && !p.owned.includes(id) && p.coins >= this.priceFor(p, id);
  }

  /**
   * The weapon on the ground that E picks up right now, if any: the nearest in reach that is not what
   * they carry already. Totems, markers, ball posts and flowers go first; riders must get off.
   */
  grabbable(this: Sim, p: Player): DroppedWeapon | undefined {
    if (p.ghost || p.ride || p.action || p.ritual || p.pickTarget !== null) return undefined;
    let best: DroppedWeapon | undefined;
    let bestD = GRAB_RANGE;
    for (const d of this.dropped) {
      const gap = dist(p.pos, d.pos);
      if (gap > bestD || d.weapon === p.carried || d.until <= this.time) continue;
      best = d;
      bestD = gap;
    }
    if (!best || this.usableTotem(p) || this.servable(p)) return undefined;
    if (this.growingFlowers().some((f) => within(p.pos, f.pos, PICK_RANGE) && this.canSee(p, f))) return undefined;
    return best;
  }

  /** Whether the player can buy this weapon right now: at a shack that sells it, with the coins, and not carrying one already. */
  canArm(this: Sim, p: Player, id: Weapon): boolean {
    const w = weaponSpec(id);
    return !!w && this.shackAt(p)?.kind === shackFor(id) && this.openAt(p) && p.coins >= this.askedPrice(p, w.price);
  }

  /** Whether the player can buy these boots right now: at a cobbler, with the coins. (The same kind again: a new pair.) */
  canShoe(this: Sim, p: Player, id: Boot): boolean {
    const b = bootSpec(id);
    return !!b && b.price > 0 && this.shackAt(p)?.kind === 'boots' && this.openAt(p) && p.coins >= this.askedPrice(p, b.price);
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
   * Buys a weapon at a shack that sells it. You carry one thing: it takes the place of what you
   * carry, and it is yours until you die. The sword lent to someone empty-handed for a duel
   * stays in hand until the duel is over.
   */
  arm(this: Sim, p: Player, id: Weapon) {
    if (!this.canArm(p, id)) return;
    const w = weaponSpec(id)!;
    p.coins -= this.askedPrice(p, w.price);
    this.carry(p, id, this.time + WEAPON_LIFE);
    this.sold(p, w.price, weaponWithArticle(id));
  }

  /** Gives p a weapon to carry, in hand at once unless something borrowed is. */
  carry(this: Sim, p: Player, id: Weapon, wearsOut: number) {
    const inHand = p.item === p.carried || p.item === null || p.item === 'slingshot';
    p.carried = id;
    p.carriedUntil = wearsOut;
    if (!inHand) return;
    p.item = id;
    p.action = null;
    p.combo = null;
  }

  /** Picks a weapon up from the ground. What they carried is left in its place. */
  grab(this: Sim, p: Player, d: DroppedWeapon) {
    this.grabbing.add(p.id);
    this.dropped.splice(this.dropped.indexOf(d), 1);
    if (p.carried) this.dropWeapon(p, d.pos);
    this.carry(p, d.weapon, d.wearsOut);
    this.log('grab', `${p.name} picked up ${weaponWithArticle(d.weapon)}`, 'info', [p.id], p.pos);
  }

  dropWeapon(this: Sim, p: Player, pos: Vec2) {
    const until = this.time + DROPPED_SECONDS;
    this.dropped.push({ id: this.nextDropId++, weapon: p.carried!, pos: { ...pos }, until: p.carriedUntil > 0 ? Math.min(until, p.carriedUntil) : until, wearsOut: p.carriedUntil });
  }

  /** What p carries wears out: back to the slingshot. Not in the middle of a swing, a shot or a duel. */
  wearWeapon(this: Sim, p: Player, dt: number) {
    if (!p.carried || !(p.carriedUntil > 0)) return;
    // Bought in a duel fought with a lent sword: it stays new until it is in hand.
    if (p.duel && p.item !== p.carried) p.carriedUntil += dt;
    if (this.time < p.carriedUntil || p.action || p.duel) return;
    this.log('weaponWorn', `${p.name}'s ${weaponSpec(p.carried)!.name.toLowerCase()} wore out`, 'info', [p.id], p.pos);
    const inHand = p.item === p.carried;
    p.carried = null;
    p.carriedUntil = 0;
    if (!inHand) return;
    p.item = this.armed(p);
    p.combo = null;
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
    if (shack) this.takeStock(shack);
    const owner = !shack || shack.owner === p.id ? undefined : this.player(shack.owner);
    if (!shack || !owner) return undefined;
    // It adds up over sales, and is paid in whole coins. (The bit extra is for rounding errors.)
    const before = Math.floor(shack.earned + 1e-6);
    shack.earned += ownerCut(shack.kind, list, shack.price);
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
