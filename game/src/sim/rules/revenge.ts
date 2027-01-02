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
/** What it takes from the killer, at most, in any zone. Killing must cost more than it can earn: a kill contract pays 150, and about half of the killers are punished. */
export const REVENGE_REWARD = 300;
/** Or this many times what the crates were worth that they killed for, if that is more; and as much of what someone stole. Bots get about half of the killers, so below 2 a full wagon would be worth the risk. */
export const ROBBERY_FINE = 2;
/** How long the Sixth sense compass to your killer lasts. */
export const REVENGE_COMPASS_SECONDS = 8;

/**
 * Whoever kills someone who may take revenge for it (but for a noble), or steals without the quest of a thief totem, breaks the law. They can be
 * punished for it for this long (seconds), each crime by itself. At a law totem anyone who broke no law takes a quest to hunt all who did:
 * killing one takes the fine for their oldest crime out of their pocket, and that one is settled. Who did more has to be killed again.
 */
export const WANTED_SECONDS = 600;
/** The quest of a law totem lasts this long (seconds). The totem stays where it is, for whoever wants to help. */
export const LAW_QUEST_SECONDS = 300;

export class RevengeRules extends OnSim {
  /** p broke the law: it can be punished for that from now on. */
  breakLaw(this: Sim, p: Player, victim: Player, fine: number) {
    (p.crimes ??= []).push({ fine, until: this.time + WANTED_SECONDS, victim: victim.id });
    this.log('law', `${p.name} broke the law`, 'bad', [p.id], p.pos);
    // An outlaw cannot serve the law.
    if (p.quest?.kind === 'law') this.endQuest(p);
  }

  /** Crimes are forgotten after a while. */
  stepLaw(this: Sim) {
    for (const p of this.players) if (p.crimes?.some((c) => c.until <= this.time)) p.crimes = p.crimes.filter((c) => c.until > this.time);
  }

  /** Whether p is wanted by the law. */
  isOutlaw(p: Player): boolean {
    return !!p.crimes?.length;
  }

  /** What the law takes for killing p now: the fine for their oldest crime, as far as they have it. */
  fineOn(p: Player): number {
    return Math.max(0, Math.min(p.coins, p.crimes?.[0]?.fine ?? 0));
  }

  /** The victim of a crime punished p for it. */
  settleCrime(p: Player, victim: Player) {
    const i = p.crimes?.findIndex((c) => c.victim === victim.id) ?? -1;
    if (i >= 0) p.crimes!.splice(i, 1);
  }

  /** Those who can be punished now, the closest to p first. */
  outlaws(this: Sim, p: Player): Player[] {
    return this.players.filter((q) => q !== p && !q.ghost && this.isOutlaw(q)).sort((a, b) => dist(p.pos, a.pos) - dist(p.pos, b.pos));
  }

  /** Whether p can take the quest of a law totem: it broke no law itself, and someone else did. */
  canEnforce(this: Sim, p: Player): boolean {
    return !p.ghost && !this.isOutlaw(p) && this.players.some((q) => q !== p && this.isOutlaw(q));
  }

  /** Someone takes the quest of a law totem: from now on they are after all who broke the law. */
  enforce(this: Sim, p: Player, t: Totem) {
    p.pickTarget = null;
    p.pickProgress = 0;
    p.quest = { kind: 'law', until: this.time + LAW_QUEST_SECONDS, count: 0, compassUntil: this.time + REVENGE_COMPASS_SECONDS };
    const gift = this.giveRevengeWeapon(p);
    this.log('quest', `${p.name} is out to hunt all who broke the law${gift}`, 'good', [p.id], t.pos);
  }

  /** Sends p after a killer, with a first glimpse of where they are, and a weapon if they have none. Returns the log's tail. */
  goAfter(this: Sim, p: Player, killer: Player, robbedOf?: number): string {
    p.quest = { kind: 'revenge', until: this.time + REVENGE_SECONDS, count: 0, foe: killer.id, compassUntil: this.time + REVENGE_COMPASS_SECONDS };
    if (robbedOf) p.quest.robbedOf = robbedOf;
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

  /** The players who are after p right now: on a revenge for being killed, or for the law while p is wanted. */
  avengersOn(this: Sim, p: Player): Player[] {
    return this.players.filter((q) => q !== p && !q.ghost && ((q.quest?.kind === 'revenge' && q.quest.foe === p.id) || (q.quest?.kind === 'law' && this.isOutlaw(p))));
  }

  /** The foes whose compass shows right now: your killer on a revenge, your opponent in a duel, the target of a kill contract. */
  foeCompasses(this: Sim, p: Player): { foe: Player; kind: 'revenge' | 'law' | 'duel' | 'devil' | 'mark' }[] {
    const out: { foe: Player; kind: 'revenge' | 'law' | 'duel' | 'devil' | 'mark' }[] = [];
    const killer = (p.quest?.compassUntil ?? 0) > this.time ? this.revengeFoe(p) : undefined;
    const outlaw = p.quest?.kind === 'law' && (p.quest.compassUntil ?? 0) > this.time ? this.outlaws(p)[0] : undefined;
    if (outlaw) out.push({ foe: outlaw, kind: 'law' });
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
   * On a revenge, Sixth sense points to the killer for a while, wherever they are, and on a law quest to the nearest outlaw. On a kill contract another player made,
   * to its target (the nearest living one, if there are more).
   */
  senseKiller(this: Sim, p: Player) {
    const hunts = p.quest?.kind === 'revenge' || p.quest?.kind === 'law';
    const marks = hunts ? [] : this.marksOf(p).filter((q) => !q.ghost);
    if ((!hunts && !marks.length) || p.senseEnergy < SENSE_COST.revenge) return;
    p.senseEnergy -= SENSE_COST.revenge;
    if (marks.length) {
      p.markSense = { id: marks.reduce((a, b) => (dist(p.pos, b.pos) < dist(p.pos, a.pos) ? b : a)).id, until: this.time + REVENGE_COMPASS_SECONDS };
      return;
    }
    if (!p.quest) return;
    p.quest.compassUntil = this.time + REVENGE_COMPASS_SECONDS;
  }
}
