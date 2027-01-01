import { describe, expect, it } from 'vitest';
import { COINS_PER_FLOWER, Sim } from '../src/sim/sim';
import { World, ZONE_BLEND } from '../src/sim/world';
import { v } from '../src/sim/math';
import { MUSHROOM_SECONDS } from '../src/sim/mushrooms';
import { stormPos } from '../src/sim/storm';
import { DEVIL_QUEST_SECONDS, PACK_SECONDS } from '../src/sim/rules';
import {
  GRID,
  MIXED,
  PLAYS,
  RISKS,
  WORLDS,
  zoneOf,
  ZONES,
} from '../src/sim/zones';

const mixed = (seed = 5) => new World(seed, undefined, MIXED);
const step = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 20) sim.step(1 / 20);
};
/** The zone of each thing's spot, counted per strip. */
const perStrip = (w: World, spots: { x: number; z: number }[]) => w.strips.map((_, k) => spots.filter((p) => w.stripAt(p) === k).length);

/** Squares by number: the rows go from the north (competitive) to the south (cooperative), and from west (safe) to east (dangerous). */
const [MIDLAND, FROZEN_HELL, GOLDWOOD, MEADOWS] = [4, 2, 3, 6];

describe('the full world', () => {
  let w = mixed();

  it('is on the start screen, next to the nine zones', () => {
    expect(WORLDS.map((z) => z.id)).toEqual(['start', 'average', 'warzone', 'goldwood', 'snowfields', 'oasis', 'frostcanyons', 'jungle', 'ashlands', 'mixed']);
    expect(zoneOf('mixed')).toBe(MIXED);
  });

  it('is a square of three by three zones: more dangerous to the east, more competitive to the north', () => {
    expect([w.sizeX, w.sizeZ]).toEqual([1500, 1500]);
    expect([w.columns, w.rows, w.stripWidth]).toEqual([3, 3, 500]);
    const rows = [-500, 0, 500].map((z) => [-740, -260, -240, 240, 260, 740].map((x) => w.zoneAt(v(x, z)).id));
    expect(rows).toEqual([
      ['snowfields', 'snowfields', 'frostcanyons', 'frostcanyons', 'warzone', 'warzone'],
      ['goldwood', 'goldwood', 'average', 'average', 'ashlands', 'ashlands'],
      ['start', 'start', 'oasis', 'oasis', 'jungle', 'jungle'],
    ]);
    PLAYS.forEach((play, row) =>
      RISKS.forEach((risk, column) => {
        const k = row * 3 + column;
        expect(w.middleOf(k)).toEqual(v((column - 1) * 500, (row - 1) * 500));
        expect([w.strips[k].play, w.strips[k].risk]).toEqual([play, risk]);
        expect(w.stripAt(w.middleOf(k))).toBe(k);
      }),
    );
    // Sea (or a canyon) all around, but none where the squares meet.
    for (const p of [v(-749, 0), v(749, 0), v(0, -749), v(0, 749)]) expect(w.inlandAt(p)).toBeLessThan(0);
    for (const at of [-250, 250]) for (const p of [v(at, 0), v(0, at), v(at, at)]) expect(w.inlandAt(p)).toBeGreaterThan(100);
    expect(w.zoneAt(w.spawnPoint).id).toBe('start');
  });

  it('has squares that are the same as their zone on its own: as big, and as wooded', () => {
    // (Making a world sets the size of the map for all of them, so the mixed one comes last.)
    const own = MIXED.strips!.map((z) => new World(5, undefined, z)).map((o) => ({ size: [o.sizeX, o.sizeZ], trees: o.trees.length }));
    w = mixed();
    const trees = perStrip(w, w.trees.map((t) => t.pos));
    own.forEach((o, k) => {
      expect(o.size).toEqual([w.stripWidth, w.stripWidth]);
      expect(Math.abs(trees[k] / o.trees - 1)).toBeLessThan(0.15);
    });
  });

  it('has no hard borders: the land shades from one zone into the next', () => {
    for (let x = -w.halfX; x < w.halfX; x += 7) for (let z = -w.halfZ; z < w.halfZ; z += 7) expect(w.mixAt(v(x, z)).reduce((s, m) => s + m.weight, 0)).toBeCloseTo(1);
    // Half and half on a border, all of one zone well inside it.
    expect(w.mixAt(v(-250, 0)).map((m) => m.weight)).toEqual([0.5, 0.5]);
    expect(w.mixAt(v(0, 250)).map((m) => m.weight)).toEqual([0.5, 0.5]);
    expect(w.mixAt(v(-250 - ZONE_BLEND - 1, 0))).toEqual([{ strip: GOLDWOOD, weight: 1 }]);
    // All four where four meet.
    expect(w.mixAt(v(-250, 250)).map((m) => m.weight)).toEqual([0.25, 0.25, 0.25, 0.25]);
    // The hills do not jump at a border (the Meadows have 0.6 of the usual, the Blooming Desert 0.9).
    for (let d = -270; d < -230; d += 1) {
      expect(Math.abs(w.landAt(v(d + 1, 500)).hills - w.landAt(v(d, 500)).hills)).toBeLessThan(0.05);
      expect(Math.abs(w.landAt(v(-500, -d + 1)).hills - w.landAt(v(-500, -d)).hills)).toBeLessThan(0.05);
    }
    // More trees in Frozen Hell than in the Meadows.
    const trees = perStrip(w, w.trees.map((t) => t.pos));
    expect(trees[FROZEN_HELL]).toBeGreaterThan(trees[MEADOWS] * 2);
  });

  it('gives each strip its own zone\'s games and totems', () => {
    const sim = new Sim(mixed(), 6);
    const strips = MIXED.strips!;
    expect(strips.map((z) => z.id)).toEqual(GRID.map((z) => z.id));
    const counts = (x: keyof (typeof ZONES)[0]['games']) => strips.map((z) => z.games[x]);
    expect(perStrip(sim.world, sim.ranges.map((r) => r.arena.center))).toEqual(counts('shootSpots'));
    expect(perStrip(sim.world, sim.fields.map((r) => r.arena.center))).toEqual(counts('ballFields'));
    expect(perStrip(sim.world, sim.crowns.map((c) => c.pos))).toEqual(counts('crowns'));
    expect(perStrip(sim.world, sim.blooms.map((b) => b.from))).toEqual(counts('blooms'));
    for (const kind of ['devil', 'angel', 'survival', 'judge'] as const)
      expect(perStrip(sim.world, sim.totems.filter((t) => t.kind === kind).map((t) => t.pos))).toEqual(strips.map((z) => z.totems[kind]));
    // Revival totems are further apart where it is more dangerous.
    const revive = perStrip(sim.world, sim.totems.filter((t) => t.kind === 'revive').map((t) => t.pos));
    for (const row of [0, 3, 6]) {
      expect(revive[row]).toBeGreaterThan(revive[row + 1]);
      expect(revive[row + 1]).toBeGreaterThan(revive[row + 2]);
    }
    // Each zone's storms.
    strips.forEach((z, k) => expect(sim.storms.filter((s) => sim.world.stripAt(s.from) === k).map((s) => s.kind)).toEqual(z.storms));
    // Neutral shacks: in each strip those of its zone.
    const shacks = (k: number) => sim.shacks.filter((s) => sim.world.stripAt(s.pos) === k).map((s) => s.kind).sort();
    strips.forEach((z, k) => expect(shacks(k)).toEqual([...z.neutralShacks].sort()));
  }, 120000);

  it('keeps games in their strip when they move on', () => {
    const sim = new Sim(mixed(7), 8);
    const before = {
      ranges: sim.ranges.map((r) => sim.world.stripAt(r.arena.center)),
      crowns: sim.crowns.map((c) => sim.world.stripAt(c.pos)),
    };
    // A crown carried off into another zone still makes way for one in its own.
    for (const c of sim.crowns) c.known = { pos: v(-c.pos.x, c.pos.z), at: 0 };
    for (let i = 0; i < 6; i++) {
      for (const r of sim.ranges) sim.moveRange(r);
      for (const c of sim.crowns) sim.placeCrown(c);
    }
    expect(sim.ranges.map((r) => sim.world.stripAt(r.arena.center))).toEqual(before.ranges);
    expect(sim.crowns.map((c) => sim.world.stripAt(c.pos))).toEqual(before.crowns);
    // Mushrooms: each strip has its zone's number, before the first ones burst.
    step(sim, MUSHROOM_SECONDS - 3);
    expect(perStrip(sim.world, sim.mushrooms.map((m) => m.pos))).toEqual(MIXED.strips!.map((z) => z.games.mushrooms));
    const blooms = sim.blooms.map((b) => sim.world.stripAt(b.from));
    const storms = sim.storms.map((s) => sim.world.stripAt(s.from));
    step(sim, 600);
    expect(sim.blooms.map((b) => sim.world.stripAt(b.to))).toEqual(blooms);
    expect(sim.storms.map((s) => sim.world.stripAt(s.to))).toEqual(storms);
  }, 120000);

  it('has bulls cross only the Meadows, and cattle the squares that have them, from side to side', () => {
    const sim = new Sim(mixed(), 8);
    expect([[...sim.droveAt.keys()], [...sim.bullAt.keys()]]).toEqual([GRID.flatMap((z, k) => (z.games.droves ? [k] : [])), [MEADOWS]]);
    const bull = sim.startBull(MEADOWS);
    for (const stops of [bull.stops, sim.startDrove(MEADOWS)!.stops]) {
      expect(stops.map((p) => sim.world.stripAt(p))).toEqual(stops.map(() => MEADOWS));
      expect(Math.abs(stops[0].z - stops[stops.length - 1].z)).toBeGreaterThan(400);
    }
    // One that strays over a border brings no bulls there.
    bull.pos = { ...sim.world.middleOf(GOLDWOOD) };
    sim.killBull(sim.addPlayer({ name: 'P', color: 0, skills: { sight: 4, sixthSense: 4, running: 4 } }), bull);
    expect([...sim.bullAt.keys()]).toEqual([MEADOWS]);
  });

  it('lets kites pull a storm into another zone, and the wind takes it back', () => {
    const sim = new Sim(mixed(), 8);
    sim.storms.length = 0;
    const storm = sim.addStorm('light', v(-255, 0), v(-260, 0));
    const p = sim.addPlayer({ name: 'P', color: 0, skills: { sight: 4, sixthSense: 4, running: 4 }, pos: v(-242, 0) });
    p.kite = storm.id;
    sim.time += 1;
    sim.stepKites();
    expect(sim.world.stripAt(storm.to)).toBe(MIDLAND);
    p.kite = null;
    sim.time = storm.arrivesAt;
    expect(sim.world.stripAt(stormPos(storm, sim.time))).toBe(MIDLAND);
    sim.sendStorm(storm);
    expect(sim.world.stripAt(storm.to)).toBe(GOLDWOOD);
  });

  it('pays what the zone pays where it happens', () => {
    const sim = new Sim(mixed(), 6);
    expect(GRID.map((_, k) => sim.payAt(sim.world.middleOf(k)).flower)).toEqual(GRID.map((z) => Math.round(z.multiplier.soloSafe * COINS_PER_FLOWER)));
    // Where you start: the start zone's pay.
    expect(sim.pay.flower).toBe(COINS_PER_FLOWER);
  });

  it('has each zone\'s own rules in its strip: villages at war', () => {
    const sim = new Sim(mixed(), 6);
    const skills = { sight: 4, sixthSense: 4, running: 4 };
    const player = (x: number) => sim.addPlayer({ name: `P${x}`, color: 0, skills, pos: v(x, 0) });
    // Devils are out for longer where villages are at war.
    for (const [strip, seconds] of [[MIDLAND, DEVIL_QUEST_SECONDS], [FROZEN_HELL, PACK_SECONDS]]) {
      const totem = sim.totems.find((t) => t.kind === 'devil' && sim.world.stripAt(t.pos) === strip)!;
      const p = player(strip);
      p.pos = { ...totem.pos };
      sim.startPack(p, totem);
      expect(p.quest!.until - sim.time).toBeCloseTo(seconds);
      expect(sim.world.stripAt(totem.pos)).toBe(strip);
    }
    // Taking a coin magnet takes the loot too, in every zone.
    for (const [x, coins] of [[-500, 25], [500, 25]]) {
      const [a, b] = [player(x), player(x + 1)];
      a.coins = b.coins = 100;
      const crown = sim.crowns.find((c) => c.wearer === null)!;
      sim.takeCrown(a, crown);
      crown.purse = 25;
      sim.takeCrown(b, crown);
      expect(b.coins).toBe(100 + coins);
    }
  });

  it('leaves a world of one zone as it was: one strip, the same pay everywhere', () => {
    const one = new World(5, undefined, zoneOf('warzone'));
    expect(one.strips).toHaveLength(1);
    expect(one.mixed).toBe(false);
    const sim = new Sim(one, 6);
    expect(sim.payAt(v(100, -40))).toBe(sim.pay);
  });
});
