import { Vec2 } from './math';
import { Arena } from './world';

/**
 * Hidden crown: a crown lies in an area full of bushes and trees. Whoever takes it vanishes for a moment, and then has
 * to hide: they earn coins for as long as others in the area are looking for them, and more with someone close by.
 * Every so often the crown glints, which shows everybody where it is. Whoever spots its wearer and gets to them takes
 * the crown, and is the next to hide. There are no rounds: anyone can walk in and out. A competitive safe game.
 */
export const CROWN_SPOTS = 3;
/** Coins for the wearer every CROWN_PAY_SECONDS, while someone looks for them; CROWN_CLOSE_PAY times that with someone close by. */
export const COINS_PER_CROWN = 20;
export const CROWN_PAY_SECONDS = 2;
export const CROWN_CLOSE_PAY = 2;
/** Someone who looks for the crown is close by within this many meters of its wearer. */
export const CROWN_CLOSE = 6;
/** Whoever takes the crown cannot be seen at all for this long: their head start. It pays nothing yet. */
export const CROWN_VEIL = 8;
/** The crown glints this often, counted from the end of the head start. */
export const CROWN_GLINT_EVERY = 15;
/** For this long everybody sees the wearer when it glints. */
export const CROWN_GLINT_SECONDS = 1.5;
/** From how close you can take a crown: from the ground, and from someone's head. */
export const CROWN_REACH = 1.9;
/** The crown is heavy: its wearer goes at this share of the speed. */
export const CROWN_SPEED = 0.92;
/** The wearer loses the crown this far out of the area. */
export const CROWN_LEASH = 4;
/** After it was first taken, a crown stays in an area this long; then a new one comes up in another, a little later. */
export const CROWN_STAY = 240;
export const CROWN_GAP = 8;
/** A new crown comes up at least this far from every living player if it can, otherwise as far from them as it can. */
export const CROWN_CLEAR = 50;

export interface CrownSpot {
  arena: Arena;
  /** Where the crown is: on the ground, or wherever its wearer is. */
  pos: Vec2;
  /** Whose head it is on (player id), or null while it lies on the ground. */
  wearer: number | null;
  /** When it goes from here; null until someone takes it for the first time. */
  until: number | null;
  /** When the next crown comes up, somewhere else; null while there is one here. */
  nextAt: number | null;
  /** When its wearer's head start ends or ended. */
  hiddenAt: number;
  /** When it glints next, and pays next, while worn. */
  glintAt: number;
  payAt: number;
  /** Where it last glinted since it was last taken, for everyone to know. */
  glint: { pos: Vec2; at: number } | null;
}

/** What wearing the crown does to a player. */
export interface Crowned {
  /** Nobody else sees them before this time. */
  veilUntil: number;
  /** Everybody sees them until this time. */
  glintUntil: number;
}
