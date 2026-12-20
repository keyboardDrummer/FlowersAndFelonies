/**
 * Shacks: the buildings that sell weapons, boots and bikes. None stand on the map at the start:
 * a living player builds one, for a good deal of Prestige. From then on a share of every
 * sale is Prestige for its builder. A shack takes a few hits before it comes down, and a
 * devil is richly paid for bringing one down.
 */
import { Vec2 } from './math';
import { Weapon, weaponClass } from './weapons';

/** What a shack sells: close-range weapons (and the shield), bows, or boots and bikes. Each is a different building. */
export type ShackKind = 'melee' | 'ranged' | 'boots';

export interface ShackSpec {
  id: ShackKind;
  name: string;
  /** "a smithy". */
  article: string;
  /** One line for the building menu. */
  blurb: string;
  color: number;
}

export const SHACKS: ShackSpec[] = [
  { id: 'melee', name: 'Smithy', article: 'a smithy', blurb: 'Melee weapons and the shield.', color: 0xe0662a },
  { id: 'ranged', name: 'Bowyer', article: 'a bowyer', blurb: 'Bows and the crossbow.', color: 0x1f8a4c },
  { id: 'boots', name: 'Cobbler', article: 'a cobbler', blurb: 'Boots and bikes.', color: 0x12a5a8 },
];
const BY_ID = new Map(SHACKS.map((s) => [s.id, s]));
export const shackSpec = (kind: ShackKind): ShackSpec => BY_ID.get(kind)!;
export const isShackKind = (x: unknown): x is ShackKind => typeof x === 'string' && BY_ID.has(x as ShackKind);
/** Which shack sells a weapon. */
export const shackFor = (w: Weapon): ShackKind => (weaponClass(w) === 'bow' ? 'ranged' : 'melee');

export interface Shack {
  id: number;
  kind: ShackKind;
  pos: Vec2;
  /** Which way its front faces (a heading, in radians): chosen by the builder. */
  turn: number;
  /** Hits it can still take. */
  hp: number;
  /** Who built it (player id), and their name, also for when they have left. */
  owner: number;
  ownerName: string;
  /** Coins others have spent here: the builder has been paid their share of it, in whole points (see shackEarned). */
  sales: number;
}

/** A building order: which shack, and which way its front faces. */
export interface BuildOrder {
  kind: ShackKind;
  turn: number;
}

/** Prestige it takes to build a shack (coins are not touched). An average player earns about this in three minutes. */
export const SHACK_COST = 400;
/** The builder's share of what others spend at their shack, as Prestige. It adds up over sales, and is paid in whole points. */
export const SHACK_SHARE = 0.1;
/** Prestige a shack has paid its builder after this many coins of sales. (The bit extra is for rounding errors.) */
export const shackEarned = (sales: number) => Math.floor(sales * SHACK_SHARE + 1e-6);
/** Hits a shack takes: at the last one it comes down. */
export const SHACK_HP = 3;
/** For a devil who brings a shack down. Less than it costs, so nobody gains by building one for a friend to wreck. */
export const PRESTIGE_PER_SHACK = 200;
/** This close (to its middle), a living player can use a shack. */
export const SHACK_RANGE = 3.5;
/** A shack is solid, this far around its middle; arrows below its roof hit it. */
export const SHACK_RADIUS = 0.9;
export const SHACK_HEIGHT = 2.6;
/** A shack is built this far in front of you, on clear ground this wide around its middle. */
export const BUILD_DIST = 2.8;
export const BUILD_CLEAR = 1.3;
/** Shacks keep this far apart, and this far from totems, posts and game markers. */
export const SHACK_GAP = 8;
/** The most the ground may differ in height under a shack. */
export const BUILD_SLOPE = 1.2;
