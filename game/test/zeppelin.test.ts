import { describe, expect, it } from 'vitest';
import {
  add,
  dist,
  heading,
  sub,
  v,
} from '../src/sim/math';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { shackEarned } from '../src/sim/shacks';
import {
  HULL_UP,
  insideZeppelin,
  onDeck,
  PLACES,
  ZEPPELIN_HEIGHT,
  ZEPPELIN_HP,
  ZEPPELIN_LADDER_SECONDS,
  ZEPPELIN_LIGHTNING,
  ZEPPELIN_PRICE,
  ZEPPELIN_SECONDS,
  ZEPPELIN_TOP,
  zeppelinOnLine,
} from '../src/sim/zeppelin';
import { World } from '../src/sim/world';
import { AIDirector } from '../src/sim/ai';
import {
  Guest,
  InputPump,
  makeSnapshot,
  sanitizeInput,
} from '../src/net';
import { toWire } from '../src/sync';
import { startPlaytest } from '../src/playtest';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 60;
const NONE = { blooms: 0, shootSpots: 0, ballFields: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1, survival: 0, judge: 0 } };
/** Open, dry and fairly level for 25 m around. */
const OPEN = (() => {
  for (let x = -160; x < 160; x += 3)
    for (let z = -160; z < 160; z += 3) {
      const c = v(x, z);
      let ok = !world.obstaclesNear(c, 9).length;
      for (let r = 2; ok && r <= 24; r += 2) for (let a = 0; a < 12; a++) {
        const q = add(c, v(r * Math.cos(a * 0.52), r * Math.sin(a * 0.52)));
        if (world.blocked(q) || Math.abs(world.groundAt(q) - world.groundAt(c)) > 2) ok = false;
      }
      if (ok) return c;
    }
  throw new Error('no open ground');
})();
const WATER = (() => {
  for (let x = -120; x < 120; x += 1) for (let z = -120; z < 120; z += 1) if (world.blocked(v(x, z))) return v(x, z);
  throw new Error('no water');
})();

function run(sim: Sim, seconds: number, inputs: [Player, Partial<PlayerInput>][] = []) {
  for (const p of sim.players) p.input = emptyInput();
  for (const [p, i] of inputs) p.input = { ...emptyInput(), ...i };
  for (let t = 0; t < seconds - 1e-6; t += DT) sim.step(DT);
}
const climb = (sim: Sim, ...ps: Player[]) => run(sim, ZEPPELIN_LADDER_SECONDS + 0.05, ps.map((p) => [p, { mount: true }]));
const FORWARD = { move: v(0, 1) };

function setup(n = 1) {
  const sim = new Sim(world, 5, NONE);
  const crew = Array.from({ length: n }, (_, i) => sim.addPlayer({ name: `P${i}`, color: 0, skills: build, pos: add(OPEN, v(i * 0.95 - 1, i % 2)) }));
  const z = sim.addZeppelin(OPEN, 0, crew[0]);
  return { sim, crew, z };
}

describe('the zeppelin', () => {
  it('is bought at a vehicle shop, for a fortune, and hangs overhead', () => {
    const { sim } = setup();
    sim.zeppelins.length = 0;
    const [p] = sim.players;
    const builder = sim.addPlayer({ name: 'B', color: 0, skills: build, pos: add(OPEN, v(0, 20)) });
    const shop = sim.placeShack('vehicles', add(OPEN, v(2, 0)), 0, builder);
    p.coins = ZEPPELIN_PRICE - 1;
    run(sim, DT, [[p, { buyVehicle: 'zeppelin' }]]);
    expect(sim.zeppelins).toHaveLength(0);
    p.coins = ZEPPELIN_PRICE + 7;
    run(sim, DT, [[p, { buyVehicle: 'zeppelin' }]]);
    expect(p.coins).toBe(7);
    expect(sim.zeppelins).toHaveLength(1);
    expect(sim.zeppelins[0]).toMatchObject({ owner: p.id, ownerName: 'P0' });
    expect(builder.coins).toBe(shackEarned('vehicles', ZEPPELIN_PRICE));
    expect(shop.kind).toBe('vehicles');
    expect(sim.boardableZeppelin(p)?.seat).toBe('driver');
  });

  it('takes four, no more; the first aboard steers', () => {
    const { sim, crew, z } = setup(5);
    climb(sim, crew[1]);
    expect(crew[1].ride).toMatchObject({ seat: 'driver', phase: 'riding' });
    climb(sim, crew[0], crew[2], crew[3], crew[4]);
    expect(sim.crew(z)).toHaveLength(4);
    expect(crew[4].ride).toBeNull();
    expect(new Set(sim.crew(z).map((p) => p.ride!.place)).size).toBe(4);
    // The owner is a passenger here, and cannot steer.
    run(sim, 3, [[crew[0], FORWARD]]);
    expect(z.speed).toBe(0);
    run(sim, 8, [[crew[1], FORWARD]]);
    expect(z.speed).toBeGreaterThan(ZEPPELIN_TOP * 0.9);
    expect(z.speed).toBeLessThanOrEqual(ZEPPELIN_TOP);
    expect(dist(z.pos, OPEN)).toBeGreaterThan(20);
    for (const p of sim.crew(z)) {
      expect(dist(p.pos, z.pos)).toBeLessThan(2.4);
      expect(sim.footing(p)).toBe(z.y);
    }
    // Let go: it comes to a halt.
    run(sim, 4);
    expect(z.speed).toBe(0);
  });

  it('flies over water, where nobody can climb down, and stays above the ground', () => {
    const { sim, crew, z } = setup();
    climb(sim, crew[0]);
    const dir = sub(WATER, OPEN);
    const to = heading(dir);
    for (let t = 0; t < 90 && !world.blocked(z.pos); t += 0.25) {
      run(sim, 0.25, [[crew[0], { move: v(Math.sin(to), Math.cos(to)) }]]);
      expect(z.y - world.groundAt(z.pos)).toBeGreaterThan(ZEPPELIN_HEIGHT - 4);
    }
    expect(world.blocked(z.pos)).toBe(true);
    z.speed = 0;
    run(sim, 0.1, [[crew[0], { mount: true }]]);
    expect(crew[0].ride?.phase).toBe('riding');
  });

  it('hands the wheel to whoever is aboard longest', () => {
    const { sim, crew } = setup(3);
    climb(sim, crew[0]);
    climb(sim, crew[2]);
    climb(sim, crew[1]);
    climb(sim, crew[0]);
    expect(crew[0].ride).toBeNull();
    expect(world.blocked(crew[0].pos)).toBe(false);
    expect(crew[2].ride?.seat).toBe('driver');
    expect(crew[1].ride?.seat).toBe('passenger');
  });

  it('lets passengers shoot, but not the pilot, and no blades', () => {
    const { sim, crew } = setup(2);
    const [pilot, archer] = crew;
    climb(sim, pilot);
    climb(sim, archer);
    const foe = sim.addPlayer({ name: 'F', color: 0, skills: build, pos: add(OPEN, v(0, 14)) });
    for (const p of crew) p.item = p.carried = 'bow';
    const at = { use: true, aim: heading(sub(foe.pos, archer.pos)), aimDist: dist(foe.pos, archer.pos) };
    run(sim, 1, [[pilot, at]]);
    expect(sim.arrows).toHaveLength(0);
    expect(pilot.action).toBeNull();
    archer.item = archer.carried = 'sword';
    run(sim, 0.5, [[archer, at]]);
    expect(sim.events.some((e) => e.type === 'swing')).toBe(false);
    archer.item = archer.carried = 'bow';
    run(sim, 3, [[archer, { ...at, aim: heading(sub(foe.pos, archer.pos)) }]]);
    expect(foe.ghost).toBe(true);
    expect(pilot.ghost).toBe(false);
  });

  it('is out of reach of blades and thieves below', () => {
    const { sim, crew, z } = setup(1);
    climb(sim, crew[0]);
    crew[0].coins = 500;
    const foe = sim.addPlayer({ name: 'F', color: 0, skills: build, pos: add(z.pos, v(0, 0.3)) });
    foe.item = foe.carried = 'sword';
    run(sim, 1, [[foe, { use: true, aim: 0, face: 0 }]]);
    expect(crew[0].ghost).toBe(false);
    run(sim, 1, [[foe, { sneak: true }]]);
    expect(sim.stealMark(foe)).toBeUndefined();
  });

  /** Someone on the ground shoots at the zeppelin, at this height above its deck. */
  const shootAt = (sim: Sim, from: Player, at: { x: number; z: number }, y: number, seconds = 2.5) =>
    run(sim, seconds, [[from, { use: true, aim: heading(sub(at, from.pos)), aimDist: dist(at, from.pos), aimY: y }]]);

  it('comes down after enough arrows, and those aboard live', () => {
    const { sim, crew, z } = setup(2);
    climb(sim, crew[0]);
    climb(sim, crew[1]);
    const foe = sim.addPlayer({ name: 'F', color: 0, skills: build, pos: add(OPEN, v(15, 0)) });
    foe.item = foe.carried = 'bow';
    shootAt(sim, foe, z.pos, z.y + HULL_UP);
    expect(z.hp).toBe(ZEPPELIN_HP - 1);
    foe.item = 'slingshot';
    shootAt(sim, foe, z.pos, z.y + HULL_UP);
    expect(z.hp).toBe(ZEPPELIN_HP - 1);
    foe.item = foe.carried = 'bow';
    z.hp = 1;
    shootAt(sim, foe, z.pos, z.y + HULL_UP, 1.5);
    expect(sim.zeppelins).toHaveLength(0);
    run(sim, 3);
    for (const p of crew) {
      expect(p.ride).toBeNull();
      expect(p.ghost).toBe(false);
      expect(p.jumpY).toBe(0);
      expect(world.blocked(p.pos)).toBe(false);
    }
  });

  it('does not shield who stands above the rail', () => {
    const { sim, crew, z } = setup(1);
    climb(sim, crew[0]);
    const foe = sim.addPlayer({ name: 'F', color: 0, skills: build, pos: add(OPEN, v(18, 1.5)) });
    foe.item = foe.carried = 'bow';
    shootAt(sim, foe, crew[0].pos, z.y + 1.65);
    expect(crew[0].ghost).toBe(true);
    expect(crew[0].ride).toBeNull();
    expect(world.blocked(crew[0].pos)).toBe(false);
    expect(sim.zeppelins).toContain(z);
  });

  it('comes down after half an hour', () => {
    const { sim, crew, z } = setup(1);
    climb(sim, crew[0]);
    z.until = sim.time + 1;
    expect(ZEPPELIN_SECONDS).toBe(1800);
    run(sim, 1.1);
    expect(sim.zeppelins).toHaveLength(0);
    expect(crew[0].ride).toBeNull();
  });

  it('takes a bolt of lightning for those aboard', () => {
    const { sim, crew, z } = setup(1);
    climb(sim, crew[0]);
    (sim as unknown as { lightning(at: { x: number; z: number }): void }).lightning(z.pos);
    expect(crew[0].ghost).toBe(false);
    expect(z.hp).toBe(ZEPPELIN_HP - ZEPPELIN_LIGHTNING);
  });

  it('takes no survivors aboard', () => {
    const { sim, crew } = setup(1);
    crew[0].quest = { kind: 'survival', until: sim.time + 100, count: 0, group: 'g' };
    expect(sim.boardableZeppelin(crew[0])).toBeUndefined();
  });

  it('knows its own shape, and what is on a line of aim', () => {
    const { z } = setup(1);
    z.heading = 0.7;
    expect(insideZeppelin(z, onDeck(z, v(0, 6)), z.y + HULL_UP)).toBe(true);
    expect(insideZeppelin(z, onDeck(z, v(6, 0)), z.y + HULL_UP)).toBe(false);
    for (const p of PLACES) {
      expect(insideZeppelin(z, onDeck(z, p), z.y + 0.5)).toBe(true);
      expect(insideZeppelin(z, onDeck(z, p), z.y + 1.4)).toBe(false);
    }
    const from = add(z.pos, v(0, -20));
    const y = z.y - ZEPPELIN_HEIGHT;
    const tilt = Math.atan2(HULL_UP + ZEPPELIN_HEIGHT, 20);
    expect(zeppelinOnLine([z], from, y, 0, tilt, 40)!.d).toBeGreaterThan(12);
    expect(zeppelinOnLine([z], from, y, 0, 0, 40)).toBeUndefined();
    expect(zeppelinOnLine([z], from, y, Math.PI, tilt, 40)).toBeUndefined();
  });

  it('is shot at by a bot with a bow who is after someone aboard', () => {
    const { sim, crew, z } = setup(1);
    climb(sim, crew[0]);
    const bot = sim.addPlayer({ name: 'Bot', color: 0, skills: build, pos: add(OPEN, v(16, 0)) });
    const ai = new AIDirector(sim, 3);
    ai.add(bot, { aggression: 0.8, teamwork: 0.2, creativity: 0 });
    bot.item = bot.carried = 'bow';
    bot.carriedUntil = 1e9;
    bot.quest = { kind: 'devil', until: sim.time + 60, count: 0 };
    crew[0].coins = 500; // worth killing
    crew[0].input = emptyInput();
    for (let t = 0; t < 30 && !crew[0].ghost && z.hp === ZEPPELIN_HP; t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    expect(crew[0].ghost || z.hp < ZEPPELIN_HP).toBe(true);
  });

  it('reaches guests, who can take over as host', () => {
    const { sim, crew, z } = setup(1);
    const there = new Sim(world, 5, NONE);
    const guest = new Guest();
    guest.apply(there, toWire({ ...makeSnapshot(sim) }) as never);
    climb(sim, crew[0]);
    run(sim, 6, [[crew[0], FORWARD]]);
    guest.apply(there, toWire({ ...makeSnapshot(sim) }) as never);
    for (let i = 0; i < 30; i++) guest.smooth(there, DT);
    expect(dist(there.zeppelins[0].pos, z.pos)).toBeLessThan(5);
    guest.snapToTargets(there);
    expect(there.crew(there.zeppelins[0]).map((p) => p.id)).toEqual([crew[0].id]);
    there.resumeAsHost(undefined);
    expect(there.addBike(OPEN, 0, 1).id).toBeGreaterThan(z.id);
    sim.zeppelins.length = 0;
    guest.apply(there, toWire({ ...makeSnapshot(sim) }) as never);
    expect(there.zeppelins).toHaveLength(0);
  });

  it('is ordered over the network once, and nothing else is', () => {
    const sent: PlayerInput[] = [];
    const pump = new InputPump((i) => sent.push(i));
    pump.push(emptyInput(), DT);
    pump.push({ ...emptyInput(), buyVehicle: 'zeppelin' }, DT);
    for (let i = 0; i < 4; i++) pump.push(emptyInput(), DT);
    expect(sent.filter((i) => i.buyVehicle)).toHaveLength(1);
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), buyVehicle: 'zeppelin' }).buyVehicle).toBe('zeppelin');
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), buyVehicle: 'tank' as never }).buyVehicle).toBeUndefined();
  });

  it('has a playtest where friends climb aboard and shoot, and are shot at', () => {
    const sim = new Sim(new World(11), 5, { blooms: 1, shootSpots: 0 });
    const test = startPlaytest('zeppelin', sim, { humanName: 'Me', humanSkills: build, humanTag: null });
    const go = (s: number, i: Partial<PlayerInput> = {}) => {
      test.me.input = { ...emptyInput(), ...i };
      for (let t = 0; t < s; t += DT) {
        test.step(DT);
        sim.step(DT);
      }
    };
    expect(sim.shacks.some((s) => s.kind === 'vehicles')).toBe(true);
    go(0.1);
    const z = sim.zeppelins[0];
    go(10, { mount: true });
    expect(test.me.ride).toMatchObject({ seat: 'driver', phase: 'riding' });
    expect(sim.crew(z).length).toBeGreaterThan(1);
    go(25);
    expect(sim.events.some((e) => e.type === 'shoot' && sim.crew(z).some((p) => p.id === e.involves[0]))).toBe(true);
    expect(z.hp).toBeLessThan(ZEPPELIN_HP);
  });
});
