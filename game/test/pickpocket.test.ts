import { describe, expect, it } from 'vitest';
import { startPlaytest } from '../src/playtest';
import { AIDirector, BOT_TYPES } from '../src/sim/ai';
import { QUIET_REGEN } from '../src/sim/boots';
import {
  add,
  dist,
  heading,
  sub,
  v,
} from '../src/sim/math';
import {
  emptyInput,
  loot,
  Player,
  PlayerInput,
  Sim,
  SNEAK_SPEED,
  STEAL_ALERT_SECONDS,
  STEAL_CAUGHT_SECONDS,
  STEAL_COOLDOWN,
  STEAL_MAX,
  STEAL_MIN,
  STEAL_NOTICE_SECONDS,
  STEAL_SECONDS,
  THIEF_QUEST_SECONDS,
} from '../src/sim/sim';
import { staminaMax, WALK_SPEED } from '../src/sim/skills';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
/** Level, open ground toward +z. */
const OPEN = (() => {
  const s0 = world.spawnPoint;
  const clear = (c: { x: number; z: number }) => {
    for (let z = -4; z <= 60; z += 0.5) {
      const q = v(c.x, c.z + z);
      if (world.blocked(q) || world.obstaclesNear(q, 1.2).length || Math.abs(world.groundAt(q) - world.groundAt(c)) > 0.8) return false;
    }
    return true;
  };
  for (let r = 0; r < 300; r += 3)
    for (let a = 0; a < 24; a++) {
      const c = v(s0.x + r * Math.cos((a / 12) * Math.PI), s0.z + r * Math.sin((a / 12) * Math.PI));
      if (clear(c)) return c;
    }
  throw new Error('no open ground');
})();

/** A victim facing +z, and a thief sneaking right behind them, long enough to be out of mind. */
function setup() {
  const sim = new Sim(world, 5, { blooms: 0, shootSpots: 0, ballFields: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1, survival: 0, judge: 0 } });
  const victim = sim.addPlayer({ name: 'Vic', color: 0, skills: build, pos: OPEN });
  const thief = sim.addPlayer({ name: 'Tess', color: 0, skills: build, isHuman: true, pos: add(OPEN, v(0, -1.2)) });
  victim.facing = thief.facing = 0;
  victim.coins = 300;
  thief.quest = { kind: 'thief', until: 1e9, count: 0 };
  hold(sim, 2, { [thief.id]: { sneak: true } });
  return { sim, victim, thief };
}

/** Steps the game with these inputs held, per player id. */
function hold(sim: Sim, t: number, inputs: Record<number, Partial<PlayerInput>>) {
  for (let i = 0; i < Math.round(t / DT); i++) {
    for (const p of sim.players) p.input = { ...emptyInput(), ...inputs[p.id] };
    sim.step(DT);
  }
}
const grab = { sneak: true, interact: true };
const speed = (p: Player) => Math.hypot(p.vel.x, p.vel.z);

describe('pickpocketing', () => {
  it('takes coins from someone who does not see you, and they notice two seconds later', () => {
    const { sim, victim, thief } = setup();
    expect(sim.canSteal(thief)).toBe(true);
    hold(sim, STEAL_SECONDS - 0.2, { [thief.id]: grab });
    expect(sim.stealProgress(thief)).toBeGreaterThan(0.8);
    expect(thief.coins).toBe(0);
    hold(sim, 0.4, { [thief.id]: grab });
    expect(thief.coins).toBe(loot(300));
    expect(victim.coins).toBe(300 - loot(300));
    // The victim is told only later, and not who it was.
    const told = () => sim.events.find((e) => e.type === 'robbed');
    hold(sim, STEAL_NOTICE_SECONDS - 0.4, { [thief.id]: { sneak: true } });
    expect(told()).toBeUndefined();
    hold(sim, 0.4, { [thief.id]: { sneak: true } });
    expect(told()!.involves).toEqual([victim.id]);
    expect(told()!.text).toContain('Vic was stolen from!');
    expect(told()!.text).not.toContain('Tess');
    // Not again for a while.
    hold(sim, STEAL_SECONDS + 1, { [thief.id]: grab });
    expect(thief.coins).toBe(loot(300));
    hold(sim, STEAL_COOLDOWN, { [thief.id]: { sneak: true } });
    expect(sim.canSteal(thief)).toBe(true);
  });

  it('needs sneaking, the blind spot behind them, and not being spotted', () => {
    const { sim, victim, thief } = setup();
    hold(sim, STEAL_SECONDS + 1, { [thief.id]: { interact: true } }); // upright
    expect(thief.coins).toBe(0);
    hold(sim, 2, { [thief.id]: { sneak: true } });
    expect(sim.canSteal(thief)).toBe(true);
    victim.spotted[thief.id] = sim.time + 1;
    expect(sim.stealMark(thief)!.problem).not.toBeNull();
    delete victim.spotted[thief.id];
    victim.facing = Math.PI; // face to face
    expect(sim.stealMark(thief)).toBeUndefined();
  });

  it('breaks off when they turn around, or when you let go', () => {
    const { sim, victim, thief } = setup();
    hold(sim, STEAL_SECONDS - 0.5, { [thief.id]: grab });
    expect(thief.steal).not.toBeNull();
    hold(sim, DT, { [thief.id]: { sneak: true } });
    expect(thief.steal).toBeNull();
    hold(sim, STEAL_SECONDS - 0.5, { [thief.id]: grab });
    hold(sim, 1, { [thief.id]: grab, [victim.id]: { face: Math.PI } });
    expect(thief.steal).toBeNull();
    expect(thief.coins).toBe(0);
  });

  it('warns the victim near the end, and turning around then catches the thief', () => {
    const { sim, victim, thief } = setup();
    const events = (type: string) => sim.events.filter((e) => e.type === type);
    hold(sim, STEAL_SECONDS - STEAL_ALERT_SECONDS - 0.2, { [thief.id]: grab });
    expect(sim.feelsThief(victim)).toBe(false);
    hold(sim, 0.4, { [thief.id]: grab });
    expect(sim.feelsThief(victim)).toBe(true);
    expect(events('stealAlert')).toHaveLength(1);
    expect(events('stealAlert')[0].involves).toEqual([victim.id]);
    expect(events('stealAlert')[0].text).not.toContain('Tess');
    // A good second later is still in time.
    hold(sim, STEAL_ALERT_SECONDS - 0.5, { [thief.id]: grab });
    hold(sim, 0.2, { [thief.id]: grab, [victim.id]: { face: Math.PI } });
    expect(events('stealCaught')).toHaveLength(1);
    expect(thief.steal).toBeNull();
    expect(sim.feelsThief(victim)).toBe(false);
    expect(sim.canSeePlayer(victim, thief)).toBe(true);
    // Turning back does not let the thief go on, until the victim has lost sight of them.
    hold(sim, STEAL_CAUGHT_SECONDS - 1, { [thief.id]: grab, [victim.id]: { face: 0 } });
    expect(thief.coins).toBe(0);
    expect(events('stealAlert')).toHaveLength(1);
    hold(sim, STEAL_SECONDS + 1.5, { [thief.id]: grab, [victim.id]: { face: 0 } });
    expect(thief.coins).toBe(loot(300));
  });

  it('a bot that was caught leaves its victim alone', () => {
    const sim = new Sim(new World(7, undefined, zoneOf('warzone')), 1, { blooms: 0, mushrooms: 0, herds: 0, crowns: 0, storms: [], shootSpots: 0, ballFields: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1, survival: 0, judge: 0 } });
    sim.shacks.length = 0;
    const ai = new AIDirector(sim, 1);
    const at = sim.findTotemSpot();
    const victim = sim.addPlayer({ name: 'Vic', color: 0, skills: build, isHuman: true, pos: at });
    victim.coins = 300;
    const bot = sim.addPlayer({ name: 'Bot', color: 0, skills: build, pos: add(at, v(0, 10)) });
    bot.quest = { kind: 'thief', until: 1e9, count: 0 };
    ai.add(bot, BOT_TYPES['lone wolf']);
    let caught = 0;
    let face = 0;
    for (let t = 0; t < 60; t += DT) {
      ai.update(DT);
      if (sim.feelsThief(victim)) face = heading(sub(bot.pos, victim.pos));
      victim.input = { ...emptyInput(), face };
      sim.step(DT);
      caught = sim.events.filter((e) => e.type === 'stealCaught').length;
    }
    expect(caught).toBe(1);
    expect(victim.coins).toBe(300);
  });

  it('is not broken off by walking over a dropped weapon', () => {
    const { sim, thief } = setup();
    hold(sim, STEAL_SECONDS / 2, { [thief.id]: grab });
    sim.dropped.push({ id: 1, weapon: 'sword', pos: { ...thief.pos }, until: sim.time + 60, wearsOut: 0 });
    hold(sim, STEAL_SECONDS / 2 + 0.2, { [thief.id]: grab });
    expect(thief.coins).toBe(loot(300));
    expect(thief.carried).toBeNull();
  });

  it('is done by bots only when they mean to: they also hold E for other things', () => {
    const { sim, thief } = setup();
    thief.isHuman = false;
    hold(sim, STEAL_SECONDS + 1, { [thief.id]: grab });
    expect(thief.steal).toBeNull();
    expect(thief.coins).toBe(0);
    hold(sim, STEAL_SECONDS + 0.1, { [thief.id]: { ...grab, pickpocket: true } });
    expect(thief.coins).toBe(loot(300));
  });

  it('is allowed for a while with the quest of a thief totem', () => {
    const { sim, thief } = setup();
    thief.quest = null;
    // The totem gives it for a while, and moves elsewhere.
    sim.totems.push({ id: 99, kind: 'thief', pos: { ...thief.pos }, readyAt: 0, charges: 1 });
    hold(sim, 0.1, {});
    hold(sim, 0.1, { [thief.id]: { interact: true } });
    expect(thief.quest).toMatchObject({ kind: 'thief', count: 0 });
    expect(sim.totems.find((t) => t.id === 99)!.readyAt).toBeGreaterThan(sim.time);
    hold(sim, 2, { [thief.id]: { sneak: true } });
    hold(sim, STEAL_SECONDS + 0.2, { [thief.id]: grab });
    expect([thief.coins, thief.quest!.count]).toEqual([loot(300), loot(300)]);
    hold(sim, THIEF_QUEST_SECONDS, {});
    expect(thief.quest).toBeNull();
    expect(sim.isOutlaw(thief)).toBe(false);
  });

  it('takes the crate that someone carries, in place of their coins', () => {
    for (const quest of [true, false]) {
      const { sim, thief, victim } = setup();
      if (!quest) thief.quest = null;
      const c = { id: 1, goods: 'cheese' as const, town: 'A', from: -5, made: add(victim.pos, v(100, 0)), to: -6, pos: { ...victim.pos }, slot: null, carrier: victim.id, wagon: null, until: null };
      sim.crates.push(c);
      victim.crate = 1;
      hold(sim, STEAL_SECONDS + 0.2, { [thief.id]: grab });
      expect([victim.crate, thief.crate, c.carrier, victim.coins]).toEqual([null, 1, thief.id, 300]);
      expect(sim.isOutlaw(thief)).toBe(!quest);
    }
  });

  it('bots on that quest sneak up on someone from in front and rob them, and without it they do not', () => {
    const count: number[] = [];
    for (const [zone, quest] of [['average', false], ['average', true], ['warzone', true]] as const) {
      let robbed = 0;
      for (const seed of [1, 2, 3, 4]) {
        const sim = new Sim(new World(7, undefined, zoneOf(zone)), seed, { blooms: 0, mushrooms: 0, herds: 0, crowns: 0, storms: [], shootSpots: 0, ballFields: 0, golf: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1, survival: 0, judge: 0 } });
        sim.shacks.length = 0;
        const ai = new AIDirector(sim, seed);
        const at = sim.findTotemSpot();
        const victim = sim.addPlayer({ name: 'Vic', color: 0, skills: build, isHuman: true, pos: at });
        victim.coins = 300;
        const bot = sim.addPlayer({ name: 'Bot', color: 0, skills: build, pos: add(at, v(0, 10)) });
        if (quest) bot.quest = { kind: 'thief', until: 1e9, count: 0 };
        ai.add(bot, BOT_TYPES['lone wolf']);
        for (let t = 0; t < 40 && !bot.coins; t += DT) {
          ai.update(DT);
          victim.input = emptyInput();
          sim.step(DT);
        }
        if (bot.coins) {
          robbed++;
          expect(bot.coins).toBe(loot(300, zone === 'warzone' ? 2 : 1));
          expect(victim.coins + bot.coins).toBe(300);
        }
      }
      count.push(robbed);
    }
    expect(count[0]).toBe(0);
    expect(count[1]).toBeGreaterThanOrEqual(3);
    expect(count[2]).toBeGreaterThanOrEqual(3);
  });

  it('cannot be done from a bike', () => {
    const { sim, thief } = setup();
    thief.ride = { vehicle: 1, seat: 'driver', phase: 'riding', start: 0, end: 0 };
    expect(sim.stealMark(thief)).toBeUndefined();
  });

  it('takes a share within bounds, and never more than there is', () => {
    expect(loot(-50)).toBe(0);
    expect(loot(4)).toBe(4);
    expect(loot(40)).toBe(STEAL_MIN);
    expect(loot(300)).toBe(60);
    expect(loot(10000)).toBe(STEAL_MAX);
    const { sim, victim, thief } = setup();
    victim.coins = -20;
    expect(sim.canSteal(thief)).toBe(false);
  });

  it('only quiet boots keep up with someone who walks', () => {
    for (const boots of ['runner', 'quiet'] as const) {
      const { sim, victim, thief } = setup();
      thief.boots = boots;
      thief.bootsUntil = 1e9;
      thief.stamina = staminaMax(build);
      const move = v(0, 1);
      hold(sim, STEAL_SECONDS + 0.3, { [thief.id]: { ...grab, move }, [victim.id]: { move } });
      expect(thief.coins > 0).toBe(boots === 'quiet');
    }
  });

  it('the playtest has bots to steal from and a cobbler', () => {
    const sim = new Sim(new World(11), 5, { blooms: 1, shootSpots: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1 } });
    const test = startPlaytest('pickpocket', sim, { humanName: 'Me', humanSkills: build, humanTag: null });
    expect(sim.shacks.map((s) => s.kind)).toEqual(['boots']);
    expect(dist(sim.shacks[0].pos, test.me.pos)).toBeLessThan(15);
    for (let t = 0; t < 20; t += DT) {
      test.step(DT);
      sim.step(DT);
      for (const p of sim.players) if (p !== test.me) expect(p.sneaking).toBe(false);
    }
  });
});

describe('quiet boots', () => {
  it('sneak at walking speed while stamina lasts; it comes back only when not sneaking', () => {
    const { sim, thief } = setup();
    sim.removePlayer(1);
    thief.boots = 'quiet';
    thief.bootsUntil = 1e9;
    thief.stamina = staminaMax(build);
    const move = v(0, 1);
    hold(sim, 1, { [thief.id]: { sneak: true, move } });
    expect(speed(thief)).toBeGreaterThan(WALK_SPEED * 0.88); // (a gentle slope; a sneaker does 0.8)
    expect(thief.hideWidth).not.toBeNull();
    const left = thief.stamina;
    expect(left).toBeLessThan(staminaMax(build));
    hold(sim, 2, { [thief.id]: { sneak: true } }); // lying still, but still sneaking
    expect(thief.stamina).toBeCloseTo(left, 5);
    hold(sim, 1, { [thief.id]: { move } }); // walking upright
    expect(thief.stamina).toBeCloseTo(Math.min(staminaMax(build), left + QUIET_REGEN), 1);
    // Out of stamina: as slow as any sneaker.
    thief.stamina = 0.1;
    hold(sim, 1.5, { [thief.id]: { sneak: true, move } });
    expect(thief.stamina).toBe(0);
    expect(speed(thief)).toBeLessThan(WALK_SPEED * SNEAK_SPEED * 1.1);
    expect(thief.sneaking).toBe(true);
  });
});
