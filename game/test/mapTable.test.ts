import { describe, expect, it } from 'vitest';
import type { AIDirector, BotBrain } from '../src/sim/ai';
import { HovelLead } from '../src/sim/hovels';
import { StableLead } from '../src/sim/stables';
import { makeSnapshot, sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { Keeper, SQUARE } from '../src/sim/keepers';
import {
  add,
  dist,
  fromHeading,
  Rng,
  scale,
  v,
} from '../src/sim/math';
import {
  BOT_MAP_FEE,
  MAP_FEE,
  MAP_FEE_MAX,
  MAP_TABLE_COST,
  MAP_TABLE_REACH,
  SHACK_HP,
} from '../src/sim/shacks';
import {
  emptyInput,
  feeOf,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { diff, patch, toWire } from '../src/sync';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const world = new World(7);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function setup(land = world) {
  const sim = new Sim(land, 5, { blooms: 0, shootSpots: 0, crowns: 0, storms: [] });
  const at = sim.findTotemSpot();
  const player = (name: string, dx: number) => {
    const p = sim.addPlayer({ name, color: 0, skills, isHuman: true, pos: add(at, v(dx, 0)) });
    p.coins = 1000;
    return p;
  };
  const [ann, bea] = [player('Ann', 1.8), player('Bea', -1.8)];
  const table = sim.placeShack('crystal', at, 0, ann);
  return { sim, table, ann, bea };
}
function press(sim: Sim, p: Player, i: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...i };
  sim.step(DT);
}

describe('a map table', () => {
  it('shows the map to who pays, and its owner gets all of it', () => {
    const { sim, table, ann, bea } = setup();
    press(sim, bea, { readMap: { table: table.id, fee: MAP_FEE } });
    expect(bea.readingMap).toBe(table.id);
    expect([ann.coins, bea.coins, table.earned]).toEqual([1000 + MAP_FEE, 1000 - MAP_FEE, MAP_FEE]);
    // Once a look, not every tick or press.
    press(sim, bea, { readMap: { table: table.id, fee: MAP_FEE } });
    expect(bea.coins).toBe(1000 - MAP_FEE);
    press(sim, bea, { stopMap: true });
    expect(bea.readingMap).toBeUndefined();
    press(sim, bea, { readMap: { table: table.id, fee: MAP_FEE } });
    expect(bea.coins).toBe(1000 - 2 * MAP_FEE);
  });

  it('pays no more than the price in a town either', () => {
    const { sim, table, ann, bea } = setup();
    sim.placeShack('town', add(table.pos, v(0, 8)), 0, ann);
    press(sim, bea, { readMap: { table: table.id, fee: MAP_FEE } });
    expect(ann.coins + bea.coins).toBe(2000);
  });

  it('has the price its owner sets, and nobody else', () => {
    const { sim, table, ann, bea } = setup();
    press(sim, bea, { setFee: 0 });
    expect(feeOf(table)).toBe(MAP_FEE);
    press(sim, ann, { setFee: 40 });
    expect(feeOf(table)).toBe(40);
    // Bea still saw the old price: she does not pay the new one unasked.
    press(sim, bea, { readMap: { table: table.id, fee: MAP_FEE } });
    expect(bea.readingMap).toBeUndefined();
    bea.coins = 39;
    press(sim, bea, { readMap: { table: table.id, fee: 40 } });
    expect([bea.readingMap, bea.coins]).toEqual([undefined, 39]);
    press(sim, ann, { setFee: 1e6 });
    expect(feeOf(table)).toBe(MAP_FEE_MAX);
    press(sim, ann, { setFee: 0 });
    press(sim, bea, { readMap: { table: table.id, fee: 0 } });
    expect([bea.readingMap, bea.coins]).toEqual([table.id, 39]);
  });

  it('is free for its owner, and for all once the owner left', () => {
    const { sim, table, ann, bea } = setup();
    press(sim, ann, { readMap: { table: table.id, fee: 0 } });
    expect([ann.readingMap, ann.coins]).toEqual([table.id, 1000]);
    sim.removePlayer(ann.id);
    press(sim, bea, { readMap: { table: table.id, fee: 0 } });
    expect([bea.readingMap, bea.coins]).toEqual([table.id, 1000]);
  });

  it('shows nothing any more once you walk away or die, or it comes down', () => {
    const ends: ((s: ReturnType<typeof setup>) => void)[] = [
      ({ table, bea }) => (bea.pos = add(table.pos, v(-MAP_TABLE_REACH - 1, 0))),
      ({ bea }) => (bea.ghost = true),
      ({ sim, table, bea }) => {
        for (let i = 0; i < SHACK_HP; i++) sim.hitShack(table, bea, 'axe');
      },
    ];
    for (const end of ends) {
      const s = setup();
      press(s.sim, s.bea, { readMap: { table: s.table.id, fee: MAP_FEE } });
      expect(s.bea.readingMap).toBe(s.table.id);
      end(s);
      press(s.sim, s.bea, {});
      expect(s.bea.readingMap).toBeUndefined();
    }
    const { sim, table, bea } = setup();
    bea.ghost = true;
    press(sim, bea, { readMap: { table: table.id, fee: MAP_FEE } });
    expect(bea.readingMap).toBeUndefined();
  });

  it('works over the network', () => {
    const { sim, table, bea } = setup();
    const old = toWire(makeSnapshot(sim));
    const guest = structuredClone(old);
    const seen = () => (guest.players as Player[]).find((p) => p.id === bea.id)!.readingMap;
    press(sim, bea, { readMap: { table: table.id, fee: MAP_FEE } });
    const during = toWire(makeSnapshot(sim));
    patch(guest, diff(old, during));
    expect(seen()).toBe(table.id);
    press(sim, bea, { stopMap: true });
    patch(guest, diff(during, toWire(makeSnapshot(sim))));
    expect(seen()).toBeUndefined();
    const clean = (i: object) => sanitizeInput(emptyInput(), { ...emptyInput(), ...i } as PlayerInput);
    expect(clean({ readMap: { table: 1, fee: 5, x: 1 } }).readMap).toEqual({ table: 1, fee: 5 });
    for (const bad of [5, null, { table: 1 }, { table: 'a', fee: 1 }]) expect(clean({ readMap: bad }).readMap).toBeUndefined();
    expect(clean({ setFee: -3 }).setFee).toBe(0);
    expect(clean({ setFee: 'x' }).setFee).toBeUndefined();
    expect(clean({ build: { kind: 'crystal', turn: 0, fee: 1e9 } }).build!.fee).toBe(MAP_FEE_MAX);
  });

  it('is built by bots at their town, once, for a low price', () => {
    const { sim, table, ann } = setup(new World(5, undefined, zoneOf('start')));
    sim.shacks.splice(sim.shacks.indexOf(table), 1);
    const square = table.pos;
    sim.placeShack('town', square, 0, ann);
    for (const [i, kind] of (['melee', 'boots'] as const).entries()) {
      const way = i * Math.PI;
      sim.placeShack(kind, add(square, scale(fromHeading(way), SQUARE)), way + Math.PI, ann);
    }
    const keeper = new Keeper({ sim, player: ann, hovelLead: () => new HovelLead({ sim } as AIDirector), stableLead: () => new StableLead({ sim } as AIDirector) } as BotBrain, new Rng(1));
    keeper.roads = false;
    ann.coins = 5000;
    for (let t = 0; t < 60; t += 0.5) {
      ann.input = emptyInput();
      keeper.look([], 1e9);
      if (keeper.wants(true, false)) {
        const to = keeper.work(ann.input);
        if (to) ann.pos = { ...to };
      }
      sim.step(0.5);
    }
    const tables = sim.shacks.filter((s) => s.kind === 'crystal');
    expect(tables).toHaveLength(1);
    expect(feeOf(tables[0])).toBe(BOT_MAP_FEE);
    expect(BOT_MAP_FEE).toBeLessThan(MAP_FEE);
    expect(dist(tables[0].pos, square)).toBeLessThan(20);
    expect(ann.coins).toBeLessThanOrEqual(5000 - MAP_TABLE_COST);
  });

  it('has a playtest', () => {
    const sim = new Sim(new World(11), 5);
    const { me } = startPlaytest('crystal', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    expect(sim.shacks.filter((s) => s.kind === 'crystal').map((s) => s.owner === me.id)).toEqual([true, false]);
  });
});
