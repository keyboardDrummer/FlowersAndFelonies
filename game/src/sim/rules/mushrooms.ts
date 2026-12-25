/** Mushrooms (the numbers are in ../mushrooms.ts). */
import {
  dist,
  Rng,
  Vec2,
  within,
} from '../math';
import {
  Mushroom,
  MUSHROOM_COUNT,
  MUSHROOM_DELAY,
  MUSHROOM_GONE_SECONDS,
  MUSHROOM_PICK_TIME,
  MUSHROOM_SECONDS,
  mushroomSightRange,
  mushroomSite,
} from '../mushrooms';
import type { Sim, SimOptions } from '../sim';
import { PICK_RANGE } from './flowers';
import { OnSim } from './onSim';
import type { Player } from './types';

export class MushroomRules extends OnSim {
  static readonly lists = {
    mushrooms: 'shared',
  } as const;

  /** Mushrooms: a few at a time, each one coming up where nobody is (see mushrooms.ts). */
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

  /** Whether a player sees a mushroom: the living do, from further than a flower. */
  canSeeMushroom(this: Sim, p: Player, m: Mushroom): boolean {
    return m.state === 'growing' && !p.ghost && dist(p.pos, m.pos) <= mushroomSightRange(p.skills);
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

  /** Rots the mushrooms nobody picked in time, clears away old ones, and lets a new one come up where nobody is. */
  stepMushrooms(this: Sim) {
    const { time, mushrooms } = this;
    for (let i = mushrooms.length - 1; i >= 0; i--) {
      const m = mushrooms[i];
      if (m.state === 'growing' && time - m.grewAt >= MUSHROOM_SECONDS) {
        m.state = 'rotten';
        m.endedAt = time;
        this.delayMushrooms(m.pos);
      } else if (m.state !== 'growing' && time - (m.endedAt ?? 0) > MUSHROOM_GONE_SECONDS) mushrooms.splice(i, 1);
    }
    const w = this.world;
    // The strip that misses the most of its mushrooms and may have one. Each waits on its own, as in its zone's own world.
    const growing = mushrooms.filter((m) => m.state === 'growing');
    const missing = this.mushroomCounts.map((n, k) => (time < (this.nextMushroomAt[k] ?? 0) ? 0 : n - growing.filter((m) => w.stripAt(m.pos) === k).length));
    const strip = missing.indexOf(Math.max(...missing));
    if (missing[strip] <= 0) return;
    const region = w.mixed ? strip : undefined;
    const living = this.players.filter((p) => !p.ghost).map((p) => p.pos);
    const avoid = growing.map((m) => m.pos);
    const pos = mushroomSite(this.mushroomRng, w.halfSize, (r, c, a, b) => w.findLand(r, c, a, b, region), (p) => !this.nearInteraction(p) && !this.inArena(p), living, avoid);
    if (!pos) return;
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
    const pay = this.payAt(m.pos).mushroom;
    this.award(p, pay);
    this.log('mushroom', `${p.name} found a mushroom (+${pay})`, 'good', [p.id], m.pos);
  }
}
