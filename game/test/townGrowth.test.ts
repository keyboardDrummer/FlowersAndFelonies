import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { dist, within } from '../src/sim/math';
import { playersIn, populate, worldOptionsFor } from '../src/sim/roster';
import { isShop, Shack } from '../src/sim/shacks';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

/**
 * How towns grow (see Town development in balanceGuide.md): plays one game with bots, follows every town from the moment its square stands, and
 * prints when it got what, and how much of it there was at some ages. Too slow for every test run; scripts/towns.mjs plays many games.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = 1 / 20;
const MEASURE = Number(env.MEASURE ?? 1800);
/** The ages at which a town is counted (minutes). */
const AGES = [0, 2, 5, 10, 15, 20, 25];
/** The economy of a town is what comes in over this long (minutes). */
const WINDOW = 5;
/** What stands this close to the square, and closer to it than to another, is part of the town (meters): as far as its web of roads goes. */
const AROUND = 60;

interface Town {
  square: Shack;
  born: number;
  /** When it got each thing for the first time (minutes after its square). */
  first: Record<string, number>;
  /** What there was of each, by age. */
  at: Record<number, Record<string, number>>;
  /** Every minute: its age, what was spent in its shops and paid for its crates in the last WINDOW minutes (coins a minute), what the shops earned of that, and what there was. */
  rows: Record<string, number>[];
  /** All that was spent and paid until now, at the end of each minute. */
  spent: { shops: number; crates: number; earned: number }[];
  /** When its square or its last shop was lost (minutes after its square). */
  died?: number;
}

describe.runIf(env.TOWNS)('how towns grow', () => {
  it('plays one game', () => {
    const seed = Number(env.SEED ?? 3);
    const zone = zoneOf(env.TOWNS);
    const players = playersIn(zone);
    const sim = new Sim(new World(seed, undefined, zone), seed + 1, worldOptionsFor(players));
    const ai = new AIDirector(sim, seed + 2);
    populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: players - 1 });
    const towns = new Map<number, Town>();
    const age = (t: Town) => (sim.time - t.born) / 60;
    const got = (t: Town | undefined, what: string) => {
      if (t && t.died === undefined) t.first[what] ??= age(t);
    };
    const loadCrate = sim.loadCrate.bind(sim);
    sim.loadCrate = (p, c, b) => {
      if (c.slot !== null) got(towns.get(c.from), 'wagon');
      loadCrate(p, c, b);
    };
    /** All that came in at each town, by the id of its square. */
    const till = new Map<number, { shops: number; crates: number; earned: number }>();
    const book = (square: number, what: 'shops' | 'crates' | 'earned', coins: number) => {
      const t = till.get(square) ?? { shops: 0, crates: 0, earned: 0 };
      till.set(square, t);
      t[what] += coins;
    };
    const sellCrate = sim.sellCrate.bind(sim);
    sim.sellCrate = (p, c, town) => {
      book(c.from, 'crates', sim.cratePay(c, town.pos));
      sellCrate(p, c, town);
    };
    const had = new Map<number, { sales: number; earned: number }>();
    const count = (square: Shack): Record<string, number> => {
      const n: Record<string, number> = {};
      const add = (k: string) => (n[k] = (n[k] ?? 0) + 1);
      const squares = sim.shacks.filter((s) => s.kind === 'town');
      const nearest = (s: Shack) => squares.every((q) => dist(s.pos, q.pos) >= dist(s.pos, square.pos));
      const kinds = new Set<string>();
      for (const s of sim.shacks) {
        if (s === square || s.owner < 0) continue;
        if (isShop(s.kind) || s.kind === 'hovel') {
          if (s.village !== square.town) continue;
          if (isShop(s.kind)) {
            add('shops');
            kinds.add(s.kind);
          }
        } else if (!within(s.pos, square.pos, AROUND) || !nearest(s)) continue;
        add(s.kind);
      }
      n.kinds = kinds.size;
      n.roads = sim.roads.roads.filter((r) => r.from === square || r.to === square).length;
      n.joined = sim.roads.towns(square.id).length;
      n.partners = sim.tradePartners(square).length;
      n.walls = sim.walls.filter((w) => within(w.center, square.pos, 1)).length;
      n.crates = sim.crates.filter((c) => c.from === square.id && c.slot !== null).length;
      return n;
    };
    for (let i = 0; i < MEASURE / DT; i++) {
      ai.update(DT);
      sim.step(DT);
      if (i % 20) continue;
      for (const s of sim.shacks) if (s.kind === 'town' && !towns.has(s.id)) towns.set(s.id, { square: s, born: sim.time, first: {}, at: {}, rows: [], spent: [] });
      for (const s of sim.shacks) {
        if (s.owner < 0 || !isShop(s.kind)) continue;
        const was = had.get(s.id);
        had.set(s.id, { sales: s.sales, earned: s.earned });
        const square = s.village ? sim.shacks.find((q) => q.kind === 'town' && q.town === s.village) : undefined;
        if (!square) continue;
        book(square.id, 'shops', s.sales - (was?.sales ?? 0));
        book(square.id, 'earned', s.earned - (was?.earned ?? 0));
      }
      for (const t of towns.values()) {
        if (t.died !== undefined) continue;
        const n = count(t.square);
        if (!sim.shacks.includes(t.square) || !n.shops) {
          t.died = age(t);
          continue;
        }
        for (const [k, x] of Object.entries(n)) {
          if (x) got(t, k);
          // (And when the second, third... shop and kind came, and the full four hovels, and more.)
          if (k === 'shops' || k === 'kinds' || k === 'joined') for (let j = 2; j <= x; j++) got(t, `${k} ${j}`);
          if (k === 'hovel') for (const j of [4, 8, 12, 16, 20]) if (x >= j) got(t, `${k} ${j}`);
        }
        while (age(t) >= t.spent.length) {
          const now = { ...(till.get(t.square.id) ?? { shops: 0, crates: 0, earned: 0 }) };
          t.spent.push(now);
          const then = t.spent[t.spent.length - 1 - WINDOW];
          if (then) t.rows.push({ ...n, age: t.spent.length - 1, buys: (now.shops - then.shops) / WINDOW, trade: (now.crates - then.crates) / WINDOW, earns: (now.earned - then.earned) / WINDOW });
        }
        for (const a of AGES) if (age(t) >= a) t.at[a] ??= n;
      }
    }
    const out = [...towns.values()].map((t) => ({ born: t.born / 60, first: t.first, at: t.at, rows: t.rows, died: t.died, end: t.died ?? age(t) }));
    console.log(`RESULT ${JSON.stringify({ minutes: MEASURE / 60, players, towns: out })}`);
    expect(out.length).toBeGreaterThan(0);
  }, 900_000);
});
