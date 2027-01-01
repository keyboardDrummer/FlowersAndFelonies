import {
  AIDirector,
  BOT_TYPES,
  BotType,
  Personality,
} from './ai';
import { dist, Rng } from './math';
import { SHACK_COST } from './shacks';
import { Player, Sim } from './sim';
import { Wardrobe } from './cosmetics';
import { Skills } from './skills';
import type { World } from './world';
import { isZoneId, type Zone, type ZoneId } from './zones';

export interface BotProfile {
  name: string;
  color: number;
  skills: Skills;
  personality: Personality;
  /** The zone it likes best: it is only in games there, and in the mixed world. Left out: a bot for a world that is no zone in particular (playtests). */
  favorite?: ZoneId;
  blurb: string;
}

/** How far a bot may be from its type's corner on each axis: no two of a type are quite the same. */
const PERSONALITY_SPREAD = 0.15;

/** A personality near a type's corner. The seed is the bot's own, so it is the same every game. */
function near(type: BotType, seed: number, traits: Omit<Personality, keyof (typeof BOT_TYPES)[BotType]> = {}): Personality {
  const rng = new Rng(seed);
  const about = (x: number) => Math.min(1, Math.max(0, x + rng.range(-PERSONALITY_SPREAD, PERSONALITY_SPREAD)));
  const corner = BOT_TYPES[type];
  return { aggression: about(corner.aggression), teamwork: about(corner.teamwork), creativity: about(corner.creativity), ...traits };
}

/**
 * AI players. Everyone plays for themselves: some start hunts when the area is
 * free, and they join hunts others started, yours included.
 */
export const AI_PLAYERS: BotProfile[] = [
  {
    name: 'Bram',
    color: 0x3f7fd9,
    skills: { sight: 5, sixthSense: 2, running: 5 },
    personality: near('pack hunter', 1, { reflex: 0.75 }),
    favorite: 'average',
    blurb: 'a pack hunter: a steady all-rounder who hunts devils and joins gangs',
  },
  {
    name: 'Ilse',
    color: 0xd9433f,
    skills: { sight: 2, sixthSense: 2, running: 8 },
    personality: near('lone wolf', 2),
    favorite: 'warzone',
    blurb: 'a lone wolf: very fast, and fond of devil totems',
  },
  {
    name: 'Joost',
    color: 0x9b59b6,
    skills: { sight: 3, sixthSense: 7, running: 2 },
    personality: near('socialite', 3, { reflex: 0.85 }),
    favorite: 'start',
    blurb: 'a socialite: a sixth-sense specialist with quick reflexes, always up for keep-up',
  },
  {
    name: 'Noor',
    color: 0xe68a00,
    skills: { sight: 7, sixthSense: 3, running: 2 },
    personality: near('hermit', 4),
    favorite: 'start',
    blurb: 'a hermit: sharp eyes, slow legs, gathers flowers alone and hides from devils',
  },
  {
    name: 'Fenna',
    color: 0x2bb673,
    skills: { sight: 5, sixthSense: 5, running: 2 },
    personality: near('socialite', 5),
    favorite: 'average',
    blurb: 'a socialite: a careful searcher who likes company',
  },
  {
    name: 'Tijs',
    color: 0x1fa5a5,
    skills: { sight: 3, sixthSense: 2, running: 7 },
    personality: near('lone wolf', 6, { careless: true, reflex: 0.5 }),
    favorite: 'warzone',
    blurb: 'a lone wolf: fast and careless, sprints over flowers',
  },
];

/** The most AI players the start screen offers. */
export const MAX_BOTS = 100;

const EXTRA_NAMES = [
  'Anouk', 'Bas', 'Cato', 'Daan', 'Eva', 'Femke', 'Gijs', 'Hanna', 'Isa', 'Jesse', 'Kees', 'Lotte', 'Maas', 'Nina',
  'Olaf', 'Pien', 'Quinten', 'Roos', 'Sem', 'Tess', 'Ufuk', 'Vera', 'Wout', 'Xander', 'Yara', 'Zoë', 'Amir', 'Bo',
  'Chiara', 'Dewi', 'Elif', 'Finn', 'Guus', 'Hidde', 'Iris', 'Jaap', 'Kiki', 'Lars', 'Mila', 'Niels', 'Oona', 'Pim',
  'Rosa', 'Siem', 'Teun', 'Usha', 'Vince', 'Wies', 'Yusuf', 'Zeno', 'Aya', 'Bente', 'Cas', 'Dirk', 'Emma', 'Floor',
  'Gerrit', 'Hugo', 'Ilja', 'Jet', 'Koen', 'Lieke', 'Mees', 'Noah', 'Otto', 'Puck', 'Rik', 'Sara', 'Thijmen', 'Ula',
  'Victor', 'Wendy', 'Yfke', 'Zara', 'Abel', 'Britt', 'Cor', 'Dana', 'Esmee', 'Fleur', 'Gwen', 'Henk', 'Ivo', 'Julia',
  'Kas', 'Luuk', 'Merel', 'Nout', 'Olivia', 'Pepijn', 'Ravi', 'Saar', 'Tim', 'Vos',
  'Alba', 'Boaz', 'Coos', 'Dieke', 'Edo', 'Fien', 'Goof', 'Hebe', 'Ize', 'Joep', 'Karlijn', 'Lars-Jan', 'Mare', 'Nena',
  'Okke', 'Pippa', 'Roel', 'Sanne', 'Tygo', 'Umar', 'Veerle', 'Willem', 'Yara-Lou', 'Ziva', 'Arie', 'Bodil', 'Cleo', 'Douwe',
  'Eline', 'Floris', 'Gitte', 'Huub', 'Imke', 'Jip', 'Koos', 'Linde', 'Milan', 'Nele', 'Odin', 'Polle', 'Renske', 'Stijn',
  'Tara', 'Uma', 'Viggo', 'Wiebe', 'Yelle', 'Zita', 'Anton', 'Bibi', 'Casper', 'Dunya', 'Evert', 'Frida', 'Gerda', 'Hein',
  'Ilona', 'Jorre', 'Kato', 'Loek', 'Marit', 'Nanne', 'Ottilie', 'Peer', 'Rens', 'Suze', 'Tobias', 'Veda', 'Wolf', 'Zus',
];
/**
 * Generated bots take turns. In this order the first eight bots, the named six included, are two of each, but that one of the hermits
 * is an artist. Every other hermit is: artists play like hermits, so the games stay in balance whatever they make.
 */
const TYPE_CYCLE: BotType[] = ['artist', 'pack hunter', 'lone wolf', 'socialite', 'hermit', 'pack hunter', 'lone wolf', 'socialite'];

/**
 * The bots that favor each zone take turns like this, the named ones first: peaceful bots like the Meadows best and aggressive ones
 * Frozen Hell, but every zone has some of either, for the games that take them (socialites herd deer, say). Midland is as mixed as
 * TYPE_CYCLE. So it goes along both axes: team players where players work together, loners where they compete, and more aggressive ones where it is dangerous.
 */
export const ZONE_TYPES: Record<ZoneId, BotType[]> = {
  start: ['socialite', 'hermit', 'artist', 'pack hunter', 'socialite', 'lone wolf', 'artist', 'socialite'],
  average: ['pack hunter', 'socialite', 'lone wolf', 'artist', 'pack hunter', 'lone wolf', 'socialite', 'hermit'],
  warzone: [
    'lone wolf', 'lone wolf', 'pack hunter', 'socialite', 'pack hunter', 'hermit', 'lone wolf', 'pack hunter', 'socialite', 'artist',
    'lone wolf', 'pack hunter', 'hermit', 'pack hunter', 'lone wolf',
  ],
  goldwood: ['socialite', 'hermit', 'artist', 'pack hunter', 'socialite', 'lone wolf', 'hermit', 'artist'],
  snowfields: ['hermit', 'lone wolf', 'artist', 'hermit', 'lone wolf', 'pack hunter', 'hermit', 'artist'],
  oasis: ['socialite', 'pack hunter', 'socialite', 'artist', 'hermit', 'socialite', 'pack hunter', 'lone wolf'],
  frostcanyons: ['lone wolf', 'hermit', 'pack hunter', 'lone wolf', 'artist', 'lone wolf', 'hermit', 'pack hunter'],
  jungle: ['socialite', 'pack hunter', 'socialite', 'pack hunter', 'hermit', 'socialite', 'artist', 'pack hunter'],
  ashlands: ['pack hunter', 'socialite', 'lone wolf', 'pack hunter', 'hermit', 'pack hunter', 'lone wolf', 'socialite', 'artist'],
};
/** Which of the generated bots (see extraBot) favor each zone: this one, and every so many further on. No bot is in two of them. */
const ZONE_BOTS: Record<ZoneId, { first: number; step: number; surname?: string }> = {
  start: { first: 0, step: 4 },
  average: { first: 1, step: 2 },
  warzone: { first: 2, step: 4 },
  // (There are not enough first names for everyone in the full world: these have an initial too, a different one in each zone.)
  goldwood: { first: 10000, step: 1, surname: 'G.' },
  snowfields: { first: 20000, step: 1, surname: 'S.' },
  oasis: { first: 30000, step: 1, surname: 'B.' },
  frostcanyons: { first: 40000, step: 1, surname: 'F.' },
  jungle: { first: 50000, step: 1, surname: 'J.' },
  ashlands: { first: 60000, step: 1, surname: 'A.' },
};

/** HSL (0..1 each) to a 0xRRGGBB colour. */
function hsl(h: number, s: number, l: number): number {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

/** The name of generated bot i: once all names are taken, they get a number. */
const extraName = (i: number) => EXTRA_NAMES[i % EXTRA_NAMES.length] + (i >= EXTRA_NAMES.length ? ` ${Math.floor(i / EXTRA_NAMES.length) + 1}` : '');

/** AI players beyond the named six: varied names, colours, types and skill builds. */
function extraBot(i: number, type = TYPE_CYCLE[i % TYPE_CYCLE.length], favorite?: ZoneId, name = extraName(i)): BotProfile {
  const rng = new Rng(1000 + i * 7);
  // A valid build of 12 points, leaning toward what the type needs.
  const skills: Skills = { sight: 2, sixthSense: 2, running: 2 };
  const lean: (keyof Skills)[] = BOT_TYPES[type].aggression < 0.5 ? ['sight', 'sixthSense'] : ['running'];
  for (let k = 0; k < 6; k++) {
    const key: keyof Skills = rng.next() < 0.6 ? lean[rng.int(0, lean.length)] : (['sight', 'sixthSense', 'running'] as const)[rng.int(0, 3)];
    if (skills[key] < 8) skills[key]++;
    else skills.sight < 8 ? skills.sight++ : skills.sixthSense++;
  }
  const color = hsl(rng.next(), 0.55 + rng.next() * 0.3, 0.45 + rng.next() * 0.15);
  return {
    name,
    color,
    skills,
    personality: near(type, 2000 + i * 7, { careless: rng.next() < 0.15, reflex: 0.5 + rng.next() * 0.35 }),
    favorite,
    blurb: `${type === 'artist' ? 'an' : 'a'} ${type}`,
  };
}

/** The k-th of the bots that favor a zone, always the same one: the named ones first, then generated ones. */
function zoneBot(zone: ZoneId, k: number): BotProfile {
  const named = AI_PLAYERS.filter((b) => b.favorite === zone);
  if (k < named.length) return named[k];
  const { first, step, surname } = ZONE_BOTS[zone];
  const type = ZONE_TYPES[zone][k % ZONE_TYPES[zone].length];
  return extraBot(first + step * (k - named.length), type, zone, surname && `${extraName(k)} ${surname}`);
}

/**
 * The first n AI players for a zone, and the strip each belongs in: those that favor it. In a mixed world each of its squares brings
 * its own, in turn or in proportion to its players. Without a zone (playtests): the named six, then generated ones of every type.
 */
function lineUp(n: number, zone?: Zone): { profile: BotProfile; strip: number }[] {
  const squares = (zone?.strips ?? [zone]).flatMap((z) => (z && isZoneId(z.id) ? [{ id: z.id, players: playersIn(z), placed: 0 }] : []));
  if (squares.length) {
    const count = Object.fromEntries(squares.map((s) => [s.id, 0])) as Record<ZoneId, number>;
    return Array.from({ length: n }, () => {
      const fullness = squares.map((s) => (s.placed + 1) / s.players);
      const strip = fullness.indexOf(Math.min(...fullness));
      const { id } = squares[strip];
      squares[strip].placed++;
      return { profile: zoneBot(id, count[id]++), strip };
    });
  }
  const out = AI_PLAYERS.slice(0, n);
  for (let i = 0; out.length < n; i++) out.push(extraBot(i));
  return out.map((profile) => ({ profile, strip: 0 }));
}

/** The first n AI players for a zone (see lineUp). */
export const botProfiles = (n: number, zone?: Zone): BotProfile[] => lineUp(n, zone).map((x) => x.profile);

/** Players in a public game, humans and AI together: AI players fill the places humans do not take. */
export const PUBLIC_PLAYERS = 40;
/** That number for a zone, or for the mixed world: there each square has as many as its zone's own game. */
export const playersIn = (zone: Zone): number => zone.strips?.reduce((n, z) => n + playersIn(z), 0) ?? zone.players ?? PUBLIC_PLAYERS;
/** The most AI players in a private game: the start screen's most, and in the mixed world as many as a public game has. */
const mostBots = (zone: Zone) => Math.max(MAX_BOTS, playersIn(zone));

/** The numbers of AI players the start screen offers for a private game: totals, which in the mixed world give each square as many. */
export const botChoices = (zone: Zone): number[] =>
  zone.strips ? [0, 1, 2, 5, 10, 20].map((n) => n * zone.strips!.length) : [0, 1, 2, 3, 4, 5, 6, 10, 20, 40, 60, 70, MAX_BOTS];

/** The options for a game with this many bots. */
export function worldOptionsFor(_bots: number) {
  // How many games and totems there are is up to the zone (see zones.ts), whatever the crowd.
  // Revival totems: the map's area sets how many, the crowd how many charges each has (see rules/totems.ts).
  return {};
}

export interface SetupOptions {
  humanName: string;
  humanSkills: Skills;
  /** How many AI players (see botProfiles). */
  bots: number;
  /** The human's coins and clothes from earlier games. */
  wardrobe?: Wardrobe;
  /** The human's friend tag (see friends.ts). */
  humanTag?: string;
}

/** In a new game, about this part of the bots has savings (at least one of them does), so that the first shops need not wait... */
export const SAVERS = 0.2;
/** ...of this many coins, evenly spread: from enough for one shop to enough for two and a town square. */
export const SAVINGS = { min: 1.75 * SHACK_COST, max: 4.5 * SHACK_COST };

/** Gives a few bots, picked at random, coins to start with. (Its dice are its own: the rest of a seeded game stays the same.) */
function handOutSavings(bots: Player[], rng: Rng) {
  if (!bots.length) return;
  const lucky = rng.pick(bots);
  for (const p of bots) if (rng.next() < SAVERS || p === lucky) p.coins += Math.round(rng.range(SAVINGS.min, SAVINGS.max));
}

/** Somewhere on dry land: in this strip of a mixed world, otherwise anywhere. */
const landFor = (w: World, rng: Rng, strip: number) =>
  w.findLand(rng, w.middleOf(strip), 0, w.halfSize, strip);

export function populate(sim: Sim, ai: AIDirector, opts: SetupOptions): Player {
  const sp = sim.world.spawnPoint;
  const human = sim.addPlayer({
    name: opts.humanName,
    color: 0xffc83d,
    skills: opts.humanSkills,
    isHuman: true,
    pos: { ...sp },
    wardrobe: opts.wardrobe,
    tag: opts.humanTag,
  });
  const w = sim.world;
  const bots = lineUp(Math.min(mostBots(w.zone), opts.bots), w.zone).map(({ profile: b, strip }, i) => {
    // Anywhere on dry land across the map, so the start is not crowded; in a mixed world, in its favorite zone.
    const pos = landFor(w, new Rng(w.seed * 31 + i + 1), strip);
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos });
    ai.add(p, b.personality);
    return p;
  });
  handOutSavings(bots, new Rng(sim.world.seed * 37 + 5));
  return human;
}

/** A bot's personality when the host that made it is gone and nobody remembers it. */
export function fallbackPersonality(playerId: number): Personality {
  return near(TYPE_CYCLE[playerId % TYPE_CYCLE.length], 3000 + playerId, { reflex: 0.7 });
}

/** How full each strip of the world is, against the players its zone has: 1 is just right. */
function fullness(sim: Sim): number[] {
  const w = sim.world;
  const count = w.strips.map(() => 0);
  for (const p of sim.headcount()) count[w.stripAt(p.pos)]++;
  return w.strips.map((z, k) => count[k] / playersIn(z));
}

/** Adds one AI player that is not in the game yet, away from the humans; in a mixed world to the emptiest square, one that favors it. */
export function addBot(sim: Sim, ai: AIDirector, rng: Rng): Player {
  const taken = new Set(sim.players.map((p) => p.name));
  const w = sim.world;
  const full = fullness(sim);
  const strip = full.indexOf(Math.min(...full));
  const profile = botProfiles(sim.players.length + 1, w.strips[strip]).find((b) => !taken.has(b.name))!;
  const humans = sim.players.filter((p) => p.isHuman);
  let pos = landFor(w, rng, strip);
  // Of a few spots, the one furthest from any human, so nobody sees it appear.
  let bestGap = -1;
  for (let k = 0; k < 6; k++) {
    const c = landFor(w, rng, strip);
    const gap = Math.min(Infinity, ...humans.map((h) => dist(h.pos, c)));
    if (gap > bestGap) {
      bestGap = gap;
      pos = c;
    }
  }
  const p = sim.addPlayer({ name: profile.name, color: profile.color, skills: profile.skills, pos });
  ai.add(p, profile.personality);
  return p;
}

/** Removes the AI player furthest from any human (preferring one not in a game, and in a mixed world one from the fullest square), to make room for a human. */
export function removeBot(sim: Sim, ai: AIDirector): boolean {
  const humans = sim.players.filter((p) => p.isHuman);
  const full = fullness(sim);
  let best: Player | undefined;
  let bestScore = -Infinity;
  for (const p of sim.players) {
    if (p.isHuman || sim.isZero(p)) continue;
    const gap = Math.min(1000, ...humans.map((h) => dist(h.pos, p.pos)));
    const busy = sim.bloomOf(p) || sim.rangeOf(p) || sim.crownNear(p) || p.quest ? 500 : 0;
    const score = gap - busy + 10000 * full[sim.world.stripAt(p.pos)];
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  if (!best) return false;
  ai.remove(best.id);
  sim.removePlayer(best.id, false);
  return true;
}

/** Keeps a public game at `crowd` players: one AI player less for every human. */
export function balanceBots(sim: Sim, ai: AIDirector, crowd: number, rng: Rng) {
  const humans = sim.players.filter((p) => p.isHuman).length;
  let bots = sim.headcount().length - humans;
  const want = Math.max(0, crowd - humans);
  while (bots > want && removeBot(sim, ai)) bots--;
  for (; bots < want; bots++) addBot(sim, ai, rng);
}
