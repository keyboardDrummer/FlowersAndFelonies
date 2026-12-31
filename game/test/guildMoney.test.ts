import { describe, expect, it } from 'vitest';
import { makeSnapshot, sanitizeInput } from '../src/net';
import { add, v } from '../src/sim/math';
import {
  ExpenseKind,
  EXPENSES,
  INCOMES,
  ShareKind,
} from '../src/sim/shares';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';

const skills = { sight: 4, sixthSense: 4, running: 4 };

/** Ann, Bea and Cas are in a guild that shares this, each with so many coins; Dee is a stranger, and Bot an AI player in the guild. */
function guild(shares: ShareKind[], ...coins: number[]) {
  const sim = new Sim(new World(7), 5, { storms: [] });
  sim.shacks.length = sim.totems.length = 0;
  const at = sim.findTotemSpot();
  const player = (name: string, i: number, isHuman = true) => sim.addPlayer({ name, color: 0, skills, isHuman, pos: add(at, v(i, 3)) });
  const [ann, bea, cas, dee] = ['Ann', 'Bea', 'Cas', 'Dee'].map((n, i) => player(n, i));
  const bot = player('Bot', 5, false);
  sim.foundGuild(ann, 'Night Owls', shares);
  bea.guild = cas.guild = bot.guild = ann.guild;
  [ann, bea, cas].forEach((p, i) => (p.coins = coins[i] ?? 0));
  bot.coins = 500;
  const has = () => [ann, bea, cas].map((p) => p.coins);
  const owed = () => [ann, bea, cas].map((p) => sim.balance(p));
  return { sim, at, ann, bea, cas, dee, bot, has, owed };
}
const order = (o: object) => sanitizeInput(emptyInput(), { ...emptyInput(), guild: o } as unknown as PlayerInput).guild;
const all = (sim: Sim) => sim.players.reduce((n, p) => n + p.coins + sim.setAside(p), 0);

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

describe('shared income', () => {
  it('is divided equally among the people, and not the AI players', () => {
    const { sim, ann, bot, has } = guild(['games']);
    sim.award(ann, 30);
    expect([has(), bot.coins]).toEqual([[10, 10, 10], 500]);
    sim.award(bot, 30);
    expect([has(), bot.coins]).toEqual([[10, 10, 10], 530]);
  });

  it('stays with who earned it when that kind is not shared, or they are in no guild', () => {
    const { sim, ann, dee, has } = guild(['games']);
    sim.award(ann, 30, 'trade');
    sim.award(dee, 30);
    expect([has(), dee.coins]).toEqual([[30, 0, 0], 30]);
  });

  it('goes around in turn when it cannot be divided', () => {
    const { sim, ann, has } = guild(['games']);
    for (let i = 0; i < 6; i++) sim.award(ann, 1);
    expect(has()).toEqual([2, 2, 2]);
    for (let i = 0; i < 3; i++) sim.award(ann, 5);
    expect(has()).toEqual([7, 7, 7]);
  });

  it('is only loot when it is taken from someone, and makes no new coins', () => {
    for (const [shares, want] of [[['loot'], [100, 100, 100]], [['games'], [300, 0, 0]]] as [ShareKind[], number[]][]) {
      const { sim, ann, dee, has } = guild(shares);
      dee.coins = 300;
      ann.quest = { kind: 'revenge', foe: dee.id, until: 60, count: 0 };
      sim.rob(dee, ann, 300);
      expect([has(), dee.coins]).toEqual([want, 0]);
    }
  });
});

describe('shared expenses', () => {
  it('are paid equally', () => {
    const { sim, ann, has } = guild(['gear'], 100, 100, 100);
    sim.spend(ann, 60, 'gear');
    expect(has()).toEqual([80, 80, 80]);
    sim.spend(ann, 60, 'market');
    expect(has()).toEqual([20, 80, 80]);
  });

  it('are possible with the coins of everyone together, and others with your own', () => {
    const { sim, ann, dee } = guild(['gear'], 10, 100, 100);
    const can = (cost: number, kind: ExpenseKind, p: Player = ann) => sim.canPay(p, cost, kind);
    expect([can(210, 'gear'), can(211, 'gear'), can(11, 'market'), can(1, 'gear', dee)]).toEqual([true, false, false, false]);
  });

  it('are for the shop upkeep of whoever has the shop', () => {
    const { sim, at, ann, bea, cas } = guild(['upkeep'], 0, 100, 100);
    const shop = sim.placeShack('boots', add(at, v(20, 0)), 0, ann);
    const dues = sim.duesFor(shop);
    shop.dueAt = sim.time;
    sim.stepShopUpkeep();
    expect([ann.coins, bea.coins + cas.coins, shop.fallsAt]).toEqual([0, 200 - dues, undefined]);
    expect(sim.balance(ann)).toBeLessThan(0);
  });
});

describe('a loan', () => {
  it('is what the others pay for who is broke: no coins go below zero, the balance does', () => {
    const { sim, ann, has, owed } = guild(['gear'], 200, 10, 200);
    sim.spend(ann, 90, 'gear');
    expect(has()).toEqual([160, 0, 160]);
    expect(owed()).toEqual([170, -20, 170]);
  });

  it('also covers a broke player who buys something, and lenders who run out', () => {
    const { sim, ann, has, owed } = guild(['gear'], 0, 35, 200);
    sim.spend(ann, 90, 'gear');
    expect(has()).toEqual([0, 0, 145]);
    expect(owed()).toEqual([-30, 5, 170]);
  });

  it('is paid back first with anything they get, also after leaving the guild', () => {
    const { sim, ann, bea, dee, has, owed } = guild(['gear'], 200, 0, 200);
    sim.spend(ann, 90, 'gear');
    bea.guild = undefined;
    sim.award(bea, 20);
    expect([has()[1], owed()[1]]).toEqual([0, -10]);
    dee.coins = 50;
    sim.takeCoins(dee, bea, 50);
    expect([has(), sim.loans]).toEqual([[170, 40, 170], []]);
    expect(owed()).toEqual(has());
  });

  it('goes on to whom the lender owes', () => {
    const { sim, ann, bea, cas, has } = guild([], 0, 0, 0);
    sim.loans = [{ id: 1, by: ann.id, to: bea.id, coins: 30 }, { id: 2, by: bea.id, to: cas.id, coins: 20 }];
    sim.receive(ann, 50);
    expect([has(), sim.loans]).toEqual([[20, 10, 20], []]);
  });

  it('ends when either leaves the game for good, and is sent to everyone', () => {
    const { sim, ann, bea } = guild(['gear'], 200, 0, 200);
    sim.spend(ann, 90, 'gear');
    expect(JSON.stringify(makeSnapshot(sim))).toContain('"loans"');
    sim.players.splice(sim.players.indexOf(bea), 1);
    sim.tendLoans();
    expect(sim.loans).toEqual([]);
  });

  it('never makes or loses coins, whatever is shared', () => {
    const { sim, ann, bea, cas } = guild(['games', 'gear', 'upkeep'], 37, 5, 11);
    const people = [ann, bea, cas];
    let want = 53;
    for (let i = 0; i < 400; i++) {
      const p = people[sim.rng.int(0, 2)];
      const n = sim.rng.int(1, 40);
      if (sim.rng.next() < 0.5) sim.award(p, n), (want += n);
      else if (sim.canPay(p, n, i % 2 ? 'gear' : 'upkeep')) sim.spend(p, n, i % 2 ? 'gear' : 'upkeep'), (want -= n);
      expect(people.reduce((s, q) => s + q.coins, 0)).toBe(want);
      expect(people.reduce((s, q) => s + sim.balance(q), 0)).toBe(want);
      for (const q of people) {
        expect(q.coins).toBeGreaterThanOrEqual(0);
        // Who owes anything has nothing.
        if (sim.loans.some((l) => l.by === q.id)) expect(q.coins).toBe(0);
      }
    }
  });
});

describe('shared coins that come back', () => {
  it('go to whose part they were: the upkeep of a waypoint', () => {
    const { sim, at, ann, bea, has } = guild(['upkeep'], 100, 100, 100);
    const s = sim.placeShack('waypoint', at, 0, ann);
    ann.pos = { ...s.pos };
    sim.payUpkeep(ann, { to: s.id, amount: 30 });
    expect([has(), s.upkeep!.map((d) => d.coins)]).toEqual([[90, 90, 90], [10, 10, 10]]);
    bea.guild = undefined;
    sim.returnUpkeep(s);
    expect(has()).toEqual([100, 100, 100]);
  });

  it('go to whose part they were: a contract', () => {
    const { sim, ann, dee, has } = guild(['hiring'], 100, 100, 100);
    const before = all(sim);
    sim.makeContract(ann, { kind: 'protect', target: ann.id, pay: 30, stake: 0, minutes: 2, limit: 1 });
    const [o] = sim.contracts;
    expect([has(), o.held, all(sim)]).toEqual([[80, 80, 80], 60, before]);
    ann.guild = undefined;
    dee.coins = 0;
    sim.closeContract(o);
    expect(has()).toEqual([100, 100, 100]);
  });
});
