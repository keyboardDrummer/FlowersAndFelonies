import { describe, expect, it } from 'vitest';
import { AIDirector, BOT_TYPES, BotType } from '../src/sim/ai';
import {
  CALL_AGAIN,
  CALL_SECONDS,
  CALL_WAIT,
  RALLY_NEAR,
} from '../src/sim/captaincy';
import { add, dist, v } from '../src/sim/math';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

/** A town in Frozen Hell with a shop, of the guild of Ann and Bea, who stand at its square. */
function setup() {
  const sim = new Sim(new World(8, undefined, zoneOf('warzone')), 5, { storms: [] });
  sim.shacks.length = sim.totems.length = sim.curses.length = 0;
  const ai = new AIDirector(sim, 5);
  const at = sim.findTotemSpot();
  const player = (name: string, dx: number) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(at, v(dx, 0)) });
  const [ann, bea] = [player('Ann', 1), player('Bea', -1)];
  sim.placeShack('town', at, 0, ann, [], undefined, 'East');
  sim.placeShack('boots', add(at, v(0, 9)), 0, ann);
  sim.foundGuild(ann, 'Night Owls');
  bea.guild = ann.guild;
  const guild = ann.guild!;
  const bot = (type: BotType, dx: number) => {
    const p = sim.addPlayer({ name: `${type} ${dx}`, color: 0, skills, pos: add(at, v(dx, 3)) });
    p.village = 'East';
    p.guild = guild;
    ai.add(p, { ...BOT_TYPES[type] });
    return p;
  };
  /** The captains think once a second. */
  const think = (seconds: number) => {
    for (let t = 0; t < seconds; t++) {
      sim.time += 1;
      ai.captains.update();
    }
  };
  /** A bot that acts as captain. */
  const lead = () => {
    const p = bot('socialite', 3);
    ai.captains.captains.set(guild, p.id);
    think(1);
    return p;
  };
  /** A watchtower warns of something to the north. */
  const warn = () => sim.flares.push({ id: 1, tower: -1, from: at, pos: add(at, v(0, -80)), at: sim.time, until: Infinity });
  const calls = () => ai.captains.stats.calls;
  const lastLine = () => sim.chats.at(-1)!;
  return { sim, ai, ann, bea, at, guild, bot, think, lead, warn, calls, lastLine };
}

describe('an AI player that acts as captain', () => {
  it('is one for each guild, whom it suits, and another when that one leaves', () => {
    const { sim, ai, guild, bot, think } = setup();
    const social = Array.from({ length: 4 }, (_, i) => bot('socialite', i + 3));
    think(3);
    const first = sim.player(ai.captains.captains.get(guild)!)!;
    expect(social).toContain(first);
    expect(ai.captains.stats.captains).toBe(1);
    // It says hello to the players in the guild, once.
    think(20);
    expect(sim.chats.filter((c) => c.by === first.id && c.text.startsWith('Welcome, Ann!')).length).toBe(1);
    first.guild = undefined;
    think(3);
    expect(social.filter((p) => p !== first).map((p) => p.id)).toContain(ai.captains.captains.get(guild));
  });

  it('is never one that keeps to itself', () => {
    const { ai, bot, think } = setup();
    for (let i = 0; i < 4; i++) bot(i % 2 ? 'hermit' : 'lone wolf', i + 3);
    think(600);
    expect(ai.captains.captains.size).toBe(0);
  });

  it('says once for a raid where to gather, when a watchtower warned', () => {
    const { lead, warn, think, calls, lastLine } = setup();
    const captain = lead();
    warn();
    think(CALL_WAIT);
    expect(calls()).toBe(0);
    think(2);
    expect([calls(), lastLine().by, lastLine().text]).toEqual([1, captain.id, 'Devils north of East! Everyone to the north side of the square!']);
    think(CALL_AGAIN - 10);
    expect(calls()).toBe(1);
  });

  it('or when it sees a pack of devils itself, but not for a single one', () => {
    const { ann, bea, lead, think, calls, lastLine } = setup();
    lead();
    ann.quest = { kind: 'devil', until: Infinity, count: 0 };
    think(20);
    expect(calls()).toBe(0);
    bea.quest = { kind: 'devil', until: Infinity, count: 0 };
    think(CALL_WAIT + 2);
    expect([calls(), lastLine().text.startsWith('About 2 devils')]).toEqual([1, true]);
  });

  it('says nothing when a player speaks up first, and the others gather around that player', () => {
    const { sim, ai, ann, at, lead, warn, think } = setup();
    const captain = lead();
    warn();
    think(2);
    sim.say(ann, 'To the gate!');
    think(3);
    expect(sim.chats.some((c) => c.by === captain.id && c.text.includes('Everyone to'))).toBe(false);
    const brain = ai.brains[0];
    expect(brain.rally!.by).toBe(ann.id);
    ann.pos = add(at, v(15, 0));
    think(1);
    expect(brain.rally!.pos).toEqual(ann.pos);
  });

  it('but calls itself when that player is far away', () => {
    const { sim, ann, at, lead, warn, think, lastLine } = setup();
    const captain = lead();
    warn();
    ann.pos = add(at, v(120, 0));
    sim.say(ann, 'Good luck!');
    think(CALL_WAIT + 2);
    expect(lastLine().by).toBe(captain.id);
  });

  it('has armed AI players of the guild come and wait there, for a while', () => {
    const { sim, ai, bot, lead, warn, think } = setup();
    lead();
    const guards = [4, 6, 8, 10].map((dx) => bot('pack hunter', dx));
    for (const g of guards) g.carried = g.item = 'sword';
    warn();
    think(CALL_WAIT + 2);
    const brains = ai.brains.filter((b) => guards.includes(b.player));
    const { pos } = brains[0].rally!;
    sim.flares.length = 0;
    for (let t = 0; t < 20; t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    expect(guards.filter((g) => dist(g.pos, pos) < RALLY_NEAR + 2).length).toBeGreaterThanOrEqual(3);
    think(CALL_SECONDS);
    expect(brains.every((b) => !b.rally)).toBe(true);
  });
});
