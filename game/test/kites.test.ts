import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot, sanitizeInput } from '../src/net';
import { AIDirector } from '../src/sim/ai';
import { KITE_STRING } from '../src/sim/kites';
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
import { botProfiles } from '../src/sim/roster';
import { emptyInput, Player, Sim } from '../src/sim/sim';
import { StormKind, stormPos, STORMS } from '../src/sim/storm';
import { World } from '../src/sim/world';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 20;
const world = new World(8);
const EAST = v(1, 0);
const WEST = v(-1, 0);
const none = { blooms: 0, mushrooms: 0, herds: 0, shootSpots: 0, ballFields: 0, crowns: 0, totems: { devil: 0, angel: 0, thief: 0, survival: 0 } };

/** A storm that stands still and does not strike, and someone just outside it on each of these sides. */
function setup(sides: Vec2[], kind: StormKind = 'big') {
  const sim = new Sim(world, 3, { ...none, storms: [kind] });
  const storm = sim.storms[0];
  storm.nextAt = Infinity;
  storm.from = storm.to = stormPos(storm, sim.time);
  storm.arrivesAt = Infinity;
  const c = { ...storm.from };
  const fliers = sides.map((d, i) => sim.addPlayer({ name: `P${i}`, color: 0, skills, isHuman: true, pos: add(c, add(scale(d, STORMS[kind].radius + 3), v(0, i * 1.5))) }));
  return { sim, storm, c, fliers };
}
const press = (sim: Sim, p: Player, input: object) => {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
};
const run = (sim: Sim, seconds: number, each: () => void = () => {}) => {
  for (let t = 0; t < seconds; t += DT) {
    each();
    sim.step(DT);
  }
};

describe('storm kites', () => {
  it('one kite pulls a light storm, and one on the other side stops that', () => {
    const { sim, storm, c, fliers } = setup([EAST, WEST], 'light');
    press(sim, fliers[0], { kite: true });
    run(sim, 3);
    expect(sub(stormPos(storm, sim.time), c).x).toBeGreaterThan(6);
    const even = setup([EAST, WEST, EAST], 'light');
    // (Straight across from each other.)
    even.fliers[1].pos.z = even.fliers[0].pos.z = even.c.z;
    for (const p of even.fliers.slice(0, 2)) p.kite = even.storm.id;
    run(even.sim, 3);
    expect(dist(stormPos(even.storm, even.sim.time), even.c)).toBe(0);
    press(even.sim, even.fliers[2], { kite: true });
    run(even.sim, 2);
    expect(stormPos(even.storm, even.sim.time).x).toBeGreaterThan(even.c.x + 3);
  });

  it('three kites do nothing to a big storm, four on the same side pull it, for no coins', () => {
    const { sim, storm, c, fliers } = setup([EAST, EAST, EAST, EAST]);
    for (const p of fliers.slice(0, 3)) press(sim, p, { kite: true });
    expect(fliers[0].kite).toBe(storm.id);
    run(sim, 5);
    expect(dist(stormPos(storm, sim.time), c)).toBe(0);
    press(sim, fliers[3], { kite: true });
    run(sim, 12);
    const gone = sub(stormPos(storm, sim.time), c);
    expect(gone.x).toBeGreaterThan(10);
    expect(Math.abs(gone.z)).toBeLessThan(4);
    for (const p of fliers) expect(p.coins).toBe(0);
  });

  it('kites on opposite sides cancel out, and the bigger team wins', () => {
    const even = setup([EAST, EAST, EAST, EAST, WEST, WEST, WEST, WEST]);
    for (const p of even.fliers) press(even.sim, p, { kite: true });
    const at = stormPos(even.storm, even.sim.time);
    even.storm.from = even.storm.to = at;
    even.storm.arrivesAt = Infinity;
    run(even.sim, 5);
    expect(dist(stormPos(even.storm, even.sim.time), at)).toBeLessThan(1);
    const { sim, storm, c, fliers } = setup([WEST, EAST, EAST, EAST, EAST, EAST]);
    for (const p of fliers) press(sim, p, { kite: true });
    run(sim, 5);
    expect(stormPos(storm, sim.time).x).toBeGreaterThan(c.x + 3);
  });

  it('comes down for a stone, for other work, and when the storm is too far', () => {
    const { sim, c, fliers } = setup([EAST]);
    const [p] = fliers;
    press(sim, p, { kite: true });
    p.stunnedUntil = sim.time + 1;
    run(sim, 0.1);
    expect(p.kite).toBeNull();
    run(sim, 1.5);
    press(sim, p, { kite: true });
    press(sim, p, { use: true });
    expect(p.kite).toBeNull();
    run(sim, 2);
    press(sim, p, { kite: true });
    expect(p.kite).not.toBeNull();
    p.pos = add(c, scale(EAST, STORMS.big.radius + KITE_STRING + 1));
    run(sim, 0.1);
    expect(p.kite).toBeNull();
    // Too far to put one up as well.
    press(sim, p, { kite: true });
    expect(p.kite).toBeNull();
  });

  it('guests can order it and see it', () => {
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), kite: 1 } as never).kite).toBe(true);
    const { sim, storm, fliers } = setup([EAST]);
    press(sim, fliers[0], { kite: true });
    const mirror = new Sim(world);
    new Guest().apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    expect(mirror.players[0].kite).toBe(storm.id);
  });
});

describe('bots and kites', () => {
  const crowd = (sim: Sim, at: Vec2, n: number) => {
    const ai = new AIDirector(sim, 5);
    const bots = botProfiles(n).map((b, i) => {
      const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: add(at, v(i * 2, 0)) });
      ai.add(p, { ...b.personality, teamwork: 1 });
      return p;
    });
    return { ai, bots };
  };

  it('come to help someone with too few kites, on the same side', () => {
    const { sim, storm, c, fliers } = setup([EAST]);
    const { ai } = crowd(sim, add(c, v(STORMS.big.radius + 15, 8)), 7);
    press(sim, fliers[0], { kite: true });
    let pulled = false;
    run(sim, 40, () => {
      ai.update(DT);
      pulled ||= sim.pull(storm).moves;
    });
    expect(pulled).toBe(true);
    expect(stormPos(storm, sim.time).x).toBeGreaterThan(c.x);
  });

  it('pull a light storm away from their shop on their own, and a big one with help', () => {
    const play = (others: number, kind: StormKind) => {
      const { sim, storm, c } = setup([], kind);
      const shop = add(c, scale(fromHeading(heading(WEST)), 60));
      const { ai, bots } = crowd(sim, add(shop, v(15, 5)), 1 + others);
      sim.placeShack('boots', shop, 0, bots[0]);
      storm.to = shop;
      storm.leftAt = sim.time;
      storm.arrivesAt = sim.time + 60 / STORMS[kind].speed;
      let closest = Infinity;
      run(sim, 58 / STORMS[kind].speed, () => {
        ai.update(DT);
        closest = Math.min(closest, dist(stormPos(storm, sim.time), shop));
      });
      return closest;
    };
    expect(play(0, 'light')).toBeGreaterThan(10);
    expect(play(0, 'big')).toBeLessThan(5);
    expect(play(7, 'big')).toBeGreaterThan(15);
  });
});

describe('bots and the village nearest to a storm', () => {
  const shopsAt = (sim: Sim, owner: Player, at: Vec2) => {
    for (const [i, kind] of (['boots', 'melee', 'fun'] as const).entries()) sim.placeShack(kind, add(at, scale(fromHeading((i * 2 * Math.PI) / 3), 5)), 0, owner);
  };
  const team = (sim: Sim, at: Vec2, n: number) => {
    const ai = new AIDirector(sim, 5);
    const bots = botProfiles(n).map((b, i) => {
      const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: add(at, v(i * 2, 0)) });
      ai.add(p, { ...b.personality, teamwork: 1 });
      return p;
    });
    return { ai, bots };
  };
  const closestTo = (sim: Sim, storm: Sim['storms'][number], at: Vec2, seconds: number, ai: AIDirector) => {
    let closest = Infinity;
    run(sim, seconds, () => {
      ai.update(DT);
      closest = Math.min(closest, dist(stormPos(storm, sim.time), at));
    });
    return closest;
  };

  it('helpers pull away from it, whoever owns it, also when who they came for pulls towards it', () => {
    const { sim, storm, c, fliers } = setup([EAST]);
    const stranger = sim.addPlayer({ name: 'S', color: 0, skills, isHuman: true, pos: add(c, v(0, 150)) });
    const village = add(c, scale(EAST, 50));
    shopsAt(sim, stranger, village);
    const { ai } = team(sim, add(c, v(-10, STORMS.big.radius + 12)), 8);
    press(sim, fliers[0], { kite: true });
    expect(closestTo(sim, storm, village, 60, ai)).toBeGreaterThan(48);
    expect(dist(stormPos(storm, sim.time), village)).toBeGreaterThan(55);
  });

  it('owners do not pull it over the village behind them', () => {
    const { sim, storm, c } = setup([]);
    const stranger = sim.addPlayer({ name: 'S', color: 0, skills, isHuman: true, pos: add(c, v(0, 150)) });
    const mine = add(c, scale(EAST, 45));
    const theirs = add(c, scale(WEST, 60));
    const { ai, bots } = team(sim, add(c, v(20, STORMS.big.radius + 12)), 8);
    shopsAt(sim, bots[0], mine);
    shopsAt(sim, stranger, theirs);
    storm.to = mine;
    storm.leftAt = sim.time;
    storm.arrivesAt = sim.time + 45 / STORMS.big.speed;
    const start = stormPos(storm, sim.time);
    expect(closestTo(sim, storm, theirs, 90, ai)).toBeGreaterThan(STORMS.big.radius + 5);
    // (They did pull it.)
    expect(dist(stormPos(storm, sim.time), start)).toBeGreaterThan(10);
    expect(dist(stormPos(storm, sim.time), mine)).toBeGreaterThan(STORMS.big.radius + 5);
  });
});
