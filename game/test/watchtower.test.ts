import { describe, expect, it } from 'vitest';
import { makeSnapshot, sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { deerSightRange } from '../src/sim/herding';
import {
  add,
  dist,
  fromHeading,
  heading,
  scale,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import {
  FLARE_SECONDS,
  HORN_EVERY,
  SPY_HALF,
  SPY_RANGE,
  TOWER_DECK,
  TOWER_LADDER_SECONDS,
  TOWER_PLACES,
} from '../src/sim/shacks';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';

const world = new World(7);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function setup() {
  const sim = new Sim(world, 5, { blooms: 0, shootSpots: 0, crowns: 0, storms: [] });
  const at = sim.findTotemSpot();
  const player = (name: string, dx: number) => sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(at, v(dx, 0)) });
  const [ann, bea, cas] = [player('Ann', 1.9), player('Bea', -1.9), player('Cas', 2.3)];
  const tower = sim.placeShack('watchtower', at, 0, ann);
  return { sim, tower, ann, bea, cas };
}
function press(sim: Sim, p: Player, i: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...i };
  sim.step(DT);
  p.input = emptyInput();
}
function run(sim: Sim, seconds: number) {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
}
function climb(sim: Sim, p: Player) {
  press(sim, p, { mount: true });
  run(sim, TOWER_LADDER_SECONDS + 0.2);
}
/** Up, with the binoculars pointed at this spot. */
function spyOn(sim: Sim, p: Player, at: Vec2) {
  climb(sim, p);
  press(sim, p, { spy: true, face: heading(sub(at, p.pos)) });
}

describe('a watchtower', () => {
  it('is climbed by whoever is at its foot, as long as there is room', () => {
    const { sim, tower, ann, bea, cas } = setup();
    climb(sim, bea);
    expect(sim.onLookout(bea)).toBe(true);
    expect(sim.footing(bea)).toBeCloseTo(world.groundAt(tower.pos) + TOWER_DECK);
    climb(sim, ann);
    expect(sim.onLookout(ann)).toBe(true);
    expect(dist(ann.pos, bea.pos)).toBeGreaterThan(1);
    expect(TOWER_PLACES.length).toBe(2);
    climb(sim, cas);
    expect(cas.ride).toBeNull();
    climb(sim, bea);
    expect(bea.ride).toBeNull();
    expect(world.blocked(bea.pos)).toBe(false);
    climb(sim, cas);
    expect(sim.onLookout(cas)).toBe(true);
  });

  it('drops who is on it to the ground, alive, when it is brought down', () => {
    const { sim, tower, ann } = setup();
    climb(sim, ann);
    for (let i = 0; i < 3; i++) sim.hitShack(tower, undefined, 'axe');
    expect(sim.shacks).not.toContain(tower);
    run(sim, DT * 2);
    expect(ann.ride).toBeNull();
    expect(ann.jumpY).toBeGreaterThan(5);
    run(sim, 4);
    expect([ann.jumpY, ann.ghost]).toEqual([0, false]);
  });

  it('is out of reach of blades below, but not of who climbs up', () => {
    const { sim, ann, bea } = setup();
    ann.item = ann.carried = 'sword';
    bea.safeUntil = ann.safeUntil = 0;
    climb(sim, bea);
    const strike = () => {
      press(sim, ann, { use: true, face: heading(sub(bea.pos, ann.pos)) });
      run(sim, 1.5);
    };
    strike();
    expect(bea.ghost).toBe(false);
    climb(sim, ann);
    expect(sim.onLookout(ann)).toBe(true);
    strike();
    expect(bea.ghost).toBe(true);
    expect(bea.ride).toBeNull();
  });
});

describe('the binoculars', () => {
  it('show what they point at from far off, and nothing beside it', () => {
    const { sim, ann } = setup();
    const far = add(ann.pos, scale(fromHeading(1), 100));
    const beside = add(ann.pos, scale(fromHeading(1 + SPY_HALF * 2), 100));
    const flower = (pos: Vec2) => ({ pos, hidden: false, state: 'growing' }) as Sim['flowers'][number];
    expect(100).toBeGreaterThan(deerSightRange(skills));
    expect(sim.canSee(ann, flower(far))).toBe(false);
    climb(sim, ann);
    press(sim, ann, { spy: true, face: 1 });
    expect(sim.canSee(ann, flower(far))).toBe(true);
    expect(sim.canSee(ann, flower(beside))).toBe(false);
    expect(sim.spies(ann, add(ann.pos, scale(fromHeading(1), SPY_RANGE + 5)))).toBe(false);
    press(sim, ann, { spy: false, face: 1 });
    expect(sim.canSee(ann, flower(far))).toBe(false);
  });

  it('are only for who is on the deck', () => {
    const { sim, ann } = setup();
    press(sim, ann, { spy: true });
    expect(ann.ride).toBeNull();
    press(sim, ann, { mount: true });
    press(sim, ann, { spy: true });
    expect(ann.ride!.spying).toBeFalsy();
  });

  it('are dropped when a stone hits, and when climbing down', () => {
    const { sim, ann } = setup();
    spyOn(sim, ann, add(ann.pos, v(50, 0)));
    expect(ann.ride!.spying).toBe(true);
    ann.safeUntil = 0;
    sim.stun(ann, undefined);
    expect(ann.ride!.spying).toBe(false);
    run(sim, 3);
    press(sim, ann, { spy: true });
    press(sim, ann, { mount: true });
    expect(ann.ride).toMatchObject({ phase: 'off' });
    expect(ann.ride!.spying).toBeFalsy();
  });
});

describe('the horn', () => {
  it('puts a flare where the lookout points, once in a while', () => {
    const { sim, ann } = setup();
    const at = add(ann.pos, v(80, 0));
    press(sim, ann, { horn: at });
    expect(sim.flares).toEqual([]);
    spyOn(sim, ann, at);
    const horn = (pos: Vec2) => press(sim, ann, { horn: pos, face: heading(sub(at, ann.pos)) });
    // Not where they do not look.
    horn(add(ann.pos, v(-80, 0)));
    expect(sim.flares).toEqual([]);
    horn(at);
    horn(at);
    expect(sim.flares.length).toBe(1);
    expect(dist(sim.flares[0].pos, at)).toBeLessThan(0.01);
    run(sim, HORN_EVERY);
    horn(at);
    expect(sim.flares.length).toBe(2);
    run(sim, FLARE_SECONDS + 1);
    expect(sim.flares).toEqual([]);
  });

  it('reaches guests, and takes no nonsense from them', () => {
    const { sim, ann } = setup();
    const at = add(ann.pos, v(80, 0));
    spyOn(sim, ann, at);
    press(sim, ann, { horn: at, face: heading(sub(at, ann.pos)) });
    expect(JSON.stringify(makeSnapshot(sim))).toContain('"flares"');
    const clean = (i: object) => sanitizeInput(emptyInput(), { ...emptyInput(), ...i } as PlayerInput);
    expect(clean({ horn: { x: 'a', z: 1 }, spy: 'yes' })).not.toHaveProperty('horn');
    expect(clean({ spy: 'yes' })).not.toHaveProperty('spy');
    expect(clean({ horn: { x: 1, z: 2, more: 3 }, spy: true })).toMatchObject({ horn: { x: 1, z: 2 }, spy: true });
  });

  it('brings armed bots of the village to the flare, in a zone at war', () => {
    const count = (blow: boolean) => {
      const { sim, me, run: play } = towerPlaytest();
      const tower = sim.shacks.find((s) => s.kind === 'watchtower')!;
      const spot = add(tower.pos, scale(fromHeading(2), 60));
      if (blow) sim.flares.push({ id: sim.nextFlareId++, pos: spot, tower: tower.id, from: { ...tower.pos }, at: 0, until: 100 });
      const near = new Set<number>();
      for (let t = 0; t < 25; t += DT) {
        play.step(DT);
        sim.step(DT);
        for (const p of sim.players) if (p !== me && p.village === me.village && dist(p.pos, spot) < 16) near.add(p.id);
      }
      return near.size;
    };
    expect(count(true)).toBeGreaterThan(count(false));
  });
});

function towerPlaytest() {
  // (A world of its own: the playtest puts it at war.)
  const sim = new Sim(new World(7), 5, { storms: [] });
  const run = startPlaytest('watchtower', sim, { humanName: 'You', humanSkills: skills, humanTag: null });
  return { sim, me: run.me, run };
}
