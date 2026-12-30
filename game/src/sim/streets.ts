/** The streets of a town: a road arrives at one of the four sides of a town square or waypoint (see arm in roads.ts), so what stands before those is in its way. */
import {
  dot,
  fromHeading,
  sub,
  Vec2,
} from './math';

/** How far c is from the middle of the nearest of the four streets to a square at `at`, turned like this (meters). */
export function streetDist(at: Vec2, turn: number, c: Vec2): number {
  const out = sub(c, at);
  return Math.min(
    ...[0, 1, 2, 3].map((k) => {
      const way = fromHeading(turn + (k * Math.PI) / 2);
      return dot(out, way) > 0 ? Math.abs(out.x * way.z - out.z * way.x) : Infinity;
    }),
  );
}
