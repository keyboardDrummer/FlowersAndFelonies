/** Telekleptomania: one sneaks around with a coin magnet (a crown, in the code), the others look for them (the rules in short, and the numbers, are in ../crown.ts). */
import {
  CROWN_CLEAR,
  CROWN_DASH,
  CROWN_GAP,
  CROWN_GLINT_EVERY,
  CROWN_GLINT_MIN,
  CROWN_GLINT_SECONDS,
  CROWN_GLINT_SOONER,
  CROWN_HUNT,
  CROWN_LINGER,
  CROWN_PAY_SECONDS,
  CROWN_REACH,
  CROWN_ROAM,
  CROWN_ROOM,
  CROWN_SPOTS,
  CROWN_STAY,
  CROWN_STEAL_RANGE,
  CROWN_VEIL,
  CrownSpot,
} from '../crown';
import {
  dist,
  Rng,
  v,
  Vec2,
  within,
} from '../math';
import type { Sim, SimOptions } from '../sim';
import { Arena } from '../world';
import { OnSim } from './onSim';
import type { Player } from './types';

export class CrownRules extends OnSim {
  static readonly lists = {
    crowns: 'shared',
  } as const;

  /** The crowns to hide with (see crown.ts). After a while, each makes way for one somewhere else. */
  readonly crowns: CrownSpot[] = [];
  crownRng!: Rng;

  /** The crowns, as the game starts. */
  setUpCrowns(this: Sim, seed: number, opts: SimOptions) {
    const { world } = this;
    // Crowns go where there is still room. Their own random numbers too.
    this.crownRng = new Rng(seed * 32452843 + 61);
    for (const { zone, region, home } of world.regions) {
      for (let i = 0; i < (opts.crowns ?? zone.games.crowns ?? CROWN_SPOTS); i++) {
        // The first one is not too far from the start.
        const a = (home && i === 0 ? this.findCrownSite(world.spawnPoint, 40, 130, undefined, region) : null) ?? this.findCrownSite(v(0, 0), 0, world.halfSize * 1.4, undefined, region);
        if (a) this.crowns.push({ id: a.id, ...(region === undefined ? {} : { strip: region }), known: { pos: { ...a.center }, at: 0 }, pos: { ...a.center }, wearer: null, until: null, nextAt: null, stay: { pos: { ...a.center }, since: 0 }, hiddenAt: 0, glintAt: 0, glintNext: CROWN_GLINT_EVERY, payAt: 0, glint: null });
      }
    }
  }

  /** Whether it is there now: between two crowns there is none for a moment. */
  hasCrown(this: Sim, c: CrownSpot): boolean {
    return c.nextAt === null;
  }

  /** The crown a player has something to do with, if any: the one they wear, or the nearest one last known to be around here. */
  crownNear(this: Sim, p: Player): CrownSpot | undefined {
    if (p.ghost || p.bones) return undefined;
    if (p.crown) return this.crowns.find((c) => c.wearer === p.id);
    let best: CrownSpot | undefined;
    for (const c of this.crowns)
      if (this.hasCrown(c) && within(p.pos, c.known.pos, CROWN_HUNT) && (!best || dist(p.pos, c.known.pos) < dist(p.pos, best.known.pos))) best = c;
    return best;
  }

  /** Who may be looking for the crown: everyone alive around its wearer, wherever that is. */
  crownSeekers(this: Sim, c: CrownSpot): Player[] {
    return this.players.filter((p) => !p.ghost && !p.bones && p.id !== c.wearer && within(p.pos, c.pos, CROWN_HUNT));
  }

  /** The crown a player can take right now, if any: from the ground, or off the head of someone they see. */
  takeableCrown(this: Sim, p: Player): CrownSpot | undefined {
    if (p.ghost || p.ride || p.crown || p.action) return undefined;
    return this.crowns.find((c) => {
      if (!this.hasCrown(c) || !within(p.pos, c.pos, CROWN_REACH) || this.wallBetween(p.pos, c.pos)) return false;
      const wearer = c.wearer === null ? undefined : this.player(c.wearer);
      return !wearer || (wearer !== p && this.canSeePlayer(p, wearer));
    });
  }

  takeCrown(this: Sim, p: Player, c: CrownSpot) {
    const from = c.wearer === null ? undefined : this.player(c.wearer);
    if (from) from.crown = null;
    const coins = from ? this.takeCoins(from, p, c.purse ?? 0) : 0;
    c.purse = 0;
    p.crown = { veilUntil: this.time + CROWN_VEIL, glintUntil: 0 };
    p.pickTarget = null;
    p.pickProgress = 0;
    c.wearer = p.id;
    c.pos = { ...p.pos };
    c.known = { pos: { ...p.pos }, at: this.time };
    c.until ??= this.time + CROWN_STAY;
    c.glint = null;
    c.stay = { pos: { ...p.pos }, since: this.time + CROWN_VEIL };
    c.hiddenAt = this.time + CROWN_VEIL;
    c.glintAt = c.hiddenAt + CROWN_GLINT_EVERY;
    c.glintNext = CROWN_GLINT_EVERY - CROWN_GLINT_SOONER;
    c.payAt = this.time + CROWN_VEIL + CROWN_PAY_SECONDS;
    // Whoever was looking at them loses them.
    for (const q of this.players) {
      delete q.watching[p.id];
      delete q.spotted[p.id];
    }
    this.log('crown', from ? `${p.name} took the coin magnet from ${from.name}${coins ? `, and ${coins} coins` : ''}` : `${p.name} took the coin magnet`, 'good', from ? [p.id, from.id] : [p.id], p.pos);
  }

  stepCrowns(this: Sim) {
    for (const c of this.crowns) {
      if (c.nextAt !== null) {
        if (this.time >= c.nextAt) this.placeCrown(c);
        continue;
      }
      const p = c.wearer === null ? undefined : this.player(c.wearer);
      if (c.until !== null && this.time >= c.until) {
        this.endCrown(c, p);
        continue;
      }
      if (c.wearer === null) continue;
      if (!p || p.ghost || p.bones || p.ride) {
        this.dropCrown(c, p);
        continue;
      }
      c.pos = { ...p.pos };
      if (!within(p.pos, c.stay.pos, CROWN_ROAM)) c.stay = { pos: { ...p.pos }, since: this.time };
      if (this.time >= c.glintAt) {
        c.glint = { pos: { ...p.pos }, at: this.time };
        c.known = c.glint;
        c.glintAt = this.time + c.glintNext;
        c.glintNext = Math.max(CROWN_GLINT_MIN, c.glintNext - CROWN_GLINT_SOONER);
        p.crown!.glintUntil = this.time + CROWN_GLINT_SECONDS;
        p.crown!.veilUntil = p.crown!.glintUntil + CROWN_DASH;
        this.log('glint', `The coin magnet glints on ${p.name}'s head`, 'info', [p.id], p.pos);
      }
      if (this.time >= c.payAt) {
        c.payAt = this.time + CROWN_PAY_SECONDS;
        for (const q of this.players) {
          const most = this.crownTake(c, q);
          if (most) c.purse = (c.purse ?? 0) + this.takeCoins(q, p, most);
        }
      }
    }
  }

  /** Whether its wearer has been in one place for too long to take anything. */
  crownLingers(this: Sim, c: CrownSpot): boolean {
    return this.time - c.stay.since > CROWN_LINGER;
  }

  /** What the wearer of this crown takes from q at every turn: more the closer they are, and never more than they have. */
  crownTake(this: Sim, c: CrownSpot, q: Player): number {
    if (c.wearer === null || q.id === c.wearer || q.ghost || q.bones || this.aloft(q) || this.time < c.hiddenAt || this.crownLingers(c)) return 0;
    const near = 1 - dist(q.pos, c.pos) / CROWN_STEAL_RANGE;
    return near > 0 ? Math.min(q.coins, Math.ceil(this.payAt(c.pos).crown * near)) : 0;
  }

  /** What its wearer gets at every turn, from everyone around them together. */
  crownPay(this: Sim, c: CrownSpot): number {
    return this.players.reduce((sum, q) => sum + this.crownTake(c, q), 0);
  }

  /** The crown falls: its wearer died, left the game or got on a bike. */
  dropCrown(this: Sim, c: CrownSpot, p: Player | undefined) {
    if (p) {
      p.crown = null;
      c.pos = { ...p.pos };
    }
    c.wearer = null;
    c.purse = 0; // (only taking it off someone's head takes their coins)
    c.glint = null;
    // Never out of reach: on dry land.
    if (this.world.blocked(c.pos)) c.pos = this.world.findLand(this.crownRng, c.pos, 0, 6);
    c.known = { pos: { ...c.pos }, at: this.time };
    this.log('crownDrop', p ? `${p.name} lost the coin magnet` : 'The coin magnet lies on the ground', 'info', p ? [p.id] : [], c.pos);
  }

  /** This crown is gone: a new one comes up somewhere else. */
  endCrown(this: Sim, c: CrownSpot, p: Player | undefined) {
    if (p) p.crown = null;
    this.log('crownGone', 'The coin magnet disappeared', 'info', p ? [p.id] : [], c.pos);
    Object.assign(c, { wearer: null, until: null, purse: 0, glint: null, nextAt: this.time + CROWN_GAP });
  }

  /** A new crown comes up, away from everyone: nobody gets it just because they happened to stand there. */
  placeCrown(this: Sim, c: CrownSpot) {
    const living = this.players.filter((p) => !p.ghost);
    let best: Arena | null = null;
    let bestRoom = -1;
    for (let k = 0; k < 16 && bestRoom < CROWN_CLEAR; k++) {
      const a = this.findCrownSite(c.known.pos, 55, this.world.halfSize * 1.4, c, c.strip);
      if (!a) break;
      const room = Math.min(CROWN_CLEAR, ...living.map((p) => dist(p.pos, a.center)));
      if (room > bestRoom) {
        bestRoom = room;
        best = a;
      }
    }
    best ??= this.findCrownSite(c.known.pos, 30, this.world.halfSize * 1.4, c, c.strip);
    c.id = best?.id ?? this.nextArenaId++;
    c.pos = { ...(best?.center ?? c.known.pos) };
    c.known = { pos: { ...c.pos }, at: this.time };
    c.stay = { pos: { ...c.pos }, since: this.time };
    c.nextAt = null;
  }

  /** A place for a crown to come up: with places to hide around it, and apart from the other games. */
  findCrownSite(this: Sim, near: Vec2, minDist: number, maxDist: number, self?: CrownSpot, region?: number): Arena | null {
    for (let attempt = 0; attempt < 150; attempt++) {
      const a = this.world.findCrownSite(this.crownRng, near, minDist, maxDist, this.nextArenaId, region);
      if (!a) return null;
      if (this.crowns.some((h) => h !== self && dist(h.known.pos, a.center) < 2 * CROWN_ROOM + 15)) continue;
      if (this.fields.some((h) => dist(h.arena.center, a.center) < h.arena.radius + a.radius)) continue;
      if (this.ranges.some((r) => dist(r.arena.center, a.center) < (r.arena.radius + a.radius) * 0.65)) continue;
      // No totems where the game starts: a devil there would spoil a safe game.
      if (this.totems.some((t) => dist(t.pos, a.center) < a.radius + 6)) continue;
      if (this.shacks.some((t) => dist(t.pos, a.center) < 8) || this.wallNear(a.center, 8) || this.walledIn(a.center)) continue;
      this.nextArenaId++;
      return a;
    }
    return null;
  }
}
