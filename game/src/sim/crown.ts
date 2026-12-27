import { Vec2 } from './math';

/**
 * Hide and seek: a crown lies somewhere with plenty of bushes and trees. Whoever takes it vanishes for a moment, and then has
 * to hide: they earn coins for as long as others are around, looking for them, and more with someone close by.
 * Every so often the crown glints, which shows everybody where it is; right after, its wearer vanishes again for a
 * moment, to dash somewhere new. Staying in one place does not pay: it is about moving unseen. Whoever spots its wearer and gets to them takes
 * the crown, and is the next to hide. There are no rounds: anyone can walk in and out. A competitive safe game; in a zone with
 * `riskyCrowns` a risky one: whoever takes the crown then also takes what it paid the one they took it from.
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
/** The crown first glints this long after the head start, and then every time CROWN_GLINT_SOONER sooner, down to CROWN_GLINT_MIN: nobody keeps it forever. */
export const CROWN_GLINT_EVERY = 8;
export const CROWN_GLINT_SOONER = 1;
export const CROWN_GLINT_MIN = 4;
/** For this long everybody sees the wearer when it glints. */
export const CROWN_GLINT_SECONDS = 1.5;
/** After a glint nobody sees the wearer for this long: time to dash to another place. */
export const CROWN_DASH = 1.5;
/** The crown stops paying once its wearer has been within CROWN_ROAM meters of one place for longer than CROWN_LINGER. */
export const CROWN_LINGER = 8;
export const CROWN_ROAM = 5;
/** Someone who keeps looking right at the hidden wearer sees them after this long: sooner than other sneakers, for they keep moving. */
export const CROWN_SPOT_SECONDS = 1.5;
/** From how close you can take a crown: from the ground, and from someone's head. */
export const CROWN_REACH = 1.9;
/** The crown is heavy: its wearer goes at this share of the speed, but sneaks faster than others: this share of walking. */
export const CROWN_SPEED = 0.85;
export const CROWN_SNEAK = 0.9;
/**
 * Its wearer can go anywhere, but it pays only with someone else within this many meters of them. And whoever is this close
 * to where the crown was last known to be takes part in the game.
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
  /** When it glints next, and pays next, while worn. */
  glintAt: number;
  /** How long after that the one after comes. */
  glintNext: number;
  payAt: number;
  /** What it has paid its wearer since they took it: what they stand to lose with it, where crowns are risky. */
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
