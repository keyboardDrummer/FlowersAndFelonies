import {
  AIDirector,
  BOT_TYPES,
  BotType,
  Personality,
} from './ai';
import { dist, Rng, v } from './math';
import { SHACK_COST } from './shacks';
import { Player, Sim } from './sim';
import { Wardrobe } from './cosmetics';
import { Skills } from './skills';

export interface BotProfile {
  name: string;
  color: number;
  skills: Skills;
  personality: Personality;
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
    blurb: 'a pack hunter: a steady all-rounder who hunts devils and joins gangs',
  },
  {
    name: 'Ilse',
    color: 0xd9433f,
    skills: { sight: 2, sixthSense: 2, running: 8 },
    personality: near('lone wolf', 2),
    blurb: 'a lone wolf: very fast, and fond of devil totems',
  },
  {
    name: 'Joost',
    color: 0x9b59b6,
    skills: { sight: 3, sixthSense: 7, running: 2 },
    personality: near('socialite', 3, { reflex: 0.85 }),
    blurb: 'a socialite: a sixth-sense specialist with quick reflexes, always up for keep-up',
  },
  {
    name: 'Noor',
    color: 0xe68a00,
    skills: { sight: 7, sixthSense: 3, running: 2 },
    personality: near('hermit', 4),
    blurb: 'a hermit: sharp eyes, slow legs, gathers flowers alone and hides from devils',
  },
  {
    name: 'Fenna',
    color: 0x2bb673,
    skills: { sight: 5, sixthSense: 5, running: 2 },
    personality: near('socialite', 5),
    blurb: 'a socialite: a careful searcher who likes company',
  },
  {
    name: 'Tijs',
    color: 0x1fa5a5,
    skills: { sight: 3, sixthSense: 2, running: 7 },
    personality: near('lone wolf', 6, { careless: true, reflex: 0.5 }),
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
];
/**
 * Generated bots take turns. In this order the first eight bots, the named six included, are two of each, but that one of the hermits
 * is an artist. Every other hermit is: artists play like hermits, so the games stay in balance whatever they make.
 */
const TYPE_CYCLE: BotType[] = ['artist', 'pack hunter', 'lone wolf', 'socialite', 'hermit', 'pack hunter', 'lone wolf', 'socialite'];

/** HSL (0..1 each) to a 0xRRGGBB colour. */
function hsl(h: number, s: number, l: number): number {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

/** AI players beyond the named six: varied names, colours, types and skill builds. */
function extraBot(i: number): BotProfile {
  const rng = new Rng(1000 + i * 7);
  const type = TYPE_CYCLE[i % TYPE_CYCLE.length];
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
    name: EXTRA_NAMES[i % EXTRA_NAMES.length] + (i >= EXTRA_NAMES.length ? ` ${Math.floor(i / EXTRA_NAMES.length) + 1}` : ''),
    color,
    skills,
    personality: near(type, 2000 + i * 7, { careless: rng.next() < 0.15, reflex: 0.5 + rng.next() * 0.35 }),
    blurb: `${type === 'artist' ? 'an' : 'a'} ${type}`,
  };
}

/** The first n AI players: the named six, then generated ones. */
export function botProfiles(n: number): BotProfile[] {
  const out = AI_PLAYERS.slice(0, n);
  for (let i = 0; out.length < n; i++) out.push(extraBot(i));
  return out;
}

/** The options for a game with this many bots. */
export function worldOptionsFor(_bots: number) {
  // How many games and totems there are is up to the zone (see zones.ts), whatever the crowd.
  // Revival totems: the map's area sets how many, the crowd how many charges each has (see rules/totems.ts).
  return {};
}

export interface SetupOptions {
  humanName: string;
  humanSkills: Skills;
  /** How many AI players: the named six first, then generated ones. */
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
  const bots = botProfiles(Math.min(MAX_BOTS, opts.bots)).map((b, i) => {
    // Anywhere on dry land across the map, so the start is not crowded.
    const w = sim.world;
    const pos = w.findLand(new Rng(sim.world.seed * 31 + i + 1), v(0, 0), 0, w.halfSize * 1.4);
    const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos });
    ai.add(p, b.personality);
    return p;
  });
  handOutSavings(bots, new Rng(sim.world.seed * 37 + 5));
  return human;
}

/** Players in a public game, humans and AI together: AI players fill the places humans do not take. */
export const PUBLIC_PLAYERS = 40;
/**
 * Players in a public game of the mixed world. Its four strips would take 4 x PUBLIC_PLAYERS, as many per square meter
 * as a zone's own world; but 100 is as many as a game has AI players for (MAX_BOTS), and the host's browser runs them all.
 */
export const MIXED_PUBLIC_PLAYERS = Math.min(4 * PUBLIC_PLAYERS, MAX_BOTS);

/** A bot's personality when the host that made it is gone and nobody remembers it. */
export function fallbackPersonality(playerId: number): Personality {
  return near(TYPE_CYCLE[playerId % TYPE_CYCLE.length], 3000 + playerId, { reflex: 0.7 });
}

/** Adds one AI player (one whose name is not in the game yet), away from the humans. */
export function addBot(sim: Sim, ai: AIDirector, rng: Rng): Player {
  const taken = new Set(sim.players.map((p) => p.name));
  const profile = botProfiles(MAX_BOTS + sim.players.length).find((b) => !taken.has(b.name))!;
  const w = sim.world;
  const humans = sim.players.filter((p) => p.isHuman);
  let pos = w.findLand(rng, v(0, 0), 0, w.halfSize * 1.4);
  // Of a few spots, the one furthest from any human, so nobody sees it appear.
  let bestGap = -1;
  for (let k = 0; k < 6; k++) {
    const c = w.findLand(rng, v(0, 0), 0, w.halfSize * 1.4);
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

/** Removes the AI player furthest from any human (preferring one not in a game), to make room for a human. */
export function removeBot(sim: Sim, ai: AIDirector): boolean {
  const humans = sim.players.filter((p) => p.isHuman);
  let best: Player | undefined;
  let bestScore = -Infinity;
  for (const p of sim.players) {
    if (p.isHuman || sim.isZero(p)) continue;
    const gap = Math.min(1000, ...humans.map((h) => dist(h.pos, p.pos)));
    const busy = sim.bloomOf(p) || sim.rangeOf(p) || sim.crownNear(p) || p.quest ? 500 : 0;
    if (gap - busy > bestScore) {
      bestScore = gap - busy;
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
