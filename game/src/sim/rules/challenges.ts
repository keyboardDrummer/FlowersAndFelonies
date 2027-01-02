/** Challenge totems, which players build: cooperative games around them are harder for a while, and pay more (see ../challenge.ts). */
import { CHALLENGE_PAY, CHALLENGE_RANGE, CHALLENGE_SECONDS } from '../challenge';
import { dist, Vec2, within } from '../math';
import { CHALLENGE_TOTEM_REACH, Shack } from '../shacks';
import type { Sim } from '../sim';
import { OnSim } from './onSim';
import type { BallField } from './keepUp';
import type { Player } from './types';

export class ChallengeRules extends OnSim {
  /** The challenge that goes on at this spot, if any: the totem it was made at. */
  challengeAt(this: Sim, at: Vec2): Shack | undefined {
    return this.shacks.find((s) => s.challengeUntil !== undefined && s.challengeUntil > this.time && within(s.pos, at, CHALLENGE_RANGE));
  }

  /** Whether cooperative games are harder at this spot now. */
  challenged(this: Sim, at: Vec2): boolean {
    return !!this.challengeAt(at);
  }

  /** What a catch, a deer or a cow pays at a spot: more when it was `hard`. */
  coopPay(this: Sim, what: 'pass' | 'deer' | 'cow', at: Vec2, hard = this.challenged(at)): number {
    return this.payAt(at)[what] * (hard ? CHALLENGE_PAY : 1);
  }

  /** The totem where a player can challenge the gods now, if any: the building they are closest to, and no challenge goes on there. */
  challengeTotemFor(this: Sim, p: Player): Shack | undefined {
    if (p.ghost || p.ride || p.bones) return undefined;
    let best: Shack | undefined;
    for (const s of this.shacks) if (within(s.pos, p.pos, CHALLENGE_TOTEM_REACH) && (!best || dist(s.pos, p.pos) < dist(best.pos, p.pos))) best = s;
    return best?.kind === 'challenge' && best.challengeUntil === undefined ? best : undefined;
  }

  /** Someone challenges the gods. */
  startChallenge(this: Sim, p: Player, s: Shack) {
    s.challengeUntil = this.time + CHALLENGE_SECONDS;
    p.pickTarget = null;
    p.pickProgress = 0;
    const others = this.challengedBy(s).filter((id) => id !== p.id);
    this.log('challenge', `${p.name} challenged the gods: games played together are harder around here, and pay ×${CHALLENGE_PAY}`, 'good', [p.id, ...others], s.pos);
  }

  /** It is over: time is up, or the totem came down. */
  endChallenge(this: Sim, s: Shack) {
    if (s.challengeUntil === undefined) return;
    delete s.challengeUntil;
    this.log('challengeEnd', 'The challenge of the gods is over', 'info', this.challengedBy(s), s.pos);
  }

  /** Who are within reach of a totem (player ids). */
  private challengedBy(this: Sim, s: Shack): number[] {
    return this.players.filter((q) => within(q.pos, s.pos, CHALLENGE_RANGE)).map((q) => q.id);
  }

  stepChallenges(this: Sim) {
    for (const s of this.shacks) if (s.challengeUntil !== undefined && this.time >= s.challengeUntil) this.endChallenge(s);
  }

  /** The challenge totem that a keep-up post stays close to when it moves: one that has no other post around it. */
  challengeHome(this: Sim, f: BallField): Shack | undefined {
    return this.shacks.find(
      (s) => s.kind === 'challenge' && within(s.pos, f.arena.center, CHALLENGE_RANGE) && !this.fields.some((o) => o !== f && dist(o.arena.center, s.pos) <= CHALLENGE_RANGE),
    );
  }
}
