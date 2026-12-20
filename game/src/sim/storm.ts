/**
 * Storm clouds: a dark cloud that drifts over the map and strikes with lightning whatever stands under it.
 * Each bolt is marked on the ground a moment before it lands, so whoever looks out can get away. A bolt
 * kills the living (ghosts and the just revived are safe) and burns down a shack in one go: it keeps the
 * number of shacks in check.
 *
 * Like a bloom, a storm goes from one place to the next at a steady speed, so where it is follows from the
 * time (see stormPos): guests need no updates while it moves.
 */
import { Vec2, add, scale, sub, wrap } from './math';

/** How far from its middle a storm reaches (meters): where bolts can land. */
export const STORM_RADIUS = 20;
/** Meters a second: slower than walking, so you can always get out from under it. */
export const STORM_SPEED = 1.6;
/** How far a storm goes before it turns (meters). */
export const STORM_LEG_MIN = 50;
export const STORM_LEG_MAX = 130;
/** How high the cloud hangs over the ground (meters). */
export const STORM_HEIGHT = 15;
/** Seconds between one bolt and the next being aimed. */
export const STRIKE_EVERY_MIN = 3;
export const STRIKE_EVERY_MAX = 7;
/** Seconds from the mark on the ground to the bolt. */
export const STRIKE_WARNING = 0.8;
/** How close to the mark a bolt kills, or burns down a shack (meters). */
export const STRIKE_RADIUS = 2.5;
/** The chance a bolt is aimed at someone or a shack under the cloud, when there is any; otherwise anywhere under it. */
export const STRIKE_AIMED = 0.7;

export interface Storm {
  id: number;
  from: Vec2;
  to: Vec2;
  leftAt: number;
  arrivesAt: number;
  /** When the next bolt is aimed. */
  nextAt: number;
  /** The coming bolt: where it lands, and when. Marked on the ground until then. */
  strike: { pos: Vec2; at: number } | null;
}

/** The middle of a storm at a given time. */
export function stormPos(s: Storm, t: number): Vec2 {
  const k = Math.min(1, Math.max(0, (t - s.leftAt) / Math.max(1e-6, s.arrivesAt - s.leftAt)));
  return wrap(add(s.from, scale(sub(s.to, s.from), k)));
}
