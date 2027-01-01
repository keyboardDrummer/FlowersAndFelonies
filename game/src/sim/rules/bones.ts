/**
 * The bone curse: a pyramid scheme of skeletons, in Frozen Hell only (`cursed` in ../zones.ts).
 *
 * Now and then skeleton zero, a computer player, rises somewhere out of sight, and nobody is told. Whoever a skeleton touches pays it a
 * fixed price and is a skeleton too. So one catch wins the price back and a second is profit: good for who is caught early, and bad for
 * who is caught late. But nobody can tell early from late: all skeletons look alike, zero included, none has a name, and there is
 * no count, no clock and no news. Everything that would give it away is hidden: see `shownCoins`, `isZero` and `headcount`.
 *
 * What a skeleton takes stays in its ribs. A weapon smashes a skeleton: it lies in a heap for a while, and keeps its coins. Like any
 * pyramid scheme it needs new people: when nobody has been caught for a while, or at the latest a minute or so after the first catch, the
 * curse thaws: everyone keeps what is in their ribs and has their weapon and boots back, and the whole pyramid is shown.
 */
import { PLAYER_RADIUS } from '../constants';
import {
  add,
  dist,
  norm,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
} from '../math';
import type { Sim, SimOptions } from '../sim';
import type { Weapon } from '../weapons';
import type { Boot } from '../boots';
import { OnSim } from './onSim';
import { emptyInput, Player, PlayerInput } from './types';

/** What it costs to be caught: all of it goes to whoever caught you. (Someone with less pays what they have.) */
export const BONE_PRICE = 100;
/** This close (from middle to middle) is a touch: a little more than bumping into someone. */
export const BONE_TOUCH = 2 * PLAYER_RADIUS + 0.35;
/** Skeletons always go at this speed (m/s): faster than a walk, slower than a sprint, and they never tire. */
export const BONE_SPEED = 6;
/** Someone just caught gets up as a skeleton after this long, and a smashed one after this long (seconds). */
export const BONE_RISE = 2;
export const BONE_SMASHED = 6;
/** A shield that stops a touch pushes the skeleton back this far (meters), and it cannot catch for this long (seconds). */
export const BONE_SHOVE = 1.6;
export const BONE_DAZE = 1;
/** The curse thaws once nobody has been caught for this long: every catch keeps it going. At random, so nobody knows when it ends. */
export const BONE_THAW = { min: 30, max: 45 };
/** However many are caught, it thaws this long after the first catch at the latest: short, so that it does not drag on. At random too. */
export const BONE_LONGEST = { min: 60, max: 90 };
/** Skeleton zero gives up if it has caught nobody for this long. */
export const BONE_PATIENCE = 240;
/**
 * When the first skeleton zero of a game rises, and the next one after a thaw (seconds, at random). Rare, so that the curse takes at most
 * 1% of everyone's time (see balanceGuide.md); the first is as likely early as late, so that short games do not get more of it.
 */
export const BONE_FIRST = { min: 180, max: 2100 };
export const BONE_GAP = { min: 1500, max: 2100 };
/** Zero rises at least this far from everyone alive, if there is such a place; and only with this many around to catch. */
export const BONE_CLEAR = 45;
export const BONE_CROWD = 4;
/** After the thaw nobody can be hit for a moment. */
export const THAW_SAFE_SECONDS = 3;
/** What skeleton zero is called once the curse is over. */
export const ZERO_NAME = 'Skeleton zero';

/** Being a skeleton. */
export interface Bones {
  curse: number;
  /** Their place in the pyramid: 0 for skeleton zero. */
  nth: number;
  paid: number;
  /** What they took and still have: theirs at the thaw. */
  ribs: number;
  /** They lie in a heap until this time: just caught, or smashed. */
  downUntil: number;
  /** Pushed back by a shield: they cannot catch anyone until this time. */
  dazedUntil: number;
  /** What they had on them, and how long each still lasts (seconds; 0: for ever). They get it back. */
  gear: { weapon: Weapon | null; weaponLeft: number; boots: Boot; bootsLeft: number };
}

/** One skeleton in the pyramid. */
export interface BoneLink {
  id: number;
  name: string;
  /** Who caught them, by place in the pyramid (null: skeleton zero). */
  by: number | null;
  paid: number;
  /** How many they caught, and what that brought them. */
  caught: number;
  took: number;
}

export interface Curse {
  id: number;
  /** In a mixed world: the strip of the zone it belongs to. */
  strip?: number;
  /** When the next skeleton zero rises; null while one is about. */
  riseAt: number | null;
  since: number;
  /** When it thaws, unless someone is caught before that; null until the first catch. */
  thawAt: number | null;
  /** It thaws then at the latest, whoever is caught (from the first catch on; not in worlds saved before there was a limit). */
  latest?: number;
  chain: BoneLink[];
}

/** A curse that is over, for all to see. */
export interface Pyramid {
  id: number;
  at: number;
  chain: BoneLink[];
}

/** What someone made of it: what they kept, less the price they paid. */
export const boneProfit = (l: BoneLink) => l.took - l.paid;

export class BoneRules extends OnSim {
  static readonly lists = {
    curses: 'shared',
    pyramids: 'shared',
  } as const;
  static readonly ids = {
    nextCurseId: (sim: Sim) => [...sim.curses.map((c) => c.id), ...sim.pyramids.map((x) => x.id)],
  };

  /** One for each place that has the curse. */
  readonly curses: Curse[] = [];
  /** The last ones that are over. */
  readonly pyramids: Pyramid[] = [];
  nextCurseId = 1;
  boneRng!: Rng;

  setUpCurses(this: Sim, seed: number, opts: SimOptions) {
    // Its own random numbers, so the rest of a seeded game stays the same.
    this.boneRng = new Rng(seed * 49979687 + 67);
    if (opts.curse === false) return;
    for (const { zone, region } of this.world.regions) {
      if (!zone.cursed) continue;
      this.curses.push({ id: this.nextCurseId++, ...(region === undefined ? {} : { strip: region }), riseAt: this.time + this.boneRng.range(BONE_FIRST.min, BONE_FIRST.max), since: 0, thawAt: null, chain: [] });
    }
  }

  /** Whether p is skeleton zero, who is nobody's player: it counts nowhere, or its coming would show. */
  isZero(this: Sim, p: Player): boolean {
    return p.bones?.nth === 0;
  }

  /** The players there are, as far as anyone is told. */
  headcount(this: Sim): Player[] {
    return this.players.filter((p) => !this.isZero(p));
  }

  /** The coins others see someone have: what the curse took shows only when it is over. */
  shownCoins(this: Sim, p: Player): number {
    return p.coins + (p.bones?.paid ?? 0);
  }

  /** Lying in a heap of bones: they cannot do or catch anything, and nothing can happen to them. */
  isDown(this: Sim, p: Player): boolean {
    return !!p.bones && this.time < p.bones.downUntil;
  }

  /** Whether this skeleton would catch whoever it touches now. */
  canCatch(this: Sim, s: Player): boolean {
    return !!s.bones && !this.isDown(s) && this.time >= s.bones.dazedUntil && !this.isStunned(s);
  }

  /** Whether a skeleton can catch q: alive, on the ground, and where the curse holds. */
  catchable(this: Sim, q: Player): boolean {
    return !q.bones && this.canBeHit(q) && !this.aloft(q) && !!this.world.zoneAt(q.pos).cursed;
  }

  /** What a skeleton can do of what it wants: go about, sneak and jump. It has only its bare hands. */
  boneInput(this: Sim, p: Player): PlayerInput {
    const { move, face, sneak, jump, sense, senseFriends } = p.input;
    return { ...emptyInput(), ...(this.isDown(p) ? {} : { move, face, sneak, jump }), sense, senseFriends };
  }

  stepCurses(this: Sim) {
    for (const c of this.curses) {
      if (c.riseAt !== null) {
        if (this.time >= c.riseAt) this.raiseZero(c);
        continue;
      }
      for (const s of this.players) {
        if (s.bones?.curse !== c.id || !this.canCatch(s)) continue;
        for (const q of this.players) if (within(s.pos, q.pos, BONE_TOUCH) && this.catchable(q)) this.touch(c, s, q);
      }
      const prey = this.players.some((q) => !q.bones && this.inCurse(c, q));
      if (c.thawAt !== null ? this.time >= c.thawAt || !prey : this.time >= c.since + BONE_PATIENCE) this.thaw(c);
    }
  }

  /** Whether p is where this curse goes about. */
  inCurse(this: Sim, c: Curse, p: Player): boolean {
    return c.strip === undefined || this.world.stripAt(p.pos) === c.strip;
  }

  /** Skeleton zero gets up, away from everyone. Nobody is told. */
  raiseZero(this: Sim, c: Curse, at?: Vec2): Player | undefined {
    const living = this.players.filter((p) => !p.ghost && this.inCurse(c, p));
    if (!at && living.length < BONE_CROWD) {
      c.riseAt = this.time + 30;
      return undefined;
    }
    let pos = at;
    let most = -1;
    for (let k = 0; !at && k < 20 && most < BONE_CLEAR; k++) {
      const spot = this.world.findLand(this.boneRng, v(0, 0), 0, this.world.halfSize * 1.4, c.strip);
      const room = Math.min(BONE_CLEAR, ...living.map((p) => dist(p.pos, spot)));
      if (room <= most) continue;
      most = room;
      pos = spot;
    }
    const zero = this.addPlayer({ name: ZERO_NAME, color: 0xe8e4d8, skills: { sight: 4, sixthSense: 4, running: 4 }, pos });
    Object.assign(c, { riseAt: null, since: this.time, thawAt: null, latest: undefined, chain: [] });
    this.becomeSkeleton(c, zero, null, 0);
    return zero;
  }

  /** A skeleton touches someone: they are caught, unless a raised shield is in the way. */
  touch(this: Sim, c: Curse, s: Player, q: Player) {
    if (this.shieldFaces(q, s.pos)) {
      s.bones!.dazedUntil = this.time + BONE_DAZE;
      this.moveBy(s, scale(norm(sub(s.pos, q.pos)), BONE_SHOVE));
      this.log('block', 'A shield stopped a skeleton', 'good', [q.id], q.pos);
      return;
    }
    const paid = Math.min(BONE_PRICE, q.coins);
    q.coins -= paid;
    s.bones!.ribs += paid;
    const by = c.chain[s.bones!.nth];
    by.caught++;
    by.took += paid;
    this.becomeSkeleton(c, q, s.bones!.nth, paid);
    c.latest ??= this.time + this.boneRng.range(BONE_LONGEST.min, BONE_LONGEST.max);
    c.thawAt = Math.min(c.latest, Math.max(c.thawAt ?? 0, this.time + this.boneRng.range(BONE_THAW.min, BONE_THAW.max)));
    // (These go to everyone in the game: they name nobody, and say nothing of how many there are.)
    this.log('caught', `A skeleton caught you: you paid ${paid} coins`, 'bad', [q.id], q.pos);
    this.log('catch', `You caught someone: +${paid} coins in your ribs`, 'good', [s.id]);
  }

  /** p is a skeleton from now on: whatever they were doing is over, and their things are put aside. */
  becomeSkeleton(this: Sim, c: Curse, p: Player, by: number | null, paid: number) {
    const foe = this.duelFoe(p);
    if (foe) this.finishDuel(p, foe, null, 'broken off');
    this.stopSeekingDuel(p);
    const left = (until: number) => (until ? Math.max(1, until - this.time) : 0);
    p.bones = {
      curse: c.id,
      nth: c.chain.length,
      paid,
      ribs: 0,
      downUntil: this.time + BONE_RISE,
      dazedUntil: 0,
      gear: { weapon: p.carried, weaponLeft: left(p.carriedUntil), boots: p.boots, bootsLeft: left(p.bootsUntil) },
    };
    c.chain.push({ id: p.id, name: p.name, by, paid, caught: 0, took: 0 });
    this.fallApart(p);
    Object.assign(p, { item: null, carried: null, carriedUntil: 0, boots: 'plain', bootsUntil: 0, quest: null, duel: null, emote: null, unwelcome: null, seek: null, sense: null });
  }

  /** Whatever they were doing breaks off. */
  fallApart(this: Sim, p: Player) {
    Object.assign(p, {
      ride: null, kite: null, ritual: null, action: null, combo: null, steal: null, warp: 0, glide: 0, pickTarget: null, pickProgress: 0,
      stunnedUntil: 0, sprinting: false, sneaking: false, hideWidth: null, cover: null, vel: v(0, 0),
    });
  }

  /** A weapon (or lightning, by nobody) hits a skeleton: it falls apart, and gets up again later. It keeps what is in its ribs. */
  smash(this: Sim, s: Player, by: Player | undefined) {
    s.bones!.downUntil = this.time + BONE_SMASHED;
    this.fallApart(s);
    this.log('smash', 'A skeleton falls apart', 'info', by ? [by.id, s.id] : [s.id], s.pos);
  }

  /** The curse is over: everyone is who they were, with what is in their ribs, and all is told. */
  thaw(this: Sim, c: Curse) {
    for (const p of [...this.players]) {
      const b = p.bones;
      if (b?.curse !== c.id) continue;
      if (b.nth === 0) {
        // What zero still has is gone with it.
        this.removePlayer(p.id, false);
        continue;
      }
      this.unbone(p);
    }
    // Zero that caught nobody goes as it came: unnoticed.
    if (c.chain.length > 1) {
      this.pyramids.push({ id: c.id, at: this.time, chain: c.chain });
      if (this.pyramids.length > 3) this.pyramids.splice(0, this.pyramids.length - 3);
      this.log('thaw', 'The bone curse has thawed', 'good', c.chain.slice(1).map((l) => l.id));
    }
    Object.assign(c, { id: this.nextCurseId++, riseAt: this.time + this.boneRng.range(BONE_GAP.min, BONE_GAP.max), thawAt: null, latest: undefined, chain: [] });
  }

  /** p is no skeleton anymore: they are who they were, with their things and what is in their ribs. */
  unbone(this: Sim, p: Player) {
    const { ribs, gear } = p.bones!;
    p.coins += ribs;
    const until = (left: number) => (left ? this.time + left : 0);
    Object.assign(p, { bones: null, carried: gear.weapon, item: gear.weapon ?? 'slingshot', carriedUntil: until(gear.weaponLeft), boots: gear.boots, bootsUntil: until(gear.bootsLeft) });
    p.safeUntil = this.time + THAW_SAFE_SECONDS;
    p.readyAt = this.time + 0.3;
  }

  /** The nearest skeleton on its feet that p sees, within this many meters. */
  skeletonNear(this: Sim, p: Player, range: number): Player | undefined {
    let best: Player | undefined;
    for (const q of this.players)
      if (q !== p && q.bones && !this.isDown(q) && within(p.pos, q.pos, range) && this.canSeePlayer(p, q) && (!best || dist(p.pos, q.pos) < dist(p.pos, best.pos))) best = q;
    return best;
  }

  /** Where someone running from these ends up heading: away from all of them, the closest the most. */
  awayFrom(this: Sim, p: Player, foes: readonly { pos: Vec2 }[]): Vec2 {
    let way = v(0, 0);
    for (const q of foes) way = add(way, scale(norm(sub(p.pos, q.pos)), 1 / Math.max(1, dist(p.pos, q.pos))));
    return add(p.pos, scale(norm(way), 5));
  }
}
