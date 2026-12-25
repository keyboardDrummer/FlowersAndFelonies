/**
 * Storm clouds: a dark cloud that drifts over the map and strikes with lightning whatever stands under it.
 * Each bolt is marked on the ground a moment before it lands, so whoever looks out can get away. A bolt
 * kills the living (only ghosts are safe) and burns down a shack in one go: it keeps the
 * number of shacks in check.
 *
 * Like a bloom, a storm goes from one place to the next at a steady speed, so where it is follows from the
 * time (see stormPos): guests need no updates while it moves.
 */
import { along, Vec2 } from './math';

export type StormKind = 'light' | 'big';

export interface StormSpec {
  /** How players call it. */
  name: string;
  /** How far from its middle it reaches (meters): where bolts can land. */
  radius: number;
  /** Meters a second: slower than walking, so you can always get out from under it. */
  speed: number;
  /** Seconds between one bolt landing and the next being aimed: at least, and at most. */
  strikeEvery: [number, number];
  /** How many kites on the same side it takes to pull it along... */
  kites: number;
  /** ...and how hard they must pull for that, all together. One kite pulls with 1, and those that stand apart a bit less together. */
  pull: number;
}

/** A light storm is small and fast, and follows a single kite. A big one is slow, and stays over a village for long: that takes a team. */
export const STORMS: Record<StormKind, StormSpec> = {
  light: { name: 'light storm', radius: 10, speed: 3, strikeEvery: [2, 4], kites: 1, pull: 0.5 },
  big: { name: 'big storm', radius: 25, speed: 1, strikeEvery: [0.6, 2.2], kites: 4, pull: 3.2 },
};
/** How far a storm goes before it turns (meters). */
export const STORM_LEG_MIN = 50;
export const STORM_LEG_MAX = 130;
/** How high the cloud hangs over the ground (meters). */
export const STORM_HEIGHT = 15;
/** Seconds from the mark on the ground to the bolt. */
export const STRIKE_WARNING = 1.2;
/** How close to the mark a bolt kills (meters). */
export const STRIKE_RADIUS = 4.5;
/** A building this close to the mark catches fire (meters, to its wall): further away than it kills. */
export const BURN_RADIUS = 8;
/**
 * The chance a bolt is aimed at someone under the cloud, when there is anyone; otherwise it lands anywhere under it. Never at a
 * building: all of them run the same risk, whatever stands next to them, so nothing can be built to draw the bolts away.
 */
export const STRIKE_AIMED = 0.32;

/**
 * Under the cloud the ground is wet: on anything but sprint boots you slide, picking up speed, stopping and turning
 * this many times slower than on dry ground (whose grip is DRY_GRIP per second). Sprint boots keep their grip, so they
 * can dart off in any direction the moment a mark shows: under a storm they are what keeps you alive.
 */
export const DRY_GRIP = 12;
export const WET_GRIP = 2.5;
/** A bolt aimed at someone lands where they will be if they keep going: walking on does not save you, turning does. */
export const STRIKE_LEAD = 1;

/** Each bolt leaves a piece of glass where it lands: coins for whoever walks over it first (before the zone's multiplier). */
export const COINS_PER_GLASS = 30;
/** Glass crumbles this long after the bolt, so it is picked up under the cloud, not behind it. */
export const GLASS_SECONDS = 10;
/** Walking this close to a piece of glass picks it up (meters). */
export const GLASS_REACH = 1.2;

/** A piece of glass left by a bolt. */
export interface Glass {
  id: number;
  pos: Vec2;
  /** It crumbles at this time. */
  until: number;
}

export interface Storm {
  id: number;
  kind: StormKind;
  from: Vec2;
  to: Vec2;
  leftAt: number;
  arrivesAt: number;
  /** When the next bolt is aimed. */
  nextAt: number;
  /** The coming bolt: where it lands, and when. Marked on the ground until then. */
  strike: { pos: Vec2; at: number } | null;
  /** In a mixed world: the strip of its zone, where the wind takes it back to when kites pulled it out. */
  strip?: number;
}

/** The middle of a storm at a given time. */
export function stormPos(s: Storm, t: number): Vec2 {
  const k = Math.min(1, Math.max(0, (t - s.leftAt) / Math.max(1e-6, s.arrivesAt - s.leftAt)));
  return along(s.from, s.to, k);
}
