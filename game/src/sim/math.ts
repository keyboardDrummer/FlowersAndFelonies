export interface Vec2 {
  x: number;
  z: number;
}

export const v = (x: number, z: number): Vec2 => ({ x, z });
/** Whether this is a position at all (it may come out of a file). */
export const isPos = (x: unknown): x is Vec2 => Number.isFinite((x as Vec2 | undefined)?.x) && Number.isFinite((x as Vec2 | undefined)?.z);

// ---- the wrap-around world ---------------------------------------------------
// The map is a torus: walk off the east edge and you come back in from the west,
// and the same for north and south. Positions live in [-period/2, period/2), and
// every difference between two positions takes the short way around.

// The two periods may differ: a mixed world is longer east-west than north-south.
let PX = 0;
let PZ = 0;

/** Set the size of the wrap-around map, east-west and north-south (0 turns wrapping off). */
export function setWrapPeriod(x: number, z = x) {
  PX = x;
  PZ = z;
}

export const wrapPeriodX = () => PX;
export const wrapPeriodZ = () => PZ;

const delta = (d: number, P: number) => (P === 0 || (d < P / 2 && d >= -P / 2) ? d : d - P * Math.round(d / P));
const coord = (x: number, P: number) => (P === 0 || (x < P / 2 && x >= -P / 2) ? x : x - P * Math.floor((x + P / 2) / P));

/** An east-west difference, the short way around the map. */
export const wrapDX = (d: number): number => delta(d, PX);
/** A north-south difference, the short way around the map. */
export const wrapDZ = (d: number): number => delta(d, PZ);
/** An x brought back onto the map. */
export const wrapX = (x: number): number => coord(x, PX);
/** A z brought back onto the map. */
export const wrapZ = (z: number): number => coord(z, PZ);

/** A position brought back onto the map. */
export const wrap = (p: Vec2): Vec2 => ({ x: wrapX(p.x), z: wrapZ(p.z) });

/** The copy of p that is closest to ref (for drawing things next to the camera). */
export const nearCopy = (p: Vec2, ref: Vec2): Vec2 => ({ x: ref.x + wrapDX(p.x - ref.x), z: ref.z + wrapDZ(p.z - ref.z) });

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
/** a - b; for positions this is the shortest way around the wrap-around map. */
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: wrapDX(a.x - b.x), z: wrapDZ(a.z - b.z) });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, z: a.z * s });
/**
 * The length of (x, z). Computed just like Math.hypot does it, so it gives exactly the same numbers, but without
 * the slow call: this runs millions of times a minute. (Seeded games only stay the same if every last digit does.)
 */
export function hypot(x: number, z: number): number {
  x = Math.abs(x);
  z = Math.abs(z);
  const max = x > z ? x : z;
  if (max === 0) return 0;
  const a = x / max;
  const b = z / max;
  return Math.sqrt(a * a + b * b) * max;
}
export const len = (a: Vec2): number => hypot(a.x, a.z);
/** Distance between positions, the short way around the wrap-around map. */
export const dist = (a: Vec2, b: Vec2): number => hypot(wrapDX(a.x - b.x), wrapDZ(a.z - b.z));
/** Whether two positions are at most r apart: the same as dist(a, b) <= r, but quick for what is far away. */
export function within(a: Vec2, b: Vec2, r: number): boolean {
  const dx = wrapDX(a.x - b.x);
  if (dx > r || dx < -r) return false;
  const dz = wrapDZ(a.z - b.z);
  if (dz > r || dz < -r) return false;
  return hypot(dx, dz) <= r;
}
/** The position a part k (0..1) of the way from a to b, the short way around the map. */
export const along = (a: Vec2, b: Vec2, k: number): Vec2 => ({
  x: wrapX(a.x + wrapDX(b.x - a.x) * k),
  z: wrapZ(a.z + wrapDZ(b.z - a.z) * k),
});
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.z * b.z;
export const norm = (a: Vec2): Vec2 => {
  const l = len(a);
  return l > 1e-6 ? { x: a.x / l, z: a.z / l } : { x: 0, z: 0 };
};
export const clampLen = (a: Vec2, max: number): Vec2 => {
  const l = len(a);
  return l > max ? scale(a, max / l) : a;
};
/** Heading angle where 0 points along +z, matching three.js rotation.y for a model facing +z. */
export const heading = (a: Vec2): number => Math.atan2(a.x, a.z);
export const fromHeading = (h: number): Vec2 => ({ x: Math.sin(h), z: Math.cos(h) });
export const angleDiff = (a: number, b: number): number => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/** Small deterministic PRNG (mulberry32) so tests and AI runs are reproducible. */
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0;
  }
  next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
  int(min: number, maxExclusive: number): number {
    return Math.floor(this.range(min, maxExclusive));
  }
  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length)];
  }
}
