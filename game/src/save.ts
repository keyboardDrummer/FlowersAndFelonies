/**
 * Saved worlds: a private game as text, and back. (Where that text is kept is in worldStore.ts; when it is written, in keeper.ts.)
 *
 * A save holds what guests are sent (every list in LISTS, but with the numbers in full), the id counters, and what else the rules
 * say to keep (KEPT). The landscape is not in it: it is made from the seed and the zone.
 *
 * The game changes several times a day, and a save must survive that. So opening one starts a new game in the same landscape, and
 * puts what was saved over it: what the save lacks stays as in the new game, and what no longer exists is left out (MENDS). If the
 * landscape comes out differently than it was, whatever was made to fit it (games, totems, flowers...) stays as in the new game too,
 * and what players own is put back where it was. A save from another version is played for a moment on the side first.
 *
 * When the format itself changes: raise SAVE_FORMAT, and add how to bring the format before it up to date to UPDATES. Every format there ever was has an
 * example in test/saves, that must always load.
 */
import { BUILD_ID, makeSnapshot, SessionMeta } from './net';
import { carryOn } from './session';
import { AIDirector, Personality } from './sim/ai';
import { isBoot } from './sim/boots';
import { sanitizeWardrobe } from './sim/cosmetics';
import { isPos, onMap, v } from './sim/math';
import { cleanText } from './sim/monuments';
import { fallbackPersonality } from './sim/roster';
import {
  KEPT,
  ListName,
  LISTS,
  MENDS,
} from './sim/rules';
import {
  emptyInput,
  Player,
  Sim,
  SimCounters,
} from './sim/sim';
import { MAX_RANK, Skills } from './sim/skills';
import { isWeapon } from './sim/weapons';
import { World } from './sim/world';
import {
  isWorldId,
  MIXED,
  WorldId,
  ZoneId,
  zoneOf,
} from './sim/zones';

export const SAVE_FORMAT = 1;
const GAME = 'flowers-and-felonies';
export const WORLD_NAME_MAX = 32;

/** A human who has played in a saved world. */
export interface Member {
  /** Their player id. */
  id: number;
  name: string;
  /** When they last played (ms since 1970). */
  at: number;
  /** The hash of the secret that their browser has (see secrets.ts). The host needs none. */
  key?: string;
}

/** What tells one saved world from another. */
export interface WorldCard {
  id: string;
  /** The invite code: always the same, so friends can keep the link. */
  code: string;
  name: string;
  zone: WorldId;
  createdAt: number;
  members: Member[];
  /** Friends were invited, so it opens for them by itself. */
  shared?: boolean;
}
/** Only what is on the card, of a save or a world in the list. */
export const cardOf = ({ id, code, name, zone, createdAt, members, shared }: WorldCard): WorldCard => ({ id, code, name, zone, createdAt, members, shared: !!shared });

type Thing = Record<string, unknown>;

export interface SavedState extends Partial<Record<ListName, Thing[]>> {
  time: number;
  players: Thing[];
  results?: Thing[];
  counters?: SimCounters;
  /** The AI players, by player id: their personalities, and in the mixed world the square they stay in. */
  bots?: Record<number, { personality: Partial<Personality>; home?: number }>;
  /** The members who were not there (see sim/rules/members.ts), and when in the game they left. */
  members?: { player: Thing; leftAt: number }[];
  /** The fields in KEPT; Maps as lists of pairs. */
  kept?: Record<string, unknown>;
}

export interface WorldSave extends WorldCard {
  game: typeof GAME;
  format: number;
  /** The version of the game that wrote it. */
  build: string;
  savedAt: number;
  seed: number;
  /** What the landscape was like (see landMark). */
  land: string;
  /** How wide the map was, east-west. Left out: from when the map wrapped around, and was smaller. */
  wide?: number;
  /** How high it was, north-south. Left out: from when a mixed world was one row of three zones. */
  high?: number;
  /** The player who hosts it (player id). */
  host: number;
  state: SavedState;
}

/** Why a save cannot be opened. `newer`: by this version of the game; a later one can. */
export class SaveError extends Error {
  constructor(
    readonly kind: 'broken' | 'newer',
    message: string,
  ) {
    super(message);
  }
}

// ---- writing --------------------------------------------------------------------

/** A number that marks what a landscape is like: another one if anything in it stands or runs differently. */
export function landMark(w: World): string {
  let h = 0x811c9dc5;
  // In centimeters: browsers may differ in the last digits of a sine.
  const add = (...xs: number[]) => {
    for (const x of xs) h = Math.imul(h ^ Math.round(x * 100), 0x01000193) >>> 0;
  };
  add(w.sizeX, w.sizeZ, w.spawnPoint.x, w.spawnPoint.z);
  for (let x = -w.halfX; x < w.halfX; x += 5) for (let z = -w.halfZ; z < w.halfZ; z += 5) add(w.terrainAt(x, z), Math.min(20, w.streamDistAt(v(x, z))));
  for (const t of w.trees) add(t.pos.x, t.pos.z, t.height);
  for (const o of [...w.boulders, ...w.bushes]) add(o.pos.x, o.pos.z, o.radius);
  for (const b of w.bridges) add(b.center.x, b.center.z, b.length);
  return h.toString(16);
}
const marks = new WeakMap<World, string>();
const landOf = (w: World) => marks.get(w) ?? (marks.set(w, landMark(w)), marks.get(w)!);

function saveState(sim: Sim, ai: AIDirector): SavedState {
  // (What happened a moment ago is not told again. A world that opens says enough by itself.)
  const { t: _t, events: _events, ...snap } = makeSnapshot(sim);
  const fields = sim as unknown as Record<string, unknown>;
  return {
    ...(snap as unknown as SavedState),
    counters: sim.counters(),
    members: [...sim.membersAway.values()].map(({ player: { input: _, ...player }, leftAt }) => ({ player: player as unknown as Thing, leftAt })),
    bots: Object.fromEntries(ai.brains.map((b) => [b.player.id, { personality: b.personality, home: b.home }])),
    kept: Object.fromEntries(KEPT.map((k) => [k, fields[k] instanceof Map ? [...fields[k]] : fields[k]])),
  };
}

export function saveOf(card: WorldCard, sim: Sim, ai: AIDirector, me: Player): WorldSave {
  return { game: GAME, format: SAVE_FORMAT, build: BUILD_ID, savedAt: Date.now(), ...card, seed: sim.world.seed, land: landOf(sim.world), wide: sim.world.sizeX, high: sim.world.sizeZ, host: me.id, state: saveState(sim, ai) };
}

/** JSON has no infinite numbers, and the game does. */
const INFINITE = '$inf';
export const saveText = (s: WorldSave): string => JSON.stringify(s, (_, x) => (x === Infinity || x === -Infinity ? { [INFINITE]: Math.sign(x) } : x));

// ---- reading --------------------------------------------------------------------

/** UPDATES[n] turns a save of format n into one of format n + 1. */
const UPDATES: Record<number, (s: Thing) => Thing> = {};

const isThing = (x: unknown): x is Thing => !!x && typeof x === 'object' && !Array.isArray(x);
const things = (x: unknown): Thing[] => (Array.isArray(x) ? x.filter(isThing) : []);
const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;

/** Reads a save, from this browser or from a file. Throws a SaveError if it is none, or not whole. */
export function parseSave(text: string): WorldSave {
  let s: Thing;
  try {
    s = JSON.parse(text, (_, x) => (isThing(x) && typeof x[INFINITE] === 'number' ? x[INFINITE] * Infinity : x));
  } catch {
    throw new SaveError('broken', 'This save is damaged: it is not complete.');
  }
  if (!isThing(s) || s.game !== GAME || !Number.isInteger(s.format)) throw new SaveError('broken', 'This is not a saved world of Flowers & Felonies.');
  if ((s.format as number) > SAVE_FORMAT) throw new SaveError('newer', 'This world was saved by a newer version of the game. Reload the page to get the latest version.');
  for (let n = s.format as number; n < SAVE_FORMAT; n++) s = UPDATES[n](s);
  const { id, code, zone, seed, host, state } = s;
  const key = (m: Thing) => (typeof m.key === 'string' && /^[0-9a-f]{64}$/.test(m.key) ? { key: m.key } : {});
  if (!isWorldId(zone)) throw new SaveError('broken', 'This world is in a zone that the game no longer has.');
  const ok = typeof id === 'string' && /^[\w-]{1,64}$/.test(id) && typeof code === 'string' && /^[a-z0-9]{4,32}$/.test(code) && Number.isFinite(seed) && Number.isInteger(host);
  if (!ok || !isThing(state) || !isTime(state.time) || !things(state.players).some((p) => p.id === host)) throw new SaveError('broken', 'This save is damaged: parts of it are missing.');
  return {
    ...(s as unknown as WorldSave),
    name: cleanText(s.name, WORLD_NAME_MAX) || 'A world',
    build: String(s.build),
    savedAt: isTime(s.savedAt) ? s.savedAt : 0,
    createdAt: isTime(s.createdAt) ? s.createdAt : 0,
    members: things(s.members).flatMap((m) => (Number.isInteger(m.id) ? [{ id: m.id as number, name: cleanText(m.name, 24) || 'Someone', at: isTime(m.at) ? m.at : 0, ...key(m) }] : [])),
    shared: !!s.shared,
  };
}

/**
 * What belongs together: if a save lacks part of it, or something in it, all of it stays as in a new game. `own` is what players
 * made or have: that is never thrown away, only what no longer exists (see MENDS).
 */
const GROUPS: Record<ListName, 'own' | 'arenas' | 'bulls' | 'cattle' | 'chats' | 'curses' | 'deer' | 'flowers' | 'golf' | 'loose' | 'storms' | 'totems' | 'wolves'> = {
  absent: 'own',
  arrows: 'loose',
  bikes: 'own',
  blooms: 'flowers',
  bulls: 'bulls',
  cattle: 'cattle',
  chats: 'chats',
  contracts: 'own',
  crates: 'own',
  crowns: 'arenas',
  curses: 'curses',
  decorations: 'own',
  deer: 'deer',
  dropped: 'own',
  droves: 'cattle',
  fences: 'loose',
  fields: 'arenas',
  flares: 'loose',
  flowers: 'flowers',
  glass: 'loose',
  golfBalls: 'golf',
  golfCourses: 'golf',
  guilds: 'own',
  marks: 'loose',
  meats: 'bulls',
  mushrooms: 'flowers',
  pigeons: 'arenas',
  pyramids: 'own',
  ranges: 'arenas',
  shacks: 'own',
  storms: 'storms',
  totems: 'totems',
  walls: 'own',
  wolfPacks: 'wolves',
  wolves: 'wolves',
  zeppelins: 'own',
};
type Group = (typeof GROUPS)[ListName];
/** These do not depend on what the landscape is like. */
const ANYWHERE: Group[] = ['own', 'chats', 'curses', 'storms'];
const LIST_NAMES = Object.keys(LISTS) as ListName[];

export interface OpenWorld {
  sim: Sim;
  ai: AIDirector;
  me: Player;
  /** The landscape is not what it was when this was saved: the game makes it differently now. */
  newLand: boolean;
  /** What stayed as in a new game, and how many things were left out because the game no longer has them. */
  afresh: Group[];
  leftOut: number;
}

const rand = () => (Math.random() * 1e9) | 0;

/** Opens a saved world, ready to be played on. Throws a SaveError when that is not possible. */
export function openSave(save: WorldSave): OpenWorld {
  // The same version wrote it: it knows what it wrote.
  if (save.build === BUILD_ID && save.build !== 'dev') return open(save, false);
  for (const allAfresh of [false, true]) {
    try {
      tryOut(open(save, allAfresh));
      return open(save, allAfresh);
    } catch (err) {
      console.warn('This save does not play on:', err);
    }
  }
  throw new SaveError('broken', 'This version of the game cannot play on with this save.');
}

/** Plays a moment, and throws if anything goes wrong. */
function tryOut({ sim, ai }: OpenWorld) {
  for (let i = 0; i < 90; i++) {
    ai.update(1 / 60);
    sim.step(1 / 60);
  }
  if (sim.players.some((p) => !isPos(p.pos) || !Number.isFinite(p.coins))) throw new Error('someone has no place or no coins');
}

/** What there is only where the zone has it. */
const ZONE_GAMES: ListName[] = ['crowns', 'golfBalls', 'golfCourses', 'storms'];

function open(save: WorldSave, allAfresh: boolean): OpenWorld {
  // (A copy: the game goes on with the things themselves, and this save may be opened again.)
  const state = structuredClone(save.state);
  if (save.zone === 'mixed' && save.high === undefined) moveSquares(state, save.wide === undefined);
  const world = new World(save.seed, undefined, zoneOf(save.zone));
  const sim = new Sim(world, rand(), { time: state.time });
  const newLand = landOf(world) !== save.land;

  const afresh = new Set<Group>();
  for (const k of LIST_NAMES) {
    const g = GROUPS[k];
    if (g !== 'own' && (allAfresh || (newLand && !ANYWHERE.includes(g)) || misfits(state[k], sim[k] as object[]))) afresh.add(g);
  }
  let leftOut = 0;
  const fresh = [...sim.totems];
  for (const k of LIST_NAMES) {
    if (afresh.has(GROUPS[k])) continue;
    const mend = MENDS[k] ?? ((x: object) => x);
    const saved = things(state[k]);
    // (A zone may have lost a game since: there is no lightning left in the Meadows, also not in an old world.)
    if (ZONE_GAMES.includes(k) && !sim[k === 'golfBalls' ? 'golfCourses' : k].length) continue;
    const kept = saved.map((x) => (GROUPS[k] === 'own' && !Number.isInteger(x.id) ? undefined : mend(x, sim))).filter((x) => !!x);
    leftOut += saved.length - kept.length;
    const list = sim[k] as object[];
    list.splice(0, list.length, ...kept);
  }
  for (const p of things(state.players)) sim.players.push(...mendPlayer(sim, p));
  sim.absent = [];
  for (const m of things(state.members)) if (isThing(m.player)) for (const p of mendPlayer(sim, m.player)) sim.putAway(p, isTime(m.leftAt) ? m.leftAt : state.time);
  sim.results.push(...(things(state.results) as unknown as Sim['results']));
  keepHidden(sim, state.kept ?? {});

  const me = sim.player(save.host);
  if (!me) throw new Error('the host is not in it');
  // (All humans: they are only set aside, below.)
  const meta: SessionMeta = { host: 'me', humans: Object.fromEntries(sim.players.flatMap((p) => (p.isHuman ? [[p.id, p.id]] : []))), succession: [], crowd: 0, record: {} };
  const bots = Object.fromEntries(Object.entries(state.bots ?? {}).map(([id, b]) => [id, { ...fallbackPersonality(Number(id)), reflex: undefined, ...b?.personality }]));
  const ai = carryOn(sim, me, meta, state.counters, bots);
  // (They stay in the square that is theirs, wherever they were for a moment.)
  if (world.mixed) for (const b of ai.brains) b.home = state.bots?.[b.player.id]?.home ?? b.home;
  // Totems of a kind that this world did not have yet.
  const kinds = new Set(sim.totems.map((t) => t.kind));
  if (!afresh.has('totems')) for (const t of fresh) if (!kinds.has(t.kind)) sim.totems.push({ ...t, id: sim.nextTotemId++ });
  tidy(sim, newLand);
  // The friends who were there when it closed are not back yet.
  for (const p of [...sim.players]) if (p.isHuman && p !== me) sim.goAway(p.id, false);
  return { sim, ai, me, newLand, afresh: [...afresh], leftOut };
}

/** The squares of the mixed world while it wrapped around were 320 m wide, and there were two Midlands. */
const WRAPPED_SQUARE = 320;
/** What its squares were from west to east, while it was one row of them. */
const ROW: ZoneId[] = ['start', 'average', 'warzone', 'average'];

/** Moves everything in a mixed world from when it was one row of zones (and before that wrapped around) to where its square is now. (Games, totems and the like come anew: the land is new. So do cattle and bulls, and the storms: the Meadows have none any more.) */
function moveSquares(state: SavedState, wrapped: boolean) {
  const size = 2 * MIXED.halfSize!;
  const now = (k: number) => MIXED.strips!.findIndex((z) => z.id === ROW[k]);
  const move = (p: unknown) => {
    if (!isPos(p)) return;
    // Which square it was in, and where the middle of that one was.
    const at = wrapped ? Math.round(p.x / WRAPPED_SQUARE) : Math.max(-1, Math.min(1, Math.round(p.x / size)));
    const to = now(wrapped ? ((at % 4) + 4) % 4 : at + 1);
    p.x += ((to % MIXED.columns!) - 1) * size - at * (wrapped ? WRAPPED_SQUARE : size);
    p.z += (Math.floor(to / MIXED.columns!) - 1) * size;
  };
  const places: Partial<Record<ListName, string[]>> = {
    bikes: ['pos'],
    contracts: ['at'],
    crates: ['pos', 'made'],
    decorations: ['pos'],
    dropped: ['pos'],
    pyramids: ['pos'],
    shacks: ['pos'],
    walls: ['a', 'b', 'center'],
    zeppelins: ['pos'],
  };
  delete state.storms;
  // (When the next herd, bull and mushroom come is kept by the number of the square.)
  if (isThing(state.kept)) for (const k of ['bullAt', 'droveAt', 'nextMushroomAt']) delete state.kept[k];
  for (const [list, keys] of Object.entries(places)) for (const x of things(state[list as ListName])) for (const k of keys) move(x[k]);
  for (const p of [...things(state.players), ...things(state.members).map((m) => m.player)]) if (isThing(p)) move(p.pos);
  for (const x of [...things(state.curses), ...Object.values(state.bots ?? {})] as { strip?: number; home?: number }[]) {
    if (x.strip !== undefined) x.strip = Math.max(0, now(x.strip));
    if (x.home !== undefined) x.home = Math.max(0, now(x.home));
  }
}

/** Whether a saved list is missing, or something in it lacks what all of its kind have in a new game. */
function misfits(saved: unknown, fresh: object[]): boolean {
  if (!Array.isArray(saved)) return true;
  if (!fresh.length) return false;
  const needed = Object.entries(fresh[0]).flatMap(([k, x]) => (x !== undefined && fresh.every((f) => (f as Thing)[k] !== undefined) ? [k] : []));
  return things(saved).some((x) => needed.some((k) => x[k] === undefined));
}

function keepHidden(sim: Sim, kept: Record<string, unknown>) {
  const fields = sim as unknown as Record<string, unknown>;
  for (const k of KEPT) {
    const [mine, saved] = [fields[k], kept[k]];
    if (mine instanceof Map) {
      if (Array.isArray(saved)) for (const pair of saved) if (Array.isArray(pair)) mine.set(pair[0], pair[1]);
    } else if (Array.isArray(mine)) {
      if (Array.isArray(saved)) mine.splice(0, mine.length, ...saved);
    } else if (typeof saved === typeof mine) fields[k] = saved;
  }
}

const isSkills = (x: unknown): x is Skills => isThing(x) && [x.sight, x.sixthSense, x.running].every((n) => typeof n === 'number' && n >= 0 && n <= MAX_RANK);

/** A player from a save, with a value for all that every player has now, and without what no longer exists. */
function mendPlayer(sim: Sim, x: Partial<Player>): Player[] {
  if (!Number.isInteger(x.id)) return [];
  const wardrobe = sanitizeWardrobe(x);
  const fresh = sim.newPlayer(x.id!, {
    name: cleanText(x.name, 24) || 'Someone',
    color: Number.isInteger(x.color) ? x.color! : 0xffc83d,
    skills: isSkills(x.skills) ? x.skills : { sight: 4, sixthSense: 4, running: 4 },
    isHuman: x.isHuman,
    tag: x.tag ?? undefined,
    wardrobe,
  });
  const { name, color, skills } = fresh;
  const p: Player = { ...fresh, ...x, ...wardrobe, name, color, skills, stats: { ...fresh.stats, ...x.stats }, input: emptyInput() };
  const fields = p as unknown as Thing;
  for (const [k, y] of Object.entries(fresh)) if ((typeof y === 'number' && !Number.isFinite(fields[k])) || (isPos(y) && !isPos(fields[k]))) fields[k] = y;
  if (p.bones && !isWeapon(p.bones.gear.weapon)) p.bones.gear.weapon = null;
  if (p.bones && !isBoot(p.bones.gear.boots)) p.bones.gear.boots = 'plain';
  if (p.carried && !isWeapon(p.carried)) p.carried = null;
  if (p.item && p.item !== 'slingshot' && !isWeapon(p.item)) Object.assign(p, { item: p.carried ?? 'slingshot', action: null });
  if (!isBoot(p.boots)) Object.assign(p, { boots: 'plain', bootsUntil: 0 });
  return [p];
}

/** Lets go of whatever is no longer there, and puts everyone on dry land. */
function tidy(sim: Sim, newLand: boolean) {
  for (const p of [...sim.players]) {
    if (p.bones && !sim.curses.some((c) => c.id === p.bones!.curse && c.riseAt === null)) {
      if (sim.isZero(p)) {
        sim.removePlayer(p.id, false);
        continue;
      }
      sim.unbone(p);
    }
    if (p.crown && !sim.crowns.some((c) => c.wearer === p.id)) p.crown = null;
    if (p.crate !== null && !sim.crates.some((c) => c.id === p.crate && c.carrier === p.id)) p.crate = null;
    if (p.ride && !sim.bike(p.ride.vehicle) && !sim.zeppelin(p.ride.vehicle) && !sim.towerOf(p)) p.ride = null;
  }
  if (!newLand) return;
  // The map may have another size, too.
  for (const s of sim.shacks) s.pos = onMap(s.pos);
  for (const w of sim.walls) Object.assign(w, { a: onMap(w.a), b: onMap(w.b), center: onMap(w.center) });
  for (const x of [...sim.dropped, ...sim.crates, ...sim.zeppelins]) x.pos = onMap(x.pos);
  for (const b of sim.bikes) b.pos = sim.openGround(onMap(b.pos));
  for (const p of sim.players) p.pos = p.ride ? onMap(p.pos) : sim.openGround(onMap(p.pos));
  for (const s of sim.storms) Object.assign(s, { from: onMap(s.from), to: onMap(s.to) });
}
