/** The survival quest. */
import { within } from '../math';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { Totem } from './totems';
import type { Player } from './types';

/**
 * A survival is entered as a group: someone starts it at a survival totem, and
 * when the gathering countdown runs out everyone alive and without a quest who
 * stands within SURVIVAL_RANGE of the totem is in. For as long as they stay
 * alive the members earn coins; everyone else earns a big bounty for killing
 * one. Every so often the survivors light up for all to see, so they can be hunted.
 */
export const SURVIVAL_SECONDS = 300;
export const SURVIVAL_GATHER_SECONDS = 15;
/** The call for a survival is heard this far away. */
export const SURVIVAL_CALL_RANGE = 70;
/** Who stands this close to the totem when the countdown runs out is in the group. */
export const SURVIVAL_RANGE = 6;
/** Every member alive is paid SURVIVAL_PAY this often. */
export const SURVIVAL_PAY_INTERVAL = 10;
export const SURVIVAL_PAY = 10;
/**
 * Whoever kills a survivor takes what the survival has paid them so far, up to this many coins, unless they are a member of the same group.
 * So a survivor can lose what they won, but not more: otherwise hiding from everyone would cost coins on average.
 */
export const SURVIVAL_BOUNTY = 120;
/** Survivors light up for everyone this often, for this long (and once at the start). */
export const SURVIVAL_REVEAL_INTERVAL = 45;
export const SURVIVAL_REVEAL_SECONDS = 6;
/** A survival totem comes back somewhere else this long after its survival started. */
export const SURVIVAL_TOTEM_RESPAWN = 120;

export class SurvivalRules extends OnSim {
  /** The living members of a survival group. */
  survivors(this: Sim, group: string): Player[] {
    return this.players.filter((q) => !q.ghost && q.quest?.kind === 'survival' && q.quest.group === group);
  }

  /** The living members of p's survival group, p included; empty if p is not on a survival. */
  survivalGroup(this: Sim, p: Player): Player[] {
    const g = p.quest?.kind === 'survival' ? p.quest.group : undefined;
    return g === undefined ? [] : this.survivors(g);
  }

  /** What killing this survivor takes from them, on top of anything else: what they won so far, up to the most it can be. */
  bountyOn(this: Sim, q: Player): number {
    return q.quest?.kind === 'survival' ? Math.min(this.pay.bounty, q.quest.count) : 0;
  }

  /** Whether everyone can see where this survivor is right now. */
  isRevealed(this: Sim, q: Player): boolean {
    return q.quest?.kind === 'survival' && !q.ghost && (q.quest.revealUntil ?? 0) > this.time;
  }

  /** Someone starts the gathering at a survival totem: whoever stands close when it runs out is in. */
  startGathering(this: Sim, p: Player, t: Totem) {
    t.gatherUntil = this.time + SURVIVAL_GATHER_SECONDS;
    t.gatherBy = p.id;
    p.pickTarget = null;
    p.pickProgress = 0;
    this.log('gather', `${p.name} calls for a survival: stand close to the totem to join, it starts in ${SURVIVAL_GATHER_SECONDS} s`, 'info', [p.id], t.pos);
  }

  /** Starts the survivals, and the packs of devils, whose gathering ran out. */
  stepGatherings(this: Sim) {
    for (const t of this.totems) {
      if (t.gatherUntil === undefined || this.time < t.gatherUntil) continue;
      if (t.kind === 'devil') {
        this.startPack(t);
        continue;
      }
      const members = this.players.filter((q) => !q.ghost && !q.quest && !this.aloft(q) && within(q.pos, t.pos, SURVIVAL_RANGE));
      t.gatherUntil = undefined;
      t.gatherBy = undefined;
      if (!members.length) {
        this.log('gather', 'Nobody was at the survival totem when the survival started', 'info', [], t.pos);
        continue;
      }
      const group = `${t.id}@${this.time.toFixed(2)}`;
      for (const q of members) {
        q.quest = {
          kind: 'survival',
          until: this.time + SURVIVAL_SECONDS,
          count: 0,
          group,
          payAt: this.time + SURVIVAL_PAY_INTERVAL,
          revealUntil: this.time + SURVIVAL_REVEAL_SECONDS,
          revealAt: this.time + SURVIVAL_REVEAL_INTERVAL,
        };
      }
      const names = members.map((q) => q.name).join(', ');
      this.log(
        'survival',
        `Survival! ${names} must stay alive for ${SURVIVAL_SECONDS / 60} minutes: whoever kills one takes what they won, up to ${this.pay.bounty}`,
        'bad',
        members.map((q) => q.id),
        t.pos,
      );
      this.relocateTotem(t, SURVIVAL_TOTEM_RESPAWN);
    }
  }

  /** A survivor alive is paid now and then, and lights up for everyone now and then. */
  stepSurvival(this: Sim, p: Player) {
    const q = p.quest!;
    if (q.payAt !== undefined && this.time >= q.payAt) {
      q.payAt += SURVIVAL_PAY_INTERVAL;
      q.count += this.pay.survival;
      this.award(p, this.pay.survival);
    }
    if (q.revealAt !== undefined && this.time >= q.revealAt) {
      q.revealAt += SURVIVAL_REVEAL_INTERVAL;
      q.revealUntil = this.time + SURVIVAL_REVEAL_SECONDS;
      this.log('reveal', `${p.name} lights up: a survivor is here`, 'info', [p.id], p.pos);
    }
  }
}
