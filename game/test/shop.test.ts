import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import {
  cosmetic,
  COSMETICS,
  price,
  PRICE_BASE,
  sanitizeWardrobe,
} from '../src/sim/cosmetics';
import { populate } from '../src/sim/roster';
import { COINS_PER_FLOWER, emptyInput, Sim } from '../src/sim/sim';
import { track } from '../src/sim/tracks';
import { World } from '../src/sim/world';
import { SHACK_COST, shackEarned } from '../src/sim/shacks';
import { Guest, makeSnapshot } from '../src/net';
import { TESTED_ZONES } from './focus';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function setup(coins = 0) {
  const sim = new Sim(world, 3);
  const shop = sim.placeShack('fun', sim.findTotemSpot(), 0);
  const p = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: { ...shop.pos, x: shop.pos.x + 2 }, wardrobe: { coins, owned: [], outfit: {} } });
  return { sim, p, shop };
}

const act = (sim: Sim, p: ReturnType<typeof setup>['p'], input: Partial<ReturnType<typeof emptyInput>>) => {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
};

describe('cosmetics shop', () => {
  it('every zone has a neutral market until a player builds one', () => {
    for (const z of TESTED_ZONES) {
      const sim = new Sim(new World(1007, undefined, z), 3);
      const markets = () => sim.shacks.filter((s) => s.kind === 'fun');
      expect(markets()).toHaveLength(1);
      expect(markets()[0].owner).toBe(-1);
      expect(sim.world.blocked(markets()[0].pos)).toBe(false);
      const p = sim.addPlayer({ name: 'A', color: 0, skills: build });
      sim.placeShack('fun', { x: markets()[0].pos.x + 30, z: markets()[0].pos.z }, 0, p);
      sim.step(DT);
      expect(markets().map((s) => s.owner)).toEqual([p.id]);
      // Once that one comes down, a neutral one is back.
      sim.shacks.splice(sim.shacks.indexOf(markets()[0]), 1);
      sim.step(DT);
      expect(markets().map((s) => s.owner)).toEqual([-1]);
    }
  });

  it('a market is built like any shack, and its builder gets a share of what others buy there', () => {
    const sim = new Sim(world, 3);
    const builder = sim.addPlayer({ name: 'B', color: 0, skills: build, wardrobe: { coins: SHACK_COST + 50, owned: [], outfit: {} } });
    builder.pos = sim.findTotemSpot();
    let facing = 0;
    while (sim.buildProblem(builder, facing) && facing < Math.PI * 2) facing += 0.3;
    expect(sim.buildProblem(builder, facing)).toBeNull();
    builder.facing = facing;
    builder.input = { ...emptyInput(), build: { kind: 'fun', turn: 0 } };
    sim.step(DT);
    const market = sim.shacks.find((s) => s.kind === 'fun' && s.owner === builder.id)!;
    expect(market).toBeDefined();
    expect(builder.coins).toBe(50);
    const ghost = sim.addPlayer({ name: 'G', color: 0, skills: build, pos: { ...market.pos, x: market.pos.x + 2 }, wardrobe: { coins: 1000, owned: [], outfit: {} } });
    ghost.ghost = true;
    builder.ghost = true; // paid wherever they are, also as a ghost
    builder.pos = { ...builder.pos, x: builder.pos.x + 50 };
    act(sim, ghost, { buy: 'scarf' });
    expect(ghost.owned).toEqual(['scarf']);
    const spent = 1000 - ghost.coins;
    expect(market.sales).toBe(spent);
    expect(builder.coins).toBe(50 + shackEarned('fun', spent));
  });

  it('earning pays coins', () => {
    const sim = new Sim(world, 3);
    const p = sim.addPlayer({ name: 'A', color: 0, skills: build });
    sim.award(p, COINS_PER_FLOWER);
    expect(p.coins).toBe(COINS_PER_FLOWER);
  });

  it('prices grow exponentially with the tier and with what you own', () => {
    const c = (tier: number) => COSMETICS.find((x) => x.tier === tier)!;
    expect(price(c(0), 0)).toBe(PRICE_BASE);
    expect(price(c(3), 0)).toBe(PRICE_BASE * 8);
    expect(price(c(0), 5) / price(c(0), 4)).toBeCloseTo(1.2, 1);
  });

  it('the living and ghosts both shop at a market; other shacks are not for ghosts', () => {
    const { sim, p, shop } = setup(1000);
    expect(sim.shopAt(p)).toBe(shop);
    act(sim, p, { buy: 'beanie' });
    expect(p.owned).toEqual(['beanie']);
    expect(p.outfit.hat).toBe('beanie');
    expect(p.coins).toBe(1000 - PRICE_BASE);
    expect(sim.events.some((e) => e.type === 'buy' && e.involves[0] === p.id)).toBe(true);
    p.ghost = true;
    expect(sim.shopAt(p)).toBe(shop);
    act(sim, p, { buy: 'scarf' });
    expect(p.owned).toEqual(['beanie', 'scarf']);
    // A ghost does not see a smithy, not even right next to it.
    const smithy = sim.placeShack('melee', { ...shop.pos, x: shop.pos.x + 3 }, 0);
    p.pos = { ...smithy.pos, x: smithy.pos.x + 1 };
    expect(sim.shackAt(p)).toBe(undefined);
    p.ghost = false;
    expect(sim.shackAt(p)).toBe(smithy);
    // Away from any market, nobody can buy.
    p.pos = { ...shop.pos, x: shop.pos.x + 20 };
    act(sim, p, { buy: 'crown' });
    expect(p.owned).toEqual(['beanie', 'scarf']);
  });

  it('buying needs enough coins, and each item is bought once', () => {
    const { sim, p } = setup(30);
    p.ghost = true;
    act(sim, p, { buy: 'crown' });
    expect(p.owned).toEqual([]);
    act(sim, p, { buy: 'beanie' });
    act(sim, p, { buy: 'beanie' });
    expect(p.owned).toEqual(['beanie']);
    expect(p.coins).toBe(5);
  });

  it('the next item costs more once you own one', () => {
    const { sim, p } = setup(1000);
    p.ghost = true;
    const before = sim.priceFor(p, 'scarf');
    act(sim, p, { buy: 'beanie' });
    expect(sim.priceFor(p, 'scarf')).toBeGreaterThan(before);
  });

  it('owned items can be put on and taken off at a shop, one per slot', () => {
    const { sim, p } = setup(1000);
    p.ghost = true;
    act(sim, p, { buy: 'beanie' });
    act(sim, p, { buy: 'top-hat' });
    expect(p.outfit.hat).toBe('top-hat');
    act(sim, p, { wear: 'beanie' });
    expect(p.outfit.hat).toBe('beanie');
    act(sim, p, { wear: 'beanie' });
    expect(p.outfit.hat).toBeUndefined();
    act(sim, p, { wear: 'crown' }); // not owned
    expect(p.outfit.hat).toBeUndefined();
  });

  it('a stored wardrobe is cleaned up: unknown items dropped, worn only if owned', () => {
    const w = sanitizeWardrobe({ coins: -5, owned: ['beanie', 'nope', 'beanie', 3], outfit: { hat: 'beanie', face: 'monocle', neck: 'beanie' } });
    expect(w).toEqual({ coins: 0, owned: ['beanie'], outfit: { hat: 'beanie' } });
    expect(cosmetic('nope')).toBeUndefined();
  });

  it('ghost bots with coins go shopping before they revive', () => {
    const sim = new Sim(world, 5);
    const ai = new AIDirector(sim, 9);
    populate(sim, ai, { humanName: 'H', humanSkills: build, bots: 3 });
    const bot = sim.players[1];
    bot.coins = 500;
    bot.ghost = true;
    // Right between a market and a revival totem: the market is on the way.
    const shop = sim.placeShack('fun', sim.findTotemSpot(), 0);
    const totem = sim.totems.find((t) => t.kind === 'revive')!;
    totem.pos = { ...shop.pos, x: shop.pos.x - 15 };
    bot.pos = { ...shop.pos, x: shop.pos.x + 12 };
    for (let t = 0; t < 30 && bot.owned.length === 0; t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    expect(bot.owned.length).toBe(1);
    expect(Object.values(bot.outfit)).toContain(bot.owned[0]);
  });

  /** A living bot with 500 coins, 15 m from a market, and nothing else on the map to do. */
  function idleBot() {
    const sim = new Sim(world, 5);
    const ai = new AIDirector(sim, 9);
    populate(sim, ai, { humanName: 'H', humanSkills: build, bots: 1 });
    const bot = sim.players[1];
    const brain = ai.brainFor(bot.id)! as unknown as { nextShopAt: number; nextBuildAt: number; goal: unknown; goalTimer: number; chooseGoal: () => unknown; clue: unknown; perceive: () => void };
    bot.coins = 500;
    bot.boots = 'runner';
    bot.carried = bot.item = 'longbow';
    const shop = sim.placeShack('fun', sim.findTotemSpot(), 0);
    bot.pos = { ...shop.pos, x: shop.pos.x + 15 };
    brain.nextShopAt = 0;
    brain.nextBuildAt = Infinity;
    brain.goal = { kind: 'hunt', clued: false };
    brain.goalTimer = 60;
    brain.chooseGoal = () => ({ kind: 'hunt', clued: false });
    brain.perceive = () => {};
    const play = (seconds: number) => {
      for (let t = 0; t < seconds; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
    };
    return { bot, brain, play };
  }

  it('a living bot with nothing to do goes shopping, once in a while, and keeps coins for boots', () => {
    const { bot, play } = idleBot();
    play(60);
    expect(bot.ghost).toBe(false);
    expect(bot.owned.length).toBe(1);
    expect(bot.coins).toBeGreaterThanOrEqual(Math.floor((500 * 2) / 3));
  });

  it('a living bot that knows of flowers, or has few coins, does not go shopping', () => {
    const busy = idleBot();
    busy.brain.clue = { pos: { ...busy.bot.pos }, t: 0 };
    busy.play(30);
    expect(busy.bot.owned).toEqual([]);
    const poor = idleBot();
    poor.bot.coins = 120; // enough for a cheap hat, but then not for boots
    poor.play(30);
    expect(poor.bot.owned).toEqual([]);
  });

  it('bots buy songs too', () => {
    const { bot, play } = idleBot();
    // It has all the clothes, but no song yet. (Everything it owns makes the next dearer.)
    bot.owned = COSMETICS.map((c) => c.id);
    bot.coins = 1e6;
    play(30);
    expect(bot.owned.length).toBe(COSMETICS.length + 1);
    expect(track(bot.owned[COSMETICS.length])).toBeDefined();
  });

  it('a guest sees the markets, coins and clothes', () => {
    const { sim, p } = setup(1000);
    p.ghost = true;
    act(sim, p, { buy: 'red-cape' });
    const mirror = new Sim(world);
    new Guest().apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(mirror.shacks).toEqual(sim.shacks);
    const q = mirror.player(p.id)!;
    expect([q.coins, q.owned, q.outfit]).toEqual([p.coins, p.owned, p.outfit]);
  });
});
