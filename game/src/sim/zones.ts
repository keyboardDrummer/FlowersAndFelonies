/**
 * The nine zones (see designerGuide.md): every combination of how players relate to each other (cooperative, mixed, competitive) and how
 * much they can lose (safe, mixed, dangerous). Each is a game of its own, public or private, and the full world has all nine in a square.
 *
 * You can see both from afar. The season tells how players relate: spring where there is plenty for everyone, autumn where it runs out,
 * and winter where you have to get there first. The ground tells the danger: water in the streams where it is safe, deep canyons
 * in between, and lava where it is dangerous. (See render/zoneLooks.ts.)
 *
 * A zone forbids players nothing: anyone can attack anyone in all of them, though bots do so only in some. It sets the circumstances: which games
 * are around and what they pay, how open the land is, and how far it is to a weapon or back to life.
 */
import { BOT_KINDS, NEUTRAL_KINDS, ShackKind } from '../buildings';
import { PLANNED_TOWN_GAP } from '../buildings/townSquare';
import type { StormKind } from './storm';

export type ZoneId = 'start' | 'average' | 'warzone' | 'goldwood' | 'snowfields' | 'oasis' | 'frostcanyons' | 'jungle' | 'ashlands';
/** What you choose on the start screen: one zone, or the full world that has all nine. */
export type WorldId = ZoneId | 'mixed';

/** How players relate to each other in a zone, from south to north in the full world. Competitive is always zero sum. */
export type Play = 'cooperative' | 'mixed' | 'competitive';
/** What you can lose in a zone, from west to east in the full world: nothing where it is safe; coins, things, your place and your buildings where it is not. */
export type Risk = 'safe' | 'mixed' | 'dangerous';

/** The types of games, from the designer guide. */
export type GameType = 'soloSafe' | 'cooperativeSafe' | 'competitiveSafe' | 'competitiveRisky' | 'competitiveDangerous';

/** What is in the streams. To the rules they are all alike: nobody can cross them, but over a bridge. */
export type StreamKind = 'water' | 'lava' | 'canyon';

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
  /** What to call it in a sentence: "Plain zone". */
  title: string;
  /** Where it is on the two axes of the world. */
  play: Play;
  risk: Risk;
  /** One line for the start screen. */
  blurb: string;
  /** What you can lose there, in a few words. */
  danger: string;
  /** What each type of game pays, against its base pay. */
  multiplier: Record<GameType, number>;
  /** Half the width of the map, an island with a strip of sea around it; left out: 200 m. All zones are BIG (see there), so that each is the same as its square of the mixed world. */
  halfSize?: number;
  /** Players in a public game there, humans and AI together, and in its square of the mixed world. Left out: 40 (PUBLIC_PLAYERS). */
  players?: number;
  /** How many of each game there are. Left out: the usual number (see rules). */
  // (At most 8 mushrooms: one lasts 120 s and they come up 15 s apart, so with more they would all burst before they are there.)
  games: { blooms?: number; mushrooms?: number; herds?: number; droves?: number; wolves?: number; bulls?: number; shootSpots?: number; ballFields?: number; crowns?: number; golf?: number };
  totems: { devil?: number; angel?: number; survival?: number; judge?: number; challenge?: number };
  /** The storm clouds that drift over the map, striking with lightning (see storm.ts). Left out: none. */
  storms?: StormKind[];
  /** How far a ghost is from the nearest revival totem, on average (meters). */
  reviveDistance: number;
  /** How keen bots are on a duel with each other there, against the usual. (A human who calls gets the usual answer.) */
  duelWish: number;
  /** How keen bots are to pick pockets there, against the most they ever are (see STEAL_WISH in ai.ts). Left out: they do not. */
  thieves?: number;
  /**
   * Whether bots attack players there. Where they do not, they take no revenge and no contracts, and the angry ones
   * use only their slingshot, which kills nobody. Humans can attack anyone, and a duel is a duel.
   */
  botsFight: boolean;
  /** The kinds of which a neutral shack stands there while no player has built one (see Sim.keepNeutralShacks). */
  neutralShacks: ShackKind[];
  /** Whether bots build their shops together, in villages that compete with each other (see keepers.ts). Left out: where they happen to be. */
  villages?: boolean;
  /**
   * Town squares keep this far apart there (meters), if not the usual TOWN_GAP. Bots plan their towns by it: one in the middle of the
   * zone, and others around it (see Keeper.sites).
   */
  townGap?: number;
  /** Whether devils go out in packs, which makes villages raid each other (see rules/packs.ts), and players belong to one (see rules/war.ts). */
  war?: boolean;
  /** The shacks bots build when there are too few (see playersPer in ../buildings, and REBUILD_WAIT in ai.ts). */
  botShacks: ShackKind[];
  /** One of a kind for this many players is enough there, for the kinds where that is not the usual number (playersPer in ../buildings). */
  playersPer?: Partial<Record<ShackKind, number>>;
  /** Whether the bone curse breaks out there now and then (see rules/bones.ts). */
  cursed?: boolean;
  terrain: Terrain;
  /** What the streams are there. Left out: water. */
  streams?: StreamKind;
  /**
   * A world of several zones: a grid of squares (called strips in the code), each as big as halfSize says, row by row from the north-west. You start in that
   * of the start zone. Each is its zone: the land, the games and their pay, and what bots do there. What is in the streams must be the same
   * for a whole column (see World.streamKindAt). Left out: one zone everywhere.
   */
  strips?: Zone[];
  /** How many squares it is wide, if it has several. */
  columns?: number;
}

const USUAL_LAND: Terrain = { hills: 1, boulders: 260, trees: 900, grove: 0.9, open: 0.06, blossom: 0.7, bridgeEvery: 50 };

/**
 * The size of every zone, its players, and how far apart bots plan its towns: room for a town in the middle and three to five around it, and customers
 * enough for their shops (see balanceGuide.md).
 */
const BIG = { halfSize: 250, players: 60, townGap: PLANNED_TOWN_GAP };

/** No zone in particular: everything as the rules have it, at base pay. For playtests and unit tests. */
export const PLAIN: Zone = {
  id: 'plain',
  name: 'Plain',
  title: 'Plain zone',
  play: 'mixed',
  risk: 'mixed',
  blurb: '',
  danger: '',
  multiplier: { soloSafe: 1, cooperativeSafe: 1, competitiveSafe: 1, competitiveRisky: 1, competitiveDangerous: 1 },
  games: {},
  totems: {},
  reviveDistance: 40,
  duelWish: 1,
  botsFight: true,
  neutralShacks: [],
  botShacks: BOT_KINDS,
  terrain: USUAL_LAND,
};

/** What games pay by how dangerous the zone is: more risk, more reward (see the designer guide). How players relate there makes no difference. */
const PAY: Record<Risk, Record<GameType, number>> = {
  safe: { soloSafe: 1, cooperativeSafe: 1, competitiveSafe: 1, competitiveRisky: 1, competitiveDangerous: 1 },
  mixed: { soloSafe: 1.5, cooperativeSafe: 1.5, competitiveSafe: 1.5, competitiveRisky: 1, competitiveDangerous: 1 },
  dangerous: { soloSafe: 3, cooperativeSafe: 2.5, competitiveSafe: 2.5, competitiveRisky: 2, competitiveDangerous: 2 },
};

/** Nothing to lose: no lightning, no thieves, no totems that ask you to kill, and bots attack nobody. */
const SAFE = {
  risk: 'safe',
  multiplier: PAY.safe,
  totems: { devil: 0, angel: 0, survival: 0, judge: 3 },
  storms: [],
  reviveDistance: 28,
  duelWish: 0,
  botsFight: false,
  // Three of each for 40 players, like the cobblers, and two markets: enough for three villages.
  playersPer: { melee: 13, ranged: 13, fun: 20 },
} satisfies Partial<Zone>;

/** What the danger is where players work together: not each other, but the lightning, and wolves. It takes a team of kites to pull a big storm off a town, and a team or a wall to keep wolves from a stable. */
const STORMY = {
  totems: { devil: 0, angel: 0, survival: 0, judge: 2 },
  duelWish: 0,
  botsFight: false,
} satisfies Partial<Zone>;

/** What all zones have. */
const ALL = { ...BIG, neutralShacks: NEUTRAL_KINDS, botShacks: BOT_KINDS, villages: true } satisfies Partial<Zone>;

/**
 * Which games a zone has follows from its two axes:
 * - Cooperative: keep-up, herding, cattle to drive home and bull chases. Competitive: golf and mushrooms, and where there is something to lose also
 *   telekleptomania (the crowns), nobles and devils. Mixed: some of both. Everywhere flowers and pigeons, for who likes to be on their own.
 * - Safe: nothing takes what you have. More danger comes from other players where they compete, and from storms and wolves where they work together.
 * Where there is keep-up, there are two challenge totems, which make the cooperative games around them harder (see challenge.ts).
 * Pickpocketing and duels have no place of their own, so they are not counted here (see thieves and duelWish).
 */
export const ZONES: (Zone & { id: ZoneId })[] = [
  {
    ...ALL,
    ...SAFE,
    id: 'start',
    name: 'Meadows',
    title: 'Meadows',
    play: 'cooperative',
    blurb: 'Spring: sunny grassland in blossom, with clear streams. Play together: keep-up, herding, cattle to drive home, and bulls to chase on bikes; and flowers and pigeons for everyone.',
    danger: 'Nothing takes what you have here',
    totems: { ...SAFE.totems, challenge: 2 },
    games: { blooms: 5, mushrooms: 0, herds: 4, droves: 1, bulls: 1, shootSpots: 4, ballFields: 5, crowns: 0, golf: 0 },
    terrain: { hills: 0.6, boulders: 111, trees: 523, grove: 0.5, open: 0.045, blossom: 0.9, bridgeEvery: 40 },
  },
  {
    ...ALL,
    id: 'average',
    name: 'Midland',
    title: 'Midland',
    play: 'mixed',
    risk: 'mixed',
    blurb: 'Autumn in the desert: golden oases, cut by deep canyons, and two roaming storm clouds, a small and a big one. Some of every game, thieves with coin magnets, the odd devil, angel and noble, and wolves that come for a stable.',
    danger: 'You can be robbed, and killed; mind the lightning',
    multiplier: PAY.mixed,
    games: { blooms: 2, mushrooms: 8, herds: 3, droves: 1, wolves: 4, shootSpots: 2, ballFields: 4, crowns: 6, golf: 1 },
    totems: { devil: 2, angel: 2, survival: 1, judge: 3, challenge: 2 },
    storms: ['light', 'big'],
    reviveDistance: 40,
    duelWish: 0.35,
    thieves: 0.5,
    botsFight: true,
    // More shops than usual, for more than one village: about as many as still pay.
    playersPer: { boots: 10, melee: 10, ranged: 13, fun: 20 },
    terrain: USUAL_LAND,
    streams: 'canyon',
  },
  {
    ...ALL,
    id: 'warzone',
    name: 'Frozen Hell',
    title: 'Frozen Hell',
    play: 'competitive',
    risk: 'dangerous',
    blurb: 'Winter among volcanoes: snowy forest cut by rivers of lava, with few bridges. Packs of devils that raid villages, thieves and coin magnets everywhere, the odd nobles who tax everyone around, and now and then a curse that turns people into skeletons.',
    danger: 'Expect to die, often',
    multiplier: PAY.dangerous,
    games: { blooms: 2, mushrooms: 8, herds: 0, shootSpots: 2, ballFields: 0, crowns: 6, golf: 2 },
    totems: { devil: 5, angel: 0, survival: 2, judge: 2 },
    storms: ['big'],
    reviveDistance: 58,
    duelWish: 1,
    thieves: 1,
    botsFight: true,
    war: true,
    cursed: true,
    // Six of each for 60 players, and three markets: villages to raid. They pay there.
    playersPer: { boots: 10, melee: 10, ranged: 10, fun: 20 },
    terrain: { hills: 1.3, boulders: 420, trees: 1500, grove: 0.95, open: 0.2, blossom: 0, bridgeEvery: 85 },
    streams: 'lava',
  },
  {
    ...ALL,
    ...SAFE,
    id: 'goldwood',
    name: 'Goldwood',
    title: 'Goldwood',
    play: 'mixed',
    blurb: 'Autumn: woods of gold and red, with streams between them. Some games to play together, like keep-up and herding, and some to win, like golf and mushrooms.',
    danger: 'You can lose a game, but nothing you have',
    totems: { ...SAFE.totems, challenge: 2 },
    games: { blooms: 4, mushrooms: 5, herds: 2, shootSpots: 3, ballFields: 3, crowns: 0, golf: 1 },
    terrain: { hills: 0.7, boulders: 130, trees: 950, grove: 0.85, open: 0.08, blossom: 0.4, bridgeEvery: 40 },
  },
  {
    ...ALL,
    ...SAFE,
    id: 'snowfields',
    name: 'Snowfields',
    title: 'Snowfields',
    play: 'competitive',
    blurb: 'Winter: bright snow and fir trees, with ice-blue streams. Everyone plays to win: three golf courses, and mushrooms that go to whoever is first.',
    danger: 'You can lose a game, but nothing you have',
    games: { blooms: 3, mushrooms: 8, herds: 0, shootSpots: 3, ballFields: 0, crowns: 0, golf: 3 },
    terrain: { hills: 0.8, boulders: 150, trees: 650, grove: 0.7, open: 0.05, blossom: 0, bridgeEvery: 40 },
  },
  {
    ...ALL,
    ...STORMY,
    id: 'oasis',
    name: 'Blooming Desert',
    title: 'Blooming Desert',
    play: 'cooperative',
    risk: 'mixed',
    blurb: 'Spring in the desert: it rained, so the sand is full of flowers, between green oases and deep canyons. Play together, and fly kites together: three storms roam here, and big ones take a team to pull away from a town. Build a stable and cattle come, but so do wolves.',
    danger: 'Players leave you alone, lightning and wolves do not: they kill, and bring down what you built',
    multiplier: PAY.mixed,
    totems: { ...STORMY.totems, challenge: 2 },
    games: { blooms: 4, mushrooms: 0, herds: 4, droves: 1, wolves: 6, shootSpots: 3, ballFields: 4, crowns: 0, golf: 0 },
    storms: ['light', 'light', 'big'],
    reviveDistance: 40,
    playersPer: { boots: 10, melee: 13, ranged: 13, fun: 20 },
    terrain: { hills: 0.9, boulders: 200, trees: 850, grove: 0.9, open: 0.07, blossom: 0.9, bridgeEvery: 50 },
    streams: 'canyon',
  },
  {
    ...ALL,
    id: 'frostcanyons',
    name: 'Frost Canyons',
    title: 'Frost Canyons',
    play: 'competitive',
    risk: 'mixed',
    blurb: 'Winter in the desert: snow on red rock, cut by deep canyons. Golf and mushrooms to win, but thieves and coin magnets are after what you won, and sometimes a devil or a noble.',
    danger: 'You will be robbed, and sometimes killed',
    multiplier: PAY.mixed,
    games: { blooms: 2, mushrooms: 8, herds: 0, shootSpots: 2, ballFields: 0, crowns: 8, golf: 2 },
    totems: { devil: 2, angel: 1, survival: 1, judge: 3 },
    storms: ['light'],
    reviveDistance: 40,
    duelWish: 0.35,
    thieves: 0.8,
    botsFight: true,
    playersPer: { boots: 10, melee: 10, ranged: 13, fun: 20 },
    terrain: { hills: 1.1, boulders: 330, trees: 850, grove: 0.85, open: 0.05, blossom: 0, bridgeEvery: 50 },
    streams: 'canyon',
  },
  {
    ...ALL,
    ...STORMY,
    id: 'jungle',
    name: 'Fire Jungle',
    title: 'Fire Jungle',
    play: 'cooperative',
    risk: 'dangerous',
    blurb: 'Spring among volcanoes: lush jungle on black ground, cut by rivers of lava, with few bridges. The best pay for playing together, under five storms: and with big packs of wolves that come for every stable: nobody keeps a town standing here alone.',
    danger: 'Players leave you alone, but lightning and wolves are never far: they kill, and bring down what you built',
    multiplier: PAY.dangerous,
    totems: { ...STORMY.totems, challenge: 2 },
    games: { blooms: 3, mushrooms: 0, herds: 4, droves: 1, wolves: 10, shootSpots: 3, ballFields: 4, crowns: 0, golf: 0 },
    storms: ['light', 'light', 'big', 'big', 'big'],
    reviveDistance: 58,
    playersPer: { boots: 10, melee: 10, ranged: 10, fun: 20 },
    terrain: { hills: 1.2, boulders: 300, trees: 1700, grove: 0.95, open: 0.22, blossom: 0.5, bridgeEvery: 85 },
    streams: 'lava',
  },
  {
    ...ALL,
    id: 'ashlands',
    name: 'Ashlands',
    title: 'Ashlands',
    play: 'mixed',
    risk: 'dangerous',
    blurb: 'Autumn among volcanoes: scorched woods with leaves like embers, ash in the air, and rivers of lava. Angels against devils, nobles, thieves, storms, and wolves that come for a stable; and good pay for playing together in between.',
    danger: 'You can lose everything you carry, and your shop',
    multiplier: PAY.dangerous,
    games: { blooms: 2, mushrooms: 5, herds: 2, droves: 1, wolves: 7, shootSpots: 2, ballFields: 3, crowns: 4, golf: 1 },
    totems: { devil: 3, angel: 3, survival: 1, judge: 2, challenge: 2 },
    storms: ['light', 'big'],
    reviveDistance: 58,
    duelWish: 0.5,
    thieves: 0.5,
    botsFight: true,
    playersPer: { boots: 10, melee: 10, ranged: 10, fun: 20 },
    terrain: { hills: 1.25, boulders: 420, trees: 950, grove: 0.8, open: 0.09, blossom: 0.15, bridgeEvery: 85 },
    streams: 'lava',
  },
];

/** The two axes, as they lie in the full world: rows from north to south, and columns from west to east. */
export const PLAYS: Play[] = ['competitive', 'mixed', 'cooperative'];
export const RISKS: Risk[] = ['safe', 'mixed', 'dangerous'];

/** What players read along the axes. */
export const PLAY_NAMES: Record<Play, string> = { cooperative: 'Cooperative', mixed: 'Mixed', competitive: 'Competitive' };
export const RISK_NAMES: Record<Risk, string> = { safe: 'Safe', mixed: 'Risky', dangerous: 'Dangerous' };

/** The nine zones as they lie in the full world, row by row from the north-west. */
export const GRID: (Zone & { id: ZoneId })[] = PLAYS.flatMap((play) => RISKS.map((risk) => ZONES.find((z) => z.play === play && z.risk === risk)!));

/** Players in each square of the full world, humans and AI together. */
const FULL_WORLD_PLAYERS = 20;

const MIDDLE = ZONES.find((z) => z.id === 'average')!;

/**
 * All nine zones in one world: three by three squares of 500 x 500 m, one big island of 1500 x 1500 m. The further east you go the more dangerous it gets,
 * and the further north the more competitive: from the Meadows in the south-west to Frozen Hell in the north-east. Each square is the
 * same as that zone's own game: as big, with the same land and games, and with bots that favor it and stay there.
 */
export const MIXED: Zone & { id: 'mixed' } = {
  ...MIDDLE,
  id: 'mixed',
  name: 'Full world',
  title: 'Full world',
  blurb: 'All nine zones in one square, without borders. Go east for more danger, and north for more competition: from spring in the south to winter in the north, and from streams in the west to lava in the east.',
  danger: 'You start in the Meadows, where nothing takes what you have',
  games: {},
  totems: {},
  neutralShacks: [],
  // (Not 60 each, as in their own games: one browser has to play all the bots. See balanceGuide.md.)
  strips: GRID.map((z) => ({ ...z, players: FULL_WORLD_PLAYERS })),
  columns: RISKS.length,
};

/** The worlds to choose from on the start screen: each zone on its own, and the full world. */
export const WORLDS: (Zone & { id: WorldId })[] = [...ZONES, MIXED];

export const isZoneId = (x: unknown): x is ZoneId => ZONES.some((z) => z.id === x);
export const isWorldId = (x: unknown): x is WorldId => WORLDS.some((z) => z.id === x);
/** The zone or world with this id; the plain one for anything else. */
export const zoneOf = (id: unknown): Zone => WORLDS.find((z) => z.id === id) ?? PLAIN;
/** What a game of this type pays in a zone, for this base pay. */
export const zonePay = (zone: Zone, type: GameType, base: number) => Math.round(base * zone.multiplier[type]);
