import {
  add,
  dist,
  fromHeading,
  heading,
  norm,
  onMap,
  onMapX,
  onMapZ,
  Rng,
  scale,
  setMapSize,
  sub,
  v,
  Vec2,
  within,
} from './math';
import {
  PLAIN,
  StreamKind,
  Terrain,
  Zone,
} from './zones';

/**
 * A procedurally generated landscape: rolling hills, a small mountain in each zone with streams of water or lava, where they spring, bridges over those,
 * boulders, groves of trees and bushes. The places of the games are picked from it
 * on the fly, so each game can happen somewhere else.
 *
 * The map is an island. It has a middle and an outside, so some places are closer to everything than others: that is
 * where a big town can grow, with villages around it (see rules/trade.ts).
 */

export interface Tree {
  pos: Vec2;
  trunkRadius: number;
  height: number;
  blossom: boolean;
}

export interface Bush {
  pos: Vec2;
  radius: number;
}

export interface Boulder {
  pos: Vec2;
  radius: number;
  height: number;
}

/** A small mountain, about as wide as the area of a flower hunt: steep, but anyone can walk over it. */
export interface Mountain {
  center: Vec2;
  /** How far its springs are turned from the north, south, east and west where their streams go (radians). */
  turn: number;
}

/** Where the streams of a zone come from: its mountain, or in a zone with canyons just the spot where they cross. */
interface Source extends Mountain {
  bare: boolean;
}

export interface Stream {
  /** Its course, from its spring on a mountain down to the sea, or to the stream it flows into. (A canyon has no spring: it runs from edge to edge.) */
  points: Vec2[];
  /** Water surface height at each point. */
  waterY: number[];
}

export interface Bridge {
  center: Vec2;
  /** Unit vector along the bridge (across the stream). */
  dir: Vec2;
  length: number;
  width: number;
  /** Deck height at each end. */
  yA: number;
  yB: number;
}

export interface Arena {
  id: number;
  center: Vec2;
  radius: number;
}

export interface Obstacle {
  pos: Vec2;
  radius: number;
}

// ---- noise -------------------------------------------------------------------

class ValueNoise {
  private readonly perm = new Uint8Array(512);
  private readonly vals = new Float32Array(256);
  constructor(rng: Rng) {
    const p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) {
      const j = rng.int(0, i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    for (let i = 0; i < 256; i++) this.vals[i] = rng.next() * 2 - 1;
  }
  private lattice(ix: number, iz: number) {
    return this.vals[this.perm[(ix & 255) + this.perm[iz & 255]]];
  }
  /** Smooth noise in -1..1. */
  at(x: number, z: number) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const sx = fx * fx * (3 - 2 * fx);
    const sz = fz * fz * (3 - 2 * fz);
    const a = this.lattice(ix, iz);
    const b = this.lattice(ix + 1, iz);
    const c = this.lattice(ix, iz + 1);
    const d = this.lattice(ix + 1, iz + 1);
    return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
  }
}

// ---- the world ---------------------------------------------------------------

export const WATER_DEPTH = 0.9;
/** Half the width of every stream. */
export const STREAM_HALF_WIDTH = 2.5;
/** Height of the sea around the island, and how far out from the shore it gets deep (meters). */
export const SEA = -3;
const SEA_SLOPE = 8;
/** The shore lies this far in from the edge of the map (meters), at least and at most: it is not a straight line. */
const SHORE = [5, 15];
/** The corners of the island are round, with about this radius (meters)... */
const SHORE_CORNER = 60;
/** ...and over this many meters the land goes down to the sea. */
const BEACH = 30;
/** How wide a mountain is from its middle to its foot, and how high above the sea of hills around it (meters). */
export const MOUNTAIN_RADIUS = 32;
export const MOUNTAIN_HEIGHT = 25;
/** How far a mountain is from the middle of its zone, as a share of half the zone: a town can stand there. */
const MOUNTAIN_OFF = [0.32, 0.42];
/** Streams spring this far from the top of a mountain. */
const SPRING = 13;
/** From here up a mountain (see mountainAt) no trees grow, and from here no bushes. */
const TREE_LINE = 0.3;
const BUSH_LINE = 0.45;
/** Above this, a mountain is no place to look for land for anything. */
const MOUNTAIN_FOOT = 0.1;
/** Meters between two points along a stream. */
const STREAM_STEP = 3;
/** Streams leave a mountain without bends, and start to meander (and turn to where they go) over this many meters. */
const STRAIGHT = 60;
/** Streams come down to the height of the sea (or of the stream they flow into) over this many meters, and no bridge stands closer to the shore than this. */
const MOUTH = 45;
const BRIDGE_INLAND = 12;
/** Bridges keep this far from where two streams meet (meters). */
const JUNCTION = 14;
/** Land without a bridge to the rest gets one if it is bigger than this (square meters). */
const CUT_OFF = 150;
const BUCKET = 8;
/** Meters on either side of a border between two zones over which their land blends: no hard line anywhere. */
export const ZONE_BLEND = 20;
/** How much land a zone's counts of boulders and trees are for: 320 x 320 m. A bigger map has as many per square meter. */
const USUAL_AREA = 320 * 320;

const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/** The thickest trunk, and the biggest bush, from the middle. */
export const TRUNK_MAX = 0.5;
export const BUSH_MAX = 1.4;

export class World {
  /** Half the map's longer side: a search this far around any spot reaches all of the map. */
  readonly halfSize: number;
  /** Half the map's width east-west and north-south. */
  readonly halfX: number;
  readonly halfZ: number;
  /** The map's width east-west and north-south, the strip of sea around the island included. */
  readonly sizeX: number;
  readonly sizeZ: number;
  /** Samples east-west and north-south of the 1 m height and water grids. */
  readonly nx: number;
  readonly nz: number;
  private readonly heights: Float32Array;
  /** How far inland a sample is (meters; negative: in the sea). */
  private readonly inland: Float32Array;
  /** Distance to the nearest stream's centerline (capped), per sample. The sea (or the canyon around the land) counts as a stream too: so far from its shore. */
  private readonly streamDist: Float32Array;
  /** The same for the streams alone (for drawing them). */
  private readonly channelDist: Float32Array;
  /** Water surface height of the nearest stream or the sea, per sample. */
  private readonly waterLevel: Float32Array;
  /** One in each strip, in their order, but for those with canyons. */
  readonly mountains: Mountain[];
  readonly streams: Stream[] = [];
  readonly bridges: Bridge[] = [];
  readonly trees: Tree[] = [];
  readonly bushes: Bush[] = [];
  readonly boulders: Boulder[] = [];
  private readonly boulderSpots = new Set<Vec2>();
  /** The boulders and bushes that roads took away for as long as they are there (see RoadNet), by their `pos` (the same object). */
  cleared: ReadonlySet<Vec2> = new Set();
  /** Goes up whenever one of them goes or comes back. */
  clearedVersion = 0;
  /** Called with the boulders and bushes that just went or came back. */
  readonly onCleared: ((changed: ReadonlySet<Vec2>) => void)[] = [];
  private readonly obstacleBuckets: Buckets<Obstacle>;
  private readonly bushBuckets: Buckets<Bush>;
  /** The trees, by their index in `trees`. */
  private readonly treeBuckets: Buckets<number>;
  readonly spawnPoint: Vec2;
  readonly firstArena: Arena;
  private readonly noise: ValueNoise;
  private readonly detail: ValueNoise;
  /** The zones of the world: squares in a grid, row by row from the north-west (see Zone.strips); one zone: just that one. */
  readonly strips: Zone[];
  /** How many strips there are side by side, and how many rows of them. */
  readonly columns: number;
  readonly rows: number;
  /** How wide each strip is, east-west and north-south: the whole map for a world of one zone. */
  readonly stripWidth: number;

  constructor(
    readonly seed = 7,
    halfSize?: number,
    /** The zone this land is in: it shapes the land, and the games on it (see zones.ts). */
    readonly zone: Zone = PLAIN,
  ) {
    const rng = new Rng(seed);
    halfSize ??= zone.halfSize ?? 200;
    this.strips = zone.strips?.length ? zone.strips : [zone];
    this.columns = zone.strips?.length ? (zone.columns ?? this.strips.length) : 1;
    this.rows = this.strips.length / this.columns;
    this.halfX = halfSize * this.columns;
    this.halfZ = halfSize * this.rows;
    this.halfSize = Math.max(this.halfX, this.halfZ);
    this.sizeX = this.nx = this.halfX * 2;
    this.sizeZ = this.nz = this.halfZ * 2;
    this.stripWidth = halfSize * 2;
    setMapSize(this.sizeX, this.sizeZ);
    this.obstacleBuckets = new Buckets(this.sizeX, this.sizeZ);
    this.bushBuckets = new Buckets(this.sizeX, this.sizeZ);
    this.treeBuckets = new Buckets(this.sizeX, this.sizeZ);
    this.noise = new ValueNoise(rng);
    this.detail = new ValueNoise(rng);
    const sources = this.strips.map((z, k): Source => {
      const at = scale(fromHeading(rng.range(0, Math.PI * 2)), rng.range(MOUNTAIN_OFF[0], MOUNTAIN_OFF[1]) * (this.stripWidth / 2));
      return { center: add(this.middleOf(k), at), turn: rng.range(-0.7, 0.7), bare: z.streams === 'canyon' };
    });
    this.mountains = sources.filter((s) => !s.bare);
    this.heights = new Float32Array(this.nx * this.nz);
    this.inland = new Float32Array(this.nx * this.nz);
    this.streamDist = new Float32Array(this.nx * this.nz).fill(99);
    this.waterLevel = new Float32Array(this.nx * this.nz);

    for (let j = 0; j < this.nz; j++) {
      for (let i = 0; i < this.nx; i++) {
        this.inland[j * this.nx + i] = this.shoreDist(i - this.halfX, j - this.halfZ);
        this.heights[j * this.nx + i] = this.baseHeight(i - this.halfX, j - this.halfZ);
      }
    }
    this.addStreams(rng, sources);
    this.carveStreams();
    this.channelDist = this.streamDist.slice();
    this.addSea();
    for (const s of this.streams) this.addBridges(rng, s);
    this.joinLand();
    this.scatterProps(rng);
    this.firstArena = this.findArenaSite(rng, this.middleOf(this.home ?? 0), 0, 70, 1, this.home) ?? { id: 1, center: this.middleOf(this.home ?? 0), radius: 24 };
    this.spawnPoint = this.findLand(rng, this.firstArena.center, this.firstArena.radius + 8, this.firstArena.radius + 14, this.home);
  }

  // ---- zones -----------------------------------------------------------------

  /** Whether there is more than one zone. */
  get mixed() {
    return this.strips.length > 1;
  }

  /** The strip you start in: that of the start zone. Undefined in a world of one zone, where any place will do. */
  get home(): number | undefined {
    return this.mixed ? Math.max(0, this.strips.findIndex((z) => z.id === 'start')) : undefined;
  }

  /** The middle of a strip (in a world of one zone, of the island). */
  middleOf(strip: number): Vec2 {
    return v(this.columnMiddle(strip % this.columns), (Math.floor(strip / this.columns) - (this.rows - 1) / 2) * this.stripWidth);
  }

  /** Where the middle of a column of strips is, east-west. */
  columnMiddle(column: number): number {
    return (column - (this.columns - 1) / 2) * this.stripWidth;
  }

  /** Which column of strips an x is in, from the west. */
  columnAt(x: number): number {
    return Math.max(0, Math.min(this.columns - 1, Math.floor((x + this.halfX) / this.stripWidth)));
  }

  private rowAt(z: number): number {
    return Math.max(0, Math.min(this.rows - 1, Math.floor((z + this.halfZ) / this.stripWidth)));
  }

  /** Which strip a spot is in (0 in a world of one zone). */
  stripAt(p: Vec2): number {
    return this.rowAt(p.z) * this.columns + this.columnAt(p.x);
  }

  /** The zone a spot is in: what its games pay, and what bots do there. */
  zoneAt(p: Vec2): Zone {
    return this.strips[this.stripAt(p)];
  }

  /** What is in the streams of a column of strips: the same in all of them, so that streams can run on from one to the next. */
  columnStreams(column: number): StreamKind {
    return this.strips[column].streams ?? 'water';
  }

  /** What is in the streams at this x. */
  streamKindAt(x: number): StreamKind {
    return this.columnStreams(this.columnAt(x));
  }

  /** How far from the middle of a strip its neighbor begins to show: nowhere closer than this is there any other zone. */
  private get pure(): number {
    return this.stripWidth / 2 - ZONE_BLEND;
  }

  /**
   * How much of each strip's zone there is at this spot: all of one, except within ZONE_BLEND of a border, where it shades
   * from one into the other (half and half on the border; where four meet, a quarter of each). The weights add up to 1.
   */
  mixAt(p: Vec2): { strip: number; weight: number }[] {
    const here = this.stripAt(p);
    if (this.strips.length === 1) return [{ strip: 0, weight: 1 }];
    const column = here % this.columns;
    const row = (here - column) / this.columns;
    const east = this.towardNext(p.x - this.columnMiddle(column), column, this.columns);
    const south = this.towardNext(p.z - (row - (this.rows - 1) / 2) * this.stripWidth, row, this.rows);
    const out = [{ strip: here, weight: (1 - east.share) * (1 - south.share) }];
    if (east.share) out.push({ strip: here + east.step, weight: east.share * (1 - south.share) });
    if (south.share) out.push({ strip: here + south.step * this.columns, weight: (1 - east.share) * south.share });
    if (east.share && south.share) out.push({ strip: here + east.step + south.step * this.columns, weight: east.share * south.share });
    return out;
  }

  /** Along one axis, `off` from the middle of the k-th of n: which way the closest neighbor is, and how much of it there is here. */
  private towardNext(off: number, k: number, n: number): { step: number; share: number } {
    const step = off < 0 ? -1 : 1;
    const edge = this.stripWidth / 2 - Math.abs(off);
    if (edge >= ZONE_BLEND || k + step < 0 || k + step >= n) return { step, share: 0 };
    // Across the band, from ZONE_BLEND inside this strip to as far inside the next one, the next one's share rises
    // smoothly from 0 to 1; this side is the first half of it.
    return { step, share: smooth((ZONE_BLEND - edge) / (2 * ZONE_BLEND)) };
  }

  /** The shape of the land at this spot: the zones' terrain, blended near a border. */
  landAt(p: Vec2): Terrain {
    const here = this.stripAt(p);
    const m = this.middleOf(here);
    if (Math.max(Math.abs(p.x - m.x), Math.abs(p.z - m.z)) < this.pure) return this.strips[here].terrain;
    const mix = this.mixAt(p);
    if (mix.length === 1) return this.strips[mix[0].strip].terrain;
    const out = { hills: 0, boulders: 0, trees: 0, grove: 0, open: 0, blossom: 0, bridgeEvery: 0 };
    for (const { strip, weight } of mix) {
      const t = this.strips[strip].terrain;
      for (const key of Object.keys(out) as (keyof Terrain)[]) out[key] += t[key] * weight;
    }
    return out;
  }

  /** Whether villages raid each other in any of the zones (see Zone.war). */
  get war(): boolean {
    return this.strips.some((z) => z.war);
  }

  /** The strip that a game at this spot must stay in when it moves on: in a mixed world its zone's; otherwise none. */
  regionOf(p: Vec2): number | undefined {
    return this.mixed ? this.stripAt(p) : undefined;
  }

  /**
   * The zones, for giving each its own games as the game starts: `region` is the strip to keep them in (none in a world of
   * one zone), and `home` says whether you start there.
   */
  get regions(): { zone: Zone; region: number | undefined; home: boolean }[] {
    return this.strips.map((zone, k) => ({ zone, region: this.mixed ? k : undefined, home: !this.mixed || k === this.home }));
  }

  /** A random spot in a strip (anywhere, in a world of one zone). */
  pointIn(rng: Rng, strip: number | undefined): Vec2 {
    const all = strip === undefined || !this.mixed;
    const c = all ? v(0, 0) : this.middleOf(strip);
    const wide = all ? this.halfX : this.stripWidth / 2;
    const high = all ? this.halfZ : this.stripWidth / 2;
    for (let i = 0; ; i++) {
      const p = v(c.x + rng.range(-wide, wide), c.z + rng.range(-high, high));
      if (this.inlandAt(p) > 0 || i > 50) return p;
    }
  }

  /**
   * A random spot on the island between rMin and rMax from c. With a strip, one in that strip. A few tries around c, and if none of
   * them lands there (c is far from it), anywhere in it. From nearby to further than the map is big: anywhere, all places alike.
   */
  pointNear(rng: Rng, c: Vec2, rMin: number, rMax: number, strip?: number): Vec2 {
    if (rMin <= 0 && rMax >= this.halfSize) return this.pointIn(rng, strip);
    for (let i = 0; i < 12; i++) {
      const p = add(c, scale(fromHeading(rng.range(0, Math.PI * 2)), rng.range(rMin, rMax)));
      if (this.inlandAt(p) > 0 && (strip === undefined || !this.mixed || this.stripAt(p) === strip)) return p;
    }
    return this.pointIn(rng, strip);
  }

  /** Noise with features about `scale` meters across. */
  private bumps(noise: ValueNoise, x: number, z: number, scale: number, ox = 0, oz = 0) {
    return noise.at(x / scale + ox, z / scale + oz);
  }

  /** How far inland a spot is (meters; negative: in the sea, or in the canyon that is around a zone with canyons). Also for spots past the edge of the map. */
  shoreDist(x: number, z: number) {
    const r = Math.min(SHORE_CORNER, this.halfZ / 2);
    const qx = Math.abs(x) - (this.halfX - r);
    const qz = Math.abs(z) - (this.halfZ - r);
    const edge = r - (Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(0, Math.max(qx, qz)));
    return edge - (SHORE[0] + ((SHORE[1] - SHORE[0]) * (1 + this.bumps(this.noise, x, z, 28, 7, 53))) / 2);
  }

  /**
   * How much the land at this x ends in the sea: 1, but 0 in a zone with canyons, which ends in a canyon instead. Next to another zone
   * the edge of the land there comes down to the sea of that one.
   */
  seaShare(x: number): number {
    const here = this.columnAt(x);
    const dry = (k: number) => this.columnStreams(k) === 'canyon';
    if (!dry(here)) return 1;
    const off = x - this.columnMiddle(here);
    const next = here + (off < 0 ? -1 : 1);
    return next < 0 || next >= this.columns || dry(next) ? 0 : 1 - smooth((this.stripWidth / 2 - Math.abs(off)) / (2 * ZONE_BLEND));
  }

  /** The hills by themselves, without mountains, streams or a shore. Also for spots past the edge of the map. */
  hillsAt(x: number, z: number) {
    const bumps =
      this.bumps(this.noise, x, z, 90) * 11 + this.bumps(this.noise, x, z, 35, 17, -5) * 4 + this.bumps(this.detail, x, z, 9) * 0.5;
    return (bumps < 0 ? bumps * 0.6 : bumps) * this.landAt(v(x, z)).hills; // flatter valleys make meadows
  }

  private baseHeight(x: number, z: number) {
    const h = this.hillsAt(x, z);
    const sea = this.seaShare(x);
    // (To the edge of a canyon the land just goes on.)
    return sea < 1 ? h + (this.shoreHeight(x, z, h) - h) * sea : this.shoreHeight(x, z, h);
  }

  /** The height of land that goes down to the sea, with hills of height h. */
  private shoreHeight(x: number, z: number, h: number) {
    const far = this.shoreDist(x, z);
    if (far <= 0) return SEA + 0.3 + Math.max(-1, far / SEA_SLOPE) * 2.5;
    if (far < BEACH) return SEA + 0.3 + (h - SEA - 0.3) * smooth(far / BEACH);
    const up = this.mountainAt(v(x, z));
    // (Steeper toward the top, with crags.)
    return up ? h * (1 - up) + MOUNTAIN_HEIGHT * up ** 1.3 + this.bumps(this.detail, x, z, 5) * 1.6 * up : h;
  }

  /** How far up a mountain a spot is: 0 beside it, 1 on the top. Its foot is not quite round. */
  mountainAt(p: Vec2): number {
    for (const { center } of this.mountains) {
      const d = dist(center, p);
      if (d > MOUNTAIN_RADIUS * 1.2) continue;
      return Math.max(0, 1 - d / (MOUNTAIN_RADIUS * (1 + 0.2 * this.bumps(this.noise, p.x, p.z, 14, 3, 71))));
    }
    return 0;
  }

  /** The sea is a water like the streams: nobody walks into it, and nothing is built in it. So is the canyon around a zone with canyons. */
  private addSea() {
    for (let i = 0; i < this.inland.length; i++) {
      const d = this.inland[i] + STREAM_HALF_WIDTH;
      if (d >= this.streamDist[i]) continue;
      this.streamDist[i] = Math.max(0, d);
      // (What falls into a canyon is gone at its edge.)
      const edge = this.heights[i] + 0.1;
      this.waterLevel[i] = edge + (SEA - edge) * this.seaShare((i % this.nx) - this.halfX);
    }
  }

  // ---- streams and bridges ---------------------------------------------------

  /**
   * The streams spring on the mountains and flow north, south, east and west down to the sea: from a zone's mountain they cut its land in
   * pieces of some size. Canyons do not spring anywhere: they cross in one spot, and run from edge to edge. Between two zones there is one stream instead of two: it flows from one mountain into a stream of the other.
   */
  private addStreams(rng: Rng, sources: Source[]) {
    const [north, south, east, west] = [v(0, -1), v(0, 1), v(1, 0), v(-1, 0)];
    const { columns, rows } = this;
    const last = columns - 1;
    const add = (s: Stream) => (this.streams.push(s), s);
    /** Two streams from the same source, or one canyon through it. */
    const both = (m: Source, a: Vec2, b: Vec2) => {
      const [one, two] = [this.course(rng, m, a), this.course(rng, m, b)];
      if (!m.bare) return [add(one), add(two)];
      const all = add(canyon(one, two));
      return [all, all];
    };
    const canyon = (one: Stream, two: Stream): Stream => ({ points: [...one.points.reverse(), ...two.points.slice(1)], waterY: [...one.waterY.reverse(), ...two.waterY.slice(1)] });
    if (rows === 1) {
      const down = sources.map((m) => both(m, north, south));
      if (!last) both(sources[0], west, east);
      else {
        add(this.course(rng, sources[0], west));
        add(this.course(rng, sources[last], east));
      }
      for (let k = 0; k < last; k++) this.join(rng, sources, k, (to, side) => down[to][side]);
      return;
    }
    // In a grid of zones, first what ends in the sea, or runs through a whole column of canyons.
    /** The stream that leaves the north and the south side of a source, and for a source at the side of the world the one to the sea there. */
    const up: Stream[] = [];
    const down: Stream[] = [];
    const out: Stream[] = [];
    for (let c = 0; c < columns; c++) {
      const column = Array.from({ length: rows }, (_, r) => r * columns + c);
      const [top, bottom] = [column[0], column[rows - 1]];
      if (sources[top].bare) {
        // One canyon from the north edge to the south edge, by way of every source of the column.
        up[top] = add(canyon(this.course(rng, sources[top], north), { points: [], waterY: [] }));
        for (const k of column.slice(0, -1)) down[k] = up[k + columns] = add(this.through(rng, sources[k], sources[k + columns]));
        down[bottom] = add(this.course(rng, sources[bottom], south));
      } else {
        up[top] = add(this.course(rng, sources[top], north));
        down[bottom] = add(this.course(rng, sources[bottom], south));
      }
      for (const k of column) if (!sources[k].bare && (c === 0 || c === last)) out[k] = add(this.course(rng, sources[k], c ? east : west));
    }
    // Then from zone to zone: east-west into the canyons, and north-south into the stream to the sea of the next one.
    for (let k = 0; k < sources.length; k++) if (k % columns < last) this.join(rng, sources, k, (to, side) => (side ? down : up)[to]);
    for (let k = 0; k + columns < sources.length; k++) {
      const to = k + columns;
      if (sources[k].bare) continue;
      // (Well away from the mountain there.)
      add(this.course(rng, sources[k], south, { source: sources[to], stream: out[to], side: k % columns ? 60 : -60 }));
    }
  }

  /** The stream between strip k and the one east of it: into the stream `of` that one that leaves it on the north (0) or south (1) side. */
  private join(rng: Rng, sources: Source[], k: number, of: (strip: number, side: number) => Stream) {
    // Out of a zone with water or lava into the canyons of one without: there it falls over the edge.
    const from = this.strips[k].streams === 'canyon' ? k + 1 : k;
    const to = from === k ? k + 1 : k;
    // Into the stream on this side of the other source, well away from that.
    const side = sources[from].center.z < sources[to].center.z ? 0 : 1;
    this.streams.push(this.course(rng, sources[from], from === k ? v(1, 0) : v(-1, 0), { source: sources[to], stream: of(to, side), side: side ? 60 : -60 }));
  }

  /** A canyon from one source to the next one south of it. */
  private through(rng: Rng, a: Source, b: Source): Stream {
    const far = b.center.z - a.center.z;
    const waves = [1, 2, 3].map((k, i) => ({ k, amp: [rng.range(12, 30), rng.range(6, 14), rng.range(2, 6)][i], phase: rng.range(0, Math.PI * 2) }));
    const n = Math.round(far / STREAM_STEP);
    const points = Array.from({ length: n + 1 }, (_, i): Vec2 => {
      const at = (i / n) * far;
      const free = smooth(at / STRAIGHT) * smooth((far - at) / STRAIGHT);
      const bends = waves.reduce((sum, w) => sum + w.amp * Math.sin((2 * Math.PI * w.k * at) / this.stripWidth + w.phase), 0);
      return v(a.center.x + (b.center.x - a.center.x) * smooth(at / far) + bends * free, a.center.z + at);
    });
    const raw = points.map((q) => this.baseHeight(q.x, q.z));
    const waterY = points.map((_, i) => {
      let sum = 0;
      for (let k = i - 8; k <= i + 8; k++) sum += raw[Math.max(0, Math.min(n, k))];
      // (As high at both ends as the other canyons there: see course.)
      const near = Math.min(i, n - i) * STREAM_STEP;
      const end = raw[i < n / 2 ? 0 : n] - 1.2;
      return end + (sum / 17 - 1.2 - end) * smooth(near / MOUTH);
    });
    return { points, waterY };
  }

  /** A stream from its source in a direction, meandering with a few waves, to the edge of the land or `into` a stream of another source, `side` meters east or south of that one. */
  private course(rng: Rng, m: Source, dir: Vec2, into?: { source: Source; stream: Stream; side: number }): Stream {
    const from = m.bare ? 0 : SPRING;
    const waves = [1, 2, 3, 5].map((k, i) => ({
      k,
      amp: [rng.range(12, 30), rng.range(6, 14), rng.range(3, 7), rng.range(1, 3)][i],
      phase: rng.range(0, Math.PI * 2),
    }));
    const side = v(Math.abs(dir.z), Math.abs(dir.x));
    // How far it is to the other source, along the stream and sideways.
    const to = into && sub(into.source.center, m.center);
    const far = to ? Math.abs(to.x * dir.x + to.z * dir.z) : Infinity;
    const shift = to ? to.x * side.x + to.z * side.z + into!.side : 0;
    const lateral = (a: number) => {
      // (No bends at either end, so that it leaves its source and meets the other stream where it should.)
      const free = smooth((a - from) / STRAIGHT) * (into ? smooth((far - STRAIGHT - a) / STRAIGHT) : 1);
      const bends = waves.reduce((sum, w) => sum + w.amp * Math.sin((2 * Math.PI * w.k * a) / this.stripWidth + w.phase), 0);
      return bends * free + (into ? shift * smooth((a - STRAIGHT) / (far - 2 * STRAIGHT)) : 0);
    };
    const points: Vec2[] = [];
    let end: number | undefined;
    for (let a = from; a < this.sizeX; a += STREAM_STEP) {
      const turn = m.turn * (1 - smooth((a - from) / STRAIGHT));
      const out = fromHeading(heading(dir) + turn);
      const q = add(m.center, add(scale(out, a), scale(side, lateral(a))));
      const meets = into ? into.stream.points.findIndex((p) => within(p, q, STREAM_STEP)) : -1;
      if (meets >= 0) {
        points.push({ ...into!.stream.points[meets] });
        end = into!.stream.waterY[meets];
        break;
      }
      points.push(q);
      // (To a bit into the sea.)
      if (this.shoreDist(q.x, q.z) <= -4) break;
    }
    // The water follows the terrain, smoothed along the course and sunk into a channel, down to where it flows into.
    const raw = points.map((q) => this.baseHeight(q.x, q.z));
    // (All that cross in one spot are as high there.)
    const start = m.bare ? raw[0] - 1.2 : undefined;
    const waterY = points.map((q, i) => {
      let sum = 0;
      for (let k = i - 8; k <= i + 8; k++) sum += raw[Math.max(0, Math.min(raw.length - 1, k))];
      const sea = this.seaShare(q.x) * (1 - smooth(this.shoreDist(q.x, q.z) / MOUTH));
      let y = sum / 17 - 1.2;
      y += (SEA - y) * sea;
      if (start !== undefined) y = start + (y - start) * smooth((i * STREAM_STEP) / MOUTH);
      return end === undefined ? y : end + (y - end) * smooth(((points.length - 1 - i) * STREAM_STEP) / MOUTH);
    });
    return { points, waterY };
  }

  private carveStreams() {
    const { halfX, halfZ } = this;
    const half = STREAM_HALF_WIDTH;
    const reach = half * 5;
    for (const s of this.streams) {
      for (let k = 0; k < s.points.length - 1; k++) {
        const a = s.points[k];
        const b = s.points[k + 1];
        const ab = sub(b, a);
        const abl = ab.x * ab.x + ab.z * ab.z;
        const minX = Math.floor(Math.min(a.x, b.x) - reach);
        const maxX = Math.ceil(Math.max(a.x, b.x) + reach);
        const minZ = Math.floor(Math.min(a.z, b.z) - reach);
        const maxZ = Math.ceil(Math.max(a.z, b.z) + reach);
        for (let z = minZ; z <= maxZ; z++) {
          for (let x = minX; x <= maxX; x++) {
            const t = Math.max(0, Math.min(1, ((x - a.x) * ab.x + (z - a.z) * ab.z) / abl));
            const d = Math.hypot(x - (a.x + ab.x * t), z - (a.z + ab.z * t));
            if (x < -halfX || x >= halfX || z < -halfZ || z >= halfZ) continue;
            const idx = (z + halfZ) * this.nx + x + halfX;
            // (In the sea there is no channel.)
            if (this.inland[idx] <= 0) continue;
            if (d < this.streamDist[idx]) {
              this.streamDist[idx] = d;
              this.waterLevel[idx] = s.waterY[k] + (s.waterY[k + 1] - s.waterY[k]) * t;
            }
          }
        }
      }
    }
    // Shape the channel and its banks from the distance field.
    for (let idx = 0; idx < this.heights.length; idx++) {
      const d = this.streamDist[idx];
      if (d > half * 5) continue;
      const water = this.waterLevel[idx];
      const h = this.heights[idx];
      if (d <= half) {
        const k = d / half;
        const bed = water - WATER_DEPTH;
        this.heights[idx] = bed + (water - 0.1 - bed) * k * k;
      } else {
        // Banks: just above the water at the edge, blending back into the hills.
        const k = Math.min(1, (d - half) / (half * 4));
        const s = k * k * (3 - 2 * k);
        const bank = water + 0.3 + (d - half) * 0.15;
        this.heights[idx] = bank * (1 - s) + h * s;
      }
    }
  }

  private addBridges(rng: Rng, s: Stream) {
    let walked = rng.range(20, 45);
    // (Not right where it meets another one, nor on the mountain: there you can walk around its spring.)
    const others = this.streams.filter((o) => o !== s);
    for (let i = 1; i < s.points.length - 1; i++) {
      walked += STREAM_STEP;
      const c = s.points[i];
      if (walked < this.landAt(c).bridgeEvery || this.inlandAt(c) < BRIDGE_INLAND || this.mountainAt(c) > 0) continue;
      if (others.some((o) => o.points.some((p) => within(p, c, JUNCTION)))) continue;
      walked = rng.range(-10, 10);
      this.addBridge(s, i);
    }
  }

  /** A bridge over a stream at one of its points. */
  private addBridge(s: Stream, i: number) {
    const c = s.points[i];
    const tangent = norm(sub(s.points[i + 1], s.points[i - 1]));
    const dir = v(-tangent.z, tangent.x);
    let length = STREAM_HALF_WIDTH * 2 + 4;
    while (length < STREAM_HALF_WIDTH * 2 + 14) {
      const a = add(c, scale(dir, -length / 2));
      const b = add(c, scale(dir, length / 2));
      if (!this.isWater(a) && !this.isWater(b)) break;
      length += 1;
    }
    const a = add(c, scale(dir, -length / 2));
    const b = add(c, scale(dir, length / 2));
    const water = this.sample(this.waterLevel, c.x, c.z);
    this.bridges.push({
      center: { ...c },
      dir,
      length,
      width: 3,
      yA: Math.max(this.terrainAt(a.x, a.z), water + 0.4),
      yB: Math.max(this.terrainAt(b.x, b.z), water + 0.4),
    });
  }

  /** Where streams and the sea cut land off from the rest without a bridge, it gets one: every place can be walked to. */
  private joinLand() {
    const { nx, nz, halfX, halfZ } = this;
    for (let round = 0; round < 8; round++) {
      // The pieces of land that hang together, bridges included.
      const part = new Int32Array(nx * nz);
      const sizes = [0];
      const dry = (i: number, j: number) => !this.blocked(v(i - halfX, j - halfZ));
      const open: number[] = [];
      for (let start = 0; start < part.length; start++) {
        if (part[start] || !dry(start % nx, Math.floor(start / nx))) continue;
        const id = sizes.length;
        sizes.push(0);
        part[start] = id;
        open.push(start);
        while (open.length) {
          const at = open.pop()!;
          sizes[id]++;
          const [i, j] = [at % nx, Math.floor(at / nx)];
          for (const [x, y] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
            if (x < 0 || y < 0 || x >= nx || y >= nz || part[y * nx + x] || !dry(x, y)) continue;
            part[y * nx + x] = id;
            open.push(y * nx + x);
          }
        }
      }
      const main = sizes.indexOf(Math.max(...sizes));
      const partAt = (p: Vec2) => part[Math.round(onMapZ(p.z) + halfZ) * nx + Math.round(onMapX(p.x) + halfX)] ?? 0;
      let best: { s: Stream; i: number; inland: number } | undefined;
      for (const s of this.streams) {
        for (let i = 1; i < s.points.length - 1; i++) {
          const t = norm(sub(s.points[i + 1], s.points[i - 1]));
          const sides = [1, -1].map((k) => partAt(add(s.points[i], scale(v(-t.z, t.x), k * (STREAM_HALF_WIDTH + 3)))));
          if (sides[0] === sides[1] || !sides.every((x) => x && (x === main || sizes[x] > CUT_OFF))) continue;
          const inland = this.inlandAt(s.points[i]);
          if (!best || inland > best.inland) best = { s, i, inland };
        }
      }
      if (!best) return;
      this.addBridge(best.s, best.i);
    }
  }

  // ---- props -----------------------------------------------------------------

  private scatterProps(rng: Rng) {
    const grove = (x: number, z: number) => this.bumps(this.noise, x, z, 40, 31, -9);
    const bushy = (x: number, z: number) => this.bumps(this.noise, x, z, 25, -13, 41);
    const free = (p: Vec2, r: number) =>
      this.streamDistAt(p) > STREAM_HALF_WIDTH + r + 1 &&
      this.obstaclesNear(p, r + 1.2).length === 0 &&
      !this.bridges.some((b) => dist(b.center, p) < b.length / 2 + 4);
    // A spot in strip k. In a mixed world each strip has its zone's boulders and trees, as many per square meter as in
    // that zone's own world; a little spread across the borders, so each zone fades into the next.
    const spot = (k: number) => {
      const H = this.stripWidth / 2;
      if (!this.mixed) return v(rng.range(-H, H), rng.range(-H, H));
      const m = this.middleOf(k);
      const along = (c: number) => c + rng.range(-H, H) + rng.range(-ZONE_BLEND, ZONE_BLEND);
      return onMap(v(along(m.x), along(m.z)));
    };
    const share = this.stripWidth ** 2 / USUAL_AREA;

    this.strips.forEach((z, k) => {
      const count = Math.round(z.terrain.boulders * share);
      for (let i = 0; i < count; i++) {
        const p = spot(k);
        const r = rng.next() < 0.15 ? rng.range(1.8, 3.2) : rng.range(0.6, 1.6);
        if (!free(p, r)) continue;
        this.addObstacle({ pos: p, radius: r });
        this.boulderSpots.add(p);
        this.boulders.push({ pos: p, radius: r, height: r * rng.range(0.7, 1.2) });
      }
    });
    this.strips.forEach((z, k) => {
      const want = Math.round(z.terrain.trees * share);
      for (let i = 0, grown = 0; i < 12000 * share && grown < want; i++) {
        const p = spot(k);
        const land = this.landAt(p);
        const g = grove(p.x, p.z);
        if (rng.next() > (g > 0.25 ? land.grove : land.open)) continue;
        if (!free(p, 0.5) || this.mountainAt(p) > TREE_LINE) continue;
        const blossom = g < 0.25 ? rng.next() < land.blossom : rng.next() < land.blossom / 7;
        const t: Tree = {
          pos: p,
          trunkRadius: blossom ? 0.35 : TRUNK_MAX,
          height: blossom ? rng.range(3.2, 4.6) : rng.range(5, 9),
          blossom,
        };
        this.trees.push(t);
        grown++;
        this.addObstacle({ pos: p, radius: t.trunkRadius });
        this.treeBuckets.add(p, this.trees.length - 1);
      }
    });
    // Bushes do not depend on the zone.
    const bushes = 1400 * share * this.strips.length;
    for (let i = 0; i < 15000 * share * this.strips.length && this.bushes.length < bushes; i++) {
      const p = v(rng.range(-this.halfX, this.halfX), rng.range(-this.halfZ, this.halfZ));
      if (rng.next() > (bushy(p.x, p.z) > 0 ? 0.6 : 0.15)) continue;
      const r = rng.range(0.9, BUSH_MAX);
      if (!free(p, r) || this.mountainAt(p) > BUSH_LINE) continue;
      if (this.bushesNear(p, 3).length > 0) continue;
      const b = { pos: p, radius: r };
      this.bushes.push(b);
      this.bushBuckets.add(p, b);
    }
  }

  private addObstacle(o: Obstacle) {
    this.obstacleBuckets.add(o.pos, o);
  }

  /** Whether what has this `pos` (the same object) is a boulder. */
  isBoulder(pos: Vec2): boolean {
    return this.boulderSpots.has(pos);
  }

  /** From now on these boulders and bushes (by their `pos`) are gone, and all others are there. */
  clear(gone: ReadonlySet<Vec2>) {
    const changed = new Set([...gone].filter((p) => !this.cleared.has(p)));
    for (const p of this.cleared) if (!gone.has(p)) changed.add(p);
    if (!changed.size) return;
    this.cleared = gone;
    this.clearedVersion++;
    for (const f of this.onCleared) f(changed);
  }

  /**
   * Tree trunks and boulders that come within r of p. `all`: also the boulders that a road took away. Those come back, so nothing
   * that is to stay can go there; and where a road runs must not depend on what other roads cleared.
   */
  obstaclesNear(p: Vec2, r: number, all = false): Obstacle[] {
    const out: Obstacle[] = [];
    for (const o of this.obstacleBuckets.around(p, r + 3.5)) if (within(o.pos, p, r + o.radius) && (all || !this.cleared.has(o.pos))) out.push(o);
    return out;
  }

  /** Bushes whose centers are within r of p. `all`: also those that a road took away. */
  bushesNear(p: Vec2, r: number, all = false): Bush[] {
    const out: Bush[] = [];
    for (const b of this.bushBuckets.around(p, r)) if (within(b.pos, p, r) && (all || !this.cleared.has(b.pos))) out.push(b);
    return out;
  }

  // ---- queries ---------------------------------------------------------------

  private sample(arr: Float32Array, x: number, z: number) {
    const { nx, nz } = this;
    const fx = Math.max(0, Math.min(nx - 1, x + this.halfX));
    const fz = Math.max(0, Math.min(nz - 1, z + this.halfZ));
    const i0 = Math.floor(fx);
    const j0 = Math.floor(fz);
    const tx = fx - i0;
    const tz = fz - j0;
    const i1 = Math.min(nx - 1, i0 + 1);
    const j1 = Math.min(nz - 1, j0 + 1);
    const a = arr[j0 * nx + i0];
    const b = arr[j0 * nx + i1];
    const c = arr[j1 * nx + i0];
    const d = arr[j1 * nx + i1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  /** Ground height, ignoring bridges. */
  terrainAt(x: number, z: number) {
    return this.sample(this.heights, x, z);
  }

  /** Distance to the middle of the nearest stream (capped); of the sea, as if its shore were the bank of one. */
  streamDistAt(p: Vec2) {
    return this.sample(this.streamDist, p.x, p.z);
  }

  /** The same without the sea: only for drawing the streams. */
  channelDistAt(p: Vec2) {
    return this.sample(this.channelDist, p.x, p.z);
  }

  /** How far inland a spot is (meters; negative: in the sea). */
  inlandAt(p: Vec2) {
    return this.sample(this.inland, p.x, p.z);
  }

  /** What to call the water at p, for people to read. */
  waterName(p: Vec2): StreamKind | 'sea' {
    const kind = this.streamKindAt(p.x);
    return kind !== 'canyon' && this.inlandAt(p) < 0.5 ? 'sea' : kind;
  }

  /** Water surface height at p (meaningful near streams). */
  waterLevelAt(p: Vec2) {
    return this.sample(this.waterLevel, p.x, p.z);
  }

  isWater(p: Vec2) {
    return this.streamDistAt(p) <= STREAM_HALF_WIDTH;
  }

  bridgeAt(p: Vec2): { bridge: Bridge; y: number } | null {
    for (const b of this.bridges) {
      const rel = sub(p, b.center);
      if (Math.abs(rel.x) > b.length && Math.abs(rel.z) > b.length) continue;
      const t = rel.x * b.dir.x + rel.z * b.dir.z;
      const s = -rel.x * b.dir.z + rel.z * b.dir.x;
      if (Math.abs(t) <= b.length / 2 && Math.abs(s) <= b.width / 2) {
        const k = (t + b.length / 2) / b.length;
        return { bridge: b, y: b.yA + (b.yB - b.yA) * k };
      }
    }
    return null;
  }

  /** Height you stand at: the bridge deck on a bridge, otherwise the ground. */
  groundAt(p: Vec2) {
    const br = this.isWater(p) || this.streamDistAt(p) < STREAM_HALF_WIDTH + 4 ? this.bridgeAt(p) : null;
    return br ? Math.max(br.y + 0.15, this.terrainAt(p.x, p.z)) : this.terrainAt(p.x, p.z);
  }

  /** Height of what you see from above: the water in a stream, otherwise the ground or a bridge. */
  surfaceAt(p: Vec2) {
    const ground = this.groundAt(p);
    return this.streamDistAt(p) < STREAM_HALF_WIDTH + 0.8 ? Math.max(ground, this.waterLevelAt(p)) : ground;
  }

  /** Players cannot walk into the sea, nor into streams (water, lava or a canyon), except over bridges. */
  blocked(p: Vec2) {
    return this.isWater(p) && !this.bridgeAt(p);
  }

  // ---- arenas ----------------------------------------------------------------

  /** A good place for a bloom of flowers to travel to: dry, not too steep, and with bushes to hide flowers in. */
  findArenaSite(rng: Rng, near: Vec2, minDist: number, maxDist: number, id: number, strip?: number): Arena | null {
    for (let attempt = 0; attempt < 500; attempt++) {
      const c = this.pointNear(rng, near, minDist, maxDist, strip);
      const radius = rng.range(20, 26);
      if (this.streamDistAt(c) < radius + 4) continue;
      let lo = Infinity;
      let hi = -Infinity;
      for (let k = 0; k < 24; k++) {
        for (const rr of [radius * 0.5, radius]) {
          const p = add(c, scale(fromHeading((k / 24) * Math.PI * 2), rr));
          const h = this.terrainAt(p.x, p.z);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      }
      if (hi - lo > 8) continue;
      if (this.bushesNear(c, radius - 2).length < 10) continue;
      if (this.obstaclesNear(c, 3, true).length > 0) continue;
      if (this.obstaclesNear(c, radius, true).length > 60) continue; // not a dense forest
      return { id, center: c, radius };
    }
    return null;
  }

  /**
   * A good spot for a pigeon shoot: dry, not too steep, open enough to walk and
   * aim, with enough trees for the pigeons to sit in.
   */
  findShootSite(rng: Rng, near: Vec2, minDist: number, maxDist: number, id: number, strip?: number): Arena | null {
    for (let attempt = 0; attempt < 600; attempt++) {
      const c = this.pointNear(rng, near, minDist, maxDist, strip);
      const radius = rng.range(34, 42);
      if (this.inlandAt(c) < radius) continue; // all of it on land, so it can be walked to from every side
      if (this.streamDistAt(c) < radius * 0.4) continue;
      if (this.mountains.some((m) => within(m.center, c, MOUNTAIN_RADIUS + radius * 0.5))) continue;
      if (this.obstaclesNear(c, 3, true).length > 0 || this.blocked(c)) continue; // room for the totem
      const trees = this.treesNear(c, radius - 2);
      if (trees.length < 14 || trees.length > 140) continue;
      if (this.obstaclesNear(c, radius, true).length > 200) continue;
      return { id, center: c, radius };
    }
    return null;
  }

  /** A good spot for the coin magnet of telekleptomania: mostly dry, not too steep, and full of bushes to hide in. */
  findCrownSite(rng: Rng, near: Vec2, minDist: number, maxDist: number, id: number, strip?: number): Arena | null {
    for (let attempt = 0; attempt < 600; attempt++) {
      const c = this.pointNear(rng, near, minDist, maxDist, strip);
      const radius = rng.range(26, 30);
      if (this.streamDistAt(c) < radius * 0.7) continue;
      if (this.obstaclesNear(c, 3, true).length > 0) continue; // room for the crown
      if (this.bushesNear(c, radius - 2).length < 14) continue;
      if (this.obstaclesNear(c, radius, true).length > 110) continue; // not a dense forest
      const around = [...Array(16).keys()].map((k) => add(c, scale(fromHeading((k / 16) * Math.PI * 2), radius * 0.7)));
      const heights = around.map((p) => this.terrainAt(p.x, p.z));
      if (Math.max(...heights) - Math.min(...heights) > 9) continue;
      return { id, center: c, radius };
    }
    return null;
  }

  /** Trees whose trunks stand within r of p, in the order they have in `trees`. */
  treesNear(p: Vec2, r: number): Tree[] {
    const out: number[] = [];
    for (const i of this.treeBuckets.around(p, r)) if (within(this.trees[i].pos, p, r)) out.push(i);
    return out.sort((a, b) => a - b).map((i) => this.trees[i]);
  }

  /**
   * A spot on top of a tree's crown, matching how the renderer draws trees: a crown
   * of radius r (squashed to 0.85 r high) above a trunk of 0.45 of the tree's height.
   * Pigeons sit near the top, so they can be seen from every side (from a little
   * way off: right below, the crown hides them). The angle picks the side.
   */
  perchSpot(t: Tree, angle: number): { pos: Vec2; y: number } {
    const ground = this.terrainAt(t.pos.x, t.pos.z) - 0.1;
    const r = t.blossom ? t.height * 0.42 : t.height * 0.38;
    const cy = ground + t.height * 0.45 + r * 0.7;
    const out = 0.25;
    return { pos: add(t.pos, scale(fromHeading(angle), out * r)), y: cy + r * 0.85 * Math.sqrt(1 - out * out) + 0.15 };
  }

  /** A dry, unobstructed point between rMin and rMax from c, beside the mountain if there is one; with a strip, one in that strip (see pointNear). */
  findLand(rng: Rng, c: Vec2, rMin: number, rMax: number, strip?: number): Vec2 {
    for (let attempt = 0; attempt < 300; attempt++) {
      const p = this.pointNear(rng, c, rMin, rMax, strip);
      if (this.blocked(p) || this.obstaclesNear(p, 1.5, true).length > 0) continue;
      if (attempt < 200 && this.mountainAt(p) > MOUNTAIN_FOOT) continue;
      return p;
    }
    return strip === undefined || !this.mixed || this.stripAt(c) === strip ? { ...c } : this.pointIn(rng, strip);
  }
}

/**
 * Things that stay where they are, in buckets of BUCKET metres, to find those close to a spot quickly.
 * A bucket index is taken modulo the number across: past an edge come those of the other side, which are too far away to matter.
 */
export class Buckets<T> {
  private readonly buckets = new Map<number, T[]>();
  /** What is in each block of buckets asked for so far, always in the same order. */
  private readonly blocks = new Map<number, T[]>();
  private readonly acrossX: number;
  private readonly acrossZ: number;

  constructor(sizeX: number, sizeZ: number) {
    this.acrossX = Math.max(1, Math.round(sizeX / BUCKET));
    this.acrossZ = Math.max(1, Math.round(sizeZ / BUCKET));
  }

  private index(c: number, across: number) {
    return ((Math.floor(c / BUCKET) % across) + across) % across;
  }

  add(p: Vec2, item: T) {
    const key = this.index(onMapX(p.x) + 1000, this.acrossX) * 10000 + this.index(onMapZ(p.z) + 1000, this.acrossZ);
    const list = this.buckets.get(key);
    if (list) list.push(item);
    else this.buckets.set(key, [item]);
    this.blocks.clear();
  }

  /** Everything within r of p, and some things around it: check the distance. Not a copy: leave it as it is. */
  around(p: Vec2, r: number): readonly T[] {
    const { acrossX: ax, acrossZ: az } = this;
    const span = Math.ceil((2 * r) / BUCKET) + 1;
    const sx = Math.min(ax - 1, span);
    const sz = Math.min(az - 1, span);
    const bx0 = this.index(onMapX(p.x) - r + 1000, ax);
    const bz0 = this.index(onMapZ(p.z) - r + 1000, az);
    const key = ((bx0 * az + bz0) * (ax + 1) + sx) * (az + 1) + sz;
    let block = this.blocks.get(key);
    if (!block) {
      block = [];
      for (let dx = 0; dx <= sx; dx++) {
        for (let dz = 0; dz <= sz; dz++) {
          const list = this.buckets.get(((bx0 + dx) % ax) * 10000 + ((bz0 + dz) % az));
          if (list) for (const item of list) block.push(item);
        }
      }
      this.blocks.set(key, block);
    }
    return block;
  }
}

export const insideArena = (a: Arena, p: Vec2) => dist(p, a.center) <= a.radius;
