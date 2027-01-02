import { describe, expect, it } from 'vitest';
import { add, dist, v } from '../src/sim/math';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import {
  BIKE_OFF_SECONDS,
  BIKE_ON_SECONDS,
  BIKE_PRICE,
  BIKE_SECONDS,
  BIKE_TOP,
} from '../src/sim/bike';
import { sprintSpeed } from '../src/sim/skills';
import { shackEarned } from '../src/sim/shacks';
import { World } from '../src/sim/world';
import { Guest, InputPump, makeSnapshot } from '../src/net';
import { diff, patch, toWire } from '../src/sync';
import { startPlaytest } from '../src/playtest';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 60;
/** Level, open ground with nothing in the way for a while toward +z. */
const OPEN = (() => {
  const s0 = world.spawnPoint;
  const clear = (c: { x: number; z: number }) => {
    for (let z = -3; z <= 45; z += 0.5)
      for (const x of [-2, 0, 2]) {
        const q = v(c.x + x, c.z + z);
        if (world.blocked(q) || world.obstaclesNear(q, 1).length || Math.abs(world.groundAt(q) - world.groundAt(c)) > 0.8) return false;
      }
    return true;
  };
  for (let r = 0; r < 200; r += 2)
    for (let a = 0; a < 16; a += 0.25) {
      const c = v(s0.x + r * Math.cos((a / 8) * Math.PI), s0.z + r * Math.sin((a / 8) * Math.PI));
      if (clear(c)) return c;
    }
  throw new Error('no open ground');
})();

const newSim = () =>
  new Sim(world, 5, { blooms: 0, shootSpots: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 1, survival: 0, judge: 0 } });
const join = (sim: Sim, name: string, at = OPEN): Player => sim.addPlayer({ name, color: 0, skills: build, pos: { ...at } });
/** Steps the game with these inputs held; one-shot inputs are cleared by the sim after the first step. */
function run(sim: Sim, seconds: number, inputs: [Player, Partial<PlayerInput>][] = []) {
  for (const p of sim.players) p.input = emptyInput();
  for (const [p, i] of inputs) p.input = { ...emptyInput(), ...i };
  for (let t = 0; t < seconds - 1e-6; t += DT) sim.step(DT);
}
const getOn = (sim: Sim, p: Player) => run(sim, BIKE_ON_SECONDS + 0.05, [[p, { mount: true }]]);
const getOff = (sim: Sim, p: Player) => run(sim, BIKE_OFF_SECONDS + 0.05, [[p, { mount: true }]]);
const FORWARD = { move: v(0, 1) };

function withBike() {
  const sim = newSim();
  const a = join(sim, 'A');
  const b = join(sim, 'B', add(OPEN, v(1.2, -1.2)));
  const bike = sim.addBike(add(OPEN, v(0.5, 0)), 0, a.id);
  return { sim, a, b, bike };
}

describe('the bike', () => {
  it('is bought at a vehicle shop, whose builder gets a share, and stands next to the buyer', () => {
    const sim = newSim();
    const p = join(sim, 'A', add(OPEN, v(2, 0)));
    const builder = join(sim, 'B', add(OPEN, v(0, 20)));
    sim.placeShack('vehicles', OPEN, 0, builder);
    run(sim, DT, [[p, { buyVehicle: 'bike' }]]);
    expect(sim.bikes).toHaveLength(0); // no coins
    p.coins = BIKE_PRICE + 5;
    run(sim, DT, [[p, { buyVehicle: 'bike' }]]);
    expect(p.coins).toBe(5);
    expect(builder.coins).toBe(shackEarned('vehicles', BIKE_PRICE));
    expect(sim.bikes).toHaveLength(1);
    expect(sim.boardable(p)?.seat).toBe('driver');
    getOn(sim, p);
    expect(sim.shackAt(p)).toBeUndefined();
  });

  it('takes a little time to get on and off', () => {
    const { sim, a } = withBike();
    run(sim, BIKE_ON_SECONDS * 0.8, [[a, { mount: true }]]);
    expect(a.ride?.phase).toBe('on');
    run(sim, BIKE_ON_SECONDS * 0.3);
    expect(a.ride?.phase).toBe('riding');
    run(sim, BIKE_OFF_SECONDS * 0.7, [[a, { mount: true }]]);
    expect(a.ride?.phase).toBe('off');
    run(sim, BIKE_OFF_SECONDS * 0.5);
    expect(a.ride).toBeNull();
  });

  it('is faster than a sprint', () => {
    const { sim, a, bike } = withBike();
    getOn(sim, a);
    const from = { ...a.pos };
    run(sim, 4, [[a, FORWARD]]);
    expect(dist(from, a.pos)).toBeGreaterThan(4 * sprintSpeed(build) * 0.65);
    expect(bike.speed).toBeGreaterThan(sprintSpeed(build));
    expect(bike.speed).toBeLessThanOrEqual(BIKE_TOP);
    expect(dist(bike.pos, a.pos)).toBeLessThan(0.01);
  });

  it('keeps the driver from attacking, also while getting on and off', () => {
    const { sim, a, b } = withBike();
    a.item = a.carried = 'sword';
    run(sim, 0.5, [[a, { mount: true, use: true }]]);
    expect(a.action).toBeNull();
    run(sim, 0.6);
    run(sim, 0.5, [[a, { use: true, aim: Math.PI }]]);
    expect(a.action).toBeNull();
    run(sim, 0.4, [[a, { mount: true, use: true }]]);
    expect(a.action).toBeNull();
    run(sim, 0.5);
    run(sim, DT, [[a, { use: true }]]);
    expect(a.action).not.toBeNull();
    expect(b.ghost).toBe(false);
  });

  it('stays where you get off, and someone else can steal it', () => {
    const { sim, a, b, bike } = withBike();
    getOn(sim, a);
    getOff(sim, a);
    expect(sim.bikes).toContain(bike);
    const at = { ...bike.pos };
    run(sim, 1, [[a, { move: v(-1, 0) }]]);
    expect(dist(bike.pos, at)).toBe(0);
    getOn(sim, b);
    expect(b.ride).toMatchObject({ vehicle: bike.id, seat: 'driver' });
    run(sim, 2, [[b, FORWARD]]);
    expect(dist(bike.pos, at)).toBeGreaterThan(5);
    expect(dist(bike.pos, b.pos)).toBeLessThan(0.01);
  });

  it('carries one passenger, who can attack others but not the driver', () => {
    const { sim, a, b, bike } = withBike();
    const c = join(sim, 'C', add(OPEN, v(-1, 0.5)));
    getOn(sim, a);
    getOn(sim, b);
    expect(b.ride).toMatchObject({ seat: 'passenger', phase: 'riding' });
    expect(sim.boardable(c)).toBeUndefined(); // full
    run(sim, 2, [[a, FORWARD]]);
    expect(dist(b.pos, bike.pos)).toBeLessThan(0.7);
    b.item = b.carried = 'sword';
    // Swings forward, right through the driver, and then at someone beside the bike.
    run(sim, 0.5, [[b, { use: true, aim: 0, face: 0 }]]);
    expect(a.ghost).toBe(false);
    run(sim, 2);
    c.pos = add(b.pos, v(1.5, 0));
    run(sim, 0.6, [[b, { use: true, aim: Math.PI / 2, face: Math.PI / 2 }]]);
    expect(c.ghost).toBe(true);
    expect(a.ghost).toBe(false);
  });

  it("lets the passenger's arrows pass the driver", () => {
    const { sim, a, b } = withBike();
    const c = join(sim, 'C', add(OPEN, v(0.5, 14)));
    getOn(sim, a);
    getOn(sim, b);
    b.item = b.carried = 'bow';
    run(sim, 2.5, [[b, { use: true, aim: 0, face: 0, aimDist: dist(b.pos, c.pos) }]]);
    expect(a.ghost).toBe(false);
    expect(c.ghost).toBe(true);
  });

  it('does not let anyone hop on while it rides', () => {
    const { sim, a, b, bike } = withBike();
    getOn(sim, a);
    run(sim, 1.5, [[a, FORWARD]]);
    b.pos = add(bike.pos, v(0.8, 0));
    run(sim, DT, [[a, FORWARD], [b, { mount: true }]]);
    expect(b.ride).toBeNull();
  });

  it('is left behind when its driver is killed, with the passenger on it', () => {
    const { sim, a, b, bike } = withBike();
    const c = join(sim, 'C', add(OPEN, v(1.5, 1.2)));
    getOn(sim, a);
    getOn(sim, b);
    c.item = c.carried = 'sword';
    c.pos = add(a.pos, v(0, 1.8));
    run(sim, 0.5, [[c, { use: true, aim: Math.PI, face: Math.PI }]]);
    expect(a.ghost).toBe(true);
    expect(a.ride).toBeNull();
    expect(sim.rider(bike, 'driver')).toBeUndefined();
    expect(bike.speed).toBe(0);
  });

  it('falls apart after a while, also under its riders', () => {
    const { sim, a, b } = withBike();
    getOn(sim, a);
    getOn(sim, b);
    run(sim, BIKE_SECONDS - 4);
    expect(sim.bikes).toHaveLength(1);
    run(sim, 2.5);
    expect(sim.bikes).toHaveLength(0);
    expect(a.ride).toBeNull();
    expect(b.ride).toBeNull();
    const z = a.pos.z;
    run(sim, 1, [[a, FORWARD]]);
    expect(a.pos.z).toBeGreaterThan(z + 2);
  });

  it('reaches guests, and goes away there too', () => {
    const { sim, a, bike } = withBike();
    const there = new Sim(world, 5, { blooms: 0, shootSpots: 0 });
    const guest = new Guest();
    const before = toWire({ ...makeSnapshot(sim) });
    guest.apply(there, before as never);
    getOn(sim, a);
    run(sim, 1, [[a, FORWARD]]);
    const now = toWire({ ...makeSnapshot(sim) });
    patch(before, diff(before, now));
    guest.apply(there, before as never);
    expect(there.bikes[0]).toMatchObject({ id: bike.id });
    expect(there.rider(there.bikes[0], 'driver')?.id).toBe(a.id);
    const taken = new Sim(world, 5, { blooms: 0, shootSpots: 0 });
    guest.apply(taken, before as never);
    taken.resumeAsHost(undefined);
    expect(taken.addBike(OPEN, 0, 1).id).toBeGreaterThan(bike.id);
    sim.bikes.length = 0;
    run(sim, DT);
    guest.apply(there, toWire({ ...makeSnapshot(sim) }) as never);
    expect(there.bikes).toHaveLength(0);
    expect(there.player(a.id)!.ride).toBeNull();
  });

  it('sends a press of X once, also between two network messages', () => {
    const sent: PlayerInput[] = [];
    const pump = new InputPump((i) => sent.push(i));
    pump.push(emptyInput(), DT);
    pump.push({ ...emptyInput(), mount: true, buyVehicle: 'bike' }, DT);
    for (let i = 0; i < 4; i++) pump.push(emptyInput(), DT);
    expect(sent.filter((i) => i.mount)).toHaveLength(1);
    expect(sent.filter((i) => i.buyVehicle)).toHaveLength(1);
  });

  it('has a playtest where an archer hops on the back and shoots', () => {
    const sim = new Sim(new World(11), 5, { blooms: 1, shootSpots: 0 });
    const test = startPlaytest('bike', sim, { humanName: 'Me', humanSkills: build, humanTag: null });
    const go = (s: number, i: Partial<PlayerInput> = {}) => {
      test.me.input = { ...emptyInput(), ...i };
      for (let t = 0; t < s; t += DT) {
        test.step(DT);
        sim.step(DT);
      }
    };
    go(0.1);
    test.me.pos = add(sim.bikes[0].pos, v(0.5, 0));
    go(8, { mount: true });
    expect(test.me.ride?.phase).toBe('riding');
    expect(sim.rider(sim.bikes[0], 'passenger')).toBeDefined();
    go(6);
    expect(sim.events.some((e) => e.type === 'shoot')).toBe(true);
  });
});
