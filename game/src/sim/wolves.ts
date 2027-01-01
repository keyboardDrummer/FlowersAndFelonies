/**
 * Wolves: where the land is not safe, a stable draws a pack of them out of the woods now and then. They run for the stable to tear it
 * down, and go after anyone they come across on the way. Everyone in the town is better off with the others around, and that is the game:
 *
 * - A wolf that gets hold of someone pins them down, and kills them if nobody helps within WOLF_GRIP seconds. Alone that is the end;
 *   next to a friend it is not: killing the wolf frees them, and so does a stone from the slingshot that everyone has.
 * - The pack tears at the stable all together: the fewer are left at it, the longer it stands.
 * - Wolves do not get through walls, and shy away from gates, open or not. So a town with a closed ring of walls around it, and the
 *   stable inside, has nothing to fear. It earns nothing either: a dead wolf pays everyone around it.
 */
import type { Vec2 } from './math';

export interface Wolf {
  id: number;
  /** Which pack it belongs to. */
  pack: number;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  /** Hold: it has its prey in its teeth. Gnaw: it tears at the stable. Scared: a stone hit it, and it runs off for a moment. */
  state: 'run' | 'hold' | 'gnaw' | 'scared' | 'dead';
  /** The player it is after, or has hold of (player id). */
  prey: number | null;
  /** When it kills who it holds, dares to come back, or (dead) is gone. */
  until: number;
  /** Until then it does not mind another stone, unless it has hold of someone. */
  bold: number;
}

/** Wolves that came together. */
export interface WolfPack {
  id: number;
  /** The stable they are after (shack id), and where it stands. */
  stable: number;
  at: Vec2;
  /** Where they came from, and go back to. */
  from: Vec2;
  since: number;
  /** How long they tore at the stable since the last hit, all wolves added up (seconds). */
  torn: number;
  /** When they turned back. */
  leaves: number | null;
}

/** Whether it can still bite. */
export const prowls = (w: Pick<Wolf, 'state'>) => w.state !== 'dead';

/** The first pack comes this long after a stable was built, and the next this long after the last one was dead or gone (seconds). */
export const WOLVES_FIRST = 150;
export const WOLVES_EVERY = 300;
/** They have had enough after this long (seconds), and then are gone for good after WOLVES_RUN more, however far they got. */
export const WOLVES_STAY = 150;
export const WOLVES_RUN = 40;
/** They come out of the woods this far from the stable (meters), not where someone sees it. */
export const WOLVES_FROM = { min: 75, max: 120 };
export const WOLVES_UNSEEN = 45;
/** Their howl carries this far from the stable (meters): time to get ready. */
export const HOWL_RANGE = 130;

/** Meters a second: on their way, and after someone: faster than most can run, slower than a bike. */
export const WOLF_LOPES = 5;
export const WOLF_CHASES = 7.4;
/** They go after who they see this close (meters), or who sneaks, and give up on who is further than WOLF_LOSES. */
export const WOLF_SIGHT = 14;
export const WOLF_SIGHT_SNEAK = 6;
export const WOLF_LOSES = 24;
/** No more of them than this go after the same player. */
export const WOLVES_EACH = 2;
/** It gets hold of someone this close (meters), and has to let go within this long (seconds) or they are dead. */
export const WOLF_BITES = 1.25;
export const WOLF_GRIP = 3.5;
/** Who got free has this long before a wolf can get hold of them again (seconds). */
export const WOLF_LETS = 2.5;
/** A stone, or a raised shield, drives it off for this long (seconds). */
export const WOLF_SCARED = 3;
/** After that it does not mind stones for this long (seconds), but for one that gets it off someone: stones win time, and no more. */
export const WOLF_BOLD = 12;
/** A stable loses one of its hits for this many seconds of a wolf at it: six wolves bring it down in half a minute. */
export const WOLF_TEARS = 60;

/** Coins for a dead wolf, to everyone alive within WOLF_HELPERS meters, before the zone's multiplier. */
export const COINS_PER_WOLF = 50;
export const WOLF_HELPERS = 22;

/** An arrow this close to its middle hits it, below this height; a blade reaches it this much sooner (meters). */
export const WOLF_HIT = 0.75;
export const WOLF_HEIGHT = 1.1;
export const WOLF_LENGTH = 0.4;
export const WOLF_RADIUS = 0.45;
/** They keep this far apart (meters). */
export const WOLF_ROOM = 1.3;
/** A dead one lies there this long (seconds). */
export const WOLF_LIES = 8;

/** They look for a way this far around where they go (steps of 1 m): the full world is big. */
export const WOLF_WAYS = 300;
