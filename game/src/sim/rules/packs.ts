/**
 * Packs of devils, in a zone at war (see `war` in ../zones.ts).
 *
 * There a devil's quest is taken together, like a survival: someone calls at a devil totem, and whoever stands close to it when the
 * countdown runs out is in the pack. Its members are paid for killing anyone but each other, and they divide what they get for
 * the buildings they bring down. People and shops are found together in villages, so that is where a pack goes: nothing else
 * makes villages raid each other. Whoever kills without a pack earns nothing by it, and their victim may take revenge.
 */
import { within } from '../math';
import type { Shack } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { SURVIVAL_RANGE } from './survival';
import type { Totem } from './totems';
import type { Player } from './types';

/** How long a pack has: longer than a devil alone, since it has to walk to a village together. */
export const PACK_SECONDS = 120;
/** How long they wait at the totem for whoever wants to come, and how far away their call is heard. */
export const PACK_GATHER_SECONDS = 25;
export const PACK_CALL_RANGE = 100;
/** A devil totem comes back somewhere else this long after its pack set out. */
export const PACK_TOTEM_RESPAWN = 60;

export class PackRules extends OnSim {
  /** The living members of p's pack, p included; empty if p is not in one. */
  packOf(this: Sim, p: Player): Player[] {
    return p.quest?.kind === 'devil' && p.quest.group !== undefined ? this.players.filter((q) => !q.ghost && this.samePack(p, q)) : [];
  }

  /** Whether these two are devils of the same pack. */
  samePack(this: Sim, p: Player, q: Player): boolean {
    return p.quest?.kind === 'devil' && q.quest?.kind === 'devil' && p.quest.group !== undefined && p.quest.group === q.quest.group;
  }

  /** Someone calls for a pack at a devil totem: whoever stands close when it runs out is in. */
  callPack(this: Sim, p: Player, t: Totem) {
    t.gatherUntil = this.time + PACK_GATHER_SECONDS;
    t.gatherBy = p.id;
    p.pickTarget = null;
    p.pickProgress = 0;
    this.log('gather', `${p.name} calls for a pack of devils: stand close to the totem to join, it sets out in ${PACK_GATHER_SECONDS} s`, 'bad', [p.id], t.pos);
  }

  /** The countdown at a devil totem ran out: whoever is there is a devil now. */
  startPack(this: Sim, t: Totem) {
    const members = this.players.filter((q) => !q.ghost && !q.quest && !this.aloft(q) && within(q.pos, t.pos, SURVIVAL_RANGE));
    t.gatherUntil = undefined;
    t.gatherBy = undefined;
    if (!members.length) {
      this.log('gather', 'Nobody was at the devil totem when the pack was to set out', 'info', [], t.pos);
      return;
    }
    const group = `${t.id}@${this.time.toFixed(2)}`;
    for (const q of members) q.quest = { kind: 'devil', until: this.time + PACK_SECONDS, count: 0, group };
    const names = members.map((q) => q.name).join(', ');
    this.log('pack', members.length > 1 ? `A pack of ${members.length} devils is out: ${names}` : `${names} is out as a devil, alone`, 'bad', members.map((q) => q.id), t.pos);
    this.relocateTotem(t, PACK_TOTEM_RESPAWN);
  }

  /**
   * Pays a devil for bringing down a building; returns what they got. A pack divides it, so that a big one does not make more new
   * coins than the building cost, and gets nothing for one that belongs to a member.
   */
  payWreck(this: Sim, by: Player, s: Shack, pay: number): number {
    const pack = this.packOf(by);
    if (pack.some((q) => q.id === s.owner)) return 0;
    if (!pack.length) {
      this.award(by, pay);
      return pay;
    }
    const share = Math.floor(pay / pack.length);
    if (share) for (const q of pack) this.award(q, share);
    return share;
  }
}
