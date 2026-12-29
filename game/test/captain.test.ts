import { describe, expect, it } from 'vitest';
import { statusLine } from '../src/statusLine';
import { AIDirector, BOT_TYPES, BotType } from '../src/sim/ai';
import { RALLY_NEAR } from '../src/sim/captaincy';
import { add, dist, v } from '../src/sim/math';
import {
  BANNER_EVERY,
  CAPTAIN_OPEN,
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { BANNER_SECONDS } from '../src/sim/shacks';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

/** A town in Frozen Hell with a shop, of the guild of Ann and Bea, who stand at its square. Nobody leads it. */
function setup() {
  const sim = new Sim(new World(7, undefined, zoneOf('warzone')), 5, { storms: [] });
  sim.shacks.length = sim.totems.length = sim.curses.length = 0;
  const ai = new AIDirector(sim, 5);
  const at = sim.findTotemSpot();
  const player = (name: string, dx: number) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(at, v(dx, 0)) });
  const [ann, bea] = [player('Ann', 1), player('Bea', -1)];
  const square = sim.placeShack('town', at, 0, ann, [], undefined, 'East');
  sim.placeShack('boots', add(at, v(0, 9)), 0, ann);
  sim.foundGuild(ann, 'Night Owls');
  sim.lead(ann, false);
  bea.guild = ann.guild;
  const bot = (type: BotType, dx: number) => {
    const p = sim.addPlayer({ name: `${type} ${dx}`, color: 0, skills, pos: add(at, v(dx, 3)) });
    p.village = 'East';
    p.guild = ann.guild;
    ai.add(p, { ...BOT_TYPES[type] });
    return p;
  };
  return { sim, ai, ann, bea, at, square, bot };
}
function press(sim: Sim, p: Player, i: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...i };
  sim.step(DT);
  p.input = emptyInput();
}
const wait = (sim: Sim, seconds: number, ai?: AIDirector) => {
  for (let t = 0; t < seconds; t += DT) {
    ai?.update(DT);
    sim.step(DT);
  }
};

describe('the captain of a guild', () => {
  it('is the player who founds it', () => {
    const { sim, bea } = setup();
    press(sim, bea, { guild: { leave: true } });
    press(sim, bea, { guild: { found: 'Badgers' } });
    expect(sim.isCaptain(bea)).toBe(true);
  });

  it('is a player who wants it, one at a time, until they stop or leave', () => {
    const { sim, ann, bea } = setup();
    press(sim, ann, { captain: true });
    press(sim, bea, { captain: true });
    expect(sim.captainOf(sim.guilds[0])).toBe(ann);
    press(sim, ann, { captain: false });
    press(sim, bea, { captain: true });
    expect(sim.captainOf(sim.guilds[0])).toBe(bea);
    press(sim, bea, { guild: { leave: true } });
    wait(sim, 0.1);
    expect(sim.captainOf(sim.guilds[0])).toBeUndefined();
  });

  it('calls the guild to a banner, which stands for a while', () => {
    const { sim, ann, bea } = setup();
    press(sim, bea, { rally: true });
    expect(sim.banners).toEqual([]);
    press(sim, ann, { captain: true });
    ann.pos = add(ann.pos, v(40, 0));
    press(sim, ann, { rally: true });
    expect(sim.chats.at(-1)!.text).toMatch(/^calls everyone to the banner, 40 m east of East$/);
    expect(statusLine(sim, bea).html).toContain('come to the banner');
    const [first] = sim.banners;
    press(sim, ann, { rally: true });
    expect(sim.banners).toEqual([first]);
    wait(sim, BANNER_EVERY);
    press(sim, ann, { rally: true });
    expect(sim.banners.length).toBe(1);
    expect(sim.banners[0].id).not.toBe(first.id);
    wait(sim, BANNER_SECONDS + 0.1);
    expect(sim.banners).toEqual([]);
  });
});

describe('an AI player as captain', () => {
  it('stands in when nobody wanted it for a while, if it suits it, and gives way to a player', () => {
    const { sim, ai, ann, bot } = setup();
    const social = Array.from({ length: 3 }, (_, i) => bot('socialite', i + 3));
    const watch = (seconds: number) => {
      for (let t = 0; t < seconds; t++) {
        sim.time += 1;
        for (const p of social) p.village = 'East';
        ai.captains.update();
      }
    };
    watch(CAPTAIN_OPEN - 5);
    expect(sim.captainOf(sim.guilds[0])).toBeUndefined();
    watch(10);
    const captain = sim.captainOf(sim.guilds[0])!;
    expect(social).toContain(captain);
    // It says hello to the players in town.
    expect(sim.chats.some((c) => c.by === captain.id && c.text.startsWith('Welcome, Ann!'))).toBe(true);
    press(sim, ann, { captain: true });
    expect(sim.captainOf(sim.guilds[0])).toBe(ann);
    watch(CAPTAIN_OPEN + 10);
    expect(sim.captainOf(sim.guilds[0])).toBe(ann);
  });

  it('is never one that keeps to itself', () => {
    const { sim, ai, bot } = setup();
    for (let i = 0; i < 4; i++) bot(i % 2 ? 'hermit' : 'lone wolf', i + 3);
    for (let t = 0; t < 600; t++) {
      sim.time += 1;
      ai.captains.update();
    }
    expect(sim.captainOf(sim.guilds[0])).toBeUndefined();
  });

  it('calls once for a raid, about what a lookout saw, or what it sees itself', () => {
    const { sim, ai, ann, bea, at, bot } = setup();
    const captain = bot('socialite', 3);
    sim.setCaptain(captain.guild!, captain.id);
    ai.captains.update();
    expect(ai.captains.stats.calls).toBe(0);
    sim.flares.push({ id: 1, tower: -1, seen: 4, from: at, pos: add(at, v(0, -80)), at: sim.time, until: sim.time + 25 });
    sim.time += 1;
    ai.captains.update();
    ai.captains.update();
    expect(ai.captains.stats.calls).toBe(1);
    expect(sim.chats.at(-1)!.text).toBe('Devils north of East, about 4! Everyone to the banner!');
    expect(dist(sim.banners[0].pos, at)).toBeLessThan(25);
    // Without a lookout: two devils that it sees.
    sim.flares.length = 0;
    sim.time += 100;
    ann.quest = { kind: 'devil', until: Infinity, count: 0 };
    ai.captains.update();
    expect(ai.captains.stats.calls).toBe(1);
    bea.quest = { kind: 'devil', until: Infinity, count: 0 };
    ai.captains.update();
    expect(ai.captains.stats.calls).toBe(2);
  });

  it('or a player has armed AI players of the guild come to the banner and wait there', () => {
    const { sim, ai, ann, bot, at } = setup();
    const guards = [4, 6, 8, 10].map((dx) => bot('pack hunter', dx));
    for (const g of guards) g.carried = g.item = 'sword';
    press(sim, ann, { captain: true });
    ann.pos = sim.world.findLand(sim.rng, at, 28, 34);
    ann.safeUntil = Infinity;
    press(sim, ann, { rally: true });
    wait(sim, 20, ai);
    const there = guards.filter((g) => dist(g.pos, sim.banners[0].pos) < RALLY_NEAR + 2);
    expect(there.length).toBeGreaterThanOrEqual(3);
  });
});
