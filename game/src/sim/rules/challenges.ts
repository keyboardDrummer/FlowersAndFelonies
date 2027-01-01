/** Challenge totems: cooperative games around them are harder for a while, and pay more (see ../challenge.ts). */
import { CHALLENGE_PAY, CHALLENGE_RANGE, CHALLENGE_SECONDS } from '../challenge';
import {
  dist,
  Rng,
  Vec2,
  within,
} from '../math';
import type { Sim, SimOptions } from '../sim';
import { OnSim } from './onSim';
import type { BallField } from './keepUp';
import { QUEST_TOTEM_RESPAWN, Totem } from './totems';
import type { Player } from './types';

export class ChallengeRules extends OnSim {
  /** The challenge totems, as the game starts: each close to a keep-up post of its own, as far as there are enough. */
  setUpChallenges(this: Sim, seed: number, opts: SimOptions) {
    // Their own random numbers, so everything else comes out as without them.
    const rng = new Rng(seed * 32452843 + 83);
    for (const { zone, region } of this.world.regions) {
      const posts = this.postsIn(region);
      for (let i = 0; i < (opts.totems?.challenge ?? zone.totems.challenge ?? 0); i++) {
        const near = posts.length ? posts[i % posts.length].arena.center : undefined;
        this.totems.push({ id: this.nextTotemId++, kind: 'challenge', pos: this.findTotemSpot(near, rng, region), readyAt: 0, charges: 1 });
      }
    }
  }

  /** The keep-up fields of a zone (in a world of one zone: all). */
  private postsIn(this: Sim, region: number | undefined): BallField[] {
    return this.fields.filter((f) => this.world.regionOf(f.arena.center) === region);
  }

  /** The challenge that goes on at this spot, if any. */
  challengeAt(this: Sim, at: Vec2): Totem | undefined {
    return this.totems.find((t) => t.challengeUntil !== undefined && t.challengeUntil > this.time && within(t.pos, at, CHALLENGE_RANGE));
  }

  /** Whether cooperative games are harder at this spot now. */
  challenged(this: Sim, at: Vec2): boolean {
    return !!this.challengeAt(at);
  }

  /** What a catch, a deer or a cow pays at a spot: more when it was `hard`. */
  coopPay(this: Sim, what: 'pass' | 'deer' | 'cow', at: Vec2, hard = this.challenged(at)): number {
    return this.payAt(at)[what] * (hard ? CHALLENGE_PAY : 1);
  }

  /** Someone challenges the gods. */
  startChallenge(this: Sim, p: Player, t: Totem) {
    t.challengeUntil = this.time + CHALLENGE_SECONDS;
    p.pickTarget = null;
    p.pickProgress = 0;
    const others = this.players.filter((q) => q !== p && within(q.pos, t.pos, CHALLENGE_RANGE)).map((q) => q.id);
    this.log('challenge', `${p.name} challenged the gods: games played together are harder around here, and pay ×${CHALLENGE_PAY}`, 'good', [p.id, ...others], t.pos);
  }

  stepChallenges(this: Sim) {
    for (const t of this.totems) {
      if (t.kind !== 'challenge') continue;
      if (t.challengeUntil !== undefined) {
        if (this.time < t.challengeUntil) continue;
        t.challengeUntil = undefined;
        const near = this.players.filter((q) => within(q.pos, t.pos, CHALLENGE_RANGE)).map((q) => q.id);
        this.log('challengeEnd', 'The challenge of the gods is over', 'info', near, t.pos);
      }
      // Without a post around it, it goes to where there is one.
      const region = this.world.regionOf(t.pos);
      const posts = this.postsIn(region);
      if (!posts.length || posts.some((f) => within(f.arena.center, t.pos, CHALLENGE_RANGE))) continue;
      t.pos = this.findTotemSpot(posts[this.rng.int(0, posts.length)].arena.center, this.rng, region);
      t.readyAt = this.time + QUEST_TOTEM_RESPAWN;
    }
  }

  /** The challenge totem that a keep-up post stays close to when it moves: one that has no other post around it. */
  challengeHome(this: Sim, f: BallField): Totem | undefined {
    return this.totems.find(
      (t) => t.kind === 'challenge' && within(t.pos, f.arena.center, CHALLENGE_RANGE) && !this.fields.some((o) => o !== f && dist(o.arena.center, t.pos) <= CHALLENGE_RANGE),
    );
  }
}
