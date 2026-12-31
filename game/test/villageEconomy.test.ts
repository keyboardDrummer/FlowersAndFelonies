import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { bestShop } from '../src/sim/keepers';
import {
  angleDiff,
  dist,
  heading,
  sub,
  Vec2,
  within,
} from '../src/sim/math';
import { playersIn, populate, worldOptionsFor } from '../src/sim/roster';
import {
  blowTo,
  HOVEL_COST,
  HOVEL_UPKEEP,
  HOVEL_UPKEEP_EVERY,
  HOVELS_HOME,
  hovelSaves,
  isShop,
  isWaypoint,
  Shack,
  SHACK_COST,
  SHACK_HP,
  SHOP_UPKEEP,
  SHOP_UPKEEP_EVERY,
  TOWN_REACH,
} from '../src/sim/shacks';
import { goodsCost, VILLAGE_LINK, villages } from '../src/sim/shops';
import { type Crate, CRATE_MAKERS } from '../src/sim/crates';
import { Player, Sim } from '../src/sim/sim';
import { WAGON_PRICE } from '../src/sim/wagon';
import { stormPos, STORMS } from '../src/sim/storm';
import { WALL_TOTAL, wallMiddle } from '../src/sim/walls';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

/**
 * How many villages there are in the start zone, and how they compete (truth V1 in balanceGuide.md): plays one game with as many bots as the zone has players
 * and prints one line of numbers. Too slow for every test run; scripts/villages.mjs plays many games: npm run tune:villages
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = 1 / 20;
const WARMUP = 420;
const MEASURE = Number(env.MEASURE ?? 1800);
/** A town that has had a shop for this long (seconds) should have a road (truth V4). */
const SETTLED = 300;

describe.runIf(env.VILLAGES)('villages in the start zone', () => {
  it('plays one game', () => {
    const seed = Number(env.SEED ?? 3);
    const zone = { ...zoneOf(env.ZONE ?? 'start') };
    if (env.VILLAGES === 'off') zone.villages = false;
    Object.assign(zone, JSON.parse(env.SET ?? '{}'));
    const players = playersIn(zone);
    const sim = new Sim(new World(seed, undefined, zone), seed + 1, worldOptionsFor(players));
    const ai = new AIDirector(sim, seed + 2);
    populate(sim, ai, { humanName: 'H', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: players - 1 });
    if (env.KITES === 'off') for (const b of ai.brains) b.kiter.on = false;
    if (env.DECOR === 'off') for (const b of ai.brains) b.decorator.on = false;
    if (env.CRATES === 'off') sim.crateEvery = Infinity;
    if (env.WAGONS === 'off') for (const b of ai.brains) b.carter.on = false;
    if (env.ROADS === 'off') for (const b of ai.brains) b.keeper.roads = false;
    if (env.WALLS === 'bots') ai.masons.on = true;
    if (env.HOVELS === 'off') ai.hovels.on = false;
    const ringed = env.WALLS === 'open' || env.WALLS === 'closed';
    // Every town with a shop walled in at once, for free, to see what walls do to a game.
    const wallUp = () => {
      for (const t of sim.shacks) {
        if (t.kind !== 'town' || !sim.shacks.some((s) => isShop(s.kind) && s.owner >= 0 && within(s.pos, t.pos, TOWN_REACH))) continue;
        for (const o of sim.ringGaps(t)) {
          if (sim.walls.length >= WALL_TOTAL) return;
          const middle = wallMiddle(o);
          // (Not through a game or a building; and nobody stands in the way.)
          if ([...sim.fields, ...sim.ranges].some((g) => within(middle, g.arena.center, g.arena.radius + 2.5)) || sim.shackNear(middle, 4)) continue;
          // A gate where a road goes through, and otherwise one in every third of the ring.
          const way = heading(sub(middle, t.pos));
          const near = sim.walls.some((w) => w.gate && within(w.center, t.pos, 1) && Math.abs(angleDiff(way, heading(sub(wallMiddle(w), t.pos)))) < 2);
          const gate = o.gate || !near || sim.wallNet.wouldTrap(o);
          sim.placeWall({ a: o.a, b: o.b, ...(gate ? { gate } : {}) }, t.pos, sim.player(t.owner));
        }
      }
      if (env.WALLS === 'closed') for (const w of sim.walls) if (w.gate) w.open = false;
    };
    const n: Record<string, number> = { players,};
    const add = (k: string, x = 1) => (n[k] = (n[k] ?? 0) + x);
    /** What each village sold, by the id of its oldest shop. */
    const sold = new Map<number, number>();
    let had = new Map<number, { sales: number; earned: number; kind: string }>();
    let on = false;
    const award = sim.award.bind(sim);
    sim.award = (p, c) => {
      if (on) add('income', c);
      award(p, c);
    };
    // Crates: how long each was under way, and whether whoever sold it was the first to carry it.
    const crates = new Map<number, { by: number; since: number }>();
    const takeCrate = sim.takeCrate.bind(sim);
    sim.takeCrate = (p, c) => {
      if (on) add(c.slot === null ? 'cratesFound' : 'cratesTaken');
      if (!crates.has(c.id)) crates.set(c.id, { by: p.id, since: sim.time });
      takeCrate(p, c);
    };
    const loadCrate = sim.loadCrate.bind(sim);
    sim.loadCrate = (p, c, b) => {
      if (on && c.slot !== null) add('cratesTaken');
      if (on) add('cratesLoaded');
      if (!crates.has(c.id)) crates.set(c.id, { by: p.id, since: sim.time });
      loadCrate(p, c, b);
    };
    const addWagon = sim.addWagon.bind(sim);
    sim.addWagon = (...a) => {
      if (on) add('wagons');
      return addWagon(...a);
    };
    const robbers = sim as unknown as { sellCrate: (p: Player, c: Crate, town: Shack) => void };
    const sellCrate = robbers.sellCrate.bind(sim);
    robbers.sellCrate = (p, c, town) => {
      const first = crates.get(c.id);
      if (on && first && first.by !== p.id) add('cratesRobbed');
      if (on && first) add('crateSeconds', sim.time - first.since);
      crates.delete(c.id);
      if (on && p.ride) {
        add('cartSold');
        add('cartCoins', sim.cratePay(c, town.pos));
      }
      sellCrate(p, c, town);
    };
    const payMakers = sim.payMakers.bind(sim);
    sim.payMakers = (c, pay) => {
      const from = sim.shacks.find((s) => s.id === c.from);
      if (on && from) add(`by ${partnersOf(from)} goods`, pay * CRATE_MAKERS);
      if (on && from) add(`by ${partnersOf(from)} sold`);
      if (on) add('makers', pay * CRATE_MAKERS);
      payMakers(c, pay);
    };
    /** Towns by how many others they trade with (4 or more together). */
    const partnersOf = (t: Shack) => Math.min(4, sim.tradePartners(t).length);
    const kill = sim.kill.bind(sim);
    sim.kill = (p, by, weapon) => {
      if (on && weapon === 'lightning') add('struck');
      kill(p, by, weapon);
    };
    // Which storm burns down how many shops.
    let bolt: string | undefined;
    const lightning = sim.lightning.bind(sim);
    sim.lightning = (pos) => {
      bolt = sim.storms.find((s) => s.strike?.pos === pos)?.kind;
      lightning(pos);
      bolt = undefined;
    };
    /** The packs that got to a town, by group and town: what it had then, and what they brought down of it until their quest was over. */
    const raids = new Map<string, { group: string; town: string; shops: number; hovels: number; size: number; lost: Partial<Record<string, number>> }>();
    const shopsOf = (town: string) => sim.shacks.filter((s) => isShop(s.kind) && s.village === town).length;
    const watchRaids = () => {
      for (const [group, r] of ai.packs.raids) if (r.there && r.on && !raids.has(`${group} ${r.on}`) && shopsOf(r.on)) raids.set(`${group} ${r.on}`, { group, town: r.on, shops: shopsOf(r.on), hovels: sim.hovelsOf(r.on).length, size: r.members.length, lost: {} });
      for (const [key, r] of raids) {
        if (ai.packs.raids.has(r.group)) continue;
        raids.delete(key);
        if (!on) continue;
        const { hovel = 0, town = 0, ...others } = r.lost;
        const shops = Object.values(others).reduce((a: number, b) => a + (b ?? 0), 0);
        for (const k of ['raids', r.size >= 3 ? 'big' : 'small', r.hovels ? 'hoveled' : 'bare']) {
          add(`${k} n`);
          add(`${k} shops`, r.shops);
          add(`${k} hovels`, r.hovels);
          add(`${k} lost hovels`, hovel);
          add(`${k} lost shops`, shops);
          add(`${k} lost squares`, town);
          if (shopsOf(r.town)) add(`${k} stands`);
          if (shopsOf(r.town) >= 2) add(`${k} village`);
          if (!hovel && !shops) add(`${k} nothing`);
        }
      }
    };
    const hitShack = sim.hitShack.bind(sim);
    sim.hitShack = (s, ...rest) => {
      const [by] = rest;
      // (HITS=3: shops in a town take that many hits, to see what it does. Bots that choose what to wreck do not know.)
      if (env.HITS && by && isShop(s.kind) && s.village) s.hp += blowTo(s) - SHACK_HP / Number(env.HITS);
      hitShack(s, ...rest);
      const raid = by?.quest?.kind === 'devil' ? raids.get(`${by.quest.group} ${s.village ?? s.town}`) : undefined;
      if (raid && !sim.shacks.includes(s)) raid.lost[s.kind] = (raid.lost[s.kind] ?? 0) + 1;
      if (on && s.kind === 'hovel' && !sim.shacks.includes(s)) add('hovelsWrecked');
      if (on && by?.quest?.kind === 'devil' && !sim.shacks.includes(s)) add(`devils ${s.kind === 'hovel' || s.kind === 'town' ? s.kind : isShop(s.kind) ? (s.owner < 0 ? 'neutral' : s.village ? 'townShop' : 'otherShop') : 'other'}`);
      if (on && bolt && isShop(s.kind) && s.owner >= 0 && !sim.shacks.includes(s)) add(`burned ${bolt}`);
    };
    const log = sim.log.bind(sim);
    sim.log = (type, ...rest) => {
      if (on && type === 'crateDrop') add(rest[1] === 'bad' ? 'cratesLost' : 'cratesDown');
      if (on && type === 'crateSold') {
        const coins = Number(/\+(\d+)/.exec(rest[0])![1]);
        add('cratesSold');
        add('crateCoins', coins);
      }
      if (on && (type === 'glass' || type === 'kite' || type === 'lightning' || type === 'upkeepLow' || type === 'wallDown')) add(type);
      log(type, ...rest);
    };
    /** Whether a road leads to a place: one of its ends is there. */
    const roadTo = (c: Vec2) => sim.roads.roads.some((r) => within(r.from.pos, c, VILLAGE_LINK) || within(r.to.pos, c, VILLAGE_LINK));
    /** The shop each bot is on its way to, to see when it sets out for one. */
    const trips = new Map<number, Shack | undefined>();
    const tripOf = (b: unknown) => {
      const t = b as { shopTarget?: { shop: Shack } | null; armTarget?: { shack: Shack } | null; shoeTarget?: { shack: Shack } | null };
      return t.shoeTarget?.shack ?? t.armTarget?.shack ?? t.shopTarget?.shop;
    };
    const trip = (from: Vec2, to: Shack) => {
      add('trips');
      if (roadTo(to.pos)) add('tripsToRoad');
      const way = sim.roads.route(from, to.pos);
      if (!way) return;
      add('tripsByRoad');
      add('saved', dist(from, to.pos) - way.length);
      // Whether it would have gone to another shop of the kind without roads.
      const net = sim.roads;
      net.route = () => null;
      if (bestShop(sim, from, to.kind)?.shop !== to) add('drawn');
      delete (net as { route?: unknown }).route;
    };
    // The shops each storm is over, and until when it goes where kites pulled it: whose doing it is when it comes over another.
    const over = new Map<number, Set<number>>();
    const pulledTo = new Map<number, number>();
    const watchStorms = () => {
      for (const s of sim.storms) {
        if (sim.pull(s).moves) pulledTo.set(s.id, s.arrivesAt);
        const c = stormPos(s, sim.time);
        const was = over.get(s.id) ?? new Set();
        const now = sim.shacks.filter((x) => isShop(x.kind) && x.owner >= 0 && within(x.pos, c, STORMS[s.kind].radius)).map((x) => x.id);
        const pulled = sim.time < (pulledTo.get(s.id) ?? 0);
        for (const id of now) if (on && !was.has(id)) add(`${pulled ? 'pulled' : 'blown'} over ${s.kind}`);
        over.set(s.id, new Set(now));
      }
    };
    let seq = 0;
    const secs = MEASURE;
    /** Since when each town square has a shop by it, by its id. */
    const alive = new Map<number, number>();
    for (let t = 0, i = 0; t < WARMUP + MEASURE; t += DT, i++) {
      on = t >= WARMUP;
      if (ringed && t >= WARMUP / 2 && i % 600 === 0) wallUp();
      const began = performance.now();
      ai.update(DT);
      sim.step(DT);
      if (on) add('ms', performance.now() - began);
      for (const e of sim.events) {
        if (e.seq <= seq) continue;
        seq = e.seq;
        if (on && e.type === 'upkeepOut') add(e.text.includes('waypoint') ? 'waypointsOut' : e.text.includes('hovel') ? 'hovelsOut' : 'shopsOut');
        if (!on || (e.type !== 'kill' && e.type !== 'shackDown')) continue;
        add(e.type);
        const [by, q] = e.involves.map((id) => sim.player(id));
        // (Lightning involves only the owner.)
        if (e.type === 'shackDown' && q !== by && e.involves.length > 1 && by?.quest?.kind === 'devil') add('devilWrecks');
        if (e.type === 'kill' && by && by.quest?.kind === 'devil') {
          add('devilKills');
          if (by.village && q?.village && by.village !== q.village) add('villageKills');
        }
      }
      if (i % 20 === 0) for (const p of sim.players) if (on) add('coins', p.coins / secs / players);
      for (const b of ai.brains) {
        const to = tripOf(b);
        if (on && to && trips.get(b.player.id) !== to && !b.player.ghost) trip(b.player.pos, to);
        trips.set(b.player.id, to);
        if (on && !b.player.ghost && sim.roads.on(b.player.pos)) add(to ? 'shoppersOnRoad' : 'othersOnRoad', DT / secs);
      }
      if (i % 20) continue;
      watchStorms();
      watchRaids();
      if (on) {
        const hovels = sim.shacks.filter((s) => s.kind === 'hovel');
        add('hovels', hovels.length / secs);
        for (const h of hovels) if (h.village) add('hovelsInTown', 1 / secs);
        add('goodTowns', sim.shacks.filter((s) => s.kind === 'town' && shopsOf(s.town!) >= 3).length / secs);
      }
      if (on && (ringed || zone.war)) {
        add('walls', sim.walls.length / secs);
        add('gates', sim.walls.filter((w) => w.gate).length / secs);
        for (const t of sim.shacks) if (t.kind === 'town') {
          add(sim.walledIn(t.pos) ? 'closedRings' : 'openRings', 1 / secs);
          if (!ai.masons.alarm(t)) continue;
          for (const w of sim.walls) if (w.gate && within(w.center, t.pos, 1)) add(w.open ? 'alarmOpen' : 'alarmShut', 1 / secs);
        }
      }
      if (on && zone.war) {
        const living = sim.players.filter((p) => !p.ghost);
        add('ghosts', (sim.players.length - living.length) / secs);
        add('sided', sim.players.filter((p) => p.village).length / secs);
        for (const b of ai.brains) if (b.mode === 'defend' && !b.player.ghost) add('defending', 1 / secs);
        for (const b of ai.brains) if (b.raid && !b.player.ghost) add('packed', 1 / secs);
        const sides = new Map<string, number>();
        for (const p of sim.players) if (p.village) sides.set(p.village, (sides.get(p.village) ?? 0) + 1);
        const sizes = [...sides.values()].sort((a, b) => b - a);
        if (sizes.length > 1) {
          add('big', sizes[0]);
          add('second', sizes[1]);
          add('sides');
        }
      }
      const shops = sim.shacks.filter((s) => s.owner >= 0 && isShop(s.kind));
      // Towns that had the time to get a road: do they have one? And when are there three villages for the first time (warming up included)?
      for (const s of sim.shacks) {
        if (s.kind !== 'town') continue;
        if (!shopsOf(s.town!)) alive.delete(s.id);
        else if (!alive.has(s.id)) alive.set(s.id, t);
        if (!on || t - (alive.get(s.id) ?? t) < SETTLED) continue;
        add('settled', 1 / secs);
        const roads = sim.roads.roads.filter((r) => r.from === s || r.to === s).length;
        if (roads) add('settledRoad', 1 / secs);
        add('settledRoads', roads / secs);
      }
      const many = villages(sim.shacks).length;
      for (const k of [2, 3]) if (many >= k && n[`first${k}`] === undefined) n[`first${k}`] = t / 60;
      const now = new Map(shops.map((s) => [s.id, { sales: s.sales, earned: s.earned, kind: s.kind }]));
      if (on) {
        const vs = villages(sim.shacks);
        const inVillage = new Set(vs.flatMap((v) => v.shops.map((s) => s.id)));
        add('villages', vs.length / secs);
        add(`has${Math.min(4, vs.length)}`, 1 / secs);
        add('towns', sim.shacks.filter((x) => x.kind === 'town').length / secs);
        add('named', vs.filter((v) => v.name).length / secs);
        add('roadTowns', vs.filter((v) => roadTo(v.center)).length / secs);
        add('owners', new Set(vs.map((v) => v.owner)).size / secs);
        add('shops', shops.length / secs);
        add('lone', (shops.length - inVillage.size) / secs);
        add('roads', sim.roads.roads.length / secs);
        add('roadMeters', sim.roads.roads.reduce((sum, r) => sum + r.length, 0) / secs);
        // Which villages have a road to each other: by the waypoint in the middle of each, how many of the others can be reached.
        if (vs.length >= 2) {
          const hubs = vs.map((v) => sim.shacks.find((s) => isWaypoint(s.kind) && within(s.pos, v.center, 8)));
          const groups = hubs.map((h) => (h ? hubs.filter((x) => x && sim.roads.joined(h.id).has(x.id)).length : 1));
          add('several', 1 / secs);
          if (Math.max(...groups) >= 2) add('someJoined', 1 / secs);
          if (Math.max(...groups) === vs.length) add('allJoined', 1 / secs);
        }
        for (const s of sim.storms) {
          const { moves } = sim.pull(s);
          const n = sim.fliers(s).length;
          const each = sim.storms.filter((x) => x.kind === s.kind).length;
          if (n) add(`${moves ? 'pulled' : 'stuck'} ${s.kind}`, 1 / secs / each);
          if (moves) add(`crew ${s.kind}`, n);
          if (moves) add(`crews ${s.kind}`);
        }
        add('cratesWaiting', sim.crates.filter((c) => c.slot !== null).length / secs);
        for (const b of ai.brains) if (b.mode === 'cart') add(b.carter.riding ? 'carting' : 'cartWalks', 1 / secs);
        for (const p of sim.players) {
          if (p.crate === null) continue;
          add('carriers', 1 / secs);
          if (sim.roads.on(p.pos)) add('carriersOnRoad', 1 / secs);
        }
        for (const b of ai.brains) if (b.mode === 'bandit') add('bandits', 1 / secs);
        add('waypoints', sim.shacks.filter((s) => s.kind === 'waypoint').length / secs);
        for (const p of sim.players) if (!p.ghost && !p.ride && sim.roads.on(p.pos)) add('onRoad', 1 / secs);
        for (const p of sim.players) if (!p.ghost && p.boots !== 'plain') add('booted', 1 / secs / players);
        if (vs.length >= 3) {
          add('closest', Math.min(...vs.flatMap((v, i) => vs.slice(0, i).map((x) => dist(x.center, v.center)))));
          add('closests');
        }
        for (const v of vs) {
          const others = vs.filter((x) => x !== v).map((x) => dist(x.center, v.center));
          if (others.length) {
            add('gap', Math.min(...others));
            add('gaps');
          }
        }
        for (const t of sim.shacks) {
          if (t.kind !== 'town' || !shopsOf(t.town!)) continue;
          // (By how many towns it trades with, and by whether it is a big one.)
          for (const by of [`by ${partnersOf(t)}`, sim.hovelsAtWork(t.town) > HOVELS_HOME ? 'by big' : 'by small']) {
            const there = shops.filter((s) => s.village === t.town);
            add(`${by} time`);
            add(`${by} hovels`, sim.hovelsOf(t.town).length);
            add(`${by} shops`, there.length);
            add(`${by} kinds`, new Set(there.map((s) => s.kind)).size);
            add(`${by} middle`, dist(t.pos, sim.world.middleOf(sim.world.stripAt(t.pos))));
            for (const s of there) add(`${by} earned`, s.earned - (had.get(s.id)?.earned ?? 0));
          }
        }
        for (const s of shops) {
          const was = had.get(s.id);
          add('sales', s.sales - (was?.sales ?? 0));
          add('earned', s.earned - (was?.earned ?? 0));
          add(`price ${s.kind}`, s.price);
          add(`stood ${s.kind}`);
          add(`sales ${s.kind}`, s.sales - (was?.sales ?? 0));
          add(`earned ${s.kind}`, s.earned - (was?.earned ?? 0));
          const hovels = sim.hovelsFor(s.village);
          if (hovels) add('hovelGain', ((s.earned - (was?.earned ?? 0)) * hovelSaves(hovels)) / (s.price - goodsCost(s.kind, hovels)));
          const v = vs.find((x) => x.shops.includes(s));
          if (v) sold.set(v.id, (sold.get(v.id) ?? 0) + s.sales - (was?.sales ?? 0));
        }
        for (const [id, s] of had) if (!now.has(id)) add(`lost ${s.kind}`);
      }
      had = now;
      if (env.LOG && i % 1200 === 0)
        console.log(`${Math.round(t / 60)}: ${villages(sim.shacks).map((v) => `${v.name} [${v.shops.map((s) => `${s.kind}${s.owner === v.owner ? '' : '*'} ${s.price}`).join(', ')}]`).join(' | ')} + ${n.lone ?? 0}`);
    }
    // How much the biggest village sold, of all the villages.
    const all = [...sold.values()].sort((a, b) => b - a);
    // (Over the whole game, warming up included.)
    for (const [k, x] of Object.entries(ai.packs.stats)) n[`pack ${k}`] = x;
    n.top = all[0] / Math.max(1, all.reduce((a, b) => a + b, 0));
    console.log(`RESULT ${JSON.stringify({ ...n, minutes: secs / 60, cost: SHACK_COST, wagonCost: WAGON_PRICE, upkeep: (SHOP_UPKEEP * 60) / SHOP_UPKEEP_EVERY, hovelCost: HOVEL_COST, hovelUpkeep: (HOVEL_UPKEEP * 60) / HOVEL_UPKEEP_EVERY })}`);
    expect(n.shops).toBeGreaterThan(0);
  }, 900_000);
});
