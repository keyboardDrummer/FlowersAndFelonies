/** Mushrooms (the numbers are in ../mushrooms.ts). */
import {
  dist,
  Rng,
  Vec2,
  within,
} from '../math';
import {
  burstsIn,
  Mushroom,
  MUSHROOM_COUNT,
  MUSHROOM_DELAY,
  MUSHROOM_GONE_SECONDS,
  MUSHROOM_PICK_TIME,
  mushroomCoins,
  mushroomNoticeRange,
  mushroomSightRange,
  mushroomSite,
  ripeness,
} from '../mushrooms';
import type { Sim, SimOptions } from '../sim';
import { MAX_RANK } from '../skills';
import { PICK_RANGE } from './flowers';
import { zonePay } from '../zones';
import { OnSim } from './onSim';
import type { Player } from './types';

/** How far from every player and every other mushroom a new one comes up, if it can: out of anyone's sight. */
const MUSHROOM_ROOM = mushroomSightRange({ sight: MAX_RANK, sixthSense: 0, running: 0 }) + 2;

export class MushroomRules extends OnSim {
  static readonly lists = {
    mushrooms: 'shared',
  } as const;

  static readonly kept = ['nextMushroomAt'];

  /** Mushrooms: a few at a time, each one close to a tree (see mushrooms.ts). */
  readonly mushrooms: Mushroom[] = [];
  /** When the next mushroom may come up in each strip of the world (one at a time, MUSHROOM_DELAY apart). */
  readonly nextMushroomAt: number[] = [];
  mushroomRng!: Rng;
  /** How many mushrooms this game has at a time, in each strip of the world (one for a world of one zone). */
  mushroomCounts!: number[];

  /** How many mushrooms this game has. */
  setUpMushrooms(this: Sim, seed: number, opts: SimOptions) {
    this.mushroomRng = new Rng(seed * 15485863 + 41);
    this.mushroomCounts = this.world.strips.map((zone) => opts.mushrooms ?? zone.games.mushrooms ?? MUSHROOM_COUNT);
  }

  /** Whether a player sees a mushroom: the living do, from less far than a flower. (Faintly at first: see noticesMushroom.) */
  canSeeMushroom(this: Sim, p: Player, m: Mushroom): boolean {
    return m.state === 'growing' && !p.ghost && (dist(p.pos, m.pos) <= mushroomSightRange(p.skills) || this.spies(p, m.pos));
  }

  /** Whether a mushroom is so close to a player that the screen and the map tell about it. Further off, they have to spot it themselves. */
  noticesMushroom(this: Sim, p: Player, m: Mushroom): boolean {
    return this.canSeeMushroom(p, m) && dist(p.pos, m.pos) <= mushroomNoticeRange(p.skills);
  }

  /** What a mushroom pays whoever picks it at this moment. */
  mushroomPay(this: Sim, m: Mushroom, time = this.time): number {
    return zonePay(this.world.zoneAt(m.pos), 'competitiveSafe', mushroomCoins(ripeness(m, time)));
  }

  /** The mushroom a player can pick right now, if any: one they see, within reach. */
  pickableMushroom(this: Sim, p: Player): Mushroom | undefined {
    if (p.ghost || p.ride) return undefined;
    return this.mushrooms.find((m) => m.state === 'growing' && within(p.pos, m.pos, PICK_RANGE));
  }

  /** Whether what a player is picking is a mushroom, not a flower. */
  picksMushroom(this: Sim, p: Player): boolean {
    return p.pickTarget !== null && this.mushrooms.some((m) => m.id === p.pickTarget);
  }

  /** Bursts the mushrooms nobody picked in time, clears away old ones, and lets a new one come up near a tree. */
  stepMushrooms(this: Sim) {
    const { time, mushrooms } = this;
    for (let i = mushrooms.length - 1; i >= 0; i--) {
      const m = mushrooms[i];
      if (m.state === 'growing' && burstsIn(m, time) <= 0) {
        m.state = 'burst';
        m.endedAt = time;
        const late = this.players.filter((p) => p.pickTarget === m.id);
        this.log('mushroomBurst', late.length ? `The mushroom burst before ${late.map((p) => p.name).join(' and ')} had it` : 'A mushroom burst', 'bad', late.map((p) => p.id), m.pos);
        this.delayMushrooms(m.pos);
      } else if (m.state !== 'growing' && time - (m.endedAt ?? 0) > MUSHROOM_GONE_SECONDS) mushrooms.splice(i, 1);
    }
    const w = this.world;
    // The strip that misses the most of its mushrooms and may have one. Each waits on its own, as in its zone's own world.
    const growing = mushrooms.filter((m) => m.state === 'growing');
    const missing = this.mushroomCounts.map((n, k) => (time < (this.nextMushroomAt[k] ?? 0) ? 0 : n - growing.filter((m) => w.stripAt(m.pos) === k).length));
    const strip = missing.indexOf(Math.max(...missing));
    if (missing[strip] <= 0) return;
    const trees = w.mixed ? w.trees.filter((t) => w.stripAt(t.pos) === strip) : w.trees;
    const avoid = [...this.players.filter((p) => !p.ghost), ...growing].map((x) => x.pos);
    const ok = (p: Vec2) =>
      (!w.mixed || w.stripAt(p) === strip) &&
      !w.blocked(p) &&
      !w.obstaclesNear(p, 0.4).length &&
      !w.bushesNear(p, 3).some((b) => dist(b.pos, p) < b.radius + 0.3) &&
      !this.nearInteraction(p) &&
      !this.inArena(p) &&
      !this.walledIn(p);
    const pos = mushroomSite(this.mushroomRng, trees, ok, avoid, MUSHROOM_ROOM);
    if (!pos) {
      this.nextMushroomAt[strip] = time + MUSHROOM_DELAY;
      return;
    }
    mushrooms.push({ id: this.nextFlowerId++, pos, state: 'growing', grewAt: time, by: null, endedAt: null });
    // The next one waits a little, so they do not all come up together.
    this.nextMushroomAt[strip] = time + MUSHROOM_DELAY;
  }

  /** A mushroom here is gone: the next one in its strip waits a while. */
  delayMushrooms(this: Sim, at: Vec2) {
    const k = this.world.stripAt(at);
    this.nextMushroomAt[k] = Math.max(this.nextMushroomAt[k] ?? 0, this.time + MUSHROOM_DELAY);
  }

  /** Several can be at the same mushroom: whoever finishes first has it. */
  pickMushroom(this: Sim, p: Player, m: Mushroom, dt: number) {
    if (p.pickTarget !== m.id) p.pickProgress = 0;
    p.pickTarget = m.id;
    p.pickProgress += dt;
    if (p.pickProgress < MUSHROOM_PICK_TIME) return;
    m.state = 'picked';
    m.by = p.id;
    m.endedAt = this.time;
    p.pickTarget = null;
    p.pickProgress = 0;
    this.delayMushrooms(m.pos);
    const pay = this.mushroomPay(m);
    this.award(p, pay);
    this.log('mushroom', `${p.name} found a mushroom (+${pay})`, 'good', [p.id], m.pos);
  }
}
