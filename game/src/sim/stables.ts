/**
 * How bots build stables (what those do is in rules/cattle.ts): one for each zone where cattle can come, for a town that does well, and
 * not before players had the time to do it themselves, also when one was lost. Whoever belongs to the town may build it.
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
import { isShop, Shack, STABLE_COST } from './shacks';
import type { Player } from './sim';

/** A town does well with this many shops. */
export const STABLE_SHOPS = 2;
/** The place for a stable stays open to players this long, since there is a town that does well and no stable (seconds). */
export const STABLE_WAIT = 180;
/** A bot keeps this many coins for itself. */
const KEEPS = 150;
/** It comes to build from this far (meters). */
const COMES = 80;
/** It stands this far from the town square: outside the houses, and the usual ring of walls (meters). */
const NEAR = 28;
const FAR = 40;
/** Where wolves come, it goes inside that ring: then walls keep them from it, and cattle that come up to the wall are home too. */
const WITHIN = { near: 12, far: 18 };
const SPOTS = 40;
/** It looks for land without trees and water this far around it (meters). */
const OPEN = 14;

export class StableLead {
  /** Whether bots build them (off: to measure what those do). */
  on = true;
  /** Since when each strip of the world wants one. */
  private readonly since = new Map<number, number>();

  constructor(private readonly director: AIDirector) {}

  /** The towns that do well. */
  private towns(): Shack[] {
    const { sim } = this.director;
    return sim.shacks.filter((t) => t.kind === 'town' && t.owner >= 0 && sim.cattleLand(t.pos) && sim.shacks.filter((s) => isShop(s.kind) && s.village === t.town).length >= STABLE_SHOPS);
  }

  update() {
    const { sim } = this.director;
    const want = new Set(this.towns().filter((t) => !sim.stablesNear(t.pos).length).map((t) => sim.world.stripAt(t.pos)));
    for (const strip of this.since.keys()) if (!want.has(strip)) this.since.delete(strip);
    for (const strip of want) if (!this.since.has(strip)) this.since.set(strip, sim.time);
  }

  /** The town that this bot could build a stable for now, and where: on open land just outside it. */
  place(me: Player, rng: Rng): { spot: Vec2; square: Shack } | undefined {
    const { sim, brains } = this.director;
    if (!this.on || me.coins < STABLE_COST + KEEPS) return undefined;
    const strip = sim.world.stripAt(me.pos);
    if (sim.time - (this.since.get(strip) ?? Infinity) < STABLE_WAIT || !this.since.has(strip)) return undefined;
    // (One that was built since the last look counts too, and one that a bot is on its way to build.)
    if (sim.stablesNear(me.pos).length) return undefined;
    if (brains.some((b) => b.keeper.errand?.order.kind === 'stable' && sim.world.stripAt(b.keeper.errand.spot) === strip)) return undefined;
    const square = this.towns().find((t) => sim.world.stripAt(t.pos) === strip && within(t.pos, me.pos, COMES) && sim.belongsTo(me, t.pos));
    if (!square) return undefined;
    const inside = sim.wolfLand(square.pos);
    const spots = Array.from({ length: SPOTS * (inside ? 2 : 1) }, (_, i) => {
      // (Half of them outside all the same, for when there is no room left in the town.)
      const within = inside && i % 2 === 0;
      const spot = onMap(add(square.pos, scale(fromHeading(rng.range(0, 2 * Math.PI)), within ? rng.range(WITHIN.near, WITHIN.far) : rng.range(NEAR, FAR))));
      const trees = sim.world.obstaclesNear(spot, OPEN).length;
      const wet = Math.max(0, OPEN - sim.world.streamDistAt(spot));
      const houses = sim.shacks.filter((s) => dist(s.pos, spot) < OPEN).length;
      return { spot, score: trees + 2 * wet + 3 * houses + (inside && !within ? 1000 : 0) };
    }).sort((a, b) => a.score - b.score);
    const best = spots.find(({ spot }) => !sim.inArena(spot) && !sim.spotProblem(spot, 'stable', me) && sim.canGetTo(me, spot));
    return best && { spot: best.spot, square };
  }
}
