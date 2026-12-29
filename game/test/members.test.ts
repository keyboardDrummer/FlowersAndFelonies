import 'fake-indexeddb/auto';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { WorldKeeper } from '../src/keeper';
import { Guest, Host, privatePeerId } from '../src/net';
import { newSecret, sha256 } from '../src/secrets';
import { AIDirector } from '../src/sim/ai';
import { dist } from '../src/sim/math';
import { populate } from '../src/sim/roster';
import { SHOP_GRACE, SHOP_UPKEEP, SHOP_UPKEEP_EVERY } from '../src/sim/shacks';
import { Player, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';
import { sent } from './fakePeer';

vi.mock('peerjs', () => import('./fakePeer'));

const skills = { sight: 4, sixthSense: 4, running: 4 };
const CODE = 'abc234';

beforeEach(() => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('location', { search: '', href: 'http://localhost/', protocol: 'http:' });
  sent.length = 0;
});
const open: { stop(): void }[] = [];
afterEach(() => {
  for (const x of open.splice(0)) x.stop();
  vi.unstubAllGlobals();
});

function newGame() {
  const sim = new Sim(new World(5, undefined, zoneOf('start')), 5);
  const ai = new AIDirector(sim, 5);
  const me = populate(sim, ai, { humanName: 'Host', humanSkills: skills, bots: 0 });
  sim.storms.length = 0;
  return { sim, ai, me };
}
type Game = ReturnType<typeof newGame>;
const run = (sim: Sim, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) sim.step(1 / 60);
};

/** Hosts a game, as main.ts does. */
async function hosted(g: Game, keeper?: WorldKeeper) {
  const host = new Host(g.sim, { clientId: 'host', selfId: g.me.id, maxHumans: 4, code: CODE, spawnNear: () => ({ ...g.me.pos }) });
  if (keeper) host.keepFor(keeper);
  await host.start();
  open.push(host, ...(keeper ? [keeper] : []));
  return host;
}
/** Joins as a browser with this secret, if any. */
async function join(name: string, client: string, secret?: string, coins = 0) {
  const guest = new Guest();
  const got: { secret?: string; world?: string; lost?: string } = {};
  guest.onSecret = (s, world) => Object.assign(got, { secret: s, world });
  guest.onLost = (l) => (got.lost = l.why);
  const { id } = await guest.join(privatePeerId(CODE), { name, skills, client, secret, wardrobe: { coins, owned: [], outfit: {} } });
  return { guest, id, got };
}
const spot = (sim: Sim, by: Player, r = 12) => {
  for (;;) {
    const p = sim.world.findLand(sim.rng, by.pos, r, r + 20);
    if (!sim.spotProblem(p, 'boots')) return p;
  }
};

it('sha256 is SHA-256', async () => {
  expect(sha256('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  for (const text of ['abc', 'é'.repeat(40), 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), newSecret()]) {
    const real = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
    expect(sha256(text)).toBe([...real].map((b) => b.toString(16).padStart(2, '0')).join(''));
  }
});

describe('a friend in a saved world', () => {
  it('is the same player after the host closed the world and opened it again', async () => {
    const g = newGame();
    const host = await hosted(g);
    // Kim joins before it is saved, with coins of their own, and Sam after.
    const kim = await join('Kim', 'k1', undefined, 500);
    expect(kim.got.secret).toBeUndefined();
    const keeper = await WorldKeeper.begin(g, CODE, 'Plumstead');
    host.keepFor(keeper);
    expect([kim.got.world, kim.guest.world]).toEqual(['Plumstead', 'Plumstead']);
    const sam = await join('Sam', 's1', undefined, 500);
    const p = g.sim.player(kim.id)!;
    expect([p.coins, g.sim.player(sam.id)!.coins]).toEqual([500, 0]);
    const shop = g.sim.placeShack('boots', spot(g.sim, p), 0, p);
    g.sim.carry(p, 'spear', g.sim.time + 100);
    p.pos = g.sim.openGround({ x: p.pos.x + 20, z: p.pos.z });
    run(g.sim, 1);
    const before = structuredClone({ ...p, input: null });
    await keeper.save();
    host.stop();
    keeper.stop();
    expect(kim.got.lost).toBe('closed');
    await expect(join('Kim', 'k2', kim.got.secret)).rejects.toMatchObject({ kind: 'unavailable' });

    const { keeper: again, world } = await WorldKeeper.open(keeper.card.id);
    await hosted(world, again);
    expect(world.sim.players.map((x) => x.name)).toEqual(['Host']);
    // Another day, another client id, whatever name they fill in.
    const back = await join('Someone', 'k2', kim.got.secret);
    expect(back.id).toBe(kim.id);
    expect(back.got.secret).toBeUndefined();
    const q = world.sim.player(kim.id)!;
    expect([q.name, q.coins, q.carried, q.carriedUntil - world.sim.time]).toEqual(['Kim', before.coins, 'spear', before.carriedUntil - g.sim.time]);
    expect(dist(q.pos, before.pos)).toBeLessThan(0.01);
    expect(world.sim.shacks.find((s) => s.id === shop.id)!.owner).toBe(q.id);
    expect(world.sim.absent.map((a) => a.name)).toEqual(['Sam']);
    // And their input counts.
    back.guest.sendInput({ ...q.input, move: { x: 1, z: 0 } });
    expect(world.sim.player(kim.id)!.input).toMatchObject({ move: { x: 1, z: 0 } });
  });

  it('is known by their secret, and by nothing that others can see', async () => {
    const g = newGame();
    const keeper = await WorldKeeper.begin(g, CODE, 'Plumstead');
    await hosted(g, keeper);
    const kim = await join('Kim', 'k1');
    const thief = await join('Thief', 't1');
    g.sim.player(kim.id)!.coins = 900;
    await vi.waitFor(() => expect(thief.guest.mirror).not.toBeNull());
    const seen = JSON.stringify(thief.guest.mirror);
    expect(seen).toContain('k1');
    expect(seen).not.toContain(kim.got.secret);
    expect(seen).not.toContain(sha256(kim.got.secret!));
    expect(JSON.stringify(keeper.card)).not.toContain(kim.got.secret);
    // With Kim's client id and name: someone else, also while Kim is away, and Kim stays in.
    const as = await join('Kim', 'k1');
    expect(as.id).not.toBe(kim.id);
    expect(kim.got.lost).toBeUndefined();
    kim.guest.leave();
    expect(g.sim.absent.map((a) => a.id)).toEqual([kim.id]);
    for (const secret of [undefined, newSecret(), sha256(kim.got.secret!), 'x']) expect((await join('Kim', 'k1', secret).catch(() => ({ id: -1 }))).id).not.toBe(kim.id);
    // It is full now, for members too.
    await expect(join('Kim', 'k3', kim.got.secret)).rejects.toMatchObject({ kind: 'full' });
    thief.guest.leave();
    expect((await join('Kim', 'k3', kim.got.secret)).id).toBe(kim.id);
  });

  it('who opens it in a second tab goes on there', async () => {
    const g = newGame();
    await hosted(g, await WorldKeeper.begin(g, CODE, 'Plumstead'));
    const first = await join('Kim', 'k1');
    const second = await join('Kim', 'k2', first.got.secret);
    expect([second.id, first.got.lost]).toEqual([first.id, 'elsewhere']);
    expect(g.sim.players.filter((p) => p.name === 'Kim')).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 600));
    expect(g.sim.player(first.id)).toBeDefined();
  });

  it('in any other game, who leaves is gone as before', async () => {
    const g = newGame();
    await hosted(g);
    const kim = await join('Kim', 'k1');
    kim.guest.leave();
    expect([g.sim.absent, g.sim.membersAway.size, g.sim.player(kim.id)]).toEqual([[], 0, undefined]);
  });
});

describe('a member who is not there', () => {
  const setUp = () => {
    const g = newGame();
    const kim = g.sim.addPlayer({ name: 'Kim', color: 1, skills, isHuman: true, pos: { ...g.me.pos } });
    return { ...g, kim };
  };

  it('pays the upkeep of their shops, and earns what they sell', () => {
    const { sim, me, kim } = setUp();
    kim.coins = SHOP_UPKEEP * 2;
    const shop = sim.placeShack('boots', spot(sim, me), 0, kim);
    sim.goAway(kim.id);
    run(sim, SHOP_UPKEEP_EVERY + 1);
    expect(sim.account(kim.id)!.coins).toBe(SHOP_UPKEEP);
    me.coins = 1000;
    me.pos = { ...shop.pos };
    const at = sim.shackAt(me);
    expect(at).toBe(shop);
    sim.payBuilder(me, 500);
    const earned = Math.floor(shop.earned + 1e-6);
    expect(earned).toBeGreaterThan(0);
    expect(sim.comeBack(kim.id)!.coins).toBe(SHOP_UPKEEP + earned);
  });

  it('loses a shop when their coins run out, but not other buildings', () => {
    const { sim, me, kim } = setUp();
    kim.coins = SHOP_UPKEEP;
    const shop = sim.placeShack('boots', spot(sim, me), 0, kim);
    const square = sim.placeShack('town', spot(sim, me, 40), 0, kim);
    sim.goAway(kim.id);
    run(sim, SHOP_UPKEEP_EVERY * 2 - 1);
    expect(sim.shacks).toContain(shop);
    run(sim, SHOP_GRACE + 2);
    expect(sim.shacks).not.toContain(shop);
    expect(sim.shacks).toContain(square);
  });

  it('gets donations, on the screen of a guest too', () => {
    const { sim, me, kim } = setUp();
    const s = sim.placeShack('monument', spot(sim, me), 0, kim, [], { size: 1, pose: 'proud', finish: 'stone', text: '' } as never);
    me.coins = 10;
    sim.goAway(kim.id);
    expect(sim.donateProblem(me, s, 5)).toBeNull();
    // A guest knows who is away, but not their coins.
    sim.membersAway.clear();
    expect(sim.donateProblem(me, s, 5)).toBeNull();
    sim.absent = [];
    expect(sim.donateProblem(me, s, 5)).toContain('left the game');
  });

  it('is in no contract and carries no goods any more, and what they had is as it was', () => {
    const { sim, me, kim } = setUp();
    [me.coins, kim.coins] = [500, 500];
    const total = () => me.coins + (sim.account(kim.id)?.coins ?? 0) + sim.contracts.reduce((n, c) => n + c.held + c.stake * c.takers.length, 0);
    const way = sim.placeShack('waypoint', spot(sim, me), 0, me);
    sim.makeContract(kim, { kind: 'protect', shack: way.id, pay: 10, stake: 5, minutes: 5, limit: 2 } as never);
    const before = total();
    sim.carry(kim, 'bow', sim.time + 50);
    Object.assign(kim, { boots: 'skates', bootsUntil: sim.time + 40, ghost: true, stunnedUntil: 1e9 });
    sim.goAway(kim.id);
    expect(sim.contracts).toHaveLength(0);
    expect(total()).toBe(before);
    run(sim, 30);
    const back = sim.comeBack(kim.id)!;
    expect([back.carriedUntil - sim.time, back.bootsUntil - sim.time].map(Math.round)).toEqual([50, 40]);
    expect([back.ghost, back.stunnedUntil, back.crate, back.quest]).toEqual([true, 0, null, null]);
  });

  it('comes back next to what was built on their spot', () => {
    const { sim, me, kim } = setUp();
    kim.pos = spot(sim, me);
    const at = { ...kim.pos };
    sim.goAway(kim.id);
    sim.placeShack('boots', at, 0, me);
    const back = sim.comeBack(kim.id)!;
    expect(dist(back.pos, at)).toBeGreaterThan(1);
    expect(sim.world.blocked(back.pos)).toBe(false);
  });
});
