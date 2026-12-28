/** Nobility (it was the survival quest, and still is in the code). */
import { within } from '../math';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { Totem } from './totems';
import type { Player } from './types';

/**
 * Nobility is entered as a group: someone starts it at a nobility totem, and when the gathering countdown runs out everyone alive and
 * without a quest who stands within SURVIVAL_RANGE of the totem is in. For as long as they live, the nobles tax everyone around them and
 * share what comes in equally. They cannot sneak, and everyone always sees where they are. Whoever kills one takes twice what they collected.
 * It makes no new coins: a noble with nobody around earns nothing.
 */
export const SURVIVAL_SECONDS = 300;
export const SURVIVAL_GATHER_SECONDS = 15;
/** The call for nobility is heard this far away. */
export const SURVIVAL_CALL_RANGE = 70;
/** Who stands this close to the totem when the countdown runs out is in the group. */
export const SURVIVAL_RANGE = 6;
/** This often, everyone within SURVIVAL_TAX_RANGE of a noble pays the group up to SURVIVAL_PAY coins: once, however many nobles are close. */
export const SURVIVAL_PAY_INTERVAL = 5;
export const SURVIVAL_PAY = 10;
export const SURVIVAL_TAX_RANGE = 70;
/**
 * Whoever kills a noble takes this many times what the taxes brought them so far, as far as they have it, unless they are a member of the
 * same group. More than once, so that dying as a noble always costs more than it won.
 */
export const SURVIVAL_BOUNTY = 2;
/** A nobility totem comes back somewhere else this long after its nobles set out. */
export const SURVIVAL_TOTEM_RESPAWN = 120;

export class SurvivalRules extends OnSim {
  /** The living members of a group of nobles. */
  survivors(this: Sim, group: string): Player[] {
    return this.players.filter((q) => !q.ghost && q.quest?.kind === 'survival' && q.quest.group === group);
  }

  /** The living members of p's group of nobles, p included; empty if p is no noble. */
  survivalGroup(this: Sim, p: Player): Player[] {
    const g = p.quest?.kind === 'survival' ? p.quest.group : undefined;
    return g === undefined ? [] : this.survivors(g);
  }

  /** What killing this noble takes from them, on top of anything else: twice what they won so far, or all they have. */
  bountyOn(this: Sim, q: Player): number {
    return q.quest?.kind === 'survival' ? Math.min(q.coins, SURVIVAL_BOUNTY * q.quest.count) : 0;
  }

  /** Whether everyone can see where q is: always, for a noble. */
  isRevealed(this: Sim, q: Player): boolean {
    return q.quest?.kind === 'survival' && !q.ghost;
  }

  /** Someone starts the gathering at a nobility totem: whoever stands close when it runs out is in. */
  startGathering(this: Sim, p: Player, t: Totem) {
    t.gatherUntil = this.time + SURVIVAL_GATHER_SECONDS;
    t.gatherBy = p.id;
    p.pickTarget = null;
    p.pickProgress = 0;
    this.log('gather', `${p.name} seeks nobility: stand close to the totem to be a noble too, in ${SURVIVAL_GATHER_SECONDS} s`, 'info', [p.id], t.pos);
  }

  /** Starts the nobility whose gathering ran out. */
  stepGatherings(this: Sim) {
    for (const t of this.totems) {
      if (t.gatherUntil === undefined || this.time < t.gatherUntil) continue;
      const members = this.players.filter((q) => !q.ghost && !q.bones && !q.quest && !this.aloft(q) && within(q.pos, t.pos, SURVIVAL_RANGE));
      t.gatherUntil = undefined;
      t.gatherBy = undefined;
      if (!members.length) {
        this.log('gather', 'Nobody was at the nobility totem in time', 'info', [], t.pos);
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
        };
      }
      const names = members.map((q) => q.name).join(', ');
      this.log(
        'survival',
        `Nobility! ${names} tax${members.length === 1 ? 'es' : ''} everyone around for ${SURVIVAL_SECONDS / 60} minutes: whoever kills a noble takes twice what they collected`,
        'bad',
        members.map((q) => q.id),
        t.pos,
      );
      this.relocateTotem(t, SURVIVAL_TOTEM_RESPAWN);
    }
  }

  /** Who pays taxes to these nobles right now: everyone with coins close to any of them. Not the dead, nor who is up in a zeppelin or in another zone. */
  taxpayers(this: Sim, nobles: readonly Player[]): Player[] {
    if (!nobles.length) return [];
    return this.players.filter(
      (q) =>
        q.coins > 0 && !q.ghost && !q.bones && !nobles.includes(q) && !this.aloft(q) &&
        nobles.some((n) => within(n.pos, q.pos, SURVIVAL_TAX_RANGE) && this.world.regionOf(n.pos) === this.world.regionOf(q.pos)),
    );
  }

  /** What p pays the nobles around at the next taxes. */
  taxOn(this: Sim, p: Player): number {
    const groups = new Set(this.players.flatMap((q) => (q !== p && !q.ghost && q.quest?.kind === 'survival' ? [q.quest.group!] : [])));
    let due = 0;
    for (const g of groups) if (this.taxpayers(this.survivors(g)).includes(p)) due += this.payAt(p.pos).survival;
    return Math.min(due, p.coins);
  }

  /** Now and then the nobles collect taxes, for the whole group at once, and share them equally. */
  stepSurvival(this: Sim, p: Player) {
    const due = p.quest!.payAt;
    if (due === undefined || this.time < due) return;
    const nobles = this.survivalGroup(p);
    // Coins go round the nobles one by one, so that nobody gets more than one more than another.
    let turn = nobles.indexOf(p);
    for (const q of this.taxpayers(nobles)) {
      for (let coins = Math.min(q.coins, this.payAt(q.pos).survival); coins > 0; coins--, turn++) {
        const n = nobles[turn % nobles.length];
        n.quest!.count += this.takeCoins(q, n, 1);
      }
    }
    for (const n of nobles) n.quest!.payAt = due + SURVIVAL_PAY_INTERVAL;
  }
}
