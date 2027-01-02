/**
 * Bull chases: now and then a bull stampedes across the land, and is gone when it reaches the other side. Nobody is told: a watchtower
 * sees its dust from far off. It is faster than anyone on foot but not than a bike, so it takes pairs to hunt it: one rides,
 * the other sits on the back with a bow.
 *
 * Its arrows are not wounds that add up: each falls out again after as long as its archer needs for STUCK_SHOTS shots. So what
 * counts is how many archers shoot at once. One can never have more than STUCK_SHOTS arrows in it, which is enough for a small
 * bull only. The meat pays. Every piece takes a while to cut, and is for one person, so that there is some for everyone.
 */
import type { Vec2 } from './math';
import { shotStats } from './weapons';

export type BullSize = 'small' | 'big' | 'giant';

export interface BullSpec {
  name: string;
  /** How many pairs of riders it takes, more or less. */
  pairs: number;
  /** It falls with this many arrows in it at the same time. */
  arrows: number;
  /** Pieces of meat: one for everyone in those pairs. */
  meat: number;
  /** How big it is, against a small one. */
  scale: number;
  /** How often it is this one that comes, against the others. */
  often: number;
}

export const BULLS: Record<BullSize, BullSpec> = {
  small: { name: 'small bull', pairs: 1, arrows: 8, meat: 2, scale: 1, often: 4 },
  big: { name: 'big bull', pairs: 2, arrows: 20, meat: 4, scale: 1.35, often: 3 },
  giant: { name: 'giant bull', pairs: 5, arrows: 60, meat: 10, scale: 1.9, often: 2 },
};
export const BULL_SIZES = Object.keys(BULLS) as BullSize[];
export const isBullSize = (x: unknown): x is BullSize => BULL_SIZES.includes(x as BullSize);

export interface Bull {
  id: number;
  size: BullSize;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  state: 'run' | 'dead';
  /** Where it runs to, one place after the other, and which of them is next. The last is where it leaves. */
  stops: Vec2[];
  at: number;
  since: number;
  /** When each arrow in it falls out. */
  arrows: number[];
  /** Who hit it (player ids). */
  hunters: number[];
  /** Once dead: when what is left of it is gone. */
  until: number;
}

/** A piece of meat of a bull. */
export interface Meat {
  id: number;
  pos: Vec2;
  until: number;
}

export const running = (b: Pick<Bull, 'state'>) => b.state === 'run';

/** The first comes this long after a game starts, and the next this long after the last was gone or dead (seconds). */
export const BULL_FIRST = 150;
export const BULL_EVERY = 240;
/** However it got stuck, after this long it is gone (seconds). */
export const BULL_MAX = 400;
/** Meters a second: faster than anyone on foot (but for skates on a road), and slower than a bike (BIKE_TOP). */
export const BULL_SPEED = 8.6;
/** An arrow stays in it for as long as its archer needs for this many shots: so no more of theirs are ever in it at once. */
export const STUCK_SHOTS = 17;
export const stuckFor = (weapon: string | null | undefined) => shotStats(weapon).cooldown * STUCK_SHOTS;
/** An arrow shot at it from this close, and this little off the line, flies right at it and harms nobody else (meters). */
export const BULL_AIM = 14;
export const BULL_AIM_OFF = 2.2;
/** A small one: how close to its middle an arrow hits, how high, and how much room it takes (meters). */
export const BULL_HIT = 1.1;
export const BULL_HEIGHT = 1.9;
export const BULL_RADIUS = 0.9;

/** Coins for a piece of meat, before the zone's multiplier. */
export const COINS_PER_MEAT = 300;
/** Cutting one takes this long, and it lies there for so long (seconds). */
export const MEAT_SECONDS = 10;
export const MEAT_LIES = 90;
