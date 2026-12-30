/**
 * How bots build hovels (the rules are in rules/hovels.ts): for a town that does well, and not before players had the time to do it
 * themselves, also when one was lost. Whoever belongs to the town may build one: it helps all of its shops.
 */
import type { AIDirector } from './ai';
import {
  add,
  dist,
  fromHeading,
  onMap,
  Rng,
  scale,
  Vec2,
  within,
} from './math';
import {
  HOVEL_COST,
  HOVEL_FAR,
  HOVEL_GAP,
  HOVELS_COUNT,
  HOVELS_HOME,
  isShop,
  Shack,
} from './shacks';
import { SQUARE } from './keepers';
import type { Player, Sim } from './sim';

/** A town does well with this many shops. */
export const HOVEL_SHOPS = 2;
/** Its place for a hovel stays open to players this long (seconds): since it does well, and since each hovel that it lost. */
export const HOVEL_WAIT = 180;
/** A bot keeps this many coins for itself. */
const KEEPS = 250;
/** It comes to build from this far (meters). */
const COMES = 80;
/** The rows it builds in, by how far they are from the middle of the square (meters): there is room for the shops in front of the first. */
const ROWS = [SQUARE + HOVEL_GAP + 0.5, SQUARE + 2 * HOVEL_GAP + 0.7, HOVEL_FAR - 0.1];
/** So many spots it looks at in each. */
const SPOTS = 60;

interface Town {
  /** Since when it does well. */
  since: number;
  count: number;
  /** When the hovels it lost went. */
  lost: number[];
}

/** Which towns want hovels: once for all bots. */
export class HovelLead {
  /** Whether bots build them (off: to measure what those do). */
  on = true;
  /** By the id of the town square. */
  private readonly towns = new Map<number, Town>();

  constructor(private readonly director: AIDirector) {}

  update() {
    const { sim } = this.director;
    const squares = sim.shacks.filter((s) => s.kind === 'town');
    for (const id of this.towns.keys()) if (!squares.some((s) => s.id === id)) this.towns.delete(id);
    for (const s of squares) {
      const well = sim.shacks.filter((x) => isShop(x.kind) && x.village === s.town).length >= HOVEL_SHOPS;
      const count = sim.hovelsOf(s.town).length;
      const t = this.towns.get(s.id) ?? { since: Infinity, count, lost: [] };
      this.towns.set(s.id, t);
      if (!well) t.since = Infinity;
      else if (t.since === Infinity) t.since = sim.time;
      for (let i = count; i < t.count; i++) t.lost.push(sim.time);
      t.count = count;
      t.lost = t.lost.filter((at) => sim.time - at < HOVEL_WAIT);
    }
  }

  /** Whether bots may build one more for this town now: as many as it has work for. */
  wanted(square: Shack): boolean {
    const t = this.towns.get(square.id);
    const { sim, brains } = this.director;
    if (!this.on || !t || sim.time - t.since < HOVEL_WAIT) return false;
    // (One that a bot is on its way to build counts already.)
    const coming = brains.filter((b) => b.keeper.errand?.order.kind === 'hovel' && within(b.keeper.errand.spot, square.pos, HOVEL_FAR)).length;
    return sim.hovelsOf(square.town).length + coming + t.lost.length < Math.min(HOVELS_COUNT, Math.max(HOVELS_HOME, sim.hovelsWanted(square)));
  }

  /** The town that this bot could build a hovel for, and where: as close to the square as there is room. */
  place(me: Player, rng: Rng): { spot: Vec2; square: Shack } | undefined {
    const { sim } = this.director;
    if (!this.on || me.coins < HOVEL_COST + KEEPS) return undefined;
    const square = sim.shacks.find((s) => s.kind === 'town' && within(s.pos, me.pos, COMES) && this.wanted(s) && sim.belongsTo(me, s.pos));
    if (!square) return undefined;
    // In rows around the square, the inner one first, next to a house that is there already: so there is room for the most, with streets between the rows.
    const others = sim.hovelsOf(square.town);
    const spots = ROWS.flatMap((far, row) =>
      Array.from({ length: SPOTS }, (_, i) => {
        const spot = onMap(add(square.pos, scale(fromHeading(((i + rng.next()) / SPOTS) * 2 * Math.PI), far)));
        return { spot, score: row * 100 + Math.min(30, ...others.map((s) => dist(s.pos, spot))) + 0.2 * dist(spot, me.pos) };
      }),
    );
    const best = spots.sort((a, b) => a.score - b.score).find((s) => this.fits(sim, me, s.spot));
    return best && { spot: best.spot, square };
  }

  private fits(sim: Sim, me: Player, spot: Vec2): boolean {
    return !sim.inArena(spot) && !sim.spotProblem(spot, 'hovel', me) && sim.canGetTo(me, spot);
  }
}
