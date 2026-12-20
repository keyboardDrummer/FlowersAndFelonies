import { Vec2 } from './math';
import { Arena } from './world';

/**
 * Heist: a hoard of loot lies in the middle of an area. You carry off a few pieces at a time and
 * hide them in a stash of your own, anywhere in the area. Only what is in your stash when the time
 * is up pays, and anyone who finds your stash can rob it. So it matters who sees you hide your
 * loot, and sneaking pays: robbing a stash while sneaking does not warn its owner.
 */
export const HEIST_SPOTS = 3;
export const HEIST_DURATION = 120;
/** Pieces of loot in the hoard at the start. No more come: after that it is all about robbing. */
export const HEIST_LOOT = 45;
/** Paid at the end, for every piece in your stash. */
export const PRESTIGE_PER_LOOT = 10;
/** The most pieces you can carry. */
export const BAG_SIZE = 5;
/** You cannot hide loot closer to the hoard than this. */
export const HIDE_MIN_DIST = 9;
/** How close you must be to a stash or a dropped sack to use it. */
export const STASH_RANGE = 1.6;
/** From how far others notice a stash, by where it is hidden (at an average Sight). The owner always knows. */
export const STASH_SIGHT = { open: 6, tree: 4, bush: 2.5 };
/** The owner sees how much is left in their stash from this close. */
export const STASH_CHECK = 6;
/** Carried loot drops when you get this far out of the area. */
export const HEIST_LEASH = 4;

/**
 * What holding E does in a heist: grab from the hoard, pick up a dropped sack, hide what you carry
 * (a new stash), add to your stash, take back from your stash (to move it), or rob someone else's.
 */
export type HandlingKind = 'grab' | 'sack' | 'hide' | 'add' | 'take' | 'rob';
/** Seconds each takes: per piece for grab, take and rob; at once for the whole bag or sack otherwise. */
export const HANDLING_TIME: Record<HandlingKind, number> = { grab: 0.8, sack: 0.4, hide: 1.5, add: 0.8, take: 0.5, rob: 1.5 };

export interface Handling {
  kind: HandlingKind;
  /** Seconds spent on this piece (or bag) so far. */
  progress: number;
  /** One press of E does one kind of thing: it is finished, and E must be released before the next. */
  done: boolean;
}

export interface Stash {
  /** Whose it is (player id): one stash each. */
  owner: number;
  pos: Vec2;
  loot: number;
  cover: 'open' | 'tree' | 'bush';
  /** How much was in it when the owner last saw it: a quiet thief leaves them thinking it is all there. */
  seen: number;
}

/** Loot dropped by someone who died, or who walked out of the area with it. */
export interface Sack {
  id: number;
  pos: Vec2;
  loot: number;
}

export interface HeistGame {
  id: number;
  arenaId: number;
  startedBy: number;
  timeLeft: number;
  /** Pieces left in the hoard. */
  hoard: number;
  stashes: Stash[];
  sacks: Sack[];
  /** Pieces carried, per player id. */
  bags: Record<number, number>;
  /** Pieces robbed from others' stashes, per player id. */
  robbed: Record<number, number>;
  nextSackId: number;
  emptyTime: number;
}

/** A place where heists are played: an area with plenty of bushes, and a treasure chest in the middle. */
export interface HeistSpot {
  arena: Arena;
  game: HeistGame | null;
  freeAt: number;
}
