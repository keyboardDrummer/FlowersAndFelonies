/**
 * Crates of goods: what towns trade. The hovels of a town make something of its own, and every town that it has a road to wants some
 * of it: a crate is put out on the square only when there is both supply (hovels) and demand (such a town), and it is meant for that town.
 * So a town in the middle, with roads to many others, has work for many hovels, and one at the edge for a few.
 * Whoever brings the crate there is paid, more for a longer way: also when someone else carried it first. So a crate is
 * worth protecting, and worth robbing, and robbing one makes no new coins: it only changes who is paid (see rules/crates.ts).
 */
import {
  add,
  dist,
  fromHeading,
  onMap,
  scale,
  Vec2,
} from './math';
import type { Shack } from './shacks';

export interface Crate {
  id: number;
  /** What is in it, for people to read: "cheese". */
  goods: string;
  /** The town that made it: its name, its town square (id) and where that is. The way from there sets what it is worth. */
  town: string;
  from: number;
  made: Vec2;
  /** The town square (id) it is meant for: only that town buys it, unless it is gone by now. */
  to: number;
  /** Where it lies (while someone carries it: where they picked it up; on a wagon: where that last stood still). */
  pos: Vec2;
  /** Its place in the stack on the square; null once it was taken from there. */
  slot: number | null;
  /** Who carries it (player id). */
  carrier: number | null;
  /** The wagon it is on (its id, see wagon.ts). */
  wagon: number | null;
  /** Lying about somewhere, it is gone at this time. Null: it waits on its square, someone carries it, or it is on a wagon. */
  until: number | null;
}

/** Coins for a crate brought this far as the crow flies (meters), before the zone's multiplier. Walking that takes about 24 s. */
export const COINS_PER_CRATE = 60;
export const CRATE_DISTANCE = 100;
/** Every town that a town has a road to wants a crate of its goods this often (seconds)... */
export const CRATE_EVERY = 60;
/** ...and it takes this many hovels to make that many. */
export const HOVELS_PER_CRATE = 4;
/** Those who own the hovels of the town that made it are paid this part of what a crate brings, on top of that, when it is sold. */
export const CRATE_MAKERS = 0.2;
/** Only towns with at least this many shops trade. */
export const CRATE_SHOPS = 2;
/** No more than this many wait on a square for the same town, and this many in all. */
export const CRATES_WAIT = 2;
export const CRATE_STACK = 10;
/** You take a crate from this close (meters), and are paid for it this close to the middle of another town's square. */
export const CRATE_REACH = 1.8;
export const CRATE_DOOR = 4.5;
/** A crate left lying about is gone after this long (seconds). */
export const CRATE_LIES = 60;

/** What a town makes: something of its own, that only says where a crate is from. */
export const GOODS = [
  'cheese',
  'gingerbread',
  'pickled plums',
  'honey',
  'woolly socks',
  'garden gnomes',
  'elderflower fizz',
  'teapots',
  'marmalade',
  'kazoos',
  'scented candles',
  'umbrellas',
  'turnips',
  'cuckoo clocks',
  'false moustaches',
  'peppermints',
] as const;

/** What a town makes, by its name: the same for as long as it is called that, and something no other town makes if there is a choice. */
export function goodsOf(town: string, taken: readonly string[] = []): string {
  let h = 7;
  for (const c of town) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  for (let i = 0; i < GOODS.length; i++) {
    const g = GOODS[(h + i) % GOODS.length];
    if (!taken.includes(g)) return g;
  }
  return GOODS[h % GOODS.length];
}

/** The stack on a square: four on the ground, three on top of those, and so on. It stands across from the clock tower, between two roads. */
const ROWS = [4, 3, 2, 1];
const placeOf = (slot: number) => {
  let level = 0;
  while (level < ROWS.length - 1 && slot >= ROWS[level]) slot -= ROWS[level++];
  return { level, side: slot - (ROWS[level] - 1) / 2 };
};
export const crateLevel = (slot: number) => placeOf(slot).level;
export function slotPos(square: Pick<Shack, 'pos' | 'turn'>, slot: number): Vec2 {
  const { side } = placeOf(slot);
  return onMap(add(square.pos, scale(fromHeading(square.turn + Math.PI * 1.25 + side * 0.24), 2.8)));
}

/** What a crate pays at a spot, when this is what a full CRATE_DISTANCE pays there. */
export const crateWorth = (c: Pick<Crate, 'made'>, at: Vec2, full: number) => Math.round((full * dist(c.made, at)) / CRATE_DISTANCE);
/** "the crate of Muddlewick cheese". */
export const crateName = (c: Pick<Crate, 'town' | 'goods'>) => `crate of ${c.town} ${c.goods}`;
