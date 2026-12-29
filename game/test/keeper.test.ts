import 'fake-indexeddb/auto';
import {
  afterEach,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';
import { SAVE_EVERY, WorldKeeper } from '../src/keeper';
import { parseSave, SaveError } from '../src/save';
import { AIDirector } from '../src/sim/ai';
import { populate } from '../src/sim/roster';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';
import { playedBy, when } from '../src/worlds';
import {
  addWorld,
  deleteWorld,
  readWorld,
  storedWorlds,
  TakenError,
} from '../src/worldStore';

function game() {
  const sim = new Sim(new World(5, undefined, zoneOf('start')), 5);
  const ai = new AIDirector(sim, 5);
  const me = populate(sim, ai, { humanName: 'Remy', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 3 });
  const step = (n = 60) => {
    for (let i = 0; i < n; i++) sim.step(1 / 60);
  };
  step();
  return { sim, ai, me, step };
}
/** Tabs of one browser: who has a lock keeps the others out. */
const locks = new Set<string>();
beforeEach(() => {
  locks.clear();
  vi.stubGlobal('navigator', {
    locks: {
      request: async (name: string, _: unknown, f: (lock: object | null) => unknown) => {
        if (locks.has(name)) return f(null);
        locks.add(name);
        await f({});
        locks.delete(name);
      },
    },
  });
});
const kept: WorldKeeper[] = [];
const keep = (k: WorldKeeper) => (kept.push(k), k);
afterEach(async () => {
  for (const k of kept.splice(0)) k.stop();
  for (const w of await storedWorlds()) await deleteWorld(w.id);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const saved = async (id: string, slot: 'now' | 'before' = 'now') => parseSave((await readWorld(id, slot))!);
/** Writing, and letting go of a lock, take a moment. */
const settle = () => new Promise((r) => setTimeout(r, 20));

it('a world saves itself regularly, and is in the list', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const g = game();
  const k = keep(await WorldKeeper.begin(g, 'abc234', 'Plumstead'));
  const [w] = await storedWorlds();
  expect([w.name, w.zone, w.code, w.members.map((m) => m.name)]).toEqual(['Plumstead', 'start', 'abc234', ['Remy']]);
  g.me.coins = 321;
  g.step();
  vi.advanceTimersByTime(SAVE_EVERY);
  await settle();
  expect((await saved(w.id)).state.players[0].coins).toBe(321);
  // Paused, nothing changes, and nothing is written.
  const at = k.savedAt;
  vi.advanceTimersByTime(SAVE_EVERY * 3);
  await settle();
  expect(k.savedAt).toBe(at);
});

it('opens again as it was, and keeps how it was before', async () => {
  const g = game();
  g.me.coins = 50;
  const first = await WorldKeeper.begin(g, 'abc234', 'Plumstead');
  first.stop();
  await settle();
  const { keeper, world } = await WorldKeeper.open(first.card.id);
  keep(keeper);
  expect([world.me.name, world.me.coins, world.sim.time]).toEqual(['Remy', 50, g.sim.time]);
  world.me.coins = 70;
  world.sim.step(1 / 60);
  await keeper.save();
  expect((await saved(first.card.id)).state.players[0].coins).toBe(70);
  expect((await saved(first.card.id, 'before')).state.players[0].coins).toBe(50);
});

it('only one tab can have a world open', async () => {
  const k = keep(await WorldKeeper.begin(game(), 'abc234', 'Plumstead'));
  await expect(WorldKeeper.open(k.card.id)).rejects.toThrow(TakenError);
  k.stop();
  await settle();
  keep((await WorldKeeper.open(k.card.id)).keeper);
});

it('without locks, the tab that opened it last has it, and the first writes nothing any more', async () => {
  vi.stubGlobal('navigator', {});
  const g = game();
  const first = keep(await WorldKeeper.begin(g, 'abc234', 'Plumstead'));
  const { keeper: second, world } = await WorldKeeper.open(first.card.id);
  keep(second);
  g.me.coins = 9999;
  g.step();
  await first.save();
  expect(first.problem).toContain('another tab');
  expect((await saved(first.card.id)).state.players[0].coins).not.toBe(9999);
  world.sim.step(1 / 60);
  await second.save();
  expect(second.problem).toBe('');
});

it('a save that cannot be opened is never overwritten, and the one before it can be opened', async () => {
  const k = await WorldKeeper.begin(game(), 'abc234', 'Plumstead');
  k.stop();
  const good = (await readWorld(k.card.id, 'now'))!;
  const broken = good.slice(0, 500);
  await addWorld({ ...k.card, savedAt: 5 }, broken, '');
  const err = await WorldKeeper.open(k.card.id).catch((e: unknown) => e);
  expect((err as SaveError).kind).toBe('broken');
  // It is not locked either, and nothing changed.
  expect([await readWorld(k.card.id, 'now'), await readWorld(k.card.id, 'before')]).toEqual([broken, good]);
  const { keeper, world } = await WorldKeeper.open(k.card.id, 'before');
  keep(keeper);
  world.sim.step(1 / 60);
  await keeper.save();
  expect((await saved(k.card.id)).state.time).toBe(world.sim.time);
  expect(await readWorld(k.card.id, 'broken-5' as 'now')).toBe(broken);
  expect(await readWorld(k.card.id, 'before')).toBe(good);
});

it('tells when it cannot be saved, keeps the last save, and tries again', async () => {
  const g = game();
  const k = keep(await WorldKeeper.begin(g, 'abc234', 'Plumstead'));
  const good = await readWorld(k.card.id, 'now');
  g.step();
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
    throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
  });
  await k.save();
  expect(k.problem).toContain('no room');
  expect(await readWorld(k.card.id, 'now')).toBe(good);
  put.mockRestore();
  await k.save();
  expect(k.problem).toBe('');
  expect(await readWorld(k.card.id, 'now')).not.toBe(good);
});

it('what a closing tab left is there the next time, unless there is something newer', async () => {
  const kept = {} as Record<string, string>;
  Object.defineProperties(kept, {
    getItem: { value: (k: string) => kept[k] ?? null },
    setItem: { value: (k: string, x: string) => void (kept[k] = x) },
    removeItem: { value: (k: string) => void delete kept[k] },
  });
  vi.stubGlobal('localStorage', kept);
  const g = game();
  const k = await WorldKeeper.begin(g, 'abc234', 'Plumstead');
  await settle();
  const coins = async () => (await saved(k.card.id)).state.players[0].coins;
  g.me.coins = 11;
  k.saveNow();
  k.stop();
  expect(Object.keys(kept)).toHaveLength(1);
  expect(await coins()).toBe(11);
  expect(Object.keys(kept)).toHaveLength(0);
  // This tab was only put away, came back, and saved again: then the later one counts.
  const { keeper, world } = await WorldKeeper.open(k.card.id);
  keep(keeper);
  world.me.coins = 22;
  keeper.saveNow();
  await settle();
  world.me.coins = 33;
  world.sim.step(1 / 60);
  await keeper.save();
  expect(await coins()).toBe(33);
  expect(Object.keys(kept)).toHaveLength(0);
});

it('a deleted world is gone, with all its saves', async () => {
  const k = await WorldKeeper.begin(game(), 'abc234', 'Plumstead');
  k.stop();
  await settle();
  keep((await WorldKeeper.open(k.card.id)).keeper).stop();
  await settle();
  await deleteWorld(k.card.id);
  expect([await storedWorlds(), await readWorld(k.card.id, 'now'), await readWorld(k.card.id, 'before')]).toEqual([[], undefined, undefined]);
});

it('says when a world was played, and by whom', () => {
  const now = new Date(2027, 0, 5, 14, 0).getTime();
  expect(when(now - 5000, now)).toBe('just now');
  expect(when(now - 3600e3, now)).toMatch(/^today, /);
  expect(when(now - 20 * 3600e3, now)).toMatch(/^yesterday, /);
  expect(when(now - 5 * 24 * 3600e3, now)).toMatch(/2026/);
  const m = (name: string, at: number) => ({ id: at, name, at });
  expect(playedBy([m('Kim', 1), m('Remy', 2)])).toBe('Remy and Kim');
  expect(playedBy(['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => m(n, 9 - i)))).toBe('a, b, c and 3 more');
});
