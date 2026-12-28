import { Vec2 } from './math';

/**
 * Telekleptomania: a coin magnet (which the code still calls a crown) lies somewhere with plenty of bushes and trees. Whoever takes it vanishes for a moment, and then has
 * to stay unseen: coins fly to them out of the pockets of everyone close enough, faster the closer they are. It makes no new coins.
 * Every so often the crown glints, which shows everybody where it is; right after, its wearer vanishes again for a
 * moment, to dash somewhere new. Staying in one place takes nothing: it is about moving unseen. Whoever spots its wearer and gets to them takes
 * the crown, and is the next to hide. There are no rounds: anyone can walk in and out. A competitive
 * risky game: whoever takes the crown also takes all that its wearer stole with it.
 */
export const CROWN_SPOTS = 3;
/** The most coins the wearer takes from each player around them every CROWN_PAY_SECONDS: from someone right next to them. */
export const COINS_PER_CROWN = 20;
export const CROWN_PAY_SECONDS = 2;
/** From how far away the wearer takes coins (meters): evenly less the further away, down to nothing here. */
export const CROWN_STEAL_RANGE = 20;
/** Whoever takes the crown cannot be seen at all for this long: their head start. It takes nothing yet. */
export const CROWN_VEIL = 8;
/** The crown first glints this long after the head start, and then every time CROWN_GLINT_SOONER sooner, down to CROWN_GLINT_MIN: nobody keeps it forever. */
export const CROWN_GLINT_EVERY = 8;
export const CROWN_GLINT_SOONER = 1;
export const CROWN_GLINT_MIN = 4;
/** For this long everybody sees the wearer when it glints. */
export const CROWN_GLINT_SECONDS = 1.5;
/** After a glint nobody sees the wearer for this long: time to dash to another place. */
export const CROWN_DASH = 1.5;
/** The crown stops taking coins once its wearer has been within CROWN_ROAM meters of one place for longer than CROWN_LINGER. */
export const CROWN_LINGER = 8;
export const CROWN_ROAM = 5;
/** Someone who keeps looking right at the hidden wearer sees them after this long: sooner than other sneakers, for they keep moving. */
export const CROWN_SPOT_SECONDS = 1.5;
/** From how close you can take a crown: from the ground, and from someone's head. */
export const CROWN_REACH = 1.9;
/** The magnet is heavy: its wearer goes at this share of the speed, but sneaks faster than others: this share of walking. */
export const CROWN_SPEED = 0.85;
export const CROWN_SNEAK = 0.9;
/**
 * Its wearer can go anywhere. Whoever is this close (meters) to where the crown was last known to be takes part in the game.
 */
export const CROWN_HUNT = 45;
/** A crown lies at least this far from the middle of other games, totems and so on. */
export const CROWN_ROOM = 28;
/** Once it is first taken, a crown is around for this long, however often it changes hands; then a new one comes up elsewhere, a little later. */
export const CROWN_STAY = 300;
export const CROWN_GAP = 8;
/** A new crown comes up at least this far from every living player if it can, otherwise as far from them as it can. */
export const CROWN_CLEAR = 50;

export interface CrownSpot {
  /** Another number for every new crown. */
  id: number;
  /** In a mixed world: the strip of the zone it belongs to. Its next one comes up there too, wherever it was carried (see World.strips). */
  strip?: number;
  /** Where everybody knows it is, or was: where it lies, was taken, or last glinted; and when that was. */
  known: { pos: Vec2; at: number };
  /** Where the crown is: on the ground, or wherever its wearer is. */
  pos: Vec2;
  /** Whose head it is on (player id), or null while it lies on the ground. */
  wearer: number | null;
  /** When it goes from here; null until someone takes it for the first time. */
  until: number | null;
  /** When the next crown comes up, somewhere else; null while there is one here. */
  nextAt: number | null;
  /** Where its wearer has been hanging around, since when. */
  stay: { pos: Vec2; since: number };
  /** When its wearer's head start ends or ended. */
  hiddenAt: number;
  /** When it glints next, and takes coins next, while worn. */
  glintAt: number;
  /** How long after that the one after comes. */
  glintNext: number;
  payAt: number;
  /** What its wearer stole since they took it: what they stand to lose with it. */
  purse?: number;
  /** Where it last glinted since it was last taken, for everyone to know. */
  glint: { pos: Vec2; at: number } | null;
}

/** What wearing the crown does to a player. */
export interface Crowned {
  /** Nobody else sees them before this time (but for the glint that comes first). */
  veilUntil: number;
  /** Everybody sees them until this time. */
  glintUntil: number;
}
