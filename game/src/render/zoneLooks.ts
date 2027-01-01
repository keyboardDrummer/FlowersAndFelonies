/**
 * What each zone looks like, so you can tell where you are by looking around. Two things tell it, one for each axis of the world
 * (see sim/zones.ts), so that every zone shares one with its neighbors:
 *
 * - How players relate is the season: spring (blossom, fresh green) where they work together, autumn (gold and red) where it is mixed,
 *   and winter (snow) where they compete.
 * - How dangerous it is, is the ground: fertile land with water, dry land of red rock with canyons, and black volcanic land with lava.
 *
 * Only colours, light and things in the air: the shape of the land is part of the rules.
 */
import * as THREE from 'three';
import { Rng, Vec2 } from '../sim/math';
import type { World } from '../sim/world';
import type { Zone } from '../sim/zones';

export interface ZoneLook {
  sky: number;
  fogNear: number;
  fogFar: number;
  /** Light from above and from the ground, and the sun: where it stands, seen from the player. */
  skyLight: number;
  groundLight: number;
  skyPower: number;
  sun: number;
  sunPower: number;
  sunAt: [number, number, number];
  grass: number;
  lush: number;
  dry: number;
  rock: number;
  /** The mountain: its rock, and its top. (Where there are canyons there is none.) */
  mountain: { rock: number; top: number };
  mud: number;
  bed: number;
  water: number;
  /** The sea around the island, and its shore. */
  sea: number;
  beach: number;
  waterShine: number;
  trunk: number;
  blossom: number[];
  /** Tree crowns come in these colours. */
  leaves: number[];
  bush: number;
  /** Bushes in several colours, instead of all in the one above. */
  bushes?: number[];
  boulder: number;
  tuft: number;
  tufts: number;
  /** Flowers among the grass, in these colours. (Only to look at: those you can pick are of a bloom.) */
  flowers?: number[];
  /** Land, water and trees on the maps. */
  map: { land: [number, number, number]; water: [number, number, number]; tree: string };
  /** What floats through the air: colours, how fast it falls (negative: rises), how big, and how much of it. */
  air?: { colors: number[]; fall: number; size: number; count: number; glow?: boolean };
  clouds?: number;
  /** The tint of the ghostly world behind you, close to the sky. */
  veil: number;
  /** Snow on top of trees, bushes and boulders, in these colours: what is under it keeps its own. */
  snow?: number[];
  /** Ice crystals of this colour around the bigger boulders. */
  crystals?: number;
  /** Lava in the streams instead of water, and the colour it casts on its banks. */
  lava?: { glow: number };
  /** The layers of rock that show on the higher ground, from low to high, over and over; where there is snow only on the slopes. */
  layers?: number[];
  /** Pillars of rock on the biggest boulders, in layers of these colours. */
  pillar?: number[];
  /** Palms among the trees of the groves. */
  palms?: { bark: number; leaves: number[] };
  /** What town walls are made of. */
  stone: number;
  /** A desert: its own plants (see desert.ts), and green ground around the groves. */
  desert?: {
    /** The ground of an oasis. */
    oasis: number;
    bark: number;
    acacia: number[];
    palmBark: number;
    palm: number[];
    cactus: number[];
    cactusFlower: number[];
  };
  /** The bridges, if they are not of wood. */
  bridge?: { deck: number; rail: number };
}

const PLAIN_LOOK: ZoneLook = {
  sky: 0xa9d6f5,
  fogNear: 70,
  fogFar: 230,
  skyLight: 0xdff1ff,
  groundLight: 0x4f6b2f,
  skyPower: 1.4,
  sun: 0xfff2d6,
  sunPower: 2.2,
  sunAt: [30, 50, 20],
  grass: 0x7cb350,
  lush: 0x5e9a3e,
  dry: 0xa7b85a,
  rock: 0x8c8577,
  mountain: { rock: 0x8f8b84, top: 0xffffff },
  mud: 0x9c8a5e,
  bed: 0x6f6650,
  water: 0x3f8fd0,
  sea: 0x3583c4,
  beach: 0xe2d3a0,
  waterShine: 0x99ccff,
  trunk: 0x6b4a2b,
  blossom: [0xf6c4d8],
  leaves: [0x3f7a35],
  bush: 0x2f6b2a,
  boulder: 0x8f8b82,
  tuft: 0x5c9a3c,
  tufts: 14000,
  veil: 0xd3e2ec,
  stone: 0xb4ada0,
  map: { land: [110, 165, 75], water: [63, 143, 208], tree: 'rgba(30,70,30,0.5)' },
};

/** What all land with lava looks like, whatever the season: black rock, and volcanoes that no snow lies on. */
const VOLCANIC = {
  mountain: { rock: 0x4b424b, top: 0x2c262c },
  mud: 0x2c262c,
  bed: 0x2a1512,
  lava: { glow: 0xff6a20 },
  bridge: { deck: 0x4d4a58, rail: 0x35323f },
} satisfies Partial<ZoneLook>;

/** What all land with canyons looks like: red rock in layers, with pillars of it. */
const CANYON = {
  rock: 0xb3603a,
  mud: 0xb3603a,
  bed: 0x8a4a2e,
  boulder: 0xb96a42,
  layers: [0xcf7a48, 0xe6b27a, 0xc06a40],
  pillar: [0xb85a34, 0xdd9560, 0xa04a2c],
} satisfies Partial<ZoneLook>;

const SNOW = [0xffffff, 0xeaf2fb, 0xdce8f5];

const LOOKS: Record<Exclude<Zone['id'], 'mixed'>, ZoneLook> = {
  plain: PLAIN_LOOK,
  start: {
    ...PLAIN_LOOK,
    sky: 0x9edcff,
    fogNear: 100,
    fogFar: 290,
    skyPower: 1.6,
    sun: 0xfff6dc,
    sunPower: 2.5,
    sunAt: [22, 58, 16],
    grass: 0x8fd05a,
    lush: 0x72bd4a,
    dry: 0xc3d866,
    water: 0x45b4e6,
    sea: 0x3aa6dc,
    beach: 0xf0dfae,
    waterShine: 0xd6f2ff,
    trunk: 0x80583a,
    blossom: [0xffc4dc, 0xffdbe8, 0xfff1f5, 0xffb3cf],
    leaves: [0x5fae45, 0x73bf50],
    bush: 0x3f8f38,
    boulder: 0xb3aea2,
    tuft: 0x74bf48,
    map: { land: [132, 196, 88], water: [72, 180, 230], tree: 'rgba(235,140,175,0.6)' },
    air: { colors: [0xffd3e4, 0xffffff], fall: 0.5, size: 0.13, count: 130 },
    clouds: 26,
    flowers: [0xffffff, 0xffe14d, 0xff9ec4],
  },
  average: {
    ...PLAIN_LOOK,
    ...CANYON,
    sky: 0xc4dde6,
    fogNear: 75,
    fogFar: 235,
    skyLight: 0xfff0e0,
    groundLight: 0xa4704c,
    skyPower: 1.35,
    sun: 0xffe2b8,
    sunPower: 2.4,
    sunAt: [44, 36, 14],
    grass: 0xe6c088,
    lush: 0xdcb074,
    dry: 0xdfa468,
    trunk: 0x7a5a3c,
    // (The colours on the maps: what they look like is in `desert`.)
    blossom: [0x5f8a4a],
    leaves: [0xc8963a],
    bush: 0xa8884a,
    bushes: [0xb08a44, 0x7f9a58, 0xac5440, 0xc89a3c, 0x8c6a80],
    tuft: 0xc2a04a,
    flowers: [0x9a5ac8, 0xe0483c, 0xffc83a, 0xf08ab0],
    veil: 0xe4e0d4,
    stone: 0xcfa676,
    map: { land: [218, 172, 104], water: [104, 46, 30], tree: 'rgba(165,95,25,0.6)' },
    air: { colors: [0xf0cf98, 0xe3b476, 0xd98a3a], fall: 0.2, size: 0.08, count: 170 },
    // Autumn: the acacias have turned, and the grass under them with them.
    desert: {
      oasis: 0xa4ac48,
      bark: 0x8c6a4a,
      acacia: [0xe0a832, 0xd07a2c, 0x9aa444, 0xcc5430],
      palmBark: 0x9a7650,
      palm: [0x74a244, 0x8cae4a, 0x5f9440],
      cactus: [0x549458, 0x68a460, 0x4a8658],
      cactusFlower: [0xe8503a, 0xffb83a, 0xd83a78],
    },
  },
  warzone: {
    ...PLAIN_LOOK,
    ...VOLCANIC,
    sky: 0x9db8de,
    fogNear: 30,
    fogFar: 135,
    sea: 0x3d5f7d,
    beach: 0xc4d6e6,
    skyLight: 0xcfe0ff,
    groundLight: 0x8a7f98,
    skyPower: 2.1,
    sun: 0xffe6d2,
    sunPower: 2.2,
    sunAt: [48, 30, -18],
    grass: 0xd3e0ee,
    lush: 0xa9c8e0,
    dry: 0xeef4fb,
    rock: 0x5d7088,
    trunk: 0x3b3236,
    leaves: [0x35707a],
    bush: 0x437c80,
    boulder: 0x56657a,
    tuft: 0xb9d3e6,
    tufts: 6000,
    veil: 0xb4c4da,
    map: { land: [168, 187, 208], water: [240, 92, 28], tree: 'rgba(50,85,100,0.55)' },
    air: { colors: [0xffffff, 0xe6f1ff], fall: 0.9, size: 0.09, count: 260 },
    snow: SNOW,
    crystals: 0x6fd8ff,
    stone: 0x7c8794,
  },
  // ---- safe: water in the streams
  goldwood: {
    ...PLAIN_LOOK,
    sky: 0xd3e2ea,
    fogNear: 80,
    fogFar: 250,
    skyLight: 0xfff0dc,
    groundLight: 0x8a6a34,
    skyPower: 1.45,
    sun: 0xffe0a6,
    sunPower: 2.4,
    sunAt: [40, 34, 22],
    grass: 0xb9b052,
    lush: 0x9aa648,
    dry: 0xd6ae54,
    water: 0x4a92b8,
    sea: 0x3c7fa8,
    beach: 0xdcc890,
    trunk: 0x6a4a34,
    blossom: [0xc8342c, 0xdc5a2c, 0xa82a30],
    leaves: [0xe0a02c, 0xd6782a, 0xe8bc3c, 0xc25a28, 0xb8a034],
    bush: 0xa8642c,
    bushes: [0xa8642c, 0xb8842e, 0x8a8a3a, 0xa04630],
    boulder: 0x9a9284,
    tuft: 0xc8a848,
    veil: 0xe6dfcc,
    map: { land: [188, 176, 88], water: [74, 146, 184], tree: 'rgba(200,90,25,0.6)' },
    air: { colors: [0xe0902c, 0xd05a28, 0xe8c040], fall: 0.65, size: 0.16, count: 150 },
    clouds: 14,
  },
  snowfields: {
    ...PLAIN_LOOK,
    sky: 0xb9def8,
    fogNear: 95,
    fogFar: 280,
    skyLight: 0xe2f0ff,
    groundLight: 0xa8b8cc,
    skyPower: 1.7,
    sun: 0xfff4e0,
    sunPower: 2.1,
    sunAt: [34, 40, -16],
    grass: 0xe6eef6,
    lush: 0xc9def0,
    dry: 0xf6fafd,
    rock: 0x8a9aae,
    mud: 0xa8bccc,
    bed: 0x6f96ac,
    water: 0x7fd0ee,
    sea: 0x5aa8d0,
    beach: 0xd6e4ee,
    waterShine: 0xffffff,
    trunk: 0x6a5040,
    leaves: [0x3a8a5a],
    bush: 0x4a8a62,
    boulder: 0x9aa8b8,
    tuft: 0xc2d8c8,
    tufts: 6000,
    veil: 0xd6e6f2,
    stone: 0xa4b0be,
    map: { land: [222, 232, 242], water: [110, 196, 232], tree: 'rgba(45,120,80,0.55)' },
    air: { colors: [0xffffff], fall: 0.5, size: 0.08, count: 110 },
    snow: SNOW,
    clouds: 18,
  },
  // ---- in between: red rock, with canyons for streams
  oasis: {
    ...PLAIN_LOOK,
    ...CANYON,
    sky: 0xbfe2f2,
    fogNear: 85,
    fogFar: 260,
    skyLight: 0xfff2e2,
    groundLight: 0xa08048,
    skyPower: 1.5,
    sun: 0xffeecc,
    sunPower: 2.4,
    sunAt: [26, 52, 16],
    grass: 0xe2c896,
    lush: 0xb4c070,
    dry: 0xe4b47e,
    trunk: 0x7a5a3c,
    blossom: [0x5fa04a],
    leaves: [0x5faa3e],
    bush: 0x6aa044,
    bushes: [0x6aa044, 0x86b04e, 0xd86a9a, 0x5a9440],
    tuft: 0x8abf4e,
    flowers: [0xff5fa0, 0xffd23e, 0xb45ae0, 0xffffff, 0xff8a3c],
    veil: 0xe2e6dc,
    stone: 0xd8b48a,
    map: { land: [214, 200, 124], water: [120, 58, 36], tree: 'rgba(60,140,45,0.6)' },
    air: { colors: [0xffb0d0, 0xffe48a, 0xffffff], fall: 0.25, size: 0.1, count: 130 },
    clouds: 10,
    desert: {
      oasis: 0x74bc48,
      bark: 0x8c6a4a,
      acacia: [0x5faa3e, 0x78bc4a, 0x4f9a3a],
      palmBark: 0x9a7650,
      palm: [0x4fa83e, 0x6abc48, 0x449a3c],
      cactus: [0x4f9a52, 0x62a85a, 0x468c4c],
      cactusFlower: [0xff5fa0, 0xffd23e, 0xffffff],
    },
  },
  frostcanyons: {
    ...PLAIN_LOOK,
    ...CANYON,
    sky: 0xd4dcec,
    fogNear: 60,
    fogFar: 205,
    skyLight: 0xe6ecff,
    groundLight: 0xb08a80,
    skyPower: 1.75,
    sun: 0xffe2c8,
    sunPower: 2.2,
    sunAt: [48, 30, -14],
    grass: 0xece6e4,
    lush: 0xd8dde8,
    dry: 0xf6f2f0,
    trunk: 0x5a4038,
    leaves: [0x4a7a68],
    bush: 0x6a8a70,
    tuft: 0xd0b890,
    tufts: 6000,
    veil: 0xe2dfe6,
    stone: 0xc08a6a,
    map: { land: [232, 214, 206], water: [128, 58, 40], tree: 'rgba(60,100,85,0.55)' },
    air: { colors: [0xffffff, 0xf4e6e0], fall: 0.7, size: 0.085, count: 190 },
    snow: SNOW,
  },
  // ---- dangerous: volcanoes, with lava for streams
  jungle: {
    ...PLAIN_LOOK,
    ...VOLCANIC,
    sky: 0xa9c8a4,
    fogNear: 35,
    fogFar: 150,
    skyLight: 0xe2f4d8,
    groundLight: 0x5a5a34,
    skyPower: 1.6,
    sun: 0xffe2b0,
    sunPower: 2.2,
    sunAt: [34, 44, 20],
    grass: 0x4f8a38,
    lush: 0x3a7a34,
    dry: 0x6a9a3a,
    rock: 0x463e40,
    sea: 0x2f6a72,
    beach: 0x4a4444,
    trunk: 0x4a3628,
    blossom: [0xff4f6a, 0xff8a2c, 0xf0489c, 0xffc23a],
    leaves: [0x2f8a34, 0x3f9a3a, 0x277a3a, 0x58a63c],
    bush: 0x2c7a30,
    bushes: [0x2c7a30, 0x3c8e38, 0x24683a, 0xd84a6a],
    boulder: 0x4e464a,
    tuft: 0x4a9a36,
    tufts: 18000,
    flowers: [0xff5a4a, 0xffb02c, 0xf05ab0],
    veil: 0xb8ccac,
    stone: 0x6a625e,
    palms: { bark: 0x6a5238, leaves: [0x35963a, 0x4aa83c, 0x2a8440] },
    map: { land: [74, 128, 58], water: [240, 92, 28], tree: 'rgba(20,70,25,0.6)' },
    air: { colors: [0xffe88a, 0xb8ff8a], fall: -0.08, size: 0.07, count: 120, glow: true },
  },
  ashlands: {
    ...PLAIN_LOOK,
    ...VOLCANIC,
    sky: 0xc9a48a,
    fogNear: 35,
    fogFar: 145,
    skyLight: 0xffe0c8,
    groundLight: 0x6a5048,
    skyPower: 1.5,
    sun: 0xffb884,
    sunPower: 2.3,
    sunAt: [50, 26, 8],
    grass: 0x93806a,
    lush: 0x7e7058,
    dry: 0xa9937a,
    rock: 0x4a4244,
    sea: 0x54606a,
    beach: 0x5a504c,
    trunk: 0x2e2624,
    blossom: [0x5a4a44, 0x6a5248],
    leaves: [0xb8481e, 0xd86a22, 0x8e3a20, 0xa85a2a],
    bush: 0x6e4a32,
    bushes: [0x6e4a32, 0x8a4a28, 0x5a4a40, 0x9a5a2a],
    boulder: 0x4c4446,
    tuft: 0xa87a42,
    tufts: 9000,
    veil: 0xd0b4a0,
    stone: 0x6e6462,
    map: { land: [146, 126, 104], water: [240, 92, 28], tree: 'rgba(130,45,15,0.6)' },
    air: { colors: [0x8a827e, 0xa39a94, 0xe0702a], fall: 0.45, size: 0.1, count: 240 },
  },
};

/** A zone's look. (A mixed world has the looks of its strips: see looksAt; on its own it looks average.) */
export const lookOf = (zone: Zone): ZoneLook => LOOKS[zone.id === 'mixed' ? 'average' : zone.id];

/** The looks of the zones at a spot, with their shares: near a border, of all that meet there (see World.mixAt). */
export function looksAt(w: World, p: Vec2): { look: ZoneLook; zone: Zone; weight: number }[] {
  return w.mixAt(p).map(({ strip, weight }) => ({ look: lookOf(w.strips[strip]), zone: w.strips[strip], weight }));
}

/** One of the zones' looks at a spot, for a single thing there: near a border drawn by share, so the zones fade into each other. */
export function lookFor(w: World, p: Vec2, rng: Rng): ZoneLook {
  const mix = looksAt(w, p);
  let r = rng.next();
  for (const m of mix) if ((r -= m.weight) <= 0) return m.look;
  return mix[mix.length - 1].look;
}

/** A colour of the looks at a spot, blended by their shares. */
export function blendColor(w: World, p: Vec2, pick: (l: ZoneLook) => number, out = new THREE.Color()): THREE.Color {
  const mix = looksAt(w, p);
  if (mix.length === 1) return out.set(pick(mix[0].look));
  const c = new THREE.Color();
  out.setRGB(0, 0, 0);
  for (const { look, weight } of mix) {
    c.set(pick(look));
    out.r += c.r * weight;
    out.g += c.g * weight;
    out.b += c.b * weight;
  }
  return out;
}

/** The sky, fog and light for someone at a spot: the looks there blended (lists and flags from the larger share). */
export function blendLook(w: World, p: Vec2): ZoneLook {
  const mix = looksAt(w, p);
  const main = mix.reduce((a, b) => (b.weight > a.weight ? b : a)).look;
  if (mix.length === 1) return main;
  const num = (pick: (l: ZoneLook) => number) => mix.reduce((sum, m) => sum + pick(m.look) * m.weight, 0);
  const col = (pick: (l: ZoneLook) => number) => blendColor(w, p, pick).getHex();
  return {
    ...main,
    sky: col((l) => l.sky),
    fogNear: num((l) => l.fogNear),
    fogFar: num((l) => l.fogFar),
    skyLight: col((l) => l.skyLight),
    groundLight: col((l) => l.groundLight),
    skyPower: num((l) => l.skyPower),
    sun: col((l) => l.sun),
    sunPower: num((l) => l.sunPower),
    sunAt: [0, 1, 2].map((i) => num((l) => l.sunAt[i])) as [number, number, number],
    veil: col((l) => l.veil),
  };
}

/** What is around the land of a zone, on the map: the sea, or a canyon. */
export function edgeColor(zone: Zone): string {
  const look = lookOf(zone);
  return zone.streams === 'canyon' ? `rgb(${look.map.water.join(',')})` : `#${new THREE.Color(look.sea).getHexString()}`;
}

/** Land and water on the map at a spot, blended like the land. */
export function mapColorsAt(w: World, p: Vec2): { land: [number, number, number]; water: [number, number, number] } {
  const mix = looksAt(w, p);
  if (mix.length === 1) return mix[0].look.map;
  const blend = (pick: (l: ZoneLook) => [number, number, number]) =>
    [0, 1, 2].map((i) => mix.reduce((sum, m) => sum + pick(m.look)[i] * m.weight, 0)) as [number, number, number];
  return { land: blend((l) => l.map.land), water: blend((l) => l.map.water) };
}

/** The colour of the layer of rock that shows at this height, where there are layers; otherwise that of the land. */
export const layerAt = (l: ZoneLook, y: number): number => l.layers?.[((Math.floor(y / 0.9) % l.layers.length) + l.layers.length) % l.layers.length] ?? l.grass;

/** How much of the ground is a mountain's bare rock, and how much its top, for how far up a spot is (see World.mountainAt). */
export const rockShare = (up: number): number => THREE.MathUtils.smoothstep(up, 0.1, 0.35);
export const topShare = (up: number): number => THREE.MathUtils.smoothstep(up, 0.68, 0.76);

/** The colour of the land on the map, with the mountains on it. */
export function mountainOnMap(w: World, p: Vec2, land: [number, number, number]): number[] {
  const up = w.mountainAt(p);
  if (!up) return land;
  const { mountain } = lookOf(w.zoneAt(p));
  const mix = (a: number[], b: number, k: number) => a.map((x, i) => x + (((b >> (16 - 8 * i)) & 255) - x) * k);
  return mix(mix(land, mountain.rock, rockShare(up)), mountain.top, topShare(up));
}

/** Half the size of the box around the viewer that petals, leaves or snow float in. */
const AIR_BOX = 22;
const AIR_HEIGHT = 12;

/** Petals, leaves or snow floating around the viewer. They stay in a box that moves along, wrapping around its sides. */
export class ZoneAir {
  readonly points: THREE.Points;
  private readonly pos: THREE.BufferAttribute;
  private readonly sway: Float32Array;
  private readonly fall: number;

  constructor(air: NonNullable<ZoneLook['air']>, texture: THREE.Texture) {
    const rng = new Rng(77);
    const at = new Float32Array(air.count * 3);
    const colors = new Float32Array(air.count * 3);
    this.sway = new Float32Array(air.count);
    this.fall = air.fall;
    const c = new THREE.Color();
    for (let i = 0; i < air.count; i++) {
      at.set([rng.range(-AIR_BOX, AIR_BOX), rng.range(0, AIR_HEIGHT), rng.range(-AIR_BOX, AIR_BOX)], i * 3);
      c.set(air.colors[i % air.colors.length]).toArray(colors, i * 3);
      this.sway[i] = rng.range(0, Math.PI * 2);
    }
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(at, 3);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: air.size * 2,
        map: texture,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: air.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    );
    this.points.frustumCulled = false;
  }

  /** Moves everything on by dt, in the box around a point. */
  update(dt: number, time: number, center: THREE.Vector3) {
    const around = (x: number, c: number) => c + ((((x - c + AIR_BOX) % (2 * AIR_BOX)) + 2 * AIR_BOX) % (2 * AIR_BOX)) - AIR_BOX;
    const low = center.y - 3;
    for (let i = 0; i < this.sway.length; i++) {
      const s = this.sway[i];
      const x = this.pos.getX(i) + (0.5 + Math.sin(time * 1.3 + s) * 0.7) * dt;
      const z = this.pos.getZ(i) + Math.cos(time * 0.9 + s) * 0.6 * dt;
      const y = this.pos.getY(i) - this.fall * (0.7 + 0.3 * Math.sin(s * 5)) * dt;
      this.pos.setXYZ(i, around(x, center.x), low + ((((y - low) % AIR_HEIGHT) + AIR_HEIGHT) % AIR_HEIGHT), around(z, center.z));
    }
    this.pos.needsUpdate = true;
  }
}

/** A round, soft dot. */
export function dotTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 4, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
