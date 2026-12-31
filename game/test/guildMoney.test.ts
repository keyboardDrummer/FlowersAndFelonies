import { describe, expect, it } from 'vitest';
import { makeSnapshot, sanitizeInput } from '../src/net';
import { add, v } from '../src/sim/math';
import { EXPENSES, INCOMES, ShareKind } from '../src/sim/shares';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';

const skills = { sight: 4, sixthSense: 4, running: 4 };

/** Ann, Bea and Cas are in a guild that shares this, with a town that Ann built and this much in the bank. Dee is a stranger, and Bot an AI player in the guild. */
function guild(shares: ShareKind[], bank = 0, coins = 0, town = true) {
  const sim = new Sim(new World(7), 5, { storms: [] });
  sim.shacks.length = sim.totems.length = 0;
  const at = sim.findTotemSpot();
  const player = (name: string, i: number, isHuman = true) => sim.addPlayer({ name, color: 0, skills, isHuman, pos: add(at, v(i, 3)) });
  const [ann, bea, cas, dee] = ['Ann', 'Bea', 'Cas', 'Dee'].map((n, i) => player(n, i));
  const bot = player('Bot', 5, false);
  const square = town ? sim.placeShack('town', at, 0, ann, [], undefined, 'East') : undefined;
  sim.foundGuild(ann, 'Night Owls', shares);
  bea.guild = cas.guild = bot.guild = ann.guild;
  for (const p of [ann, bea, cas, bot]) p.coins = coins;
  sim.bank(ann.guild!, bank);
  const g = () => sim.guilds[0];
  const has = () => [g().bank ?? 0, ...[ann, bea, cas].map((p) => p.coins)];
  return { sim, at, ann, bea, cas, dee, bot, g, has, square: square! };
}
const order = (o: object) => sanitizeInput(emptyInput(), { ...emptyInput(), guild: o } as unknown as PlayerInput).guild;

describe('what a guild shares', () => {
  it('is chosen when it is founded, and only kinds there are', () => {
    expect(order({ found: 'Owls', shares: ['upkeep', 'games', 'upkeep', 'secrets', 3] })).toEqual({ found: 'Owls', shares: ['games', 'upkeep'] });
    expect(order({ found: 'Owls', shares: 'games' })).toEqual({ found: 'Owls' });
    const { sim, ann } = guild(['games', 'upkeep']);
    expect(sim.guildOf(ann)!.shares).toEqual(['games', 'upkeep']);
  });

  it('has a different id for every kind', () => {
    const ids = [...INCOMES, ...EXPENSES].map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('the bank of a guild', () => {
  it('gets shared income of people, and no other', () => {
    const { sim, ann, dee, bot, has } = guild(['games']);
    sim.award(ann, 30);
    sim.award(ann, 7, 'trade');
    sim.award(bot, 5);
    sim.award(dee, 5);
    expect([has(), bot.coins, dee.coins]).toEqual([[30, 7, 0, 0], 5, 5]);
  });

  it('gets loot, which makes no new coins', () => {
    const { sim, ann, dee, has } = guild(['loot']);
    dee.coins = 300;
    sim.rob(dee, ann, 200);
    expect([has(), dee.coins]).toEqual([[200, 0, 0, 0], 100]);
  });

  it('pays shared expenses, and whoever spends pays what it is short', () => {
    const { sim, ann, bea, dee, bot, has } = guild(['gear'], 50, 100);
    sim.spend(ann, 30, 'gear');
    expect(has()).toEqual([20, 100, 100, 100]);
    sim.spend(bea, 30, 'gear');
    expect(has()).toEqual([0, 100, 90, 100]);
    sim.bank(ann.guild!, 40);
    expect([sim.funds(ann, 'gear'), sim.funds(ann, 'market'), sim.funds(bot, 'gear'), sim.funds(dee, 'gear')]).toEqual([140, 100, 100, 0]);
    expect([sim.canPay(ann, 140, 'gear'), sim.canPay(ann, 141, 'gear')]).toEqual([true, false]);
  });

  it('keeps the shop of a broke member up, for as long as it has coins', () => {
    const { sim, at, ann, has } = guild(['upkeep'], 0);
    const shop = sim.placeShack('boots', add(at, v(20, 0)), 0, ann);
    const dues = sim.duesFor(shop);
    sim.bank(ann.guild!, dues);
    shop.dueAt = sim.time;
    sim.stepShopUpkeep();
    expect([has(), shop.fallsAt]).toEqual([[0, 0, 0, 0], undefined]);
    shop.dueAt = sim.time;
    sim.stepShopUpkeep();
    expect(shop.fallsAt).toBeDefined();
  });

  it('shares nothing without a town, and waits', () => {
    const { sim, ann, has } = guild(['games', 'gear'], 50, 10, false);
    sim.award(ann, 5);
    sim.give(ann, 5);
    sim.votePayout(ann, true);
    expect([has(), sim.funds(ann, 'gear')]).toEqual([[50, 15, 10, 10], 15]);
  });

  it('takes gifts', () => {
    const { sim, ann, dee, bot, has } = guild(['games'], 0, 20);
    sim.give(ann, 15);
    for (const n of [15, -5, 0]) sim.give(ann, n);
    dee.coins = 20;
    sim.give(dee, 10);
    sim.give(bot, 10);
    expect([has(), dee.coins, bot.coins]).toEqual([[15, 5, 20, 20], 20, 20]);
  });
});

describe('a payout', () => {
  it('takes more than half of the people, and gives everyone as much', () => {
    const { sim, ann, bea, bot, g, has } = guild(['games'], 100);
    sim.votePayout(ann, true);
    sim.votePayout(ann, true);
    sim.votePayout(bot, true);
    expect([has()[0], sim.payoutVotes(g())]).toEqual([100, { for: 1, needed: 2 }]);
    sim.votePayout(bea, true);
    expect([has(), bot.coins, g().payout]).toEqual([[1, 33, 33, 33], 0, undefined]);
  });

  it('does not count votes that were taken back, or of who left', () => {
    const { sim, ann, bea, cas, g, has } = guild(['games'], 100);
    sim.votePayout(ann, true);
    sim.votePayout(ann, false);
    sim.votePayout(bea, true);
    bea.guild = undefined;
    sim.tendBanks();
    expect(g().payout).toEqual([]);
    sim.votePayout(cas, true);
    expect(has()[0]).toBe(100);
  });

  it('is also for who is away from a saved world', () => {
    const { sim, ann, bea, cas } = guild(['games'], 90);
    sim.goAway(cas.id);
    sim.votePayout(ann, true);
    sim.votePayout(bea, true);
    expect([ann.coins, bea.coins, sim.account(cas.id)!.coins]).toEqual([30, 30, 30]);
  });
});

describe('bringing down the town square', () => {
  const wreck = (sim: Sim, by: Player, s: Parameters<Sim['hitShack']>[0]) => {
    while (sim.shacks.includes(s)) sim.hitShack(s, by, 'axe');
  };
  it('takes half of the bank, and the rest moves to the next town', () => {
    const { sim, at, ann, dee, square, has } = guild(['games'], 101);
    const next = sim.placeShack('town', add(at, v(80, 0)), 0, ann, [], undefined, 'West');
    next.guild = ann.guild;
    wreck(sim, dee, square);
    expect([dee.coins, has()[0], sim.bankAt(ann.guild!)]).toEqual([50, 51, next]);
  });

  it('takes nothing where the bank is not, or from your own guild', () => {
    const { sim, at, ann, bea, dee, square, has } = guild(['games'], 100);
    const next = sim.placeShack('town', add(at, v(80, 0)), 0, ann, [], undefined, 'West');
    next.guild = ann.guild;
    wreck(sim, dee, next);
    wreck(sim, bea, square);
    expect([dee.coins, has()]).toEqual([0, [100, 0, 0, 0]]);
  });
});

describe('coins from the bank that come back', () => {
  it('go back to it: the upkeep of a waypoint', () => {
    const { sim, at, ann, has } = guild(['upkeep'], 20, 100);
    const s = sim.placeShack('waypoint', add(at, v(15, 0)), 0, ann);
    ann.pos = { ...s.pos };
    sim.payUpkeep(ann, { to: s.id, amount: 30 });
    expect([has(), s.upkeep!.map((d) => d.coins), sim.setAside(ann)]).toEqual([[0, 90, 100, 100], [20, 10], 10]);
    sim.returnUpkeep(s);
    expect(has()).toEqual([20, 100, 100, 100]);
  });

  it('go back to it: a contract, also when its creator left the guild', () => {
    const { sim, ann, has } = guild(['hiring'], 40, 100);
    sim.makeContract(ann, { kind: 'protect', target: ann.id, pay: 30, stake: 0, minutes: 2, limit: 1 });
    expect([has(), sim.setAside(ann)]).toEqual([[0, 80, 100, 100], 20]);
    ann.guild = undefined;
    sim.closeContract(sim.contracts[0]);
    expect(has()).toEqual([40, 100, 100, 100]);
  });
});

it('the bank is sent to everyone, and orders for it are cleaned', () => {
  expect(JSON.stringify(makeSnapshot(guild(['games'], 1234).sim))).toContain('"bank":1234');
  expect([order({ give: 10 }), order({ payout: true }), order({ give: -1 }), order({ give: 1.5 }), order({ payout: 1 })]).toEqual([{ give: 10 }, { payout: true }, undefined, undefined, undefined]);
});
