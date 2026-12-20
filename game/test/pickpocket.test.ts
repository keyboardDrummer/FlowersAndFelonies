import { describe, expect, it } from 'vitest';
import { startPlaytest } from '../src/playtest';
import { QUIET_REGEN } from '../src/sim/boots';
import { add, dist, v } from '../src/sim/math';
import {
  Player,
  PlayerInput,
  SNEAK_SPEED,
  STEAL_COOLDOWN,
  STEAL_MAX,
  STEAL_MIN,
  STEAL_NOTICE_SECONDS,
  STEAL_SECONDS,
  Sim,
  emptyInput,
  loot,
} from '../src/sim/sim';
import { WALK_SPEED, staminaMax } from '../src/sim/skills';
import { World } from '../src/sim/world';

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
  const sim = new Sim(world, 5, { huntSpots: 1, shootSpots: 0, ballFields: 0, shops: 0, totems: { devil: 0, angel: 0, revive: 1, survival: 0, judge: 0 } });
  const victim = sim.addPlayer({ name: 'Vic', color: 0, skills: build, pos: OPEN });
  const thief = sim.addPlayer({ name: 'Tess', color: 0, skills: build, isHuman: true, pos: add(OPEN, v(0, -1.2)) });
  victim.facing = thief.facing = 0;
  victim.coins = 300;
  victim.prestige = 200;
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
  it('takes coins and Prestige from someone who does not see you, and they notice two seconds later', () => {
    const { sim, victim, thief } = setup();
    expect(sim.canSteal(thief)).toBe(true);
    hold(sim, STEAL_SECONDS - 0.2, { [thief.id]: grab });
    expect(sim.stealProgress(thief)).toBeGreaterThan(0.8);
    expect(thief.coins).toBe(0);
    hold(sim, 0.4, { [thief.id]: grab });
    expect([thief.coins, thief.prestige]).toEqual([loot(300), loot(200)]);
    expect([victim.coins, victim.prestige]).toEqual([300 - loot(300), 200 - loot(200)]);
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

  it('is not broken off by walking over a dropped weapon', () => {
    const { sim, thief } = setup();
    hold(sim, STEAL_SECONDS / 2, { [thief.id]: grab });
    sim.dropped.push({ id: 1, weapon: 'sword', pos: { ...thief.pos }, until: sim.time + 60 });
    hold(sim, STEAL_SECONDS / 2 + 0.2, { [thief.id]: grab });
    expect(thief.coins).toBe(loot(300));
    expect(thief.carried).toBeNull();
  });

  it('goes before hiding loot in a heist, and bots never do it', () => {
    const { sim, thief } = setup();
    const spot = sim.heists[0];
    spot.arena = { ...spot.arena, center: add(thief.pos, v(0, -12)), radius: 20 };
    sim.startHeist(spot, thief);
    spot.game!.bags[thief.id] = 2;
    expect(sim.heistAction(thief)?.kind).toBe('hide');
    thief.isHuman = false;
    hold(sim, 1, { [thief.id]: grab });
    expect(thief.steal).toBeNull();
    spot.game!.bags[thief.id] = 2;
    spot.game!.stashes.length = 0;
    thief.isHuman = true;
    hold(sim, DT, { [thief.id]: { sneak: true } });
    hold(sim, STEAL_SECONDS + 2, { [thief.id]: grab });
    expect(thief.coins).toBe(loot(300));
    // The same press does not go on to hide the loot.
    expect(spot.game!.stashes).toEqual([]);
    expect(spot.game!.bags[thief.id]).toBe(2);
  });

  it('cannot be done from a bike', () => {
    const { sim, thief } = setup();
    thief.ride = { bike: 1, seat: 'driver', phase: 'riding', start: 0, end: 0 };
    expect(sim.stealMark(thief)).toBeUndefined();
  });

  it('takes a share within bounds, and never more than there is', () => {
    expect(loot(-50)).toBe(0);
    expect(loot(4)).toBe(4);
    expect(loot(40)).toBe(STEAL_MIN);
    expect(loot(300)).toBe(30);
    expect(loot(10000)).toBe(STEAL_MAX);
    const { sim, victim, thief } = setup();
    victim.coins = 0;
    victim.prestige = -20;
    expect(sim.canSteal(thief)).toBe(false);
  });

  it('only quiet boots keep up with someone who walks', () => {
    for (const boots of ['runner', 'quiet'] as const) {
      const { sim, victim, thief } = setup();
      thief.boots = boots;
      const move = v(0, 1);
      hold(sim, STEAL_SECONDS + 0.3, { [thief.id]: { ...grab, move }, [victim.id]: { move } });
      expect(thief.coins > 0).toBe(boots === 'quiet');
    }
  });

  it('the playtest has bots to steal from and a cobbler', () => {
    const sim = new Sim(new World(11), 5, { huntSpots: 1, shootSpots: 0, totems: { devil: 0, angel: 0, revive: 1 }, shops: 0 });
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
