import { describe, expect, it } from 'vitest';
import { COINS_PER_FLOWER, Sim } from '../src/sim/sim';
import { World, ZONE_BLEND } from '../src/sim/world';
import { v } from '../src/sim/math';
import { stormPos } from '../src/sim/storm';
import { DEVIL_QUEST_SECONDS, PACK_SECONDS } from '../src/sim/rules';
import {
  MIXED,
  WORLDS,
  zoneOf,
  ZONES,
} from '../src/sim/zones';

const mixed = (seed = 5) => new World(seed, undefined, MIXED);
const step = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 30) sim.step(1 / 30);
};
/** The zone of each thing's spot, counted per strip. */
const perStrip = (w: World, spots: { x: number; z: number }[]) => [0, 1, 2, 3].map((k) => spots.filter((p) => w.stripAt(p) === k).length);

describe('the mixed world', () => {
  let w = mixed();

  it('is on the start screen, next to the three zones', () => {
    expect(WORLDS.map((z) => z.id)).toEqual(['start', 'average', 'warzone', 'mixed']);
    expect(zoneOf('mixed')).toBe(MIXED);
  });

  it('has, west to east, average, start, average and warzone: square zones, each running all the way round north-south', () => {
    expect([w.sizeX, w.sizeZ]).toEqual([1280, 320]);
    expect(w.stripWidth).toBe(w.sizeZ);
    const zoneAtX = (x: number) => w.zoneAt(v(x, 0)).id;
    // Squares 320 m wide, the start's from -160 to 160 m.
    expect([-400, -200, 0, 100, 200, 450, 520, 630].map(zoneAtX)).toEqual(['average', 'average', 'start', 'start', 'average', 'average', 'warzone', 'warzone']);
    // East of the warzone, past the map's edge, the first average zone again.
    expect(zoneAtX(-620)).toBe('warzone');
    expect(zoneAtX(-470)).toBe('average');
    // Along north-south, the same zone all the way round.
    for (const z of [-159, -100, 0, 150, 159, 400]) expect(w.zoneAt(v(0, z)).id).toBe('start');
    expect(w.zoneAt(w.spawnPoint).id).toBe('start');
  });

  it('has squares that are the same as the zones on their own: as big, and as wooded', () => {
    // (Making a world sets the size of the map for all of them, so the mixed one comes last.)
    const own = MIXED.strips!.map((z) => new World(5, undefined, z)).map((o) => ({ size: [o.sizeX, o.sizeZ], trees: o.trees.length }));
    w = mixed();
    const trees = perStrip(w, w.trees.map((t) => t.pos));
    own.forEach((o, k) => {
      expect(o.size).toEqual([w.stripWidth, w.sizeZ]);
      expect(Math.abs(trees[k] / o.trees - 1)).toBeLessThan(0.15);
    });
  });

  it('has no hard borders: the land shades from one zone into the next', () => {
    for (let x = -320; x < 320; x += 0.5) {
      const mix = w.mixAt(x);
      expect(mix.reduce((s, m) => s + m.weight, 0)).toBeCloseTo(1);
    }
    // Half and half on a border, all of one zone well inside it.
    expect(w.mixAt(160).map((m) => m.weight)).toEqual([0.5, 0.5]);
    expect(w.mixAt(160 - ZONE_BLEND - 1)).toEqual([{ strip: 0, weight: 1 }]);
    // The hills do not jump at a border (start: 0.6 of the usual, average: 1).
    for (let x = 140; x < 180; x += 1) expect(Math.abs(w.landAt(x + 1).hills - w.landAt(x).hills)).toBeLessThan(0.05);
    // More trees in the warzone than in the start, per strip.
    const trees = perStrip(w, w.trees.map((t) => t.pos));
    expect(trees[2]).toBeGreaterThan(trees[0] * 2);
  });

  it('gives each strip its own zone\'s games and totems', () => {
    const sim = new Sim(mixed(), 6);
    const strips = [ZONES[0], ZONES[1], ZONES[2], ZONES[1]];
    const counts = (x: keyof (typeof ZONES)[0]['games']) => strips.map((z) => z.games[x]);
    expect(perStrip(sim.world, sim.ranges.map((r) => r.arena.center))).toEqual(counts('shootSpots'));
    expect(perStrip(sim.world, sim.fields.map((r) => r.arena.center))).toEqual(counts('ballFields'));
    expect(perStrip(sim.world, sim.crowns.map((c) => c.pos))).toEqual(counts('crowns'));
    expect(perStrip(sim.world, sim.runs.map((r) => r.pos))).toEqual(counts('runs'));
    expect(perStrip(sim.world, sim.blooms.map((b) => b.from))).toEqual(counts('blooms'));
    for (const kind of ['devil', 'angel', 'survival', 'judge'] as const)
      expect(perStrip(sim.world, sim.totems.filter((t) => t.kind === kind).map((t) => t.pos))).toEqual(strips.map((z) => z.totems[kind]));
    // Revival totems are further apart where it is more dangerous.
    const revive = perStrip(sim.world, sim.totems.filter((t) => t.kind === 'revive').map((t) => t.pos));
    expect(revive[0]).toBeGreaterThan(revive[1]);
    expect(revive[1]).toBeGreaterThan(revive[2]);
    // Each zone's storms.
    strips.forEach((z, k) => expect(sim.storms.filter((s) => sim.world.stripAt(s.from) === k).map((s) => s.kind)).toEqual(z.storms));
    // Neutral shacks: in each strip those of its zone.
    const shacks = (k: number) => sim.shacks.filter((s) => sim.world.stripAt(s.pos) === k).map((s) => s.kind).sort();
    strips.forEach((z, k) => expect(shacks(k)).toEqual([...z.neutralShacks].sort()));
  }, 60000);

  it('keeps games in their strip when they move on', () => {
    const sim = new Sim(mixed(7), 8);
    const before = {
      ranges: sim.ranges.map((r) => sim.world.stripAt(r.arena.center)),
      crowns: sim.crowns.map((c) => sim.world.stripAt(c.pos)),
    };
    // A crown carried off into another zone still makes way for one in its own.
    for (const c of sim.crowns) c.known = { pos: v(c.pos.x + 320, c.pos.z), at: 0 };
    for (let i = 0; i < 6; i++) {
      for (const r of sim.ranges) sim.moveRange(r);
      for (const c of sim.crowns) sim.placeCrown(c);
    }
    expect(sim.ranges.map((r) => sim.world.stripAt(r.arena.center))).toEqual(before.ranges);
    expect(sim.crowns.map((c) => sim.world.stripAt(c.pos))).toEqual(before.crowns);
    const blooms = sim.blooms.map((b) => sim.world.stripAt(b.from));
    const storms = sim.storms.map((s) => sim.world.stripAt(s.from));
    step(sim, 600);
    expect(sim.blooms.map((b) => sim.world.stripAt(b.to))).toEqual(blooms);
    expect(sim.storms.map((s) => sim.world.stripAt(s.to))).toEqual(storms);
    // Mushrooms: each strip has its zone's number, but for one that may just have burst.
    const mushrooms = perStrip(sim.world, sim.mushrooms.filter((m) => m.state === 'growing').map((m) => m.pos));
    [ZONES[0], ZONES[1], ZONES[2], ZONES[1]].forEach((z, k) => {
      expect(mushrooms[k]).toBeLessThanOrEqual(z.games.mushrooms!);
      expect(mushrooms[k]).toBeGreaterThanOrEqual(z.games.mushrooms! - 1);
    });
  }, 60000);

  it('lets kites pull a storm into another zone, and the wind takes it back', () => {
    const sim = new Sim(mixed(), 8);
    sim.storms.length = 0;
    const storm = sim.addStorm('light', v(155, 0), v(150, 0));
    const p = sim.addPlayer({ name: 'P', color: 0, skills: { sight: 4, sixthSense: 4, running: 4 }, pos: v(168, 0) });
    p.kite = storm.id;
    sim.time += 1;
    sim.stepKites();
    expect(sim.world.stripAt(storm.to)).toBe(1);
    p.kite = null;
    sim.time = storm.arrivesAt;
    expect(sim.world.stripAt(stormPos(storm, sim.time))).toBe(1);
    sim.sendStorm(storm);
    expect(sim.world.stripAt(storm.to)).toBe(0);
  });

  it('pays what the zone pays where it happens', () => {
    const sim = new Sim(mixed(), 6);
    const at = (x: number) => sim.payAt(v(x, 0)).flower;
    expect([at(0), at(320), at(640), at(-320)]).toEqual([ZONES[0], ZONES[1], ZONES[2], ZONES[1]].map((z) => Math.round(z.multiplier.soloSafe * COINS_PER_FLOWER)));
    // Where you start: the start zone's pay.
    expect(sim.pay.flower).toBe(COINS_PER_FLOWER);
  });

  it('has each zone\'s own rules in its strip: villages at war', () => {
    const sim = new Sim(mixed(), 6);
    const skills = { sight: 4, sixthSense: 4, running: 4 };
    const player = (x: number) => sim.addPlayer({ name: `P${x}`, color: 0, skills, pos: v(x, 0) });
    // Devils are out for longer where villages are at war.
    for (const [strip, seconds] of [[1, DEVIL_QUEST_SECONDS], [2, PACK_SECONDS]]) {
      const totem = sim.totems.find((t) => t.kind === 'devil' && sim.world.stripAt(t.pos) === strip)!;
      const p = player(strip);
      p.pos = { ...totem.pos };
      sim.startPack(p, totem);
      expect(p.quest!.until - sim.time).toBeCloseTo(seconds);
      expect(sim.world.stripAt(totem.pos)).toBe(strip);
    }
    // Taking a coin magnet takes the loot too, in every zone.
    for (const [x, coins] of [[0, 25], [640, 25]]) {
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
