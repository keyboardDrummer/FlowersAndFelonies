/**
 * Bots as customers and as shopkeepers.
 *
 * As a customer, a bot weighs the price against the walk: a dearer shop counts as further away (see shopDistance), so a cheap
 * village draws from afar, and a dear one keeps only those who live next door.
 *
 * As a keeper, a bot runs the shops it built. It comes by to fill the shelves before they are empty, sets each price to what
 * earns the most from the players around, given what others ask, puts up a lightning rod when a storm comes for its village,
 * and lays roads to the games close by. In a zone with villages (see zones.ts) it builds its shops together: it either founds a village
 * where many customers are closer to it than to anyone else, or fills in what is missing in one.
 */
import type { BotBrain } from './ai';
import {
  add,
  dist,
  fromHeading,
  heading,
  norm,
  Rng,
  scale,
  sub,
  Vec2,
  within,
  wrap,
} from './math';
import { ROAD_MAX } from './roads';
import {
  BUILD_DIST,
  BuildOrder,
  isShop,
  ROD_COST,
  ROD_REACH,
  Shack,
  SHACK_COST,
  SHACK_RANGE,
  ShackKind,
  shackSpec,
  WAYPOINT_COST,
} from './shacks';
import {
  cleanLevel,
  ownerCut,
  PRICE_MAX,
  PRICE_STEP,
  priceMin,
  SHELF,
  soldOut,
  villages,
  VILLAGE_LINK,
} from './shops';
import type { Player, PlayerInput, Sim } from './sim';
import {
  Storm,
  STORM_RADIUS,
  STORM_SPEED,
  stormPos,
} from './storm';
import { WALK_SPEED } from './skills';

/** What a meter of walking is worth to a bot, in coins: about what it earns in the time that takes. */
export const WALK_COIN = 0.5;
/** Per kind of shop, about: what a sale is at the usual prices, how far bots go for it (meters), and how often each of them buys there (a minute). */
export const TRADE: Partial<Record<ShackKind, { list: number; reach: number; rate: number }>> = {
  boots: { list: 105, reach: 80, rate: 0.17 },
  fun: { list: 150, reach: 80, rate: 0.11 },
  melee: { list: 35, reach: 100, rate: 0.1 },
  ranged: { list: 35, reach: 100, rate: 0.08 },
};

/** How far a shop is to a customer who would pay the usual price (list) for something there: its higher (or lower) price counts as a longer (or shorter) walk. */
export const shopDistance = (sim: Sim, from: Vec2, s: Shack, list = TRADE[s.kind]?.list ?? 0) =>
  (sim.roads.route(from, s.pos)?.length ?? dist(from, s.pos)) + (list * (s.price - 1)) / WALK_COIN;

/** The shop of a kind that suits a customer best, and how far that is, if any is within reach and has something left. */
export function bestShop(sim: Sim, from: Vec2, kind: ShackKind, reach = Infinity, list?: number): { shop: Shack; far: number } | undefined {
  let best: { shop: Shack; far: number } | undefined;
  for (const s of sim.shacks) {
    if (s.kind !== kind || soldOut(s)) continue;
    const far = shopDistance(sim, from, s, list);
    if (far <= reach && (!best || far < best.far)) best = { shop: s, far };
  }
  return best;
}

/** Customers are not where they will be when they need something, so who goes where is not sharp: over about this many meters. */
const DRIFT = 15;
/** Prices a keeper considers go up or down by at most this much each time it comes by, at most this often (seconds). */
const PRICE_CHANGE = 0.1;
const PRICE_EVERY = 45;

/**
 * What a shop here would earn its owner a minute at this price, from the players there are now: each goes to it, to another shop or
 * to none, whichever is best. Customers it takes from the owner's other shops are no gain.
 */
export function takings(sim: Sim, kind: ShackKind, at: Vec2, level: number, owner: number, self?: Shack): number {
  const t = TRADE[kind];
  if (!t) return 0;
  const others = sim.shacks.filter((s) => s.kind === kind && s !== self && !neglected(sim, s) && s.owner >= 0);
  const dearer = (price: number) => (t.list * (price - 1)) / WALK_COIN;
  let sum = 0;
  for (const q of sim.players) {
    if (q.id === owner || (q.ghost && !shackSpec(kind).ghosts)) continue;
    let rival = t.reach;
    let lost = 0;
    for (const s of others) {
      const far = dist(q.pos, s.pos) + dearer(s.price);
      if (far >= rival) continue;
      rival = far;
      lost = s.owner === owner ? ownerCut(kind, t.list, s.price) : 0;
    }
    const comes = 1 / (1 + Math.exp((dist(q.pos, at) + dearer(level) - rival) / DRIFT));
    sum += comes * (ownerCut(kind, t.list, level) - lost);
  }
  return sum * t.rate;
}

/** The price level (of those from lo to hi) at which a shop here earns its owner the most, and what that is a minute. */
export function bestLevel(sim: Sim, kind: ShackKind, at: Vec2, owner: number, self?: Shack, lo = priceMin(kind), hi = PRICE_MAX): { level: number; earns: number } {
  let best = { level: cleanLevel(kind, lo), earns: -Infinity };
  for (let level = cleanLevel(kind, lo); level <= hi + 1e-6; level = cleanLevel(kind, level + PRICE_STEP)) {
    const earns = takings(sim, kind, at, level, owner, self);
    if (earns > best.earns) best = { level, earns };
    if (level >= PRICE_MAX) break;
  }
  return best;
}

/** A shop that has been sold out this long (seconds) counts as gone: bots build another, next door if need be. */
export const NEGLECT_SECONDS = 60;
export const neglected = (sim: Sim, s: Shack) => s.emptySince !== undefined && sim.time - s.emptySince > NEGLECT_SECONDS;

/** The shops of a village stand around a square, this far from its middle and with their fronts to it. There is room for five, with a rod and a waypoint in the middle. */
export const SQUARE = 7;
/** The middle of the square that a shop looks out on. */
export const squareOf = (s: Pick<Shack, 'pos' | 'turn'>): Vec2 => wrap(add(s.pos, scale(fromHeading(s.turn), SQUARE)));
const SLOTS = 10;

/** Shops of a kind keep this far apart (meters), as far as bots are concerned. */
const SAME_KIND = 60;
/** A new village needs room for at least this many shops. */
const ROOM = 4;
/** A founder looks at this many places, this far from the middle of a game (meters). */
const SITES = 10;
const SITE_NEAR = 16;
const SITE_FAR = 32;
/** How long a keeper expects a shop to stand (minutes). */
const LIFE = 10;
/** Each other shop around the square makes a place this much better: customers come by for that one too, and one rod guards them all. */
const COMPANY = 0.12;
/** A keeper goes to fill its shelves when one of them holds this few... */
export const TEND_AT = 4;
/** ...and stays until all hold this many. */
const TEND_UNTIL = SHELF - 1;
/** It looks around for something to build this often (seconds)... */
const LOOK_EVERY = 6;
/** ...and gives up after this long (on top of the walk), and then leaves it for a while. */
const PATIENCE = 20;
/** It pays for a rod only to guard this many shops of its own. */
const ROD_SHOPS = 3;
/** It keeps this much after paying for a rod or a road. */
const SPARE = 150;
/** The most roads it lays from its square. */
const ROADS = 2;

interface Errand {
  /** Where it will stand, and the way it faces (its front will face the bot). */
  at: Vec2;
  facing: number;
  order: BuildOrder;
  until: number;
}

/** The part of a bot that runs its shops. */
export class Keeper {
  /** On its way to build this. */
  errand: Errand | null = null;
  private lookAt: number;
  private tends = false;
  private stroll: { shop: Shack; until: number } | null = null;
  private readonly pricedAt = new Map<number, number>();
  /** Games no road could be laid to, by arena id. */
  private readonly noRoad = new Set<number>();
  /** Builds and keeps everything it can, everywhere at once, however little it pays (to measure whether one can have it all). */
  tycoon = false;
  /** Seconds it was busy with its shops, and coins it paid for buildings (for measuring). */
  readonly spent = { tending: 0, building: 0, rods: 0, roads: 0 };

  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
  ) {
    this.lookAt = brain.sim.time + rng.range(0, LOOK_EVERY);
  }

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** The shops it built. */
  shops(): Shack[] {
    const { id } = this.me;
    return this.sim.shacks.filter((s) => s.owner === id && isShop(s.kind));
  }

  /** What it is off to build, if it is a shop. */
  get building(): ShackKind | undefined {
    const kind = this.errand?.order.kind;
    return kind && isShop(kind) ? kind : undefined;
  }

  /** Those of its shops that stand together with the one that needs it most. */
  private round(shops = this.shops()): Shack[] {
    if (!shops.length) return [];
    const first = shops.reduce((a, b) => (b.stock < a.stock ? b : a));
    return shops.filter((s) => within(s.pos, first.pos, 2 * SQUARE + 2));
  }

  /** Whether it has work to do at its shops now: something to build, or shelves to fill. `free`: whether it can leave what it is doing. */
  wants(free: boolean): boolean {
    const { sim } = this;
    if (!free) {
      this.errand = null;
      return false;
    }
    if (this.errand && sim.time > this.errand.until) {
      this.errand = null;
      this.lookAt = sim.time + PATIENCE;
    }
    if (this.errand) return true;
    const shops = sim.restockSeconds ? this.shops() : [];
    const round = this.round(shops);
    this.tends = round.some((s) => s.stock < (this.tends ? TEND_UNTIL : TEND_AT + 1));
    return this.tends;
  }

  /** Thinks about building, now and then. `shortages`: the kinds there are too few of. `reserve`: it builds only with this many times the cost in coins. */
  look(shortages: ShackKind[], reserve: number) {
    const { sim, me } = this;
    if (this.errand || sim.time < this.lookAt) return;
    this.lookAt = sim.time + (this.tycoon ? 2 : LOOK_EVERY);
    if (this.guard() || this.road()) return;
    if (!sim.world.zone.villages || me.coins < SHACK_COST * reserve) return;
    this.lookForPlace(shortages);
  }

  /** Whether a shop of this kind here is too close to another of the same kind. */
  private crowded(kind: ShackKind, at: Vec2): boolean {
    const { sim } = this;
    return sim.shacks.some((s) => s.kind === kind && s.owner >= 0 && !neglected(sim, s) && within(s.pos, at, SAME_KIND));
  }

  /** The places around a square where a shop could stand. */
  private slots(square: Vec2, from = 0): Vec2[] {
    const { sim } = this;
    const all = Array.from({ length: SLOTS }, (_, i) => wrap(add(square, scale(fromHeading(from + (i * Math.PI * 2) / SLOTS), SQUARE))));
    return all.filter((c) => !sim.inArena(c) && !sim.spotProblem(c, 'melee'));
  }

  /** Looks for the best place for a shop: in its own village, in someone else's, or somewhere new. */
  private lookForPlace(shortages: ShackKind[]) {
    const { sim, me, rng } = this;
    if (!shortages.length) return;
    const mine = this.shops();
    const squares: Vec2[] = [];
    const oldest = (tycoon: boolean) => sim.shacks.filter((s) => isShop(s.kind) && s.owner >= 0 && (tycoon || !mine.length || s.owner === me.id));
    // A keeper stays with the village it has: it cannot be in two places.
    for (const s of oldest(this.tycoon)) {
      const q = squareOf(s);
      if (!squares.some((x) => within(x, q, SQUARE))) squares.push(q);
    }
    if (!mine.length || this.tycoon) {
      const games = [...sim.ranges, ...sim.fields].map((g) => g.arena);
      for (let i = 0; i < SITES && games.length; i++) {
        const g = rng.pick(games);
        const c = sim.world.findLand(rng, g.center, Math.max(SITE_NEAR, g.radius + SQUARE), SITE_FAR);
        // Not right next to a village: there it joins, or stays away.
        if (sim.shacks.some((s) => isShop(s.kind) && s.owner >= 0 && !neglected(sim, s) && within(s.pos, c, VILLAGE_LINK + 2 * SQUARE))) continue;
        if (this.slots(c).length >= ROOM) squares.push(c);
      }
    }
    let best: { kind: ShackKind; square: Vec2; score: number } | undefined;
    for (const square of squares) {
      const company = sim.shacks.filter((s) => isShop(s.kind) && s.owner >= 0 && within(s.pos, square, SQUARE + 3)).length;
      for (const kind of shortages) {
        if (!TRADE[kind] || this.crowded(kind, square)) continue;
        const earns = bestLevel(sim, kind, square, me.id).earns * LIFE * (1 + COMPANY * company) * Math.exp(rng.range(-0.2, 0.2));
        const score = earns - SHACK_COST - dist(me.pos, square) * WALK_COIN;
        if ((score > 0 || this.tycoon) && (!best || score > best.score)) best = { kind, square, score };
      }
    }
    if (!best) return;
    const { kind, square } = best;
    const slots = this.slots(square, rng.range(0, 1));
    if (!slots.length) return;
    // Next to the shops there are already, so the square fills up from one side.
    const near = (c: Vec2) => Math.min(...sim.shacks.map((s) => dist(s.pos, c)), Infinity);
    const at = slots.reduce((a, b) => (near(b) < near(a) ? b : a));
    this.goBuild({ kind, turn: 0 }, at, square);
    this.brain.onBuild(kind);
  }

  /** Sets off to build this here, with its front to `front`. */
  private goBuild(order: BuildOrder, spot: Vec2, front: Vec2) {
    const { sim, me } = this;
    const facing = heading(sub(spot, front));
    const at = wrap(add(spot, scale(fromHeading(facing), -BUILD_DIST)));
    this.errand = { at, facing, order: { ...order, turn: facing + Math.PI }, until: sim.time + PATIENCE + (1.3 * dist(me.pos, at)) / WALK_SPEED };
  }

  /** How long (seconds) until this storm reaches what is around a spot, the way it goes now; Infinity: it passes by. */
  private arrives(s: Storm, at: Vec2): number {
    const from = stormPos(s, this.sim.time);
    const dir = norm(sub(s.to, s.from));
    const rel = sub(at, from);
    const ahead = rel.x * dir.x + rel.z * dir.z;
    const aside = Math.abs(rel.x * dir.z - rel.z * dir.x);
    const reach = STORM_RADIUS + SQUARE;
    if (dist(at, from) <= reach) return 0;
    return ahead < 0 || aside > reach ? Infinity : (ahead - Math.sqrt(reach * reach - aside * aside)) / STORM_SPEED;
  }

  /** A storm is coming for its village: it puts up a lightning rod on the square, if that saves enough shops of its own. */
  private guard(): boolean {
    const { sim, me } = this;
    if (!sim.storms.length || me.coins < ROD_COST + (this.tycoon ? 0 : SPARE)) return false;
    const shops = this.shops();
    for (const s of shops) {
      const square = squareOf(s);
      if (shops.filter((x) => within(x.pos, square, ROD_REACH - 1)).length < ROD_SHOPS) continue;
      if (sim.shacks.some((r) => r.kind === 'rod' && within(r.pos, square, ROD_REACH))) continue;
      const walk = dist(me.pos, square) / WALK_SPEED;
      const eta = Math.min(...sim.storms.map((c) => this.arrives(c, square)));
      // (Not long before it comes: the storm may still turn.)
      if (eta > walk + 12 || eta < walk - 8) continue;
      const spot = this.inSquare(square, 'rod');
      if (!spot) continue;
      this.goBuild({ kind: 'rod', turn: 0 }, spot, s.pos);
      return true;
    }
    return false;
  }

  /** Somewhere on a square with room for a rod or a waypoint. */
  private inSquare(square: Vec2, kind: ShackKind): Vec2 | undefined {
    const spots = [square, ...Array.from({ length: 6 }, (_, i) => wrap(add(square, scale(fromHeading((i * Math.PI) / 3), 2.2))))];
    return spots.find((c) => !this.sim.spotProblem(c, kind));
  }

  /** With two shops or more and coins to spare, it lays roads from its square to the games close by. */
  private road(): boolean {
    const { sim, me } = this;
    if (!sim.world.zone.villages || !this.roads || me.coins < SHACK_COST * 1.5) return false;
    const shops = this.shops();
    if (shops.length < 2) return false;
    const square = squareOf(shops[0]);
    const hub = sim.shacks.find((s) => s.kind === 'waypoint' && within(s.pos, square, SQUARE));
    if (!hub) {
      const spot = this.inSquare(square, 'waypoint');
      if (!spot) return false;
      this.goBuild({ kind: 'waypoint', turn: 0 }, spot, shops[0].pos);
      return true;
    }
    if (sim.roads.roads.filter((r) => r.from === hub || r.to === hub).length >= ROADS) return false;
    const games = [...sim.fields, ...sim.ranges]
      .map((g) => g.arena)
      .filter((g) => !this.noRoad.has(g.id) && within(g.center, square, ROAD_MAX) && dist(g.center, square) - g.radius > 12)
      .sort((a, b) => dist(a.center, square) - dist(b.center, square));
    for (const g of games) {
      this.noRoad.add(g.id);
      const spot = wrap(add(g.center, scale(norm(sub(square, g.center)), g.radius + 1)));
      const turn = heading(sub(hub.pos, spot));
      if (sim.shacks.some((s) => s.kind === 'waypoint' && within(s.pos, spot, 10)) || sim.spotProblem(spot, 'waypoint')) continue;
      const road = sim.roadOptions(spot, turn).find((r) => r.to === hub);
      if (!road || road.problem || me.coins < SHACK_COST + WAYPOINT_COST + road.cost) continue;
      this.goBuild({ kind: 'waypoint', turn: 0, links: [hub.id] }, spot, hub.pos);
      return true;
    }
    return false;
  }
  /** Whether it lays roads (off: to measure what those do). */
  roads = true;

  /** What it does at its shops. Returns where it wants to walk to, if anywhere. */
  work(input: PlayerInput, dt: number): Vec2 | null {
    const { sim, me } = this;
    this.spent.tending += dt;
    const e = this.errand;
    if (e) {
      if (dist(me.pos, e.at) > 0.5) return e.at;
      this.errand = null;
      if (sim.buildProblem(me, e.facing, e.order.kind)) {
        this.lookAt = sim.time + LOOK_EVERY;
        return null;
      }
      input.build = e.order;
      input.aim = e.facing;
      const cost = shackSpec(e.order.kind).cost;
      if (e.order.kind === 'rod') this.spent.rods += cost;
      else if (e.order.kind === 'waypoint') this.spent.roads += cost;
      else this.spent.building += cost;
      return null;
    }
    // From one shop to the next: it sets the prices at each, and fills the shelves of all from there.
    const round = this.round();
    if (!round.length) return null;
    if (!this.stroll || !round.includes(this.stroll.shop) || sim.time > this.stroll.until) {
      const last = (s: Shack) => this.pricedAt.get(s.id) ?? -Infinity;
      const next = round.reduce((a, b) => (last(b) < last(a) ? b : a));
      this.stroll = { shop: next, until: sim.time + 8 + dist(me.pos, next.pos) / WALK_SPEED };
    }
    const { shop } = this.stroll;
    if (dist(me.pos, shop.pos) > SHACK_RANGE - 0.8) return shop.pos;
    if (sim.time - (this.pricedAt.get(shop.id) ?? -Infinity) > PRICE_EVERY && sim.shackAt(me) === shop) {
      this.pricedAt.set(shop.id, sim.time);
      const isNew = !shop.sales;
      const { level } = bestLevel(sim, shop.kind, shop.pos, me.id, shop, isNew ? undefined : shop.price - PRICE_CHANGE, isNew ? undefined : Math.min(PRICE_MAX, shop.price + PRICE_CHANGE));
      if (level !== shop.price) input.setPrice = level;
    }
    return null;
  }
}

/** How many villages someone has shops in. */
export const villagesOf = (sim: Sim, id: number) => villages(sim.shacks).filter((v) => v.shops.some((s) => s.owner === id)).length;
