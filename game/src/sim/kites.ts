/**
 * Storm kites: everyone has a kite, and close to a storm it can go up. Each kite pulls the storm towards whoever flies it, all
 * equally hard. A storm only follows a pull stronger than one kite can give: one kite alone does nothing, two on the same side
 * steer the storm, and kites on opposite sides cancel each other out. So it always takes a team, and two teams can fight over
 * where a storm goes: over whose village.
 */
import {
  add,
  dist,
  len,
  scale,
  sub,
  v,
  Vec2,
} from './math';
import { STORM_RADIUS } from './storm';

/** A kite goes up this close to the middle of a storm (meters): also from just outside the cloud, where no bolt lands. */
export const KITE_REACH = STORM_RADIUS + 8;
/** It comes down when the storm is this far away (meters). */
export const KITE_STRING = KITE_REACH + 4;
/** How hard the kites must pull, all together, for the storm to follow. One kite pulls with 1. */
export const KITE_PULL = 1.5;
/** The storm goes on this far the way it was last pulled (meters), before the wind takes it somewhere else. */
export const KITE_LEG = 30;
/** Whoever helps to pull is paid each time the storm has come this far (meters)... */
export const KITE_METERS = 10;
/** ...this many coins (before the zone's multiplier). */
export const COINS_PER_KITE = 10;

/** Who pulls a storm, and whether it follows. */
export interface Pull {
  /** Everyone's pull added up: where to, and how hard. */
  sum: Vec2;
  /** Whether the storm follows it. */
  moves: boolean;
}

/** What kites flown from these places do to a storm whose middle is at c. */
export function pullOf(c: Vec2, fliers: Vec2[]): Pull {
  let sum = v(0, 0);
  for (const p of fliers) {
    const d = dist(p, c);
    // (Right under the middle a kite pulls nowhere.)
    if (d > 1) sum = add(sum, scale(sub(p, c), 1 / d));
  }
  return { sum, moves: len(sum) >= KITE_PULL };
}

/** Whether a kite flown from here helps to pull the storm where it goes. */
export const helps = (c: Vec2, sum: Vec2, p: Vec2): boolean => {
  const d = sub(p, c);
  return d.x * sum.x + d.z * sum.z > 0.5 * len(d) * len(sum);
};
