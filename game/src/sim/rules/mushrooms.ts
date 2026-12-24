/** Mushrooms (the numbers are in ../mushrooms.ts). */
import { dist, Rng, within } from '../math';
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
  /** When the next mushroom may come up (one at a time, MUSHROOM_DELAY apart). */
  nextMushroomAt = 0;
  mushroomRng!: Rng;
  /** How many mushrooms this game has at a time. */
  mushroomCount!: number;

  /** How many mushrooms this game has. */
  setUpMushrooms(this: Sim, seed: number, opts: SimOptions) {
    this.mushroomRng = new Rng(seed * 15485863 + 41);
    this.mushroomCount = opts.mushrooms ?? this.world.zone.games.mushrooms ?? MUSHROOM_COUNT;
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
        this.nextMushroomAt = Math.max(this.nextMushroomAt, time + MUSHROOM_DELAY);
      } else if (m.state !== 'growing' && time - (m.endedAt ?? 0) > MUSHROOM_GONE_SECONDS) mushrooms.splice(i, 1);
    }
    if (time < this.nextMushroomAt || mushrooms.filter((m) => m.state === 'growing').length >= this.mushroomCount) return;
    const w = this.world;
    const living = this.players.filter((p) => !p.ghost).map((p) => p.pos);
    const avoid = mushrooms.filter((m) => m.state === 'growing').map((m) => m.pos);
    const pos = mushroomSite(this.mushroomRng, w.halfSize, (r, c, a, b) => w.findLand(r, c, a, b), (p) => !this.nearInteraction(p) && !this.inArena(p), living, avoid);
    if (!pos) return;
    mushrooms.push({ id: this.nextFlowerId++, pos, state: 'growing', grewAt: time, by: null, endedAt: null });
    // The next one waits a little, so they do not all come up together.
    this.nextMushroomAt = time + MUSHROOM_DELAY;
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
    this.nextMushroomAt = Math.max(this.nextMushroomAt, this.time + MUSHROOM_DELAY);
    this.award(p, this.pay.mushroom);
    this.log('mushroom', `${p.name} found a mushroom (+${this.pay.mushroom})`, 'good', [p.id], m.pos);
  }
}
