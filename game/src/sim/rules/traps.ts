/** Traps: bought at a smithy, laid on the ground, and whoever else steps into one is stuck for a few seconds. */
import { dist, Vec2, within } from '../math';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { Player } from './types';

/** Coins at a smithy. You carry one at a time. */
export const TRAP_PRICE = 30;
/** Whoever steps into one cannot move or act for this long (seconds). It kills nobody by itself. */
export const TRAP_STUN = 4;
/** This close to its middle (meters) you step into it; whoever jumps higher than this passes over it. */
export const TRAP_RADIUS = 0.7;
export const TRAP_JUMP = 0.25;
/** It works from this long after it is laid (seconds): nobody has one snap shut under their feet. */
export const TRAP_ARMING = 1.5;
/** It rusts away after this long (seconds), and a player's oldest one is gone when they lay more than this many. */
export const TRAP_LIFE = 180;
export const TRAPS_LAID = 3;
/** Traps are at least this far apart (meters). */
export const TRAP_GAP = 3;
/** Someone else's trap is seen from this close (meters), and this much further for each rank in Sight. */
export const TRAP_SIGHT = 5;
export const TRAP_SIGHT_RANK = 0.5;

export interface Trap {
  id: number;
  /** Who laid it (player id): they can walk over it. */
  owner: number;
  pos: Vec2;
  armedAt: number;
  until: number;
}

export class TrapRules extends OnSim {
  static readonly lists = {
    traps: 'shared',
  } as const;
  static readonly ids = {
    nextTrapId: (sim: Sim) => sim.traps.map((t) => t.id),
  };
  static readonly orders = {
    buyTrap: (x: unknown) => (x ? true : undefined),
    layTrap: (x: unknown) => (x ? true : undefined),
  };

  readonly traps: Trap[] = [];
  nextTrapId = 1;

  /** Whether p can buy a trap right now: at a smithy, with the coins, and without one. */
  canBuyTrap(this: Sim, p: Player): boolean {
    return !p.trap && this.shackAt(p)?.kind === 'melee' && p.coins >= this.askedPrice(p, TRAP_PRICE);
  }

  buyTrap(this: Sim, p: Player) {
    if (!this.canBuyTrap(p)) return;
    p.coins -= this.askedPrice(p, TRAP_PRICE);
    p.trap = true;
    this.sold(p, TRAP_PRICE, 'a trap');
  }

  /** Why p cannot lay a trap where they stand, if anything. */
  trapProblem(this: Sim, p: Player): string | null {
    if (!p.trap) return 'you have no trap: a smithy sells them';
    if (p.ride) return 'get off first';
    if (p.jumpY > 0) return 'you are in the air';
    if (this.traps.some((t) => within(t.pos, p.pos, TRAP_GAP) && this.seesTrap(p, t))) return 'there is a trap here already';
    return null;
  }

  layTrap(this: Sim, p: Player) {
    if (p.ghost || this.isStunned(p) || this.trapProblem(p)) return;
    p.trap = false;
    const mine = this.traps.filter((t) => t.owner === p.id);
    if (mine.length >= TRAPS_LAID) this.traps.splice(this.traps.indexOf(mine[0]), 1);
    this.traps.push({ id: this.nextTrapId++, owner: p.id, pos: { ...p.pos }, armedAt: this.time + TRAP_ARMING, until: this.time + TRAP_LIFE });
    this.log('trapLaid', `${p.name} laid a trap`, 'info', [p.id], p.pos);
  }

  /** Whether p sees a trap: their own always, and someone else's from close by. */
  seesTrap(this: Sim, p: Player, t: Trap): boolean {
    return t.owner === p.id || within(p.pos, t.pos, TRAP_SIGHT + TRAP_SIGHT_RANK * p.skills.sight);
  }

  /** Whether a trap would catch p: not whoever laid it, a ghost, someone who rides or jumps over it, or someone who was stunned a moment ago. */
  catches(this: Sim, t: Trap, p: Player): boolean {
    return t.owner !== p.id && !p.ride && p.jumpY <= TRAP_JUMP && this.canBeStunned(p) && dist(p.pos, t.pos) <= TRAP_RADIUS;
  }

  stepTraps(this: Sim) {
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const t = this.traps[i];
      if (this.time >= t.until) this.traps.splice(i, 1);
      if (this.time >= t.until || this.time < t.armedAt) continue;
      const q = this.players.find((p) => this.catches(t, p));
      if (!q) continue;
      this.traps.splice(i, 1);
      q.pos = { ...t.pos };
      this.holdStill(q, TRAP_STUN);
      q.trapped = true;
      const by = this.player(t.owner);
      this.log('trapped', `${q.name} stepped into ${by ? `${by.name}'s` : 'a'} trap`, 'bad', by ? [q.id, by.id] : [q.id], t.pos);
    }
  }
}
