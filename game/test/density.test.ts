import { describe, expect, it } from 'vitest';
import { AIDirector, BLOOM_COMFORT, BotBrain } from '../src/sim/ai';
import { dist, Rng, Vec2 } from '../src/sim/math';
import { playersIn, populate, worldOptionsFor } from '../src/sim/roster';
import {
  BLOOM_RADIUS,
  bloomPos,
  Player,
  Sim,
} from '../src/sim/sim';
import { isShop } from '../src/sim/shacks';
import { villages } from '../src/sim/shops';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

/**
 * How players spread over the games of a zone, and how often each game stands unplayed: plays a game with bots and prints one
 * line of numbers. Too slow for every test run; scripts/density.mjs plays many games: node scripts/density.mjs start 1,2,3,4
 * In the mixed world it looks at one square: DENSITY_ZONE=mixed AT=start. To try out other numbers: GAMES='{"blooms":5}', ZONE='{"halfSize":160}'.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = 1 / 20;
/** Closer to the sea than this is along the edge of the map (meters). */
const SHORE = 60;
const WARMUP = Number(env.WARMUP ?? 240);
const MEASURE = Number(env.MEASURE ?? 900);
const BOTS = Number(env.BOTS ?? playersIn(zoneOf(env.DENSITY_ZONE)));

describe.runIf(env.DENSITY_ZONE)('how players spread over the games', () => {
  it('measure', () => {
    const seed = Number(env.SEED ?? 3);
    const zone = zoneOf(env.DENSITY_ZONE);
    const sim = new Sim(new World(seed, undefined, { ...zone, ...JSON.parse(env.ZONE ?? '{}') }), seed + 1, { ...worldOptionsFor(BOTS), ...JSON.parse(env.GAMES ?? '{}') });
    const ai = new AIDirector(sim, seed + 2);
    const human = populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: BOTS });
    sim.removePlayer(human.id);
    const w = sim.world;
    const strip = w.mixed ? zone.strips!.findIndex((z) => z.id === (env.AT ?? 'start')) : 0;
    const here = (at: Vec2) => !w.mixed || w.stripAt(at) === strip;

    const n: Record<string, number> = { minutes: MEASURE / 60 };
    const add = (k: string, x = 1) => (n[k] = (n[k] ?? 0) + x);
    /** Since when each place stands unplayed, by its key. */
    const idle = new Map<string, number>();
    /** One look (a second) at a place of this kind, with this many players in it. */
    const look = (kind: string, id: number, players: number) => {
      add(`places.${kind}`);
      add(`players.${kind}`, players);
      if (!players) add(`empty.${kind}`);
      add(`hist.${kind}.${Math.min(players, 12)}`);
      const key = `${kind}${id}`;
      if (players) idle.delete(key);
      else {
        const since = idle.get(key) ?? sim.time;
        idle.set(key, since);
        n[`longest.${kind}`] = Math.max(n[`longest.${kind}`] ?? 0, sim.time - since);
      }
    };

    let seq = 0;
    const dice = new Rng(seed + 99);
    for (let i = 0, t = 0; t < WARMUP + MEASURE; t = ++i * DT) {
      ai.update(DT);
      sim.step(DT);
      for (const e of sim.events) {
        if (e.seq <= seq) continue;
        seq = e.seq;
        if (t >= WARMUP && (e.type === 'mushroom' || e.type === 'mushroomBurst') && e.at && here(e.at)) add(`n.${e.type}`);
      }
      if (i % 20) continue;
      // Towns, from the very start of the game: when there are so many shops, villages (shops close together) and town squares for the first time.
      const built = sim.shacks.filter((s) => s.owner >= 0 && here(s.pos));
      const squares = built.filter((s) => s.kind === 'town').length;
      const many = { shop: built.filter((s) => isShop(s.kind)).length, village: villages(built).length, town: squares };
      for (const [what, count] of Object.entries(many)) for (let k = 1; k <= count; k++) n[`first.${what}.${k}`] ??= t / 60;
      // The plan for the Meadows: one town (a square with two shops or more) in the middle, and three to five around it.
      const mid = w.middleOf(strip);
      const towns = built.filter((s) => s.kind === 'town' && villages(built).some((v) => v.name === s.town));
      const central = towns.filter((s) => dist(s.pos, mid) <= 90).length;
      const planned = central === 1 && towns.length >= 4 && towns.length <= 6;
      if (planned) n['first.plan.1'] ??= t / 60;
      if (t < WARMUP) continue;
      add('central', central ? 1 : 0);
      add('planned', planned ? 1 : 0);
      add('towns', towns.length);
      add(`has.${Math.min(6, towns.length)}`);
      if (i % 200 === 0)
        for (const [k, a] of towns.entries())
          for (const b of towns.slice(k + 1)) {
            n.closest = Math.min(n.closest ?? Infinity, dist(a.pos, b.pos));
            if (!sim.roads.joined(a.id).has(b.id) || dist(a.pos, b.pos) > 240) continue;
            // (The length of a route counts a road for as much as it is faster.)
            const walk = (sim.roads.route(a.pos, b.pos)?.length ?? dist(a.pos, b.pos)) / 4.2;
            add('walks');
            add('walk', walk);
            n.leastWalk = Math.min(n.leastWalk ?? Infinity, walk);
          }
      add('looks');
      const all = sim.players.filter((p) => here(p.pos));
      const alive = all.filter((p) => !p.ghost);
      const brain = (p: Player): BotBrain => ai.brainFor(p.id)!;
      add('alive', alive.length);
      for (const p of all) add(`mode.${p.ghost ? 'ghost' : brain(p).mode}`);

      // Flower hunts: who is out for flowers there, and everyone a player would see in it.
      const pickers = alive.filter((p) => brain(p).mode === 'hunt');
      let inBlooms = 0;
      for (const b of sim.blooms) {
        const c = bloomPos(b, sim.time);
        if (!here(c)) continue;
        const k = pickers.filter((p) => dist(p.pos, c) <= BLOOM_RADIUS).length;
        const body = alive.filter((p) => dist(p.pos, c) <= BLOOM_RADIUS).length;
        look('bloom', b.id, k);
        add('bloomAll', body);
        inBlooms += k;
        add('flowers', sim.flowers.filter((f) => f.state === 'growing' && dist(f.pos, c) <= BLOOM_RADIUS).length);
        // What a picker finds around them, rather than what a bloom has on average.
        add('withPicker', k * k);
        if (k > BLOOM_COMFORT) add('pickersCrowded', k);
        if (k > 8) add('pickersPacked', k);
        if (k > BLOOM_COMFORT) add('bloomsCrowded');
      }
      add('pickers', pickers.length);
      add('pickersIn', inBlooms);

      // How far from the sea each kind of place is, against anywhere on dry land.
      const edge = (kind: string, at: Vec2) => {
        add(`sites.${kind}`);
        if (w.inlandAt(at) < SHORE) add(`shore.${kind}`);
      };
      for (const b of sim.blooms) if (here(bloomPos(b, sim.time))) edge('bloom', bloomPos(b, sim.time));
      for (const r of sim.ranges) if (r.game && here(r.arena.center)) edge('shoot', r.arena.center);
      for (const f of sim.fields) if (here(f.arena.center)) edge('ball', f.arena.center);
      edge('land', w.findLand(dice, mid, 0, w.halfSize * 1.4, strip));
      add('armed', alive.filter((p) => p.carried !== null).length);

      for (const r of sim.ranges) {
        if (!here(r.arena.center)) continue;
        add('spots.shoot');
        if (r.game && !r.game.leaving) look('shoot', r.arena.id, alive.filter((p) => brain(p).mode === 'shoot' && sim.rangeOf(p) === r).length);
      }
      for (const f of sim.fields) if (here(f.arena.center)) look('ball', f.arena.id, alive.filter((p) => brain(p).mode === 'ball' && sim.fieldOf(p) === f).length);
      for (const c of sim.golfCourses) if (here(c.tee)) look('golf', c.id, sim.golfBalls.filter((b) => b.course === c.id).length);
      for (const c of sim.crowns) if (sim.hasCrown(c) && here(c.known.pos)) look('crown', c.id, alive.filter((p) => brain(p).mode === 'crown').length);
      const teams = ai.teams.filter((x) => x.strip === strip);
      const herds = new Set(sim.deer.filter((d) => here(d.pos)).map((d) => d.herd));
      for (const h of herds) look('deer', h, teams.filter((x) => x.intel?.herd === h).reduce((s, x) => s + x.members.size, 0));
      add('teams', teams.length);
      for (const d of sim.droves) if (here(d.stops[0])) look('cattle', d.id, alive.filter((p) => brain(p).mode === 'drive').length);

      // Over the land: the share of 50 m squares with nobody in it, and how many others are within 25 m of a player.
      const cells = new Set(alive.map((p) => `${Math.floor(p.pos.x / 50)},${Math.floor(p.pos.z / 50)}`));
      add('cells', cells.size);
      for (const p of alive) add('near25', alive.filter((q) => q !== p && dist(p.pos, q.pos) <= 25).length);
    }
    console.log(`RESULT ${JSON.stringify(n)}`);
    expect(n.looks).toBeGreaterThan(0);
  }, 3_600_000);
});
