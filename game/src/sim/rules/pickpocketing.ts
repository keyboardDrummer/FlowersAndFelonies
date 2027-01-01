/** Pickpocketing. */
import {
  dist,
  fromHeading,
  len,
  sub,
  within,
} from '../math';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { SPOT_GRACE, VIEW_COS } from './sneaking';
import type { Player } from './types';

/**
 * Only for who has the quest of a thief totem (see totems.ts): a zone without those has no thieves.
 * Sneak up behind someone who does not see you and hold E for STEAL_SECONDS to take some of
 * their coins. You have to stay close, in their blind spot and unseen by them all
 * that time (who else sees you does not matter), but you may walk along with them.
 * For the last STEAL_ALERT_SECONDS they are warned that someone is at their pockets: whoever turns around
 * in time catches the thief. So it mostly works on people who are away, or busy in a menu.
 * Otherwise they notice STEAL_NOTICE_SECONDS after the theft, and are not told who it was.
 */
export const STEAL_RANGE = 1.9;
export const STEAL_SECONDS = 2.5;
/** Short on purpose: enough to turn around for someone who pays attention, and easy to miss for anyone else. */
export const STEAL_ALERT_SECONDS = 1.5;
/** Whoever is caught at it stays seen by their victim for this long, sneaking or not, and cannot try them again meanwhile. */
export const STEAL_CAUGHT_SECONDS = 10;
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
    return d <= STEAL_RANGE && rel.x * f.x + rel.z * f.z < VIEW_COS * d && !this.wallBetween(p.pos, q.pos);
  }

  /** Why p cannot steal from q, whose back they are at; null when they can. */
  stealProblem(this: Sim, p: Player, q: Player): string | null {
    if (p.quest?.kind !== 'thief') return 'you need the quest of a thief totem';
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
      if (q === p || q.ghost || q.bones || this.aloft(q) || !this.atPockets(p, q)) continue;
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

  /** Whether someone is at p's pockets, far enough along for p to feel it: time to turn around. */
  feelsThief(this: Sim, p: Player): boolean {
    return this.players.some((q) => q.steal?.victim === p.id && this.time >= q.steal.end - STEAL_ALERT_SECONDS);
  }

  /** Whether q caught p at their pockets just now. */
  caughtStealing(this: Sim, p: Player, q: Player): boolean {
    return (q.spotted[p.id] ?? -Infinity) > this.time + SPOT_GRACE;
  }

  /** E is held: goes on picking a pocket, or starts. False when there is none to pick. */
  steal(this: Sim, p: Player): boolean {
    const times = this.world.zoneAt(p.pos).multiplier.competitiveRisky;
    if (this.robbing.has(p.id)) return true;
    if (p.ghost || p.ride || !(p.isHuman || p.input.pickpocket)) return false;
    if (!p.steal) {
      const m = this.stealMark(p);
      if (!m || m.problem) return false;
      p.steal = { victim: m.victim.id, start: this.time, end: this.time + STEAL_SECONDS };
      return true;
    }
    const q = this.player(p.steal.victim);
    if (!q || q.ghost) return false;
    if (p.steal.alerted && within(p.pos, q.pos, STEAL_RANGE) && this.inView(q, p.pos)) {
      q.spotted[p.id] = this.time + STEAL_CAUGHT_SECONDS;
      this.log('stealCaught', `${q.name} caught ${p.name} trying to steal`, 'info', [q.id, p.id], q.pos);
      return false;
    }
    if (!this.atPockets(p, q) || this.stealProblem(p, q)) return false;
    if (!p.steal.alerted && this.time >= p.steal.end - STEAL_ALERT_SECONDS) {
      p.steal.alerted = true;
      this.log('stealAlert', `Someone is at ${q.name}'s pockets`, 'bad', [q.id], q.pos);
    }
    if (this.time < p.steal.end) return true;
    p.steal = null;
    this.robbing.add(p.id);
    const coins = this.takeCoins(q, p, loot(q.coins, times), true);
    if (p.quest?.kind === 'thief') p.quest.count += coins;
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
