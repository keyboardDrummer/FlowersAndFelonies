/**
 * Running a shop: its owner sets the prices. Customers weigh a price against the walk, so shops compete with each other, and
 * shops of different kinds do well close together: a village (see villages below). How far people care to walk leaves
 * room for more than one of those.
 */
import { dist, Vec2, within } from './math';
import {
  isShop,
  Shack,
  ShackKind,
  shackShare,
} from './shacks';

/** A price is this many times the usual one at most, and goes in steps of this much. */
export const PRICE_MAX = 2;
export const PRICE_STEP = 0.05;
/** The least a price can be, for those whose goods cost next to nothing. */
const PRICE_FLOOR = 0.5;

const tidy = (level: number) => Math.round(level * 100) / 100;
/** The part of the usual price that the goods cost: the owner keeps what they ask on top of it. (So at the usual price, their share.) */
export const goodsCost = (kind: ShackKind) => 1 - shackShare(kind);
/** The lowest price level of a kind of shop: no lower than what the goods cost. */
export const priceMin = (kind: ShackKind) => tidy(Math.max(PRICE_FLOOR, Math.ceil((goodsCost(kind) - 1e-9) / PRICE_STEP) * PRICE_STEP));
/** A price level (1: the usual prices) that a shop of this kind can have. */
export const cleanLevel = (kind: ShackKind, level: number) => tidy(Math.min(PRICE_MAX, Math.max(priceMin(kind), Math.round(level / PRICE_STEP) * PRICE_STEP)));
/** The price at this level of something that usually costs this much. */
export const priceAt = (list: number, level: number) => Math.round(list * level);
/** What the owner keeps of a sale: the price, less what the goods cost. */
export const ownerCut = (kind: ShackKind, list: number, level: number) => Math.max(0, list * (level - goodsCost(kind)));

/** Shops this close to each other (meters) belong together. */
export const VILLAGE_LINK = 18;
/** That many shops make a village. */
export const VILLAGE_SHOPS = 2;

/** Shops of players close together, and what else they built there. */
export interface Village {
  /** The oldest shop in it: a village is the same one as long as that stands. */
  id: number;
  name: string;
  center: Vec2;
  shops: Shack[];
  /** Who has the most shops there (of those with as many, who came first). */
  owner: number;
}

/** The villages there are now, the oldest first. */
export function villages(shacks: readonly Shack[]): Village[] {
  const left = shacks.filter((s) => s.owner >= 0 && isShop(s.kind)).sort((a, b) => a.id - b.id);
  const found: Village[] = [];
  while (left.length) {
    const shops = [left.shift()!];
    for (let i = 0; i < shops.length; i++)
      for (let k = left.length - 1; k >= 0; k--) if (within(left[k].pos, shops[i].pos, VILLAGE_LINK)) shops.push(...left.splice(k, 1));
    if (shops.length < VILLAGE_SHOPS) continue;
    shops.sort((a, b) => a.id - b.id);
    const count = (id: number) => shops.filter((s) => s.owner === id).length;
    const head = shops.reduce((a, b) => (count(b.owner) > count(a.owner) ? b : a));
    // The shop in the middle of the others (an average of places goes wrong at the edge of the map).
    const far = (s: Shack) => shops.reduce((sum, x) => sum + dist(s.pos, x.pos), 0);
    found.push({ id: shops[0].id, name: shops.find((s) => s.village)?.village ?? 'A village', center: { ...shops.reduce((a, b) => (far(b) < far(a) ? b : a)).pos }, shops, owner: head.owner });
  }
  return found;
}
