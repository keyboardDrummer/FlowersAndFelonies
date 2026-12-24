/**
 * Zeppelins, sold at the vehicle shop: far too expensive to earn back, and there to show off. One flies above the treetops,
 * with a rope ladder down to the ground, and room for four. Whoever is first aboard steers; the others can shoot from it.
 * It flies for half an hour from the moment it is bought, unless enough arrows hit it first.
 *
 * Who is aboard is kept with the players (Player.ride, see bike.ts): the pilot has the driver's seat.
 */
import {
  dist,
  fromHeading,
  sub,
  Vec2,
} from './math';

/** What an average player earns in well over half an hour: more than anyone aboard can hope to earn while it lasts. */
export const ZEPPELIN_PRICE = 5000;
/** It lasts this long from the moment it is bought. */
export const ZEPPELIN_SECONDS = 1800;
/** Arrows it takes before it comes down. */
export const ZEPPELIN_HP = 20;
/** Hits a bolt of lightning counts for. */
export const ZEPPELIN_LIGHTNING = 5;
export const ZEPPELIN_SEATS = 4;
/** The deck is this far above the ground: over the tallest tree. */
export const ZEPPELIN_HEIGHT = 11;
/** How fast it rises and sinks with the hills below (m/s). */
export const ZEPPELIN_CLIMB_SPEED = 2;
/** Top speed (m/s): a good sprint keeps up with it. It is slow to get going, to stop and to turn. */
export const ZEPPELIN_TOP = 6;
export const ZEPPELIN_ACCEL = 1.5;
export const ZEPPELIN_BRAKE = 2;
export const ZEPPELIN_TURN = 0.8;
/** You can grab the ladder this close to it, while the zeppelin goes no faster than this. */
export const ZEPPELIN_REACH = 3;
export const ZEPPELIN_BOARD_SPEED = 1.5;
/** Climbing up or down the ladder takes this long. */
export const ZEPPELIN_LADDER_SECONDS = 2;

/** The hull: its middle above the deck, how far it reaches to the sides and up, and forward and back. */
export const HULL_UP = 5.2;
export const HULL_RADIUS = 2.6;
export const HULL_HALF = 7;
/** The gondola: half its width and length, and its walls from under the deck up to the rail. Riders stick out above the rail. */
export const GONDOLA_WIDE = 1;
export const GONDOLA_HALF = 2.3;
export const GONDOLA_UNDER = 0.4;
export const GONDOLA_RAIL = 0.9;
/** Where each rider stands on the deck: to the side (x) and forward (z). The pilot's place, at the wheel, is the first. */
export const PLACES: Vec2[] = [{ x: 0, z: 1.55 }, { x: 0.5, z: 0.35 }, { x: -0.5, z: -0.55 }, { x: 0.3, z: -1.5 }];

export interface Zeppelin {
  id: number;
  /** Who bought it (player id), and their name and colour, which are on the hull. Anyone can board it. */
  owner: number;
  ownerName: string;
  color: number;
  pos: Vec2;
  /** Height of the deck. */
  y: number;
  heading: number;
  speed: number;
  /** Hits it can still take. */
  hp: number;
  /** It comes down at this time. */
  until: number;
}

/** A point given relative to a zeppelin (to the side, forward), as a point on the map. */
export function onDeck(z: Pick<Zeppelin, 'pos' | 'heading'>, at: Vec2): Vec2 {
  const f = fromHeading(z.heading);
  return { x: z.pos.x + f.x * at.z + f.z * at.x, z: z.pos.z + f.z * at.z - f.x * at.x };
}

/**
 * The first of these zeppelins on a line of aim (from a point and height, along a heading, tilted up this far), within
 * a distance over the ground: how far away it is, and at what height the line meets it.
 */
export function zeppelinOnLine(zs: Zeppelin[], from: Vec2, y: number, yaw: number, tilt: number, range: number): { d: number; y: number } | undefined {
  const dir = fromHeading(yaw);
  const near = zs.filter((z) => dist(z.pos, from) < range + HULL_HALF);
  if (!near.length) return undefined;
  for (let d = 0.5; d <= range; d += 0.5) {
    const at = { x: from.x + dir.x * d, z: from.z + dir.z * d };
    const h = y + Math.tan(tilt) * d;
    if (near.some((z) => insideZeppelin(z, at, h))) return { d, y: h };
  }
  return undefined;
}

/** Whether a point at this height is inside the hull or the gondola. */
export function insideZeppelin(z: Zeppelin, pos: Vec2, y: number): boolean {
  if (dist(pos, z.pos) > HULL_HALF) return false;
  const rel = sub(pos, z.pos);
  const f = fromHeading(z.heading);
  const along = rel.x * f.x + rel.z * f.z;
  const side = rel.x * f.z - rel.z * f.x;
  const up = y - z.y;
  if (Math.abs(side) < GONDOLA_WIDE && Math.abs(along) < GONDOLA_HALF && up > -GONDOLA_UNDER && up < GONDOLA_RAIL) return true;
  return (side / HULL_RADIUS) ** 2 + ((up - HULL_UP) / HULL_RADIUS) ** 2 + (along / HULL_HALF) ** 2 < 1;
}
