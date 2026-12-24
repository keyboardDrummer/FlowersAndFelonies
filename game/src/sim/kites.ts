/**
 * Storm kites: everyone has a kite, and close to a storm it can go up. Each kite pulls the storm towards whoever flies it, all
 * equally hard. A light storm follows a single kite, a big one only a team of four on the same side (see STORMS). Kites on
 * opposite sides cancel each other out, so two teams can fight over where a storm goes: over whose village. It pays nothing:
 * the reward is the buildings that are saved.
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
import { Storm, STORMS } from './storm';

/** A kite goes up this close to the edge of a storm (meters): also from just outside the cloud, where no bolt lands. */
export const KITE_REACH = 8;
/** It comes down when the edge of the storm is this far away (meters). */
export const KITE_STRING = KITE_REACH + 4;
/** How far from the middle of a storm a kite can go up. */
export const kiteReach = (s: Storm) => STORMS[s.kind].radius + KITE_REACH;
/** The storm goes on this far the way it was last pulled (meters), before the wind takes it somewhere else. */
export const KITE_LEG = 30;
/** Who pulls a storm, and whether it follows. */
export interface Pull {
  /** Everyone's pull added up: where to, and how hard. */
  sum: Vec2;
  /** Whether the storm follows it. */
  moves: boolean;
}

/** What kites flown from these places do to a storm whose middle is at c, and that follows a pull this hard. */
export function pullOf(c: Vec2, fliers: Vec2[], needed: number): Pull {
  let sum = v(0, 0);
  for (const p of fliers) {
    const d = dist(p, c);
    // (Right under the middle a kite pulls nowhere.)
    if (d > 1) sum = add(sum, scale(sub(p, c), 1 / d));
  }
  return { sum, moves: len(sum) >= needed };
}

/** Whether a kite flown from here helps to pull the storm where it goes. */
export const helps = (c: Vec2, sum: Vec2, p: Vec2): boolean => {
  const d = sub(p, c);
  return d.x * sum.x + d.z * sum.z > 0.5 * len(d) * len(sum);
};
