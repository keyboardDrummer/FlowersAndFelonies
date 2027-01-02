/** Sixth sense: totems, friends and devils. */
import { dist, within } from '../math';
import type { Sim } from '../sim';
import {
  friendSenseDuration,
  SEEK_ARRIVE,
  seekCost,
  seekDuration,
  SeekKind,
  SENSE_COST,
} from '../skills';
import { DEVIL_WARN_RANGE } from './duels';
import { OnSim } from './onSim';
import { Totem } from './totems';
import type { Player } from './types';

export class SenseRules extends OnSim {
  /** The totem a player's finding spell points to, if any. */
  seekTarget(this: Sim, p: Player): Totem | undefined {
    const id = p.seek?.totemId;
    return id === null || id === undefined ? undefined : this.totems.find((t) => t.id === id);
  }

  /**
   * Sixth sense on your friends: costs a little, and finds the players in this game with one of these
   * friend tags. The compass then points to each of them for a while (also when they are out of sight).
   */
  senseFriends(this: Sim, p: Player, tags: string[]) {
    if (p.senseEnergy < SENSE_COST.friends) return;
    p.senseEnergy -= SENSE_COST.friends;
    const wanted = new Set(tags);
    const ids = this.players.filter((q) => q !== p && q.tag !== null && q.tag !== p.tag && wanted.has(q.tag)).map((q) => q.id);
    p.friendSense = { ids, until: this.time + friendSenseDuration(p.skills) };
  }

  /** Your friends that the friend sense found and that are still in the game. */
  sensedFriends(this: Sim, p: Player): Player[] {
    if (!p.friendSense) return [];
    return p.friendSense.ids.map((id) => this.player(id)).filter((q): q is Player => !!q);
  }

  /** Which totems a finding spell for this kind leads to. */
  seekMatches(this: Sim, p: Player, kind: SeekKind, t: Totem) {
    if (t.kind === 'law' && kind === 'any' && !this.canEnforce(p)) return false;
    return kind === 'any' ? t.kind !== 'revive' && t.kind !== 'judge' && t.kind !== 'challenge' : t.kind === kind;
  }

  /** The totem finding spell: costs Sixth sense, then a compass points to the nearest totem of that kind for a while. */
  castSeek(this: Sim, p: Player, kind: SeekKind) {
    // A ghost looks for a way back: a revival totem, or a judge totem to take revenge.
    // (An older client may still ask for a devil totem for that.)
    if (p.ghost) kind = (kind === 'judge' || kind === 'devil') && p.revengeOn !== null ? 'judge' : 'revive';
    else if (kind === 'revive' || kind === 'judge') return; // nothing to come back from
    const cost = seekCost(kind);
    if (p.senseEnergy < cost) return;
    p.senseEnergy -= cost;
    p.seek = { kind, totemId: null, until: this.time + seekDuration(p.skills) };
    this.stepSeek(p);
  }

  /** Keep the compass on the nearest totem of its kind (another may have been taken meanwhile); end it on arrival. */
  stepSeek(this: Sim, p: Player) {
    const s = p.seek;
    if (!s) return;
    const ghostly = s.kind === 'revive' || (s.kind === 'judge' && p.revengeOn !== null);
    if (s.until <= this.time || (p.ghost ? !ghostly : s.kind === 'revive' || s.kind === 'judge')) {
      p.seek = null;
      return;
    }
    const cur = this.seekTarget(p);
    if (cur && cur.readyAt <= this.time) {
      if (within(p.pos, cur.pos, SEEK_ARRIVE)) p.seek = null;
      return;
    }
    let best: Totem | null = null;
    let bestD = Infinity;
    for (const t of this.totems) {
      if (t.readyAt > this.time || !this.seekMatches(p, s.kind, t)) continue;
      const d = dist(p.pos, t.pos);
      if (d < bestD) {
        best = t;
        bestD = d;
      }
    }
    s.totemId = best ? best.id : null;
  }

  /** The devil the devil finding ritual found, while its compass shows and they are still a devil (alive). */
  sensedDevil(this: Sim, p: Player): Player | undefined {
    const id = p.devilSense?.id;
    const q = id == null ? undefined : this.player(id);
    return q && !q.ghost && q.quest?.kind === 'devil' ? q : undefined;
  }

  /** Whether p (alive, not a devil) should be warned of a devil close by: the nearest one within range, if any. */
  devilNear(this: Sim, p: Player): Player | undefined {
    if (p.ghost || p.quest?.kind === 'devil') return undefined;
    const q = this.nearestDevil(p);
    return q && within(p.pos, q.pos, DEVIL_WARN_RANGE) ? q : undefined;
  }

  /** The nearest living devil to p, other than p. */
  nearestDevil(this: Sim, p: Player): Player | undefined {
    let best: Player | undefined;
    for (const q of this.players) {
      if (q === p || q.ghost || q.quest?.kind !== 'devil') continue;
      if (!best || dist(p.pos, q.pos) < dist(p.pos, best.pos)) best = q;
    }
    return best;
  }
}
