/** Hovels: the houses around the square of a town, which make the goods in its shops cheaper (their numbers are in ../../buildings/hovel.ts). */
import { dist, Vec2 } from '../math';
import {
  HOVEL_CLEAR,
  HOVEL_FAR,
  HOVEL_GAP,
  HOVEL_NEAR,
  HOVEL_STREET,
  HOVELS_COUNT,
  ROCK_COMES_BACK,
  Shack,
} from '../shacks';
import type { Sim } from '../sim';
import { streetDist } from '../streets';
import { OnSim } from './onSim';

/** (Guests get places in hundredths of a meter.) */
const ROUNDING = 0.02;

export class HovelRules extends OnSim {
  /** The town square that a hovel here belongs to, if any: the nearest. */
  hovelTown(this: Sim, at: Vec2): Shack | undefined {
    let best: Shack | undefined;
    let far = HOVEL_FAR + ROUNDING;
    for (const s of this.shacks) {
      if (s.kind !== 'town') continue;
      const d = dist(s.pos, at);
      if (d > far) continue;
      best = s;
      far = d;
    }
    return best;
  }

  /** The hovels of the town with this name. */
  hovelsOf(this: Sim, town: string | undefined): Shack[] {
    return town ? this.shacks.filter((s) => s.kind === 'hovel' && s.village === town) : [];
  }

  /** How many hovels make the goods cheaper in the shops of the town with this name. */
  hovelsFor(this: Sim, town: string | undefined): number {
    return Math.min(HOVELS_COUNT, this.hovelsOf(town).length);
  }

  /** How many hovels of this town make goods for other towns: those that some other town wants the goods of. */
  hovelsAtWork(this: Sim, town: string | undefined): number {
    const square = town ? this.shacks.find((s) => s.kind === 'town' && s.town === town) : undefined;
    return square ? Math.min(this.hovelsFor(town), this.hovelsWanted(square)) : 0;
  }

  /** Why no hovel can stand here, in a few words; null when one can (as far as the town, and room to walk around it, are concerned). */
  hovelSpotProblem(this: Sim, c: Vec2): string | null {
    const town = this.hovelTown(c);
    if (!town) return `it stands within ${HOVEL_FAR} m of a town square`;
    if (dist(town.pos, c) < HOVEL_NEAR) return 'the market square stays free';
    if (this.shacks.some((s) => dist(s.pos, c) < HOVEL_GAP)) return 'leave room to walk between the buildings';
    if (streetDist(town.pos, town.turn, c) < HOVEL_STREET - ROUNDING) return 'the streets to the square stay free for roads';
    if (this.world.obstaclesNear(c, HOVEL_CLEAR).length) return 'something is in the way';
    return this.world.obstaclesNear(c, HOVEL_CLEAR, true).length ? ROCK_COMES_BACK : null;
  }
}
