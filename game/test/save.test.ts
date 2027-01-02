import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import {
  landMark,
  openSave,
  OpenWorld,
  parseSave,
  SAVE_FORMAT,
  SaveError,
  saveOf,
  saveText,
  WorldCard,
  WorldSave,
} from '../src/save';
import { AIDirector } from '../src/sim/ai';
import { add, v } from '../src/sim/math';
import { populate } from '../src/sim/roster';
import { IDS, KEPT, LISTS } from '../src/sim/rules';
import { Sim } from '../src/sim/sim';
import { SHOP_UPKEEP } from '../src/sim/shacks';
import { WALL_UPKEEP_EVERY } from '../src/sim/walls';
import { World } from '../src/sim/world';
import { WorldId, zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const card = (zone: WorldId): WorldCard => ({ id: 'w-1', code: 'abc234', name: 'Our town', zone, createdAt: 1, members: [{ id: 1, name: 'Host', at: 2 }] });

function play({ sim, ai }: Pick<OpenWorld, 'sim' | 'ai'>, seconds: number) {
  for (let i = 0; i < seconds * 60; i++) {
    ai.update(1 / 60);
    sim.step(1 / 60);
  }
}

function game(zone: WorldId, bots: number, seed = 5) {
  const sim = new Sim(new World(seed, undefined, zoneOf(zone)), seed);
  const ai = new AIDirector(sim, seed);
  const me = populate(sim, ai, { humanName: 'Host', humanSkills: skills, bots });
  return { sim, ai, me };
}

/** A small game in which people own things. */
function town(bots = 6) {
  const g = game('start', bots);
  const { sim, me } = g;
  me.coins = 1000;
  const spot = (r: number) => sim.world.findLand(sim.rng, me.pos, r, r + 4);
  const shop = sim.placeShack('boots', spot(8), 1, me);
  sim.placeShack('town', add(shop.pos, v(5, 0)), 0, me, [], undefined, 'Plumstead');
  sim.placeDecor({ kind: 'arch', color: 1, pos: spot(22), turn: 0 }, me);
  play(g, 5);
  return { ...g, shop };
}
const save = (g: Pick<OpenWorld, 'sim' | 'ai' | 'me'>, zone: WorldId = 'start') => saveOf(card(zone), g.sim, g.ai, g.me);
/** Through text, as it is kept. */
const again = (s: WorldSave) => openSave(parseSave(saveText(s)));

describe('a saved world', () => {
  it('keeps what only the host knows: each field of the game is sent, counted, kept, or known not to matter', () => {
    const { sim } = game('mixed', 0);
    const fine: Record<string, string> = {
      boneRng: 'dice', bloomRng: 'dice', bullRng: 'dice', crownRng: 'dice', droveRng: 'dice', golfRng: 'dice', herdRng: 'dice', mushroomRng: 'dice', rng: 'dice', shackRng: 'dice', stormRng: 'dice', upkeepRng: 'dice', wolfRng: 'dice',
      crateEvery: 'for tests', reviveChargeFactor: 'for tests', weaponSurvival: 'for tests',
      herdCount: 'from the zone', herdStrips: 'from the zone', mushroomCounts: 'from the zone', pay: 'from the zone', pays: 'from the zone', packSizes: 'from the zone', world: 'from the seed',
      bullFields: 'worked out', crossings: 'worked out', decorGrid: 'worked out', decorSweep: 'worked out', droveFields: 'worked out', herdsCheckedFor: 'worked out', net: 'worked out', pigeonsById: 'worked out', playersById: 'worked out', roadNet: 'worked out', ways: 'worked out', wolfWays: 'worked out',
      duelFriends: 'the call has to be made again', grabbing: 'a key held down', jumpAsked: 'a key held down', robbing: 'a key held down', unloading: 'a key held down',
      guildCheckAt: 'for a moment', herdWays: 'for a moment', justHid: 'for a moment', markCheckAt: 'for a moment', steeredAt: 'for a moment', stuckCheckAt: 'for a moment', volleys: 'for a moment', wallFrom: 'for a moment', warCheckAt: 'for a moment', wolfFree: 'for a moment',
      membersAway: 'saved', players: 'saved', results: 'saved', time: 'saved', events: 'not told again',
    };
    const known = new Set([...Object.keys(LISTS), ...Object.keys(IDS), ...Object.keys(sim.counters()), ...KEPT, ...Object.keys(fine)]);
    // A new field that is not here: add it to `kept` in its rules if it matters when a world is opened again after a day, and to this list if not.
    expect(Object.keys(sim).filter((k) => !known.has(k))).toEqual([]);
    expect(KEPT).toEqual(expect.arrayContaining(['crateWantedAt', 'crateWork', 'herdBackAt', 'nextMushroomAt']));
  });

  it('keeps shops, their upkeep and coins, and no time passes while it is closed', () => {
    const g = town(0);
    const { dueAt } = g.shop;
    const before = g.me.coins;
    vi.useFakeTimers({ now: Date.now() + 30 * 24 * 3600 * 1000 });
    const w = again(save(g));
    vi.useRealTimers();
    expect(w.sim.time).toBe(g.sim.time);
    const s = w.sim.shacks.find((x) => x.id === g.shop.id)!;
    expect([s.dueAt, s.village, w.me.coins]).toEqual([dueAt, 'Plumstead', before]);
    // (No lightning in the shop, which the dice of the opened game might bring.)
    w.sim.storms.length = 0;
    play(w, dueAt! - w.sim.time + 1);
    expect(w.me.coins).toBe(before - SHOP_UPKEEP);
    expect(w.sim.shacks).toContain(s);
  });

  it('keeps who is up on a watchtower there, and the flares', () => {
    const g = town();
    const tower = g.sim.placeShack('watchtower', g.sim.world.findLand(g.sim.rng, g.me.pos, 20, 40), 0, g.me);
    g.me.pos = { ...tower.pos };
    g.me.ride = { vehicle: -tower.id, seat: 'passenger', place: 0, phase: 'riding', start: 0, end: 0 };
    g.sim.flares.push({ id: 1, pos: { ...g.me.pos }, tower: tower.id, from: { ...tower.pos }, at: g.sim.time, until: g.sim.time + 20 });
    const w = again(save(g));
    expect(w.sim.onLookout(w.me)).toBe(true);
    expect(w.sim.towerOf(w.me)?.id).toBe(tower.id);
    expect(w.sim.flares).toEqual(g.sim.flares);
  });

  it('keeps town walls, whose builder pays for them while away', () => {
    const g = town(0);
    const square = g.sim.shacks.find((s) => s.kind === 'town')!;
    const built = g.sim.ringGaps(square).filter((o) => !g.sim.wallSpotProblem(o)).slice(0, 3).map((o) => g.sim.placeWall({ ...o, gate: true }, square.pos, g.me));
    expect(built.length).toBe(3);
    built[0].open = false;
    const w = again(save(g));
    expect(w.sim.walls).toEqual(g.sim.walls);
    const { me } = w;
    w.sim.goAway(me.id);
    w.sim.shacks.length = 0;
    const before = me.coins;
    play(w, WALL_UPKEEP_EVERY + 1);
    expect(w.sim.walls.length).toBe(3);
    expect(me.coins).toBe(before - 3);
  });

  it('never gives an id twice', () => {
    const g = town();
    const w = again(save(g));
    expect(w.sim.placeShack('melee', w.sim.world.findLand(w.sim.rng, w.me.pos, 40, 60), 0, w.me).id).toBeGreaterThan(Math.max(...g.sim.shacks.map((s) => s.id)));
    expect(w.sim.addPlayer({ name: 'New', color: 0, skills }).id).toBeGreaterThan(Math.max(...g.sim.players.map((p) => p.id)));
  });
});

describe('a save from another version of the game', () => {
  const edited = (change: (s: WorldSave) => void) => {
    const s = parseSave(saveText(save(town())));
    s.build = 'older';
    change(s);
    return s;
  };

  it('gets what it lacks from a new game', () => {
    const w = again(
      edited((s) => {
        delete s.state.golfCourses;
        delete s.state.kept;
        delete s.state.bots![2].personality.creativity;
        for (const b of s.state.blooms!) delete b.growsAt;
        for (const x of s.state.shacks!) delete x.price;
        for (const p of s.state.players) for (const k of ['boots', 'stats', 'crate', 'glide', 'senseEnergy']) delete p[k];
        // (Law totems were once for one killer each.)
        s.state.totems = s.state.totems!.filter((t) => t.kind !== 'judge').map((t) => (t.kind === 'law' ? { ...t, law: { foe: 1, victim: 2, until: 9 } } : t));
      }),
    );
    expect(w.afresh.sort()).toEqual(['flowers', 'golf']);
    expect(w.sim.golfCourses.length).toBe(0);
    expect(w.sim.blooms.every((b) => b.growsAt >= w.sim.time)).toBe(true);
    expect(w.sim.shacks.every((s) => s.price === 1)).toBe(true);
    expect([w.me.boots, w.me.crate, w.me.stats.kills]).toEqual(['plain', null, 0]);
    expect(Number.isFinite(w.ai.brains.find((b) => b.player.id === 2)!.personality.creativity)).toBe(true);
    expect(w.sim.totems.filter((t) => t.kind === 'judge')).toHaveLength(3);
    const law = w.sim.totems.filter((t) => t.kind === 'law');
    expect([law.length, law.some((t) => 'law' in t)]).toEqual([2, false]);
    expect(new Set(w.sim.totems.map((t) => t.id)).size).toBe(w.sim.totems.length);
    play(w, 60);
  });

  it('has no storms, golf or coin magnets left where the zone no longer has them', () => {
    const g = game('average', 2);
    const old = parseSave(saveText(save(g, 'average')));
    old.build = 'older';
    old.state.storms![0].kind = 'hail';
    const same = openSave(old);
    expect([same.leftOut, same.sim.storms.length, same.sim.golfCourses.length, same.sim.crowns.length]).toEqual([1, 1, 1, 6]);
    // As an old world in the Meadows: they had all three.
    const meadows = openSave({ ...old, zone: 'start' });
    expect([meadows.sim.storms.length, meadows.sim.golfCourses.length, meadows.sim.golfBalls.length, meadows.sim.crowns.length]).toEqual([0, 0, 0, 0]);
    play(meadows, 10);
  });

  it('loses what the game no longer has', () => {
    const w = again(
      edited((s) => {
        s.state.shacks!.push({ ...s.state.shacks![0], id: 900, kind: 'lightningRod' });
        s.state.decorations!.push({ ...s.state.decorations![0], id: 901, kind: 'plasmaLamp' });
        s.state.totems!.push({ ...s.state.totems![0], id: 902, kind: 'moon' });
        Object.assign(s.state.players[0], { carried: 'rapier', item: 'rapier', boots: 'stilts', owned: ['beanie', 'cape-of-doom'], crate: 77, ride: { vehicle: 5, seat: 'driver', phase: 'riding', start: 0, end: 0 } });
        s.state.players[1].bones = { curse: 99, nth: 2, paid: 0, ribs: 7, downUntil: 0, dazedUntil: 0, gear: { weapon: 'rapier', weaponLeft: 5, boots: 'plain', bootsLeft: 0 } };
      }),
    );
    expect(w.leftOut).toBe(3);
    expect(w.sim.shacks.some((s) => s.id === 900)).toBe(false);
    expect([w.me.carried, w.me.item, w.me.boots, w.me.crate, w.me.ride]).toEqual([null, 'slingshot', 'plain', null, null]);
    expect(w.me.owned).not.toContain('cape-of-doom');
    expect([w.sim.players[1].bones, w.sim.players[1].carried]).toEqual([null, null]);
    play(w, 60);
  });

  it('keeps what players built when the landscape is made differently, and puts people on dry land', () => {
    const g = town();
    const s = parseSave(saveText(save(g)));
    // The same as a generator that changed: another landscape than the one the save knows.
    s.seed = 77;
    const { world } = new Sim(new World(77, undefined, zoneOf('start')), 1);
    const water = world.streams[0].points.map((p) => p).find((p) => world.blocked(p))!;
    for (const p of s.state.players) p.pos = { ...water };
    const w = again(s);
    expect(w.newLand).toBe(true);
    for (const p of w.sim.players) expect(w.sim.world.blocked(p.pos)).toBe(false);
    expect(w.sim.shacks.filter((x) => x.owner === w.me.id).map((x) => x.kind)).toEqual(['boots', 'town']);
    expect(w.sim.decorations.length).toBe(g.sim.decorations.length);
    // Pigeons sit in trees that are there.
    for (const r of w.sim.ranges) expect(w.sim.world.treesNear(r.arena.center, r.arena.radius).length).toBeGreaterThan(10);
    play(w, 60);
  });

  it('knows a landscape by its mark', () => {
    const w = () => new World(5, undefined, zoneOf('average'));
    expect(landMark(w())).toBe(landMark(w()));
    const other = w();
    other.trees[3].pos.x += 0.5;
    expect(landMark(other)).not.toBe(landMark(w()));
    expect(landMark(new World(6, undefined, zoneOf('average')))).not.toBe(landMark(w()));
  });

  it('starts the games afresh when it cannot play on with them, and gives up only when that does not help', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const w = openSave(edited((s) => (s.state.ranges![0].arena = null)));
    expect(w.afresh).toContain('arenas');
    expect(w.sim.shacks.filter((x) => x.owner === w.me.id)).toHaveLength(2);
    play(w, 30);
    expect(() => openSave(edited((s) => (s.state.bots = { 2: null } as never)))).not.toThrow();
    expect(() => openSave(edited((s) => (s.state.players[0].skills = undefined)))).not.toThrow();
    vi.restoreAllMocks();
  });
});

describe('what is no good save', () => {
  const text = saveText(save(town()));
  const why = (t: string) => {
    try {
      parseSave(t);
    } catch (e) {
      return (e as SaveError).kind;
    }
    return 'fine';
  };
  const changed = (x: object) => JSON.stringify({ ...JSON.parse(text), ...x });

  it('is refused, with the reason', () => {
    expect(why(text)).toBe('fine');
    expect(why(text.slice(0, -200))).toBe('broken');
    expect(why('')).toBe('broken');
    expect(why('[]')).toBe('broken');
    expect(why('{"coins":3}')).toBe('broken');
    expect(why(changed({ format: SAVE_FORMAT + 1 }))).toBe('newer');
    expect(why(changed({ zone: 'atlantis' }))).toBe('broken');
    expect(why(changed({ state: { time: 5, players: [] } }))).toBe('broken');
    expect(why(changed({ host: 999 }))).toBe('broken');
    expect(why(changed({ code: '../x' }))).toBe('broken');
  });

  it('keeps numbers that have no end', () => {
    const s = save(town());
    s.state.ranges![0].freeAt = -Infinity;
    expect(parseSave(saveText(s)).state.ranges![0].freeAt).toBe(-Infinity);
  });
});
