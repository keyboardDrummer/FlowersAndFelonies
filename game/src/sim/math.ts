export interface Vec2 {
  x: number;
  z: number;
}

export const v = (x: number, z: number): Vec2 => ({ x, z });
/** Whether this is a position at all (it may come out of a file). */
export const isPos = (x: unknown): x is Vec2 => Number.isFinite((x as Vec2 | undefined)?.x) && Number.isFinite((x as Vec2 | undefined)?.z);

// ---- the edges of the map ----------------------------------------------------
// The map is an island: it ends in the sea on every side (see World), and nothing leaves it. Its middle is x = 0, z = 0.

// The two sizes may differ: a mixed world is longer east-west than north-south.
let halfX = Infinity;
let halfZ = Infinity;

/** Set the size of the map, east-west and north-south (0: it has no edges). */
export function setMapSize(x: number, z = x) {
  halfX = x / 2 || Infinity;
  halfZ = z / 2 || Infinity;
}

export const mapSizeX = () => halfX * 2;

/** An x brought back onto the map: at its edge, if it is past that. */
export const onMapX = (x: number): number => (x > halfX ? halfX : x < -halfX ? -halfX : x);
/** A z brought back onto the map. */
export const onMapZ = (z: number): number => (z > halfZ ? halfZ : z < -halfZ ? -halfZ : z);

/** A position brought back onto the map. */
export const onMap = (p: Vec2): Vec2 => ({ x: onMapX(p.x), z: onMapZ(p.z) });

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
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
/** Distance between positions. */
export const dist = (a: Vec2, b: Vec2): number => hypot(a.x - b.x, a.z - b.z);
/** Whether two positions are at most r apart: the same as dist(a, b) <= r, but quick for what is far away. */
export function within(a: Vec2, b: Vec2, r: number): boolean {
  const dx = a.x - b.x;
  if (dx > r || dx < -r) return false;
  const dz = a.z - b.z;
  if (dz > r || dz < -r) return false;
  return hypot(dx, dz) <= r;
}
/** The position a part k (0..1) of the way from a to b. */
export const along = (a: Vec2, b: Vec2, k: number): Vec2 => ({
  x: a.x + (b.x - a.x) * k,
  z: a.z + (b.z - a.z) * k,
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
