import { describe, expect, it } from 'vitest';
import { makeSnapshot, sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { add, v } from '../src/sim/math';
import {
  CHAT_EVERY,
  CHAT_KEPT,
  CHAT_MAX,
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

/** Two towns, and two people at the square of the first. */
function setup(zone = 'start') {
  const sim = new Sim(new World(7, undefined, zoneOf(zone)), 5, { storms: [] });
  sim.shacks.length = sim.totems.length = 0;
  const at = sim.findTotemSpot();
  const player = (name: string, dx: number, isHuman = true) => sim.addPlayer({ name, color: 0, skills, isHuman, pos: add(at, v(dx, 0)) });
  const [ann, bea] = [player('Ann', 1), player('Bea', -1)];
  const east = sim.placeShack('town', at, 0, undefined, [], undefined, 'East');
  const west = sim.placeShack('town', add(at, v(80, 0)), 0, undefined, [], undefined, 'West');
  return { sim, ann, bea, east, west, player };
}
function press(sim: Sim, p: Player, i: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...i };
  sim.step(DT);
  p.input = emptyInput();
}
const wait = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
};
const said = (sim: Sim, town: string) => sim.chats.filter((c) => c.town === town && !c.deed).map((c) => `${c.name}: ${c.text}`);

describe('belonging to a town', () => {
  it('is up to you, in every zone, and only at its square', () => {
    for (const zone of ['start', 'average', 'warzone']) {
      const { sim, ann, east, west } = setup(zone);
      press(sim, ann, { joinTown: west.id });
      expect(ann.village).toBeUndefined();
      press(sim, ann, { joinTown: east.id });
      expect(ann.village).toBe('East');
      // It stays so, also without a shop in it, and wherever you go.
      ann.pos = add(west.pos, v(1, 0));
      wait(sim, 2);
      expect(ann.village).toBe('East');
      press(sim, ann, { joinTown: 0 });
      expect(ann.village).toBeUndefined();
    }
  });

  it('does not change for people when they buy something, as it does for bots', () => {
    const { sim, ann, player } = setup('warzone');
    const bot = player('Bot', 2, false);
    const shop = sim.placeShack('boots', add(ann.pos, v(0, 9)), 0, player('Owner', 30, false));
    expect(shop.village).toBe('East');
    sim.sideWith(ann, shop);
    sim.sideWith(bot, shop);
    expect([ann.village, bot.village]).toEqual([undefined, 'East']);
  });

  it('comes with founding one, and ends when its square comes down', () => {
    const { sim, ann, bea, east } = setup();
    press(sim, bea, { joinTown: east.id });
    ann.coins = 1000;
    ann.pos = sim.world.findLand(sim.rng, east.pos, 110, 140);
    for (let k = 0; k < 200 && sim.buildProblem(ann, 0, 'town'); k++) ann.pos = sim.world.findLand(sim.rng, east.pos, 60, 150);
    press(sim, ann, { build: { kind: 'town', turn: 0, town: 'North' }, face: 0 });
    expect(ann.village).toBe('North');
    expect(sim.townsfolk('North')).toEqual([ann]);
    press(sim, bea, { say: 'hello?' });
    while (sim.shacks.includes(east)) sim.hitShack(east, undefined, 'axe');
    expect([ann.village, bea.village]).toEqual(['North', undefined]);
    expect(said(sim, 'East')).toEqual([]);
  });
});

describe('the town playtest', () => {
  it('puts you at the square of a town with people, still in none', () => {
    const sim = new Sim(new World(7), 5);
    const { me } = startPlaytest('town', sim, { humanName: 'You', humanSkills: skills, humanTag: null });
    const square = sim.squareAt(me)!;
    expect(me.village).toBeUndefined();
    expect(sim.townsfolk(square.town!).length).toBeGreaterThan(3);
    press(sim, me, { joinTown: square.id });
    expect(me.village).toBe(square.town);
  });
});

describe('the town chat', () => {
  it('goes to your town, and to nobody without one', () => {
    const { sim, ann, bea, east } = setup();
    press(sim, ann, { say: 'anyone?' });
    expect(sim.chats).toEqual([]);
    press(sim, ann, { joinTown: east.id });
    press(sim, bea, { joinTown: east.id });
    bea.pos = add(east.pos, v(60, 0));
    press(sim, ann, { say: 'come home' });
    press(sim, bea, { say: 'on my way' });
    expect(said(sim, 'East')).toEqual(['Ann: come home', 'Bea: on my way']);
    expect(JSON.stringify(makeSnapshot(sim))).toContain('on my way');
  });

  it('keeps the last lines of each town, and nobody can flood it', () => {
    const { sim, ann, east } = setup();
    press(sim, ann, { joinTown: east.id });
    press(sim, ann, { say: 'one' });
    press(sim, ann, { say: 'two' });
    expect(said(sim, 'East')).toEqual(['Ann: one']);
    for (let i = 0; i < CHAT_KEPT + 5; i++) {
      wait(sim, CHAT_EVERY);
      press(sim, ann, { say: `${i}` });
    }
    expect(sim.chats.length).toBe(CHAT_KEPT);
    expect(sim.chats.at(-1)!.text).toBe(`${CHAT_KEPT + 4}`);
  });

  it('takes only clean text from other browsers', () => {
    const clean = (i: object) => sanitizeInput(emptyInput(), { ...emptyInput(), ...i } as PlayerInput);
    expect(clean({ say: `  a\n\u202eb ${'x'.repeat(500)}` }).say).toBe(`a b ${'x'.repeat(CHAT_MAX - 4)}`);
    expect(clean({ say: { a: 1 }, joinTown: 'East' })).not.toHaveProperty('say');
    expect(clean({ say: '   ', joinTown: -1 })).not.toHaveProperty('joinTown');
  });

  it('tells where to look when the horn of a watchtower by the town is blown', () => {
    const { sim, ann, bea, east, west } = setup();
    press(sim, bea, { joinTown: east.id });
    const tower = sim.placeShack('watchtower', add(east.pos, v(12, 0)), 0, ann);
    sim.hornNews(ann, tower.pos, add(east.pos, v(0, -84)));
    const line = sim.chats.at(-1)!;
    expect([line.town, line.name, line.text]).toEqual(['East', 'Ann', 'blew the horn: look 80 m north of the square']);
    expect(west.town).toBe('West');
  });
});
