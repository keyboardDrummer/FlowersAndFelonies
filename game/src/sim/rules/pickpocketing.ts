/** Pickpocketing. */
import {
  dist,
  fromHeading,
  len,
  sub,
} from '../math';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { VIEW_COS } from './sneaking';
import type { Player } from './types';

/**
 * Sneak up behind someone who does not see you and hold E for STEAL_SECONDS to take some of
 * their coins. You have to stay close, in their blind spot and unseen by them all
 * that time (who else sees you does not matter), but you may walk along with them. They only
 * notice STEAL_NOTICE_SECONDS later, and are not told who it was.
 */
export const STEAL_RANGE = 1.9;
export const STEAL_SECONDS = 2;
export const STEAL_NOTICE_SECONDS = 2;
/** Taken of the coins: this share, within these bounds, and never more than there is. */
export const STEAL_SHARE = 0.1;
export const STEAL_MIN = 10;
export const STEAL_MAX = 50;
/** After a theft, nobody can steal from the same player again for this long. */
export const STEAL_COOLDOWN = 60;
/** What a theft takes of this much. A zone where risky games pay more multiplies the share and its bounds. */
export const loot = (have: number, times = 1) =>
  Math.max(0, Math.min(have, STEAL_MAX * times, Math.max(STEAL_MIN * times, Math.round(have * STEAL_SHARE * times))));

export class PickpocketRules extends OnSim {
  /** Who picked a pocket and still holds E (by player id): that press does nothing else. */
  readonly robbing = new Set<number>();

  /** Whether p is in q's blind spot, close enough to reach their pockets. */
  atPockets(this: Sim, p: Player, q: Player): boolean {
    const rel = sub(p.pos, q.pos);
    const d = len(rel);
    const f = fromHeading(q.facing);
    return d <= STEAL_RANGE && rel.x * f.x + rel.z * f.z < VIEW_COS * d;
  }

  /** Why p cannot steal from q, whose back they are at; null when they can. */
  stealProblem(this: Sim, p: Player, q: Player): string | null {
    if (p.hideWidth === null) return 'you have to sneak';
    if (this.canSeePlayer(q, p)) return 'they know you are there';
    if (q.robbed) return 'they were stolen from just now';
    return loot(q.coins) > 0 ? null : 'they have nothing to steal';
  }

  /** The player whose pockets p is at, if any (one they can steal from first), and what stops them from stealing. */
  stealMark(this: Sim, p: Player): { victim: Player; problem: string | null } | undefined {
    if (p.ghost || p.ride || p.pickTarget !== null) return undefined;
    // What else E does here goes first.
    if (this.usableTotem(p) || this.servable(p) || this.takeableCrown(p)) return undefined;
    let best: { victim: Player; problem: string | null } | undefined;
    for (const q of this.players) {
      if (q === p || q.ghost || this.aloft(q) || !this.atPockets(p, q)) continue;
      const problem = this.stealProblem(p, q);
      if (!best || (best.problem && !problem) || (!best.problem === !problem && dist(p.pos, q.pos) < dist(p.pos, best.victim.pos)))
        best = { victim: q, problem };
    }
    return best;
  }

  canSteal(this: Sim, p: Player): boolean {
    const m = this.stealMark(p);
    return !!m && !m.problem;
  }

  /** How far along picking a pocket is, 0..1. */
  stealProgress(this: Sim, p: Player): number {
    const s = p.steal;
    return s ? Math.max(0, Math.min(1, (this.time - s.start) / Math.max(0.01, s.end - s.start))) : 0;
  }

  /** E is held: goes on picking a pocket, or starts. False when there is none to pick. */
  steal(this: Sim, p: Player): boolean {
    const times = this.world.zone.multiplier.competitiveRisky;
    if (this.robbing.has(p.id)) return true;
    // Bots do not steal; they may hold E for something else with someone right in front of them.
    if (p.ghost || p.ride || !p.isHuman) return false;
    if (!p.steal) {
      const m = this.stealMark(p);
      if (!m || m.problem) return false;
      p.steal = { victim: m.victim.id, start: this.time, end: this.time + STEAL_SECONDS };
      return true;
    }
    const q = this.player(p.steal.victim);
    if (!q || q.ghost || !this.atPockets(p, q) || this.stealProblem(p, q)) return false;
    if (this.time < p.steal.end) return true;
    p.steal = null;
    this.robbing.add(p.id);
    const coins = loot(q.coins, times);
    q.coins -= coins;
    p.coins += coins;
    q.robbed = { at: this.time, coins, noticed: false };
    this.log('steal', `${p.name} stole ${coins} coins from ${q.name}`, 'good', [p.id], p.pos);
    return true;
  }

  /** Someone stolen from notices a little later, and can be stolen from again after a while. */
  stepRobbed(this: Sim, p: Player) {
    const r = p.robbed;
    if (!r) return;
    if (!r.noticed && this.time >= r.at + STEAL_NOTICE_SECONDS) {
      r.noticed = true;
      this.log('robbed', `${p.name} was stolen from! −${r.coins} coins`, 'bad', [p.id], p.pos);
    }
    if (this.time >= r.at + STEAL_COOLDOWN) p.robbed = null;
  }
}
