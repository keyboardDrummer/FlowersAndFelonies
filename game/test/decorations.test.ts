import { describe, expect, it } from 'vitest';
import {
  AIDirector,
  BOT_TYPES,
  botType,
  isCreative,
} from '../src/sim/ai';
import {
  cleanDecor,
  DECOR_COLORS,
  DECOR_MAX,
  DECOR_TOTAL,
  DECORATIONS,
  DecorKind,
  DecorOrder,
  decorSpec,
} from '../src/sim/decorations';
import { COMPOSITIONS } from '../src/sim/decorator';
import {
  add,
  dist,
  heading,
  Rng,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import { botProfiles } from '../src/sim/roster';
import {
  emptyInput,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { Guest, makeSnapshot, sanitizeInput } from '../src/net';

const STEP = 1 / 30;
const build = { sight: 4, sixthSense: 4, running: 4 };

/** Open ground with room for everything in these tests. */
function meadow() {
  const sim = new Sim(new World(11), 1);
  const rng = new Rng(5);
  const spots: Vec2[] = [v(0, 0), v(0, 2), v(0, -2), v(2, 0), v(-2, 0), v(0, 4), v(2, 2), v(-2, 2), v(0, 6)];
  let at = v(0, 0);
  for (let i = 0; i < 3000; i++) {
    at = sim.world.findLand(rng, v(0, 0), 5, 150);
    if (spots.every((s) => !sim.decorSpotProblem('fountain', add(at, s)))) break;
  }
  const p = sim.addPlayer({ name: 'P', color: 0, skills: build, pos: at, isHuman: true });
  p.coins = 1000;
  return { sim, p, at };
}
const put = (sim: Sim, kind: DecorKind, pos: Vec2) => sim.placeDecor({ kind, color: 0, pos, turn: 0 });
function step(sim: Sim, p: Player, input: Partial<PlayerInput>, seconds = STEP) {
  for (let t = 0; t < seconds; t += STEP) {
    p.input = { ...emptyInput(), ...input };
    sim.step(STEP);
  }
}

describe('putting decorations down', () => {
  it('costs its price, and it stands where you want it', () => {
    const { sim, p, at } = meadow();
    const pos = add(at, v(0, 2));
    step(sim, p, { decorate: { kind: 'gnome', color: 3, pos, turn: 1 } });
    expect(p.coins).toBe(1000 - decorSpec('gnome').cost);
    expect(sim.decorations).toMatchObject([{ kind: 'gnome', color: 3, turn: 1, owner: p.id }]);
    expect(dist(sim.decorations[0].pos, pos)).toBeLessThan(0.01);
  });

  it('is refused when you are poor, dead, too far away or have too many', () => {
    const { sim, p, at } = meadow();
    const pos = add(at, v(0, 2));
    expect(sim.decorProblem(p, 'fountain', pos)).toBeNull();
    p.coins = decorSpec('fountain').cost - 1;
    expect(sim.decorProblem(p, 'fountain', pos)).toMatch(/costs/);
    p.coins = 1000;
    expect(sim.decorProblem(p, 'fountain', add(at, v(0, 9)))).toMatch(/far/);
    p.ghost = true;
    expect(sim.decorProblem(p, 'fountain', pos)).toMatch(/ghosts/);
    p.ghost = false;
    for (let i = 0; i < DECOR_MAX; i++) sim.placeDecor({ kind: 'stone', color: 0, pos: add(at, v(40, i)), turn: 0 }, p);
    expect(sim.decorProblem(p, 'fountain', pos)).toMatch(/break one/);
  });

  it('does not fit on a game, a building or another decoration', () => {
    const { sim, at } = meadow();
    if (sim.fields.length) expect(sim.decorSpotProblem('stone', sim.fields[0].arena.center)).toMatch(/game/);
    put(sim, 'stone', at);
    expect(sim.decorSpotProblem('stone', at)).toMatch(/decoration/);
    sim.placeShack('melee', add(at, v(0, 6)), 0);
    expect(sim.decorSpotProblem('stone', add(at, v(0, 6)))).toMatch(/building/);
  });

  it('always leaves room to walk between solid ones, so nobody is walled in', () => {
    const { sim, at } = meadow();
    put(sim, 'fountain', at);
    const solid = DECORATIONS.filter((d) => d.radius);
    for (const d of solid) {
      // The closest it can stand.
      let r = 0;
      while (sim.decorSpotProblem(d.id, add(at, v(0, r)))) r += 0.02;
      expect(r - d.radius - decorSpec('fountain').radius, d.id).toBeGreaterThan(0.8);
    }
  });

  it('refuses nonsense from the network', () => {
    const o: DecorOrder = { kind: 'gnome', color: 2, pos: v(1, 2), turn: 0 };
    expect(cleanDecor(o)).toEqual(o);
    for (const bad of [null, 5, {}, { ...o, kind: 'castle' }, { ...o, color: 99 }, { ...o, color: 0.5 }, { ...o, pos: { x: NaN, z: 0 } }]) expect(cleanDecor(bad), JSON.stringify(bad)).toBeUndefined();
    expect(sanitizeInput(emptyInput(), { ...emptyInput(), decorate: o }).decorate).toEqual(o);
  });

  it('forgets the oldest when the world is full, first of those who left', () => {
    const { sim, p, at } = meadow();
    const mine = sim.placeDecor({ kind: 'stone', color: 0, pos: at, turn: 0 }, p);
    for (let i = 0; i < DECOR_TOTAL + 5; i++) put(sim, 'stone', add(at, v(i, 50)));
    expect(sim.decorations).toHaveLength(DECOR_TOTAL);
    expect(sim.decorations).toContain(mine);
  });
});

describe('breaking decorations', () => {
  it('takes one stone, which flies on, and pays nothing', () => {
    const { sim, p, at } = meadow();
    put(sim, 'fountain', add(at, v(0, 4)));
    put(sim, 'topiary', add(at, v(0, 6.5)));
    step(sim, p, { aim: heading(v(0, 1)), aimDist: 6.5, use: true });
    step(sim, p, { aim: heading(v(0, 1)), aimDist: 6.5 }, 2);
    expect(sim.decorations).toHaveLength(0);
    expect(p.coins).toBe(1000);
  });

  it('takes one blow of a blade', () => {
    for (const { id } of DECORATIONS) {
      const { sim, p, at } = meadow();
      p.item = 'sword';
      put(sim, id, add(at, v(0, 1.6)));
      step(sim, p, { aim: heading(v(0, 1)), face: heading(v(0, 1)), use: true });
      step(sim, p, { aim: heading(v(0, 1)), face: heading(v(0, 1)) }, 1);
      expect(sim.decorations, id).toHaveLength(0);
      expect(p.coins).toBe(1000);
    }
  });

  it('happens when something is built on its spot', () => {
    const { sim, p, at } = meadow();
    put(sim, 'gnome', add(at, v(0, 6)));
    const other = put(sim, 'gnome', add(at, v(0, -2)));
    sim.placeShack('fun', add(at, v(0, 6)), 0);
    step(sim, p, {}, 0.5);
    expect(sim.decorations).toEqual([other]);
  });

  it('is not done by lightning', () => {
    const { sim, p, at } = meadow();
    put(sim, 'gnome', add(at, v(0, 2)));
    p.pos = add(at, v(60, 0));
    sim.lightning(add(at, v(0, 2)));
    step(sim, p, {}, 1);
    expect(sim.decorations).toHaveLength(1);
  });
});

describe('walking into decorations', () => {
  const walk = (kind: DecorKind) => {
    const { sim, p, at } = meadow();
    put(sim, kind, add(at, v(0, 2)));
    let closest = Infinity;
    for (let i = 0; i < 90; i++) {
      step(sim, p, { move: v(0, 1) });
      closest = Math.min(closest, dist(p.pos, add(at, v(0, 2))));
    }
    return { closest, far: sub(p.pos, at).z };
  };
  it('solid ones stop you, the others do not', () => {
    for (const { id, radius } of DECORATIONS) {
      const { closest, far } = walk(id);
      if (radius) expect(closest, id).toBeGreaterThan(radius);
      else expect(far, id).toBeGreaterThan(3);
    }
  });
});

describe('decorations over the network', () => {
  it('are seen by guests, as they come and go', () => {
    const { sim, at } = meadow();
    const mirror = new Sim(new World(11));
    const guest = new Guest();
    const send = () => guest.apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    const gnome = put(sim, 'gnome', add(at, v(0, 2)));
    send();
    expect(mirror.decorations).toEqual(sim.decorations);
    put(sim, 'flag', add(at, v(2, 2)));
    sim.breakDecor(gnome);
    send();
    expect(mirror.decorations).toEqual(sim.decorations);
    expect(mirror.decorations).toHaveLength(1);
  });
});

describe('artists', () => {
  it('are creative, solitary and peaceful, and the only creative type', () => {
    expect(BOT_TYPES.artist).toEqual({ aggression: 0, teamwork: 0, creativity: 1 });
    expect(Object.entries(BOT_TYPES).filter(([, t]) => isCreative(t)).map(([name]) => name)).toEqual(['artist']);
    const bots = botProfiles(80);
    for (const b of bots) expect(isCreative(b.personality)).toBe(botType(b.personality) === 'artist');
  });

  it('have compositions that fit together, in colours that exist', () => {
    for (const [name, make] of Object.entries(COMPOSITIONS)) {
      const pieces = make([1, 4], new Rng(3));
      expect(pieces.length, name).toBeGreaterThan(8);
      expect(pieces.length, name).toBeLessThanOrEqual(DECOR_MAX);
      // (What balanceGuide.md says one costs.)
      const cost = pieces.reduce((sum, p) => sum + decorSpec(p.kind).cost, 0);
      expect(cost, name).toBeGreaterThanOrEqual(100);
      expect(cost, name).toBeLessThanOrEqual(350);
      const { sim, at } = meadow();
      // (On flat empty ground everything would fit: only each other counts here.)
      let clash = 0;
      for (const p of pieces) {
        expect(DECOR_COLORS[p.color], name).toBeDefined();
        const pos = add(at, p.at);
        if (sim.decorSpotProblem(p.kind, pos)?.includes('decoration')) clash++;
        put(sim, p.kind, pos);
      }
      expect(clash, name).toBe(0);
    }
  });

  it('put down plenty, wherever they are, and nobody else does', () => {
    const count = (type: keyof typeof BOT_TYPES) => {
      const sim = new Sim(new World(11), 4);
      const ai = new AIDirector(sim, 6);
      const bots = botProfiles(3).map((b, i) => {
        const p = sim.addPlayer({ name: b.name, color: b.color, skills: b.skills, pos: sim.world.findLand(new Rng(i + 1), v(0, 0), 10, 100) });
        ai.add(p, { ...b.personality, ...BOT_TYPES[type] });
        return p;
      });
      // They start with nothing: what they put down they earned first.
      for (let t = 0; t < 900; t += 1 / 20) {
        ai.update(1 / 20);
        sim.step(1 / 20);
      }
      return bots.reduce((n, p) => n + sim.decorCount(p), 0) / bots.length;
    };
    expect(count('artist')).toBeGreaterThan(20);
    expect(count('hermit')).toBe(0);
  }, 60000);
});
