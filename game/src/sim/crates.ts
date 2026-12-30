/**
 * Crates of goods: what towns trade. A town makes something of its own, and puts it out on its square in crates. Whoever brings
 * one to the square of another town is paid there, more for a longer way: also when someone else carried it first. So a crate is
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
  /** Where it lies (while someone carries it: where they picked it up). */
  pos: Vec2;
  /** Its place in the stack on the square; null once it was taken from there. */
  slot: number | null;
  /** Who carries it (player id). */
  carrier: number | null;
  /** Lying about somewhere, it is gone at this time. Null: it waits on its square, or someone carries it. */
  until: number | null;
}

/** Coins for a crate brought this far as the crow flies (meters), before the zone's multiplier. Walking that takes about 24 s. */
export const COINS_PER_CRATE = 60;
export const CRATE_DISTANCE = 100;
/** A town puts out a crate this often (seconds), if it has at least this many shops and there is another town to bring it to... */
export const CRATE_EVERY = 60;
export const CRATE_SHOPS = 2;
/** ...and no more than this many wait there. */
export const CRATE_STACK = 5;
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

/** The stack on a square: three on the ground, and two on top of those. It stands across from the clock tower, between two roads. */
const GROUND = 3;
export const crateLevel = (slot: number) => (slot < GROUND ? 0 : 1);
export function slotPos(square: Pick<Shack, 'pos' | 'turn'>, slot: number): Vec2 {
  const side = slot < GROUND ? slot - 1 : slot - GROUND - 0.5;
  return onMap(add(square.pos, scale(fromHeading(square.turn + Math.PI * 1.25 + side * 0.24), 2.8)));
}

/** What a crate pays at a spot, when this is what a full CRATE_DISTANCE pays there. */
export const crateWorth = (c: Pick<Crate, 'made'>, at: Vec2, full: number) => Math.round((full * dist(c.made, at)) / CRATE_DISTANCE);
/** "the crate of Muddlewick cheese". */
export const crateName = (c: Pick<Crate, 'town' | 'goods'>) => `crate of ${c.town} ${c.goods}`;
