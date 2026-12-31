/** Rituals and duels. */
import { len } from '../math';
import type { Sim } from '../sim';
import { SENSE_COST } from '../skills';
import { OnSim } from './onSim';
import type {
  Item,
  Player,
  PlayerInput,
  RitualKind,
} from './types';

/**
 * A ritual is performed standing still: moving, attacking, jumping or using
 * something breaks it off, and so does dying. It leaves you open while it lasts.
 */
export const DUEL_RITUAL_SECONDS = 3;
/** During a duel, a shorter ritual shows a compass to your opponent, very briefly. */
export const COMPASS_RITUAL_SECONDS = 2;
export const DUEL_COMPASS_SECONDS = 3;
/** The devil finding ritual: keep still this long, and a compass points to the nearest devil for a while. */
export const DEVIL_RITUAL_SECONDS = 3;
export const DEVIL_COMPASS_SECONDS = 10;
/** The flower finding ritual: keep still this long, and a compass leads to the nearest flower, however far, and on to the next while it lasts. */
export const FLOWER_RITUAL_SECONDS = 3;
export const FLOWER_GUIDE_SECONDS = 15;
/** Anyone but a devil is warned when a living devil is this close (seen or not). */
export const DEVIL_WARN_RANGE = 35;
/** A duel lasts this long; when it runs out nobody wins. */
export const DUEL_SECONDS = 600;
/**
 * Whoever kills the other in a duel takes this many coins from them, or all they have if that is less: the loser
 * loses what the winner gains, so a duel is zero sum. (Nobody goes below zero: a debt would be gone once they leave the game.)
 */
export const DUEL_STAKE = 150;
/** A duelist with nothing of their own holds the slingshot this far out of a running shoot's area, and the lent sword further away. */
export const SLING_LEASH = 6;

export class DuelRules extends OnSim {
  /**
   * The friend tags a friends-only duel seeker accepts, by player id. Only the host
   * knows them: they are not part of the player, which every guest is sent.
   */
  readonly duelFriends = new Map<number, Set<string>>();

  /** Whether a player can start this ritual now. */
  canRitual(this: Sim, p: Player, kind: RitualKind): boolean {
    if (p.ghost || p.ride || p.ritual || p.senseEnergy < SENSE_COST[kind]) return false;
    return this.canRitualNow(p, kind);
  }

  /** How far along a ritual is, 0..1. */
  ritualProgress(this: Sim, p: Player): number {
    const r = p.ritual;
    return r ? Math.max(0, Math.min(1, (this.time - r.start) / Math.max(0.01, r.end - r.start))) : 0;
  }

  startRitual(this: Sim, p: Player, kind: RitualKind | 'stop', friends?: string[]) {
    if (kind === 'stop') {
      p.ritual = null;
      if (p.duelSeek) {
        this.stopSeekingDuel(p);
        this.log('ritual', `${p.name} no longer looks for a duel`, 'info', [p.id], p.pos);
      }
      return;
    }
    if (!this.canRitual(p, kind)) return;
    // Rituals draw on Sixth sense, paid up front: one broken off is paid for all the same.
    p.senseEnergy -= SENSE_COST[kind];
    const t = this.time;
    const seconds = { duel: DUEL_RITUAL_SECONDS, devil: DEVIL_RITUAL_SECONDS, flowerGuide: FLOWER_RITUAL_SECONDS, compass: COMPASS_RITUAL_SECONDS }[kind];
    p.ritual = { kind, start: t, end: t + seconds };
    p.pickTarget = null;
    p.pickProgress = 0;
    if (kind === 'duel') {
      // Who a friends-only seeker accepts is kept on the host only.
      if (friends) this.duelFriends.set(p.id, new Set(friends));
      else this.duelFriends.delete(p.id);
    }
  }

  /** A ritual completes if the player kept still until its end; anything else breaks it off. */
  stepRitual(this: Sim, p: Player, input: PlayerInput) {
    const r = p.ritual;
    if (!r || this.time === r.start) return;
    const broken =
      p.ghost || len(input.move) > 0.05 || input.use || input.block || input.jump || input.interact || !!p.action || !this.canRitualNow(p, r.kind);
    if (broken) {
      p.ritual = null;
      return;
    }
    if (this.time < r.end) return;
    p.ritual = null;
    if (r.kind === 'duel') {
      const friends = this.duelFriends.get(p.id);
      const friendsOnly = !!friends;
      p.duelSeek = { friendsOnly, since: this.time };
      // A call to friends involves the friends in the game, so it stands out in their feed.
      const called = friends ? this.players.filter((q) => q !== p && q.tag !== null && q.tag !== p.tag && friends.has(q.tag)).map((q) => q.id) : [];
      this.log('ritual', `${p.name} looks for a duel${friendsOnly ? ' with a friend' : ''}`, 'info', [p.id, ...called], p.pos);
    } else if (r.kind === 'devil') {
      const devil = this.nearestDevil(p);
      p.devilSense = { id: devil ? devil.id : null, until: this.time + DEVIL_COMPASS_SECONDS };
      this.log('ritual', `${p.name} senses where the nearest devil is`, 'info', [p.id], p.pos);
    } else if (r.kind === 'flowerGuide') {
      p.sense = { flowerId: this.nearestFlower(p.pos)?.id ?? null, until: this.time + FLOWER_GUIDE_SECONDS, guide: true };
      this.log('ritual', `${p.name} senses the way to a flower`, 'info', [p.id], p.pos);
    } else if (p.duel) {
      p.duel.compassUntil = this.time + DUEL_COMPASS_SECONDS;
      this.log('ritual', `${p.name} senses where their opponent is`, 'info', [p.id], p.pos);
    }
  }

  /**
   * Whether a ritual under way can still complete (a duel may have begun or ended meanwhile):
   * calling for a duel when in none (a quest is no matter), sensing the opponent during one. Finding a devil works any time.
   */
  canRitualNow(this: Sim, p: Player, kind: RitualKind) {
    return kind === 'devil' || kind === 'flowerGuide' ? true : kind === 'duel' ? !p.duel : !!this.duelFoe(p);
  }

  stopSeekingDuel(this: Sim, p: Player) {
    p.duelSeek = null;
    this.duelFriends.delete(p.id);
  }

  /** Whether a duel seeker accepts this opponent: anyone, or with friends only, a friend. */
  acceptsDuel(this: Sim, p: Player, q: Player): boolean {
    if (!p.duelSeek!.friendsOnly) return true;
    const tags = this.duelFriends.get(p.id);
    return !!tags && q.tag !== null && q.tag !== p.tag && tags.has(q.tag);
  }

  /** Pairs up players who look for a duel, longest waiting first, wherever they are. */
  matchDuels(this: Sim) {
    const seekers = this.players.filter((p) => p.duelSeek);
    if (seekers.length < 2) return;
    seekers.sort((a, b) => a.duelSeek!.since - b.duelSeek!.since);
    const matched = new Set<Player>();
    for (let i = 0; i < seekers.length; i++) {
      const a = seekers[i];
      if (matched.has(a)) continue;
      for (let j = i + 1; j < seekers.length; j++) {
        const b = seekers[j];
        if (matched.has(b) || !this.acceptsDuel(a, b) || !this.acceptsDuel(b, a)) continue;
        matched.add(a);
        matched.add(b);
        this.startDuel(a, b);
        break;
      }
    }
  }

  startDuel(this: Sim, a: Player, b: Player) {
    const until = this.time + DUEL_SECONDS;
    for (const [p, foe] of [
      [a, b],
      [b, a],
    ] as const) {
      this.stopSeekingDuel(p);
      if (p.ritual?.kind === 'duel') p.ritual = null;
      // A first glimpse of where the opponent is; after that it takes the compass ritual.
      p.duel = { foe: foe.id, until, compassUntil: this.time + DUEL_COMPASS_SECONDS };
      // You duel with what you carry; with only the slingshot, you are lent a sword (but keep the slingshot in a pigeon shoot).
      if (p.item !== this.armed(p)) {
        p.item = this.armed(p);
        p.action = null;
        p.combo = null;
        p.readyAt = this.time + 0.3;
      }
    }
    this.log('duel', `${a.name} and ${b.name} meet in a duel: ${this.payAt(a.pos).duel} coins at stake`, 'bad', [a.id, b.id]);
  }

  /** A player's duel opponent, if they are in a duel and the opponent is still in it too. */
  duelFoe(this: Sim, p: Player): Player | undefined {
    if (!p.duel) return undefined;
    const foe = this.player(p.duel.foe);
    return foe && foe.duel?.foe === p.id ? foe : undefined;
  }

  /**
   * What is in hand: what you carry, or else the slingshot; in a duel, the slingshot is swapped for a lent sword,
   * except in (or close to) a running pigeon shoot, which is played with the slingshot.
   */
  armed(this: Sim, p: Player): Item {
    return p.carried ?? (p.duel && !this.nearShoot(p) ? 'sword' : 'slingshot');
  }

  /** A duelist with only the slingshot: the lent sword in hand, but the slingshot back while at a pigeon shoot. */
  duelHands(this: Sim) {
    for (const p of this.players) {
      if (p.ghost || !p.duel || p.carried !== null || (p.item !== 'sword' && p.item !== 'slingshot')) continue;
      const want = this.armed(p);
      if (p.item === want) continue;
      p.item = want;
      p.action = null;
      p.combo = null;
    }
  }

  /** A duel ends when its time is up, or when the opponent left the game. */
  stepDuel(this: Sim, p: Player) {
    const foe = this.duelFoe(p);
    if (!foe) this.clearDuel(p, 'your opponent left');
    else if (this.time >= p.duel!.until) this.finishDuel(p, foe, null, "time's up");
  }

  /** Ends a duel for one player: a lent sword goes back. */
  endDuelFor(this: Sim, p: Player) {
    p.duel = null;
    if (p.ghost) return;
    p.item = this.armed(p);
    p.action = null;
    p.combo = null;
    if (p.ritual?.kind === 'compass') p.ritual = null;
  }

  clearDuel(this: Sim, p: Player, why: string) {
    if (!p.duel) return;
    this.endDuelFor(p);
    this.log('duelEnd', `${p.name}'s duel is over: ${why}`, 'info', [p.id]);
  }

  /**
   * Ends a duel for both. The winner takes the stake from the loser; without a
   * winner (time ran out, someone else killed one of them) nobody pays.
   */
  finishDuel(this: Sim, a: Player, b: Player, winner: Player | null, why: string) {
    for (const p of [a, b]) this.endDuelFor(p);
    if (winner) {
      const loser = winner === a ? b : a;
      const coins = this.takeCoins(loser, winner, this.payAt(loser.pos).duel, true);
      this.log('duelEnd', `${winner.name} won the duel against ${loser.name} (+${coins}, ${loser.name} −${coins})`, 'good', [winner.id, loser.id], loser.pos);
    } else {
      this.log('duelEnd', `The duel between ${a.name} and ${b.name} is over, ${why}: nobody wins`, 'info', [a.id, b.id]);
    }
  }
}
