/** Revenge on a killer, and the compasses to a foe. */
import { dist, Vec2 } from '../math';
import type { Sim } from '../sim';
import { SENSE_COST } from '../skills';
import {
  Weapon,
  WEAPON_LIFE,
  WEAPONS,
  weaponWithArticle,
} from '../weapons';
import { OnSim } from './onSim';
import type { Totem } from './totems';
import type { Player } from './types';

/**
 * A ghost who was killed can take revenge: at a judge totem it comes back to life
 * with a revenge quest on its killer, who is the only one it earns for. Sixth sense
 * (Q) then points to the killer for a while. Killing them pays a big reward, and
 * nobody gets revenge for a revenge kill, nor on a devil: hunting players is what their quest is about, and they would soon have all
 * their victims after them. A devil gets none on the angel who killed it either: stopping devils is what an angel's quest is about.
 * Judge totems belong to the ghost world: only ghosts see them, they are fewer than
 * devil totems (see TOTEM_COUNTS), and they have no charges: they never run out or move.
 */
export const REVENGE_SECONDS = 300;
/** What it takes from the killer, at most: as much as a duel. */
export const REVENGE_REWARD = 150;
/** Or this many times what the crates were worth that they killed for, if that is more. Bots get about half of the killers, so below 2 a full wagon would be worth the risk. */
export const ROBBERY_FINE = 2;
/** How long the Sixth sense compass to your killer lasts. */
export const REVENGE_COMPASS_SECONDS = 8;

/**
 * Whoever could have taken revenge but comes back at a revival totem leaves it to others: a law totem stands there for this long
 * (seconds). The first of the living to use it is on the same quest as the avenger would have been, as the police. It is not for
 * the killer, nor for the victim, who had their chance.
 */
export const LAW_TOTEM_SECONDS = 180;

export class RevengeRules extends OnSim {
  /** The victim came back without revenge: their killer is up for whoever finds this. */
  placeLawTotem(this: Sim, victim: Player, killer: Player, near: Vec2) {
    const pos = this.world.findLand(this.rng, near, 2.5, 5);
    // (Killed again meanwhile: one totem for each victim.)
    this.dropLawTotems((t) => t.law!.victim === victim.id);
    this.totems.push({ id: this.nextTotemId++, kind: 'law', pos, readyAt: this.time, charges: 1, law: { foe: killer.id, victim: victim.id, until: this.time + LAW_TOTEM_SECONDS, ...(victim.robbedOf ? { robbedOf: victim.robbedOf } : {}) } });
    this.log('law', `${victim.name} left their revenge on ${killer.name} to the law: a law totem stands where they came back`, 'info', [victim.id, killer.id], pos);
  }

  private dropLawTotems(this: Sim, which: (t: Totem) => boolean) {
    for (let i = this.totems.length - 1; i >= 0; i--) if (this.totems[i].kind === 'law' && which(this.totems[i])) this.totems.splice(i, 1);
  }

  /** Law totems go after a while, or when the killer leaves the game. */
  stepLaw(this: Sim) {
    this.dropLawTotems((t) => t.law!.until <= this.time || !this.player(t.law!.foe));
  }

  /** Whether p can take the law into their hands at this totem. */
  canEnforce(this: Sim, p: Player, t: Totem): boolean {
    return !!t.law && !p.ghost && p.id !== t.law.foe && p.id !== t.law.victim;
  }

  /** Someone takes the quest of a law totem: from now on they are after the killer. */
  enforce(this: Sim, p: Player, t: Totem) {
    const killer = this.player(t.law!.foe);
    if (!killer) return;
    p.pickTarget = null;
    p.pickProgress = 0;
    const gift = this.goAfter(p, killer, t.law!.robbedOf, t.law!.victim);
    this.log('revenge', `${p.name} is after ${killer.name} for killing ${this.player(t.law!.victim)?.name ?? 'someone'}${gift}`, 'bad', [p.id, killer.id], t.pos);
    this.dropLawTotems((x) => x === t);
  }

  /** Sends p after a killer, with a first glimpse of where they are, and a weapon if they have none. Returns the log's tail. */
  goAfter(this: Sim, p: Player, killer: Player, robbedOf?: number, law?: number): string {
    p.quest = { kind: 'revenge', until: this.time + REVENGE_SECONDS, count: 0, foe: killer.id, compassUntil: this.time + REVENGE_COMPASS_SECONDS };
    if (robbedOf) p.quest.robbedOf = robbedOf;
    if (law !== undefined) p.quest.law = law;
    return this.giveRevengeWeapon(p);
  }

  /** What killing a killer takes from them here, at most: more if they killed for crates of this worth. */
  revengePay(this: Sim, at: Vec2, robbedOf = 0): number {
    return Math.max(this.payAt(at).revenge, ROBBERY_FINE * robbedOf);
  }

  /** Whether a ghost can take revenge: it was killed, and its killer is still in the game. */
  canTakeRevenge(this: Sim, p: Player): boolean {
    return p.ghost && p.revengeOn !== null && !!this.player(p.revengeOn);
  }

  /**
   * Someone empty-handed who swears revenge at a judge totem, or takes a law totem's quest, is given a weapon to kill with: any but the shield,
   * at random. (Devil and angel totems give nothing: bring your own.) Returns the log's tail.
   */
  giveRevengeWeapon(this: Sim, p: Player): string {
    if (p.carried !== null) return '';
    const id: Weapon = this.rng.pick(WEAPONS.filter((w) => w.id !== 'shield')).id;
    p.carried = id;
    p.carriedUntil = this.time + WEAPON_LIFE;
    p.item = id;
    p.action = null;
    p.combo = null;
    return `, and was given ${weaponWithArticle(id)}`;
  }

  /** The killer a player's revenge is on, if they are on one and the killer is still in the game. */
  revengeFoe(this: Sim, p: Player): Player | undefined {
    return p.quest?.kind === 'revenge' && p.quest.foe !== undefined ? this.player(p.quest.foe) : undefined;
  }

  /** The players on a revenge against p right now: p killed them, or someone whose law totem they took. */
  avengersOn(this: Sim, p: Player): Player[] {
    return this.players.filter((q) => q.quest?.kind === 'revenge' && q.quest.foe === p.id && !q.ghost);
  }

  /** The foes whose compass shows right now: your killer on a revenge, your opponent in a duel, the target of a kill contract. */
  foeCompasses(this: Sim, p: Player): { foe: Player; kind: 'revenge' | 'duel' | 'devil' | 'mark' }[] {
    const out: { foe: Player; kind: 'revenge' | 'duel' | 'devil' | 'mark' }[] = [];
    const killer = (p.quest?.compassUntil ?? 0) > this.time ? this.revengeFoe(p) : undefined;
    if (killer) out.push({ foe: killer, kind: 'revenge' });
    const opponent = (p.duel?.compassUntil ?? 0) > this.time ? this.duelFoe(p) : undefined;
    if (opponent && opponent !== killer) out.push({ foe: opponent, kind: 'duel' });
    const devil = this.sensedDevil(p);
    if (devil && devil !== killer && devil !== opponent) out.push({ foe: devil, kind: 'devil' });
    const mark = p.markSense && p.markSense.until > this.time ? this.player(p.markSense.id) : undefined;
    if (mark && !out.some((c) => c.foe === mark)) out.push({ foe: mark, kind: 'mark' });
    return out;
  }

  /** The foe whose compass shows right now (the killer first, if both show). */
  foeCompass(this: Sim, p: Player): Player | undefined {
    return this.foeCompasses(p)[0]?.foe;
  }

  /**
   * On a revenge, Sixth sense points to the killer for a while, wherever they are. On a kill contract another player made,
   * to its target (the nearest living one, if there are more).
   */
  senseKiller(this: Sim, p: Player) {
    const marks = p.quest?.kind === 'revenge' ? [] : this.marksOf(p).filter((q) => !q.ghost);
    if ((p.quest?.kind !== 'revenge' && !marks.length) || p.senseEnergy < SENSE_COST.revenge) return;
    p.senseEnergy -= SENSE_COST.revenge;
    if (marks.length) {
      p.markSense = { id: marks.reduce((a, b) => (dist(p.pos, b.pos) < dist(p.pos, a.pos) ? b : a)).id, until: this.time + REVENGE_COMPASS_SECONDS };
      return;
    }
    if (!p.quest) return;
    p.quest.compassUntil = this.time + REVENGE_COMPASS_SECONDS;
  }
}
