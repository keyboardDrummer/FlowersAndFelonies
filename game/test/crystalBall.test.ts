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
  BALL_COST,
  BALL_FEE,
  BALL_FEE_MAX,
  BALL_REACH,
  BOT_BALL_FEE,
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
  const ball = sim.placeShack('crystal', at, 0, ann);
  return { sim, ball, ann, bea };
}
function press(sim: Sim, p: Player, i: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...i };
  sim.step(DT);
}

describe('a crystal ball', () => {
  it('shows the map to who pays, and its owner gets all of it', () => {
    const { sim, ball, ann, bea } = setup();
    press(sim, bea, { scry: { ball: ball.id, fee: BALL_FEE } });
    expect(bea.scrying).toBe(ball.id);
    expect([ann.coins, bea.coins, ball.earned]).toEqual([1000 + BALL_FEE, 1000 - BALL_FEE, BALL_FEE]);
    // Once a look, not every tick or press.
    press(sim, bea, { scry: { ball: ball.id, fee: BALL_FEE } });
    expect(bea.coins).toBe(1000 - BALL_FEE);
    press(sim, bea, { stopScry: true });
    expect(bea.scrying).toBeUndefined();
    press(sim, bea, { scry: { ball: ball.id, fee: BALL_FEE } });
    expect(bea.coins).toBe(1000 - 2 * BALL_FEE);
  });

  it('pays no more than the price in a town either', () => {
    const { sim, ball, ann, bea } = setup();
    sim.placeShack('town', add(ball.pos, v(0, 8)), 0, ann);
    press(sim, bea, { scry: { ball: ball.id, fee: BALL_FEE } });
    expect(ann.coins + bea.coins).toBe(2000);
  });

  it('has the price its owner sets, and nobody else', () => {
    const { sim, ball, ann, bea } = setup();
    press(sim, bea, { setFee: 0 });
    expect(feeOf(ball)).toBe(BALL_FEE);
    press(sim, ann, { setFee: 40 });
    expect(feeOf(ball)).toBe(40);
    // Bea still saw the old price: she does not pay the new one unasked.
    press(sim, bea, { scry: { ball: ball.id, fee: BALL_FEE } });
    expect(bea.scrying).toBeUndefined();
    bea.coins = 39;
    press(sim, bea, { scry: { ball: ball.id, fee: 40 } });
    expect([bea.scrying, bea.coins]).toEqual([undefined, 39]);
    press(sim, ann, { setFee: 1e6 });
    expect(feeOf(ball)).toBe(BALL_FEE_MAX);
    press(sim, ann, { setFee: 0 });
    press(sim, bea, { scry: { ball: ball.id, fee: 0 } });
    expect([bea.scrying, bea.coins]).toEqual([ball.id, 39]);
  });

  it('is free for its owner, and for all once the owner left', () => {
    const { sim, ball, ann, bea } = setup();
    press(sim, ann, { scry: { ball: ball.id, fee: 0 } });
    expect([ann.scrying, ann.coins]).toEqual([ball.id, 1000]);
    sim.removePlayer(ann.id);
    press(sim, bea, { scry: { ball: ball.id, fee: 0 } });
    expect([bea.scrying, bea.coins]).toEqual([ball.id, 1000]);
  });

  it('shows nothing any more once you walk away or die, or it comes down', () => {
    const ends: ((s: ReturnType<typeof setup>) => void)[] = [
      ({ ball, bea }) => (bea.pos = add(ball.pos, v(-BALL_REACH - 1, 0))),
      ({ bea }) => (bea.ghost = true),
      ({ sim, ball, bea }) => {
        for (let i = 0; i < SHACK_HP; i++) sim.hitShack(ball, bea, 'axe');
      },
    ];
    for (const end of ends) {
      const s = setup();
      press(s.sim, s.bea, { scry: { ball: s.ball.id, fee: BALL_FEE } });
      expect(s.bea.scrying).toBe(s.ball.id);
      end(s);
      press(s.sim, s.bea, {});
      expect(s.bea.scrying).toBeUndefined();
    }
    const { sim, ball, bea } = setup();
    bea.ghost = true;
    press(sim, bea, { scry: { ball: ball.id, fee: BALL_FEE } });
    expect(bea.scrying).toBeUndefined();
  });

  it('works over the network', () => {
    const { sim, ball, bea } = setup();
    const old = toWire(makeSnapshot(sim));
    const guest = structuredClone(old);
    const seen = () => (guest.players as Player[]).find((p) => p.id === bea.id)!.scrying;
    press(sim, bea, { scry: { ball: ball.id, fee: BALL_FEE } });
    const during = toWire(makeSnapshot(sim));
    patch(guest, diff(old, during));
    expect(seen()).toBe(ball.id);
    press(sim, bea, { stopScry: true });
    patch(guest, diff(during, toWire(makeSnapshot(sim))));
    expect(seen()).toBeUndefined();
    const clean = (i: object) => sanitizeInput(emptyInput(), { ...emptyInput(), ...i } as PlayerInput);
    expect(clean({ scry: { ball: 1, fee: 5, x: 1 } }).scry).toEqual({ ball: 1, fee: 5 });
    for (const bad of [5, null, { ball: 1 }, { ball: 'a', fee: 1 }]) expect(clean({ scry: bad }).scry).toBeUndefined();
    expect(clean({ setFee: -3 }).setFee).toBe(0);
    expect(clean({ setFee: 'x' }).setFee).toBeUndefined();
    expect(clean({ build: { kind: 'crystal', turn: 0, fee: 1e9 } }).build!.fee).toBe(BALL_FEE_MAX);
  });

  it('is built by bots at their town, once, for a low price', () => {
    const { sim, ball, ann } = setup(new World(5, undefined, zoneOf('start')));
    sim.shacks.splice(sim.shacks.indexOf(ball), 1);
    const square = ball.pos;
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
    const balls = sim.shacks.filter((s) => s.kind === 'crystal');
    expect(balls).toHaveLength(1);
    expect(feeOf(balls[0])).toBe(BOT_BALL_FEE);
    expect(BOT_BALL_FEE).toBeLessThan(BALL_FEE);
    expect(dist(balls[0].pos, square)).toBeLessThan(20);
    expect(ann.coins).toBeLessThanOrEqual(5000 - BALL_COST);
  });

  it('has a playtest', () => {
    const sim = new Sim(new World(11), 5);
    const { me } = startPlaytest('crystal', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    expect(sim.shacks.filter((s) => s.kind === 'crystal').map((s) => s.owner === me.id)).toEqual([true, false]);
  });
});
