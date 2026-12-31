/**
 * Mushrooms: they grow close to trees, and they are hard to spot. The game is to find one, and to pick it at just the
 * right time. It ripens, slowly at first and then faster and faster, and is worth more all the while, until it bursts
 * and is worth nothing. When it bursts is no secret to whoever stands close. So pick it now, stay and guard it, or go
 * and do something else and hope that nobody finds it before you are back. Picking takes a while, and whoever finishes
 * first has it. A competitive safe game: nobody gets hurt, but what one player picks, the others do not.
 */
import {
  add,
  dist,
  fromHeading,
  onMap,
  Rng,
  scale,
  Vec2,
} from './math';
import type { Skills } from './skills';
import type { Tree } from './world';

export type MushroomState = 'growing' | 'picked' | 'burst';

export interface Mushroom {
  id: number;
  pos: Vec2;
  state: MushroomState;
  /** When it came up; it bursts MUSHROOM_SECONDS later if nobody picks it. */
  grewAt: number;
  /** Who picked it. */
  by: number | null;
  /** When it was picked or burst. */
  endedAt: number | null;
}

/** How many mushrooms a zone has at a time, when it does not say (see Zone.games). */
export const MUSHROOM_COUNT = 5;
/** Coins for a mushroom that just came up and for one about to burst, before the zone's multiplier. */
export const MUSHROOM_COINS_MIN = 20;
export const MUSHROOM_COINS_MAX = 250;
/** Seconds of holding E to pick one: much longer than a flower (PICK_TIME), so a rival can still come and contest it. */
export const MUSHROOM_PICK_TIME = 5;
/** A mushroom nobody picks bursts after this long. */
export const MUSHROOM_SECONDS = 120;
/** The last seconds before it bursts, in which it trembles. */
export const MUSHROOM_TREMBLE = 12;
/** After one is picked or bursts, the next comes up this much later. */
export const MUSHROOM_DELAY = 15;
/** How long a picked or burst mushroom is still shown (it shrinks, or lies there in tatters). */
export const MUSHROOM_GONE_SECONDS = 4;
/** How far from the trunk of a tree one grows, at most (meters). */
export const MUSHROOM_TREE_GAP = 1.6;
/** It blends in with the ground: it is seen from much less far than a flower, and only faintly at first... */
export const mushroomSightRange = (s: Skills) => 8 + 2 * s.sight;
/** ...and this close it is plain to see, and the screen and the map tell about it. */
export const mushroomNoticeRange = (s: Skills) => mushroomSightRange(s) / 2;
/** How many random trees are tried, to find a place for one. */
const MUSHROOM_TRIES = 60;

/** How ripe a mushroom is: 0 when it comes up, 1 when it bursts. */
export const ripeness = (m: Mushroom, time: number) => Math.min(1, Math.max(0, (time - m.grewAt) / MUSHROOM_SECONDS));
/** What a mushroom this ripe is worth, before the zone's multiplier: most of it comes at the end. */
export const mushroomCoins = (ripe: number) => MUSHROOM_COINS_MIN + (MUSHROOM_COINS_MAX - MUSHROOM_COINS_MIN) * ripe ** 2;
/** Seconds until it bursts. */
export const burstsIn = (m: Mushroom, time: number) => Math.max(0, m.grewAt + MUSHROOM_SECONDS - time);

/**
 * Where a new mushroom comes up: close to a random tree, at least so far from every living player (so that nobody sees
 * it appear) and from the other mushrooms. If no place tried is that far off, the furthest one. Undefined: no place found.
 */
export function mushroomSite(rng: Rng, trees: Tree[], ok: (p: Vec2) => boolean, avoid: Vec2[], room: number): Vec2 | undefined {
  let best: Vec2 | undefined;
  let bestD = -1;
  for (let i = 0; i < MUSHROOM_TRIES && trees.length; i++) {
    const t = rng.pick(trees);
    const p = onMap(add(t.pos, scale(fromHeading(rng.range(0, Math.PI * 2)), t.trunkRadius + rng.range(0.7, MUSHROOM_TREE_GAP))));
    if (!ok(p)) continue;
    const d = Math.min(Infinity, ...avoid.map((q) => dist(p, q)));
    if (d >= room) return p;
    if (d > bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}
