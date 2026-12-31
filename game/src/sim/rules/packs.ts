/**
 * Packs of devils: a devil totem takes everyone who stands at it.
 *
 * The moment someone presses E there, all who stand in its ring are devils together. There is no countdown: anyone can press at any
 * time, so a group only sets out as one if all of them want to, and wait for each other. Its members are paid for killing anyone but
 * each other, and they divide what they get for the buildings they bring down, but for their own. People and shops are found
 * together in villages, so that is where a pack goes: nothing else makes villages raid each other.
 */
import { within } from '../math';
import type { Shack } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import { DEVIL_QUEST_SECONDS, QUEST_TOTEM_RESPAWN, Totem } from './totems';
import type { Player } from './types';

/** Who stands this close to a devil totem when someone uses it is in the pack (meters). */
export const PACK_RANGE = 4;
/** How long a devil's quest lasts in a zone at war (see `war` in ../zones.ts): longer than elsewhere, for the walk to a village. */
export const PACK_SECONDS = 120;
/** A devil totem comes back somewhere else this long after its pack set out, in a zone at war. */
export const PACK_TOTEM_RESPAWN = 60;
/** The news that a pack set out goes this far (meters). */
export const PACK_NEWS_RANGE = 100;

export class PackRules extends OnSim {
  /** The living members of p's pack, p included; empty if p is not in one. */
  packOf(this: Sim, p: Player): Player[] {
    return p.quest?.kind === 'devil' && p.quest.group !== undefined ? this.players.filter((q) => !q.ghost && this.samePack(p, q)) : [];
  }

  /** Whether these two are devils of the same pack. */
  samePack(this: Sim, p: Player, q: Player): boolean {
    return p.quest?.kind === 'devil' && q.quest?.kind === 'devil' && p.quest.group !== undefined && p.quest.group === q.quest.group;
  }

  /** Who stands at a devil totem, and would be in the pack if someone used it now. */
  packWaiting(this: Sim, t: Totem): Player[] {
    if (t.kind !== 'devil' || t.readyAt > this.time) return [];
    return this.players.filter((q) => !q.ghost && !q.bones && !q.quest && !q.ride && within(q.pos, t.pos, PACK_RANGE));
  }

  /** p uses a devil totem: whoever stands there is a devil now. */
  startPack(this: Sim, p: Player, t: Totem) {
    const { war } = this.world.zoneAt(t.pos);
    const members = [p, ...this.packWaiting(t).filter((q) => q !== p)];
    const group = `${t.id}@${this.time.toFixed(2)}`;
    for (const q of members) {
      q.quest = { kind: 'devil', until: this.time + (war ? PACK_SECONDS : DEVIL_QUEST_SECONDS), count: 0, group };
      q.pickTarget = null;
      q.pickProgress = 0;
      q.seek = null;
    }
    if (members.length > 1) this.log('pack', `A pack of ${members.length} devils is out: ${members.map((q) => q.name).join(', ')}`, 'bad', members.map((q) => q.id), t.pos);
    else this.log('quest', `${p.name} took the devil's quest: every kill takes coins`, 'bad', [p.id], t.pos);
    this.relocateTotem(t, war ? PACK_TOTEM_RESPAWN : QUEST_TOTEM_RESPAWN);
  }

  /**
   * Pays a devil for bringing down a building; returns what they got. A pack divides it, so that a big one does not make more new
   * coins than the building cost, and gets nothing for one that belongs to a member.
   */
  payWreck(this: Sim, by: Player, s: Shack, pay: number): number {
    const pack = this.packOf(by);
    if (pack.some((q) => q.id === s.owner)) return 0;
    if (!pack.length) {
      this.award(by, pay, 'loot');
      return pay;
    }
    const share = Math.floor(pay / pack.length);
    if (share) for (const q of pack) this.award(q, share, 'loot');
    return share;
  }
}
