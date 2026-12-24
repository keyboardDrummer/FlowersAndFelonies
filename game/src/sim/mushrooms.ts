/**
 * Mushrooms: rare and valuable, and they come up where nobody is. Picking one takes a while, and whoever finishes first
 * has it, so others who saw it too can still catch up and get in the way. It pays to roam the empty parts of the map,
 * and to get there fast once you see one (skates, a bike, a sprint). A competitive safe game: nobody gets hurt, but
 * what one player picks, the others do not.
 */
import {
  dist,
  Rng,
  v,
  Vec2,
} from './math';
import { sightRange, Skills } from './skills';

export type MushroomState = 'growing' | 'picked' | 'rotten';

export interface Mushroom {
  id: number;
  pos: Vec2;
  state: MushroomState;
  /** When it came up; it rots MUSHROOM_SECONDS later if nobody picks it. */
  grewAt: number;
  /** Who picked it. */
  by: number | null;
  /** When it was picked or rotted. */
  endedAt: number | null;
}

/** How many mushrooms a zone has at a time, when it does not say (see Zone.games). */
export const MUSHROOM_COUNT = 2;
/** Coins for a mushroom, before the zone's multiplier: five flowers' worth. */
export const COINS_PER_MUSHROOM = 50;
/** Seconds of holding E to pick one: much longer than a flower (PICK_TIME), so a rival can still come and contest it. */
export const MUSHROOM_PICK_TIME = 5;
/** A mushroom nobody picks rots after this long. */
export const MUSHROOM_SECONDS = 90;
/** After one is picked or rots, the next comes up this much later. */
export const MUSHROOM_DELAY = 15;
/** How long a picked or rotten mushroom is still shown (it shrinks, or lies there brown). */
export const MUSHROOM_GONE_SECONDS = 4;
/** Its bright cap is seen from further than a flower. */
export const mushroomSightRange = (s: Skills) => 2 * sightRange(s);
/** How many random places are tried, to find the one furthest from everyone. */
const MUSHROOM_TRIES = 60;

/**
 * Where a new mushroom comes up: of some random dry places, the one furthest from the nearest living player and from
 * the places in the way (other mushrooms, totems, game markers). Undefined: no place found.
 */
export function mushroomSite(
  rng: Rng,
  halfSize: number,
  land: (rng: Rng, c: Vec2, rMin: number, rMax: number) => Vec2,
  ok: (p: Vec2) => boolean,
  players: Vec2[],
  avoid: Vec2[],
): Vec2 | undefined {
  let best: Vec2 | undefined;
  let bestD = -1;
  for (let i = 0; i < MUSHROOM_TRIES; i++) {
    const p = land(rng, v(0, 0), 0, halfSize * 1.42);
    if (!ok(p)) continue;
    const d = Math.min(Infinity, ...players.map((q) => dist(p, q)), ...avoid.map((q) => dist(p, q) * 2));
    if (d > bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}
