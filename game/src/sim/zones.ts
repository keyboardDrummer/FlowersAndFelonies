/**
 * Zones: the start, average and warzone (see designerGuide.md). For now each zone is a game of its own:
 * there are three public games to choose from, and a private game is played in one of them.
 *
 * A zone forbids nothing: anyone can attack anyone in all of them. It sets the circumstances: which games
 * are around and what they pay, how open the land is, and how far it is to a weapon or back to life.
 */
import type { ShackKind } from './shacks';

export type ZoneId = 'start' | 'average' | 'warzone';
/** What you choose on the start screen: one zone, or the mixed world that has all three. */
export type WorldId = ZoneId | 'mixed';

/** The types of games, from the designer guide. */
export type GameType = 'soloSafe' | 'cooperativeSafe' | 'competitiveSafe' | 'competitiveRisky' | 'competitiveDangerous';

/** The shape of the land. */
export interface Terrain {
  /** Height of the hills, against the usual. */
  hills: number;
  boulders: number;
  trees: number;
  /** Chance that a tree grows on a spot tried inside and outside the groves: the higher outside, the less open land. */
  grove: number;
  open: number;
  /** Share of blossom trees among those outside the groves. */
  blossom: number;
  /** Meters of stream between two bridges: the fewer bridges, the more everyone must cross the same ones. */
  bridgeEvery: number;
}

export interface Zone {
  id: WorldId | 'plain';
  name: string;
  /** What to call it in a sentence: "Start zone". */
  title: string;
  /** One line for the start screen. */
  blurb: string;
  /** What you can lose there, in a few words. */
  danger: string;
  /** What each type of game pays, against its base pay. */
  multiplier: Record<GameType, number>;
  /** Half the width of the map (it wraps around); left out: 160 m. Fewer meters, more games per walk: the land's counts below are for this size. */
  halfSize?: number;
  /** How many of each game there are. Left out: the usual number (see sim.ts). */
  games: { blooms?: number; mushrooms?: number; herds?: number; shootSpots?: number; ballFields?: number; heistSpots?: number };
  totems: { devil?: number; angel?: number; survival?: number; judge?: number };
  /** How many storm clouds drift over the map, striking with lightning (see storm.ts). Left out: none. */
  storms?: number;
  /** How far a ghost is from the nearest revival totem, on average (meters). */
  reviveDistance: number;
  /** How keen bots are on a duel with each other there, against the usual. (A human who calls gets the usual answer.) */
  duelWish: number;
  /** The kinds of which a neutral shack stands there while no player has built one (see Sim.keepNeutralShacks). */
  neutralShacks: ShackKind[];
  /** The shacks bots build when there are too few (see PLAYERS_PER_SHACK and REBUILD_WAIT in ai.ts). */
  botShacks: ShackKind[];
  terrain: Terrain;
  /**
   * A world of several zones: squares side by side from west to east, each as big as halfSize says, so that the world
   * is one square north-south (each zone runs all the way round that way) and as many squares long east-west. The first is centered on the start (x = 0); east of the last comes the first again.
   * Each strip is its zone: the land, the games and their pay, and what bots do there. Left out: one zone everywhere.
   */
  strips?: Zone[];
}

const USUAL_LAND: Terrain = { hills: 1, boulders: 260, trees: 900, grove: 0.9, open: 0.06, blossom: 0.7, bridgeEvery: 50 };

/** No zone in particular: everything as the rules have it, at base pay. For playtests and unit tests. */
export const PLAIN: Zone = {
  id: 'plain',
  name: 'Plain',
  title: 'Plain zone',
  blurb: '',
  danger: '',
  multiplier: { soloSafe: 1, cooperativeSafe: 1, competitiveSafe: 1, competitiveRisky: 1, competitiveDangerous: 1 },
  games: {},
  totems: {},
  reviveDistance: 40,
  duelWish: 1,
  neutralShacks: [],
  botShacks: ['melee', 'ranged', 'boots', 'fun'],
  terrain: USUAL_LAND,
};

/**
 * The numbers of games follow the shares in the designer guide. Solo safe: flower hunt and pigeon shoot. Cooperative safe:
 * keep-up and herding. Competitive safe: heist. Competitive dangerous: the devil, angel and survival quests, and duels.
 * Competitive risky is pickpocketing: it has no place of its own, so it is not counted here. (The warzone
 * has one flower hunt and one pigeon shoot: a little over its share, but fewer would leave one of them out.)
 */
export const ZONES: (Zone & { id: ZoneId })[] = [
  {
    id: 'start',
    name: 'Start',
    title: 'Start zone',
    blurb: 'Sunny meadows with long views, and two roaming storm clouds. Safe games: flower hunts, pigeon shoots, keep-up, herding and heists.',
    danger: 'Nobody is paid to attack you; mind the lightning',
    multiplier: { soloSafe: 1, cooperativeSafe: 1, competitiveSafe: 1, competitiveRisky: 1, competitiveDangerous: 1 },
    halfSize: 130,
    // For now more pigeon shoots and fewer heists than the designer guide's shares (the user's choice).
    games: { blooms: 3, mushrooms: 3, herds: 2, shootSpots: 3, ballFields: 3, heistSpots: 2 },
    totems: { devil: 0, angel: 0, survival: 0, judge: 3 },
    storms: 2,
    reviveDistance: 28,
    duelWish: 0,
    neutralShacks: ['boots', 'fun'],
    botShacks: ['boots', 'fun'],
    terrain: { hills: 0.6, boulders: 73, trees: 345, grove: 0.5, open: 0.045, blossom: 0.9, bridgeEvery: 40 },
  },
  {
    id: 'average',
    name: 'Average',
    title: 'Average zone',
    blurb: 'Autumn woods and streams, and one roaming storm cloud. Safe games that pay more, heists most of all. Mind your pockets, and the odd devil.',
    danger: 'You can be robbed, now and then killed; mind the lightning',
    multiplier: { soloSafe: 1.5, cooperativeSafe: 1.5, competitiveSafe: 1.5, competitiveRisky: 1, competitiveDangerous: 1 },
    games: { blooms: 1, mushrooms: 2, herds: 2, shootSpots: 1, ballFields: 3, heistSpots: 5 },
    totems: { devil: 1, angel: 1, survival: 0, judge: 2 },
    storms: 1,
    reviveDistance: 40,
    duelWish: 0.35,
    neutralShacks: ['melee', 'ranged', 'boots', 'fun'],
    botShacks: ['melee', 'ranged', 'boots', 'fun'],
    terrain: USUAL_LAND,
  },
  {
    id: 'warzone',
    name: 'Warzone',
    title: 'Warzone',
    blurb: 'Dark, scorched forest with few bridges. Devils and survivals everywhere; the few safe games pay a fortune.',
    danger: 'Expect to die, often',
    multiplier: { soloSafe: 4, cooperativeSafe: 3.5, competitiveSafe: 3.5, competitiveRisky: 2, competitiveDangerous: 2 },
    games: { blooms: 1, mushrooms: 2, herds: 1, shootSpots: 1, ballFields: 2, heistSpots: 2 },
    totems: { devil: 6, angel: 0, survival: 3, judge: 1 },
    reviveDistance: 58,
    duelWish: 1,
    neutralShacks: ['melee', 'ranged', 'boots', 'fun'],
    botShacks: ['melee', 'ranged', 'boots', 'fun'],
    terrain: { hills: 1.3, boulders: 420, trees: 1500, grove: 0.95, open: 0.2, blossom: 0, bridgeEvery: 85 },
  },
];

const [START, AVERAGE, WARZONE] = ZONES;

/**
 * All three zones in one world: four squares of 320 x 320 m side by side, 1280 m east-west and 320 m north-south. From
 * west to east: average, start, average, warzone, and past the warzone the first average again; walking north or south
 * you stay in the same zone, all the way round. So the two average zones lie between the start and the warzone, and you
 * can walk from any zone into the next one. Each square has that zone's games, as if it were that zone's own game (the
 * start's land spread over the bigger area at the same density); the bigger map is for four times the players.
 */
export const MIXED: Zone & { id: 'mixed' } = {
  ...AVERAGE,
  id: 'mixed',
  name: 'Mixed',
  title: 'Mixed world',
  blurb: 'All three zones side by side, without borders: average woods on either side of the start, and the warzone beyond them.',
  danger: 'Safe in the middle, deadly at the far side',
  // Half of each zone's square (see World: the mixed world is as many squares long east-west).
  halfSize: 160,
  games: {},
  totems: {},
  neutralShacks: [],
  strips: [START, AVERAGE, WARZONE, AVERAGE],
};

/** The worlds to choose from on the start screen: each zone on its own, and the mixed world. */
export const WORLDS: (Zone & { id: WorldId })[] = [...ZONES, MIXED];

export const isZoneId = (x: unknown): x is ZoneId => ZONES.some((z) => z.id === x);
export const isWorldId = (x: unknown): x is WorldId => WORLDS.some((z) => z.id === x);
/** The zone or world with this id; the plain one for anything else. */
export const zoneOf = (id: unknown): Zone => WORLDS.find((z) => z.id === id) ?? PLAIN;
/** What a game of this type pays in a zone, for this base pay. */
export const zonePay = (zone: Zone, type: GameType, base: number) => Math.round(base * zone.multiplier[type]);
