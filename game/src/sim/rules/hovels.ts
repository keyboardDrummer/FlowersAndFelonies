/** Hovels: cheap buildings on the outskirts of a town that make the goods in its shops cheaper (their numbers are in ../../buildings/hovel.ts). */
import { dist, Vec2 } from '../math';
import {
  HOVEL_FAR,
  HOVEL_GAP,
  HOVEL_NEAR,
  HOVELS_COUNT,
  Shack,
} from '../shacks';
import type { Sim } from '../sim';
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

  /** Why no hovel can stand here, in a few words; null when one can (as far as the town and other hovels are concerned). */
  hovelSpotProblem(this: Sim, c: Vec2): string | null {
    const town = this.hovelTown(c);
    if (!town) return `it stands ${HOVEL_NEAR} to ${HOVEL_FAR} m from a town square`;
    if (dist(town.pos, c) < HOVEL_NEAR) return `too close to the town square of ${town.town}`;
    return this.shacks.some((s) => s.kind === 'hovel' && dist(s.pos, c) < HOVEL_GAP) ? 'too close to another hovel' : null;
  }
}
