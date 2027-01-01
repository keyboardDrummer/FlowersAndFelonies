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
  MARK_SECONDS,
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

describe('marks on map tables', () => {
  /** A town with a map table by the tower, another far off, and Bea in the open where Ann looks. */
  function town() {
    const s = setup();
    // (Nothing else to see.)
    for (const list of [s.sim.totems, s.sim.deer, s.sim.mushrooms, s.sim.flowers, s.sim.cattle, s.sim.bulls, s.sim.meats]) list.length = 0;
    const { sim, tower, ann, bea } = s;
    const square = sim.placeShack('town', add(tower.pos, v(0, 12)), 0, ann);
    const table = sim.placeShack('crystal', add(tower.pos, v(0, 20)), 0, ann);
    const far = add(tower.pos, v(200, 0));
    sim.placeShack('town', far, 0, ann);
    const other = sim.placeShack('crystal', add(far, v(8, 0)), 0, ann);
    climb(sim, ann);
    // (Somewhere a lookout sees them.)
    const open = (sees: boolean) => {
      for (let a = 0; a < 6; a += 0.1)
        for (const d of [40, 55, 70]) {
          const at = add(ann.pos, scale(fromHeading(a), d));
          if (!world.blocked(at) && !world.obstaclesNear(at, 1).length && sim.clearView(ann.pos, sim.footing(ann) + 1.6, at, world.groundAt(at) + 1.1) === sees) return at;
        }
      throw new Error('no such spot');
    };
    const look = (at: Vec2) => {
      bea.pos = { ...at };
      press(sim, ann, { spy: true, face: heading(sub(at, ann.pos)) });
      run(sim, 1);
    };
    return { ...s, square, table, other, open, look };
  }

  it('show whom a lookout sees, in the town by the tower only', () => {
    const { sim, table, other, ann, bea, open, look } = town();
    run(sim, 1);
    expect(sim.marks).toEqual([]);
    look(open(true));
    expect(sim.marksOn(table).filter((m) => m.kind === 'player').map((m) => m.of)).toEqual([bea.id]);
    expect(dist(sim.marksOn(table)[0].pos, bea.pos)).toBeLessThan(1);
    expect(sim.marksOn(other)).toEqual([]);
    expect(sim.marking(ann)).toBe(1);
    expect(JSON.stringify(makeSnapshot(sim))).toContain('"marks"');
  });

  it('show games too, but no flower hidden in a bush', () => {
    const { sim, table, ann, open } = town();
    const at = open(true);
    const thing = (x: object) => ({ id: 900, pos: { ...at }, ...x });
    sim.flowers.push(thing({ state: 'growing', hidden: false, color: 0xff0000 }) as Sim['flowers'][number], thing({ id: 901, state: 'growing', hidden: true }) as Sim['flowers'][number]);
    sim.totems.push(thing({ kind: 'survival', readyAt: 0, charges: 1 }) as Sim['totems'][number], thing({ id: 901, kind: 'revive', readyAt: 0, charges: 1 }) as Sim['totems'][number]);
    sim.mushrooms.push(thing({ state: 'growing', grewAt: 0 }) as Sim['mushrooms'][number]);
    sim.deer.push(thing({ state: 'graze' }) as Sim['deer'][number]);
    sim.cattle.push(thing({ state: 'walk' }) as Sim['cattle'][number]);
    sim.bulls.push(thing({ state: 'run' }) as Sim['bulls'][number], thing({ id: 901, state: 'dead' }) as Sim['bulls'][number]);
    sim.meats.push(thing({ until: 1e9 }) as Sim['meats'][number]);
    ann.ride = { ...ann.ride!, spying: true };
    ann.facing = heading(sub(at, ann.pos));
    sim.markCheckAt = 0;
    sim.stepMarks();
    const games = sim.marksOn(table).filter((m) => m.kind !== 'player');
    expect(games.map((m) => `${m.kind} ${m.of}`)).toEqual(['flower 900', 'deer 900', 'cow 900', 'bull 900', 'meat 900', 'mushroom 900', 'totem 900']);
    expect([games[0].color, games.at(-1)!.totem]).toEqual([0xff0000, 'survival']);
    expect(games.every((m) => dist(m.pos, at) < 0.01)).toBe(true);
  });

  it('stay where someone was last seen, and go out', () => {
    const { sim, table, ann, bea, open, look } = town();
    look(open(true));
    press(sim, ann, { spy: false });
    const seen = { ...sim.marksOn(table)[0].pos };
    bea.pos = add(bea.pos, v(3, 0));
    run(sim, 5);
    expect(sim.marksOn(table)[0].pos).toEqual(seen);
    run(sim, MARK_SECONDS);
    expect(sim.marks).toEqual([]);
  });

  it('leave out who is behind a tree, sneaks, or is a ghost', () => {
    const { sim, bea, open, look } = town();
    look(open(false));
    expect(sim.marks).toEqual([]);
    const { sim: sim2, bea: bea2, open: open2, look: look2 } = town();
    bea2.ghost = true;
    look2(open2(true));
    expect(sim2.marks).toEqual([]);
    const s = town();
    const at = s.open(true);
    s.bea.pos = { ...at };
    s.bea.input = { ...emptyInput(), sneak: true };
    s.sim.step(DT);
    run(s.sim, 2);
    expect(s.bea.hideWidth).not.toBeNull();
    s.ann.input = { ...emptyInput(), spy: true, face: heading(sub(at, s.ann.pos)) };
    s.sim.step(DT);
    run(s.sim, 1);
    expect(s.sim.marks).toEqual([]);
    expect(bea.ghost).toBe(false);
  });

  it('do not say who a skeleton is, and go with who leaves', () => {
    const { sim, table, bea, open, look } = town();
    bea.bones = { since: 0 } as unknown as Player['bones'];
    look(open(true));
    expect(sim.marksOn(table).every((m) => m.bones)).toBe(true);
    sim.removePlayer(bea.id);
    run(sim, 1);
    expect(sim.marks).toEqual([]);
  });

  it('can be tried in the playtest', () => {
    const { sim } = towerPlaytest();
    const [tower, table] = ['watchtower', 'crystal'].map((kind) => sim.shacks.find((s) => s.kind === kind)!);
    const town = sim.watchedTown(tower.pos)!;
    sim.marks.push({ id: 1, kind: 'player', of: sim.players[1].id, town: town.id, pos: { ...table.pos }, at: sim.time });
    expect(sim.marksOn(table)).toHaveLength(1);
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
