/**
 * Shacks: the buildings that sell weapons, boots and vehicles, and the market with clothes and songs. None stand on the map at the start:
 * a living player builds one, for a good deal of coins. From then on a share of every
 * sale goes to its builder. A shack takes a few hits before it comes down, and a
 * devil is richly paid for bringing one down.
 *
 * The lightning rod is built like a shack but sells nothing: it guards the buildings around it from one storm.
 * Nor does a waypoint: roads run between those (see roads.ts). Nor does a monument: see monuments.ts.
 */
import { Vec2, add, fromHeading, scale, wrap } from './math';
import { Monument, MonumentDesign, monumentCost, monumentHp, monumentRadius } from './monuments';
import { Weapon, weaponClass } from './weapons';

/**
 * What a shack sells: close-range weapons (and the shield), bows, boots, vehicles (bikes and zeppelins), or (the market)
 * clothes, accessories and songs, just for fun. Each is a different building. A lightning rod ('rod') sells nothing: it takes the storm's
 * bolts for the buildings around it, for one storm. A 'waypoint' sells nothing either: it is where roads meet.
 * A 'teleporter' is a waypoint that also takes people to one other teleporter, however far. A monument is a statue of its builder.
 */
export type ShackKind = 'melee' | 'ranged' | 'boots' | 'vehicles' | 'fun' | 'rod' | 'waypoint' | 'teleporter' | 'monument';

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
  { id: 'fun', name: 'Market', article: 'a market', blurb: 'Clothes and songs, for the living and ghosts.', color: 0xc77dff },
  { id: 'melee', name: 'Smithy', article: 'a smithy', blurb: 'Melee weapons and the shield.', color: 0xe0662a },
  { id: 'ranged', name: 'Bowyer', article: 'a bowyer', blurb: 'Bows and the crossbow.', color: 0x1f8a4c },
  { id: 'boots', name: 'Cobbler', article: 'a cobbler', blurb: 'Boots.', color: 0x12a5a8 },
  { id: 'rod', name: 'Lightning rod', article: 'a lightning rod', blurb: 'Takes the bolts for the buildings around it, for one storm.', color: 0xe8c23a },
  { id: 'vehicles', name: 'Vehicle shop', article: 'a vehicle shop', blurb: 'Bikes, and the zeppelin for the very rich.', color: 0x2f62d9 },
  { id: 'waypoint', name: 'Waypoint', article: 'a waypoint', blurb: 'Roads run between these: everyone is faster on a road.', color: 0xd8c39a },
  { id: 'teleporter', name: 'Teleporter', article: 'a teleporter', blurb: 'A waypoint that takes anyone to the teleporter it is linked to, at once.', color: 0x3fd0ff },
  { id: 'monument', name: 'Monument', article: 'a monument', blurb: 'A statue of you, as big as you can pay for, with a donation box.', color: 0xd9a520 },
];
/** Whether ghosts see and use this kind of shack too. Only the market: the others are for the living. */
export const seenByGhosts = (kind: ShackKind) => kind === 'fun';
const BY_ID = new Map(SHACKS.map((s) => [s.id, s]));
export const shackSpec = (kind: ShackKind): ShackSpec => BY_ID.get(kind)!;
export const isShackKind = (x: unknown): x is ShackKind => typeof x === 'string' && BY_ID.has(x as ShackKind);
/** Whether a building sells something (all but the lightning rod, the waypoint, the teleporter and monuments do). */
export const isShop = (kind: ShackKind) => kind !== 'rod' && kind !== 'monument' && !isWaypoint(kind);
/** Whether roads can run to it: a waypoint, or a teleporter. */
export const isWaypoint = (kind: ShackKind) => kind === 'waypoint' || kind === 'teleporter';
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
  /** A lightning rod only: a storm has come by. It is gone once no storm reaches it any more. */
  spent?: boolean;
  /** A monument only: its size, looks and text. */
  monument?: Monument;
  /** A waypoint only: the older waypoints (ids) its builder ran a road to. Those that are gone no longer count. */
  links?: number[];
  /** A teleporter only: the older one (id) it was linked to when it was built (see Sim.gateOf). */
  gate?: number;
}

/** A building order: which shack, and which way its front faces. */
export interface BuildOrder {
  kind: ShackKind;
  turn: number;
  /** For a monument: what it should be like. */
  monument?: MonumentDesign;
  /** For a waypoint: the waypoints (ids) to run a road to. */
  links?: number[];
  /** For a teleporter: the teleporter (id) to link it to. */
  gate?: number;
}

/** What sets the cost and measures of a building: its kind, and the size of a monument. */
type Built = { kind: ShackKind; monument?: Pick<MonumentDesign, 'size'> };

/** Coins it takes to build a shack. An average player earns about this in three minutes. */
export const SHACK_COST = 400;
/** A lightning rod costs as much as one and a half shacks. */
export const ROD_COST = Math.round(SHACK_COST * 1.5);
/** A waypoint on its own. Its roads come on top, by the meter (see roadCost). */
export const WAYPOINT_COST = 30;
/** One teleporter (it takes two): very expensive. An average player earns about this in eleven minutes. */
export const TELEPORTER_COST = 1500;
/** Coins it takes to build this kind (a waypoint: without roads). */
export const shackCost = (b: Built) => (b.monument ? monumentCost(b.monument.size) : b.kind === 'rod' ? ROD_COST : b.kind === 'waypoint' ? WAYPOINT_COST : b.kind === 'teleporter' ? TELEPORTER_COST : SHACK_COST);
/**
 * A lightning rod guards the buildings whose middle is this close to it (meters): a cluster of shops around it, which keep
 * SHACK_GAP apart. Fairly small, about a keep-up field (BALL_FIELD_RADIUS). Shops spread over the map are each a rod of
 * their own away.
 */
export const ROD_REACH = 12;
/** A lightning rod keeps this far from any other building: it may stand right between the shops it guards. */
export const ROD_GAP = 3.5;
/** A lightning rod is a pole on a small footing: solid this far around its middle. */
export const ROD_RADIUS = 0.45;
export const ROD_HEIGHT = 5;
/** The builder's share of what others spend at their shack, in coins. It adds up over sales, and is paid in whole coins. */
export const SHACK_SHARE = 0.17;
/** The same at a smithy or bowyer: far fewer coins are spent on weapons than on boots or clothes (see balanceGuide.md). */
export const WEAPON_SHARE = 0.75;
export const shackShare = (kind: ShackKind) => (kind === 'melee' || kind === 'ranged' ? WEAPON_SHARE : SHACK_SHARE);
/** Coins a shack has paid its builder after this many coins of sales. (The bit extra is for rounding errors.) */
export const shackEarned = (kind: ShackKind, sales: number) => Math.floor(sales * shackShare(kind) + 1e-6);
/** Hits a shack takes: at the last one it comes down. */
export const SHACK_HP = 3;
/** Hits this building takes when new. */
export const shackHp = (b: Built) => (b.monument ? monumentHp(b.monument.size) : SHACK_HP);
/** For a devil who brings a shack down. Less than it costs, so nobody gains by building one for a friend to wreck. */
export const COINS_PER_SHACK = 200;
/** The same for a waypoint, also less than it costs. */
export const COINS_PER_WAYPOINT = 15;
/** This close (to its middle), a living player can use a shack. */
export const SHACK_RANGE = 3.5;
/** A shack is solid, this far around its middle; arrows below its roof hit it. */
export const SHACK_RADIUS = 0.9;
export const SHACK_HEIGHT = 2.6;
/** A shack is built this far in front of you, on clear ground this wide around its middle. */
export const BUILD_DIST = 2.8;
export const BUILD_CLEAR = 1.3;
/** How far around its middle a building is solid. */
export const shackRadius = (b: Built) => (b.monument ? monumentRadius(b.monument.size) : b.kind === 'rod' ? ROD_RADIUS : isWaypoint(b.kind) ? POST_RADIUS : SHACK_RADIUS);
/**
 * A waypoint is a paved circle to walk over, with a signpost beside it, between two of the four ways a road can leave:
 * this far from the middle, and turned this far from its front. Only the post is solid, and takes hits.
 */
export const WAYPOINT_RADIUS = 1.5;
export const POST_DIST = 1.8;
export const POST_ANGLE = Math.PI / 4;
export const POST_RADIUS = 0.25;
export const POST_HEIGHT = 2.6;
/** Standing on a teleporter's paving, a player is taken to the other one after holding E this long. */
export const TELEPORT_SECONDS = 1.5;
/** Where a building is solid and can be hit, and how far around that. */
export const shackBody = (s: Pick<Shack, 'kind' | 'pos' | 'turn' | 'monument'>): { pos: Vec2; radius: number } => ({
  pos: isWaypoint(s.kind) ? wrap(add(s.pos, scale(fromHeading(s.turn + POST_ANGLE), POST_DIST))) : s.pos,
  radius: shackRadius(s),
});
/** Arrows lower than this hit it. */
export const shackHeight = (b: Built) => (b.monument ? b.monument.size : b.kind === 'rod' ? ROD_HEIGHT : isWaypoint(b.kind) ? POST_HEIGHT : SHACK_HEIGHT);
/** How much further than a shack a building must stay from things, and its builder from it: monuments can be big. */
export const extraRoom = (b: Built) => (b.monument ? Math.max(0, shackRadius(b) - SHACK_RADIUS) : 0);
/** Shacks keep this far apart, and this far from totems, posts and game markers. */
export const SHACK_GAP = 8;
/** The most the ground may differ in height under a shack. */
export const BUILD_SLOPE = 1.2;
