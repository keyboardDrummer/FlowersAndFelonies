/** What a player carries: a weapon in hand, a second one on their back, and how both wear out by being used. (The trap: see traps.ts.) */
import type { Vec2 } from '../math';
import type { Sim } from '../sim';
import {
  DROPPED_SECONDS,
  SWITCH_SECONDS,
  Weapon,
  weaponSpec,
} from '../weapons';
import { OnSim } from './onSim';
import type { Player } from './types';

/** The second weapon, on their back. */
export interface SpareWeapon {
  weapon: Weapon;
  /** Uses left (0: it does not wear). */
  uses: number;
  /** From when it can be used again: a crossbow still has to be loaded when it is back in hand. */
  readyAt: number;
}

export class InventoryRules extends OnSim {
  static readonly orders = {
    swap: (x: unknown) => (x ? true : undefined),
  };

  /** Whether p has this weapon, in hand or on their back. */
  hasWeapon(this: Sim, p: Player, id: Weapon): boolean {
    return p.carried === id || p.spare?.weapon === id;
  }

  /** What has to make room if p gets this weapon now, if anything: with two others, the one in hand. */
  makesRoom(this: Sim, p: Player, id: Weapon): Weapon | null {
    return p.spare && !this.hasWeapon(p, id) ? p.carried : null;
  }

  /**
   * Gives p a weapon, in hand at once unless something borrowed is. What they had in hand goes on their back, or is gone if there is
   * something there already. One they have already is as good as new.
   */
  carry(this: Sim, p: Player, id: Weapon, uses: number) {
    if (p.spare?.weapon === id) {
      p.spare.uses = uses;
      return;
    }
    const inHand = p.item === p.carried || p.item === null || p.item === 'slingshot';
    if (p.carried && p.carried !== id && !p.spare) p.spare = { weapon: p.carried, uses: p.carriedUses, readyAt: p.readyAt };
    p.carried = id;
    p.carriedUses = uses;
    if (!inHand) return;
    p.item = id;
    p.action = null;
    p.combo = null;
  }

  /** The weapon on their back comes to hand, and the one in hand goes there. A swing under way comes first; a drawn bow or a raised shield is put away. */
  swapWeapon(this: Sim, p: Player) {
    if (p.ghost || !p.spare || p.action?.kind === 'swing') return;
    const was = p.carried ? { weapon: p.carried, uses: p.carriedUses, readyAt: p.readyAt } : null;
    this.takeSpare(p);
    p.spare = was;
    this.log('swap', `${p.name} takes ${weaponSpec(p.carried)!.name.toLowerCase()} in hand`, 'info', [p.id], p.pos);
  }

  /** What is on their back, if anything, comes to hand: it takes a moment before it can be used. */
  takeSpare(this: Sim, p: Player) {
    const s = p.spare;
    p.spare = null;
    p.carried = s?.weapon ?? null;
    p.carriedUses = s?.uses ?? 0;
    p.item = this.armed(p);
    p.action = null;
    p.combo = null;
    p.readyAt = Math.max(s?.readyAt ?? 0, this.time + SWITCH_SECONDS);
  }

  /**
   * What p carries in hand was used once: a swing, a shot, or something a shield stopped or took. After the last use it breaks, and what is on
   * their back comes to hand. The slingshot and a sword lent for a duel do not wear.
   */
  useUp(this: Sim, p: Player) {
    if (p.ghost || !p.carried || p.item !== p.carried || !(p.carriedUses > 0) || --p.carriedUses > 0) return;
    this.log('weaponWorn', `${p.name}'s ${weaponSpec(p.carried)!.name.toLowerCase()} broke`, 'info', [p.id], p.pos);
    this.takeSpare(p);
  }

  /** A weapon falls to the ground here, as worn as it is. */
  dropWeapon(this: Sim, weapon: Weapon, uses: number, pos: Vec2) {
    this.dropped.push({ id: this.nextDropId++, weapon, pos: { ...pos }, until: this.time + DROPPED_SECONDS, uses });
  }
}
