import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { bootSpec } from '../src/sim/boots';
import { bestShop } from '../src/sim/keepers';
import {
  add,
  dist,
  v,
  Vec2,
  wrap,
} from '../src/sim/math';
import { FIGHTERS_PER_SHOP } from '../src/sim/rules/war';
import { emptyInput, Player, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { ZoneId, zoneOf } from '../src/sim/zones';

const DT = 1 / 20;
const skills = { sight: 4, sixthSense: 4, running: 4 };

/** Two villages of two shops each, with an owner for each. */
function setup(zone: ZoneId = 'warzone') {
  const sim = new Sim(new World(5, undefined, zoneOf(zone)), 6, { storms: 0 });
  sim.shacks.length = 0;
  const join = (name: string, pos: Vec2) => sim.addPlayer({ name, color: 0, skills, pos });
  const [ann, ben] = [join('Ann', v(-100, -100)), join('Ben', v(100, 100))];
  const shops = [
    sim.placeShack('boots', v(40, 40), 0, ann),
    sim.placeShack('melee', v(50, 40), 0, ann),
    sim.placeShack('boots', v(-40, 40), 0, ben),
    sim.placeShack('melee', v(-50, 40), 0, ben),
  ];
  sim.step(DT);
  return { sim, ann, ben, join, shops, east: shops[0].village!, west: shops[2].village! };
}
const shopAt = (sim: Sim, p: Player, pos: Vec2) => {
  p.pos = wrap(add(pos, v(2, 0)));
  p.coins = 1000;
  p.input = { ...emptyInput(), boots: 'runner' };
  sim.step(DT);
  p.input = emptyInput();
};

describe('villages at war', () => {
  it('have on their side who owns a shop there, and who shops there', () => {
    const { sim, ann, ben, join, shops, east, west } = setup();
    expect([ann.village, ben.village]).toEqual([east, west]);
    const cas = join('Cas', v(0, 0));
    expect(cas.village).toBeUndefined();
    shopAt(sim, cas, shops[0].pos);
    expect(cas.boots).toBe('runner');
    expect(cas.village).toBe(east);
    expect([sim.atWar(cas, ann), sim.atWar(cas, ben)]).toEqual([false, true]);
    // Buying at the other one changes sides, but not for who has a shop.
    shopAt(sim, cas, shops[2].pos);
    expect(cas.village).toBe(west);
    shopAt(sim, ann, shops[2].pos);
    expect(ann.village).toBe(east);
  });

  it('have room for so many fighters a shop', () => {
    const { sim, join, shops, east } = setup();
    const people = Array.from({ length: 2 * FIGHTERS_PER_SHOP + 1 }, (_, i) => join(`p${i}`, v(0, i * 3)));
    for (const p of people) shopAt(sim, p, shops[0].pos);
    // Ann is one of them.
    expect(people.filter((p) => p.village === east)).toHaveLength(2 * FIGHTERS_PER_SHOP - 1);
    expect(people.every((p) => p.boots === 'runner')).toBe(true);
  });

  it('pay for a kill out of the pocket of the enemy, and nothing for one of their own', () => {
    const { sim, ann, ben, join, shops, east } = setup();
    const cas = join('Cas', v(0, 0));
    shopAt(sim, cas, shops[0].pos);
    for (const p of [ann, ben, cas]) p.coins = 1000;
    expect([sim.killPays(cas, ben), sim.killPays(ben, cas), sim.killPays(cas, ann)]).toEqual([true, true, false]);
    sim.kill(ben, cas, 'sword', 'sword');
    expect(cas.coins).toBeGreaterThan(1000);
    expect(cas.coins + ben.coins).toBe(2000);
    const had = cas.coins;
    sim.kill(ann, cas, 'sword', 'sword');
    expect([cas.coins, ann.coins]).toEqual([had, 1000]);
    // Dead or alive, they fight for the same village.
    expect(ann.village).toBe(east);
  });

  it('are over when no shop of it stands', () => {
    const { sim, ann, ben, west } = setup();
    sim.shacks.splice(0, 2);
    for (let t = 0; t < 1.2; t += DT) sim.step(DT);
    expect([ann.village, ben.village]).toEqual([undefined, west]);
    expect(sim.killPays(ben, ann)).toBe(false);
  });

  it('are only in Frozen Hell', () => {
    for (const zone of ['start', 'average'] as const) {
      const { sim, ann, ben } = setup(zone);
      expect([ann.village, ben.village]).toEqual([undefined, undefined]);
      expect(sim.killPays(ann, ben)).toBe(false);
    }
  });

  it('keep bots away from the shops of the enemy, if there is another', () => {
    const { sim, ann, shops } = setup();
    const near = wrap(add(shops[2].pos, v(10, 0)));
    expect(bestShop(sim, near, 'boots', Infinity, bootSpec('runner')!.price)!.shop).toBe(shops[2]);
    expect(bestShop(sim, near, 'boots', Infinity, bootSpec('runner')!.price, ann)!.shop).toBe(shops[0]);
  });

  it('raid each other: armed bots gather and march on the other village together', () => {
    const { sim, shops, east, west } = setup();
    const ai = new AIDirector(sim, 6);
    for (const [side, home] of [[east, shops[0]], [west, shops[2]]] as const)
      for (let i = 0; i < 8; i++) {
        const p = sim.addPlayer({ name: `${side}${i}`, color: 0, skills, pos: sim.world.findLand(sim.rng, home.pos, 5, 15) });
        p.village = side;
        p.carried = p.item = 'sword';
        p.coins = 300;
        ai.add(p, { aggression: 0.9, teamwork: 0.9 });
      }
    let marched = false;
    let closest = Infinity;
    for (let t = 0; t < 180 && closest > 25; t += DT) {
      ai.update(DT);
      sim.step(DT);
      marched ||= sim.events.some((e) => e.type === 'raid' && / march on /.test(e.text));
      for (const r of ai.council.raids) if (r.phase !== 'gather') for (const id of r.members) closest = Math.min(closest, dist(sim.player(id)!.pos, r.target));
    }
    expect(marched).toBe(true);
    expect(closest).toBeLessThan(25);
  }, 60_000);

  it('do not freeze in a melee: whoever has a friend in the way walks around the enemy', () => {
    const { sim, east, west } = setup();
    const ai = new AIDirector(sim, 6);
    const at = sim.world.findLand(sim.rng, v(0, 0), 0, 30);
    // A tight ring, friends and enemies in turns: everyone has a friend behind whoever they could hit.
    [east, west, east, west, east, west, east, west].forEach((side, i) => {
      const p = sim.addPlayer({ name: `p${i}`, color: 0, skills, pos: wrap(add(at, v(Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)))) });
      p.village = side;
      p.carried = p.item = 'sword';
      p.coins = 90; // (Not enough for boots: nobody goes shopping.)
      ai.add(p, { aggression: 1, teamwork: 0.2 });
    });
    ai.council.raiding = false;
    const fighters = sim.players.slice(2);
    const left = () => [east, west].map((side) => fighters.filter((p) => p.village === side && !p.ghost).length);
    for (let t = 0; t < 25 && Math.min(...left()) > 1; t += DT) {
      ai.update(DT);
      sim.step(DT);
    }
    expect(Math.min(...left())).toBeLessThan(2);
  });
});
