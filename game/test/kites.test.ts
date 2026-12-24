import { describe, expect, it } from 'vitest';
import { Guest, makeSnapshot, sanitizeInput } from '../src/net';
import { AIDirector } from '../src/sim/ai';
import { COINS_PER_KITE, KITE_METERS, KITE_STRING } from '../src/sim/kites';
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
import { STORM_RADIUS, stormPos } from '../src/sim/storm';
import { World } from '../src/sim/world';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 20;
const world = new World(7);
const EAST = v(1, 0);
const WEST = v(-1, 0);
const none = { blooms: 0, mushrooms: 0, herds: 0, shootSpots: 0, ballFields: 0, crowns: 0, storms: 1, totems: { devil: 0, angel: 0, survival: 0 } };

/** A storm that stands still and does not strike, and someone just outside it on each of these sides. */
function setup(sides: Vec2[]) {
  const sim = new Sim(world, 3, none);
  const storm = sim.storms[0];
  storm.nextAt = Infinity;
  storm.from = storm.to = stormPos(storm, sim.time);
  storm.arrivesAt = Infinity;
  const c = { ...storm.from };
  const fliers = sides.map((d, i) => sim.addPlayer({ name: `P${i}`, color: 0, skills, isHuman: true, pos: add(c, add(scale(d, STORM_RADIUS + 3), v(0, i * 1.5))) }));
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
  it('one kite does nothing, two on the same side pull the storm, and both are paid', () => {
    const { sim, storm, c, fliers } = setup([EAST, EAST]);
    press(sim, fliers[0], { kite: true });
    expect(fliers[0].kite).toBe(storm.id);
    run(sim, 5);
    expect(dist(stormPos(storm, sim.time), c)).toBe(0);
    expect(fliers[0].coins).toBe(0);
    press(sim, fliers[1], { kite: true });
    run(sim, 8);
    const gone = sub(stormPos(storm, sim.time), c);
    expect(gone.x).toBeGreaterThan(KITE_METERS);
    expect(Math.abs(gone.z)).toBeLessThan(3);
    for (const p of fliers) expect(p.coins).toBe(COINS_PER_KITE);
  });

  it('kites on opposite sides cancel out, and the bigger team wins', () => {
    const even = setup([EAST, EAST, WEST, WEST]);
    for (const p of even.fliers) press(even.sim, p, { kite: true });
    const at = stormPos(even.storm, even.sim.time);
    even.storm.from = even.storm.to = at;
    even.storm.arrivesAt = Infinity;
    run(even.sim, 5);
    expect(dist(stormPos(even.storm, even.sim.time), at)).toBeLessThan(1);
    const { sim, storm, c, fliers } = setup([WEST, EAST, EAST, EAST]);
    for (const p of fliers) press(sim, p, { kite: true });
    run(sim, 5);
    expect(stormPos(storm, sim.time).x).toBeGreaterThan(c.x + 3);
    // Whoever pulls the other way is not paid for it.
    run(sim, 3);
    expect(fliers[0].coins).toBe(0);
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
    p.pos = add(c, scale(EAST, KITE_STRING + 1));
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

  it('come to help someone who flies a kite alone, on the same side', () => {
    const { sim, storm, c, fliers } = setup([EAST]);
    const { ai } = crowd(sim, add(c, v(STORM_RADIUS + 15, 8)), 4);
    press(sim, fliers[0], { kite: true });
    let pulled = false;
    run(sim, 25, () => {
      ai.update(DT);
      pulled ||= sim.pull(storm).moves;
    });
    expect(pulled).toBe(true);
    expect(stormPos(storm, sim.time).x).toBeGreaterThan(c.x);
  });

  it('pull a storm away from their shop, but not without help', () => {
    const play = (others: number) => {
      const { sim, storm, c } = setup([]);
      const shop = add(c, scale(fromHeading(heading(WEST)), 60));
      const { ai, bots } = crowd(sim, add(shop, v(15, 5)), 1 + others);
      sim.placeShack('boots', shop, 0, bots[0]);
      storm.to = shop;
      storm.leftAt = sim.time;
      storm.arrivesAt = sim.time + 60 / 1.6;
      let closest = Infinity;
      run(sim, 36, () => {
        ai.update(DT);
        closest = Math.min(closest, dist(stormPos(storm, sim.time), shop));
      });
      return closest;
    };
    expect(play(0)).toBeLessThan(5);
    expect(play(4)).toBeGreaterThan(10);
  });
});
