/**
 * Bots as customers and as shopkeepers.
 *
 * As a customer, a bot weighs the price against the walk: a dearer shop counts as further away (see shopDistance), so a cheap
 * village draws from afar, and a dear one keeps only those who live next door.
 *
 * As a keeper, a bot runs the shops it built. Now and then it comes by to set each price to what earns the most from the
 * players around, given what others ask. In a zone with villages (see zones.ts) it builds its shops together: it either founds
 * a village where many customers are closer to it than to anyone else, or adds what is missing to one. A village gets
 * a town square from it, with a name, and roads from there: to games close by, and then a web of them around it, that
 * reaches furthest towards the other towns.
 */
import { type BotBrain, enoughShacks } from './ai';
import {
  add,
  angleDiff,
  dist,
  dot,
  fromHeading,
  heading,
  norm,
  onMap,
  Rng,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import { ROAD_MAX, type RoadOption } from './roads';
import {
  BOT_MAP_FEE,
  BUILD_DIST,
  BuildOrder,
  HOVELS_HOME,
  isShop,
  isWaypoint,
  MAP_TABLE_COST,
  Shack,
  SHACK_COST,
  SHACK_RANGE,
  ShackKind,
  shackSpec,
  TOWN_BOOST,
  TOWN_REACH,
  UPKEEP_REACH,
  WAYPOINT_COST,
} from './shacks';
import {
  cleanLevel,
  ownerCut,
  PRICE_MAX,
  PRICE_STEP,
  priceMin,
  townAt,
  VILLAGE_LINK,
  VILLAGE_SHOPS,
} from './shops';
import type { Player, PlayerInput, Sim } from './sim';
import { streetDist } from './streets';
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

/** The shop of a kind that suits a customer best, and how far that is, if any is within reach. `who`: only where walls let them get to. */
export function bestShop(sim: Sim, from: Vec2, kind: ShackKind, reach = Infinity, list?: number, who?: Player): { shop: Shack; far: number } | undefined {
  let best: { shop: Shack; far: number } | undefined;
  for (const s of sim.shacks) {
    if (s.kind !== kind || (who && !sim.canGetTo(who, s.pos))) continue;
    const far = shopDistance(sim, from, s, list);
    if (far <= reach && (!best || far < best.far)) best = { shop: s, far };
  }
  return best;
}

/** Customers are not where they will be when they need something, so who goes where is not sharp: over about this many meters. */
const DRIFT = 15;
/** Prices a keeper considers go up or down by at most this much each time it comes by, at most this often (seconds). */
const PRICE_CHANGE = 0.1;
const PRICE_EVERY = 150;

/**
 * What a shop here would earn its owner a minute at this price, from the players there are now: each goes to it, to another shop or
 * to none, whichever is best. Customers it takes from the owner's other shops are no gain.
 */
export function takings(sim: Sim, kind: ShackKind, at: Vec2, level: number, owner: number, self?: Shack): number {
  const t = TRADE[kind];
  if (!t) return 0;
  const others = sim.shacks.filter((s) => s.kind === kind && s !== self && s.owner >= 0);
  const dearer = (price: number) => (t.list * (price - 1)) / WALK_COIN;
  const hovels = sim.hovelsFor(townAt(sim.shacks, at)?.town);
  const mine = new Map(others.filter((s) => s.owner === owner).map((s) => [s, ownerCut(kind, t.list, s.price, sim.hovelsFor(s.village))]));
  let sum = 0;
  for (const q of sim.players) {
    if (q.id === owner || (q.ghost && !shackSpec(kind).ghosts)) continue;
    let rival = t.reach;
    let lost = 0;
    for (const s of others) {
      const far = dist(q.pos, s.pos) + dearer(s.price);
      if (far >= rival) continue;
      rival = far;
      lost = mine.get(s) ?? 0;
    }
    const comes = 1 / (1 + Math.exp((dist(q.pos, at) + dearer(level) - rival) / DRIFT));
    sum += comes * (ownerCut(kind, t.list, level, hovels) - lost);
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

/** The shops of a village stand around a square, this far from its middle and with their fronts to it. There is room for five, with a waypoint in the middle. */
export const SQUARE = 7;
/** The middle of the square that a shop looks out on. */
export const squareOf = (s: Pick<Shack, 'pos' | 'turn'>): Vec2 => onMap(add(s.pos, scale(fromHeading(s.turn), SQUARE)));
const SLOTS = 10;
/** The shops at a corner of the square stand this far (radians) to both sides of the middle of it, and this far from the middle of a street (meters). */
const CORNER = 0.33;
const SHOP_STREET = 2.5;
/** So many ways to turn a square it thinks of. */
const TURNS = 18;
/** A map table stands this far from the middle (meters): it takes no place where a shop could stand. */
const BALL_OUT = 12;

/** Shops of a kind keep this far apart (meters), as far as bots are concerned. */
const SAME_KIND = 95;
/** A new village needs room for at least this many shops. */
const ROOM = 4;
/** A founder looks at this many places, this far from the middle of a game (meters). */
export const SITES = 10;
export const SITE_NEAR = 16;
export const SITE_FAR = 32;
/**
 * Where devils go out in packs a shop sells this many times what `takings` says: whoever dies there needs a weapon and boots again.
 * (Measured: 2.4 times, with 6 shops. Without this, bots thought that two out of three places for a shop would not pay.)
 */
const WAR_SALES = 2;
/** How long a keeper expects a shop to stand (minutes). */
const LIFE = 10;
/**
 * A place where other shops stand is this many times as good: customers come by for those too, and it makes a village. However many
 * there are: if each counted, the biggest village would draw every next shop, and small ones would stay a shop alone.
 */
const COMPANY = 3;
/**
 * Where bots plan their towns (see Zone.townGap): a shop that stands alone gets a second one first, then the next town is founded, and
 * only then does a town get more shops than two (but a big one always gets the kinds it lacks: see cityLacks). So many times as good is each of those, in place of COMPANY.
 */
const PLANNED = { lone: 4, found: 3, grow: 1 };
/** The town in the middle of the zone and so many around it: after that, no more are founded there. */
const TOWNS_AROUND = 5;
/** The town in the middle stands at most this far from it (meters), and those around it at most this much further from it than they must. */
const MIDDLE = 45;
const RING = 30;
/** It looks around for something to build this often (seconds)... */
const LOOK_EVERY = 6;
/** ...and gives up after this long (on top of the walk), and then leaves it for a while. */
const PATIENCE = 20;
/** Whoever belongs to a town lays its roads, not only the owners of its shops: when it is this close (meters)... */
const ROAD_COMES = 80;
/**
 * ...and has this many coins to spare on top of what they cost: for a weapon or boots, as with hovels. That goes for the first ROADS
 * from a square. For the web beyond those it wants to have a shop's worth to spare: otherwise all coins go to roads, and none to villages.
 */
const ROAD_KEEPS = 250;
/** Something else may keep it from an errand for this long in all (seconds). */
const KEPT = 90;
/** With this many roads from its square, a town is well connected: no more to games. */
const ROADS = 2;
/**
 * The roads of a town make a web: a new waypoint comes on open ground this far from one it has (at least and at most, in
 * meters) and at least so far from every other, and gets a road to each neighbor, so that roads go around and not only out.
 * What is closest to the square comes first, so it grows as a circle...
 */
const WEB_STEP = [34, 48];
const WEB_GAP = 32;
/** ...but each meter closer to another town counts for this much less, so it reaches further that way... */
const WEB_PULL = 0.5;
/** ...until it is this far from the square, counted like that. */
const WEB_RADIUS = 60;
/** Further out than this a waypoint must close a loop: it needs two roads. Closer by, later ones will tie it in. */
const WEB_LOOSE = 48;
/** Each road that a spot can get makes up for this much distance (meters). */
const WEB_TIE = 12;
/** Its threads are at most this long as the crow flies (meters), and at most this many times as long by road. */
const WEB_THREAD = 54;
const WEB_DETOUR = 1.3;
/** Two roads from a waypoint are at least this far apart (radians): no two run side by side. */
const WEB_ANGLE = 0.8;
/** A new waypoint gets at most this many roads. */
const WEB_LINKS = 4;
/** So many spots it thinks of at a time, and for so many of the best it works out where the roads would run. */
const WEB_TRIES = 60;
const WEB_PLANS = 4;
/** Towns link up over a gap of at most this much (meters), with a waypoint about every so many meters: a bit less than a road can span. */
const LINK_MAX = 180;
const LINK_STEP = 50;
/** The ways around whatever is on a straight line to the other town, to the left and right (radians). */
const LINK_TURNS = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8];
/** Each waypoint must bring the towns at least this much closer. */
const LINK_GAIN = 12;
/** Where no road can go, it tries again after this long (seconds): trees stay, but buildings come and go. */
const LINK_RETRY = 180;
/** It pays for the upkeep of its waypoints when they have less than this left (seconds), this many coins at a time. */
const UPKEEP_LOW = 180;
const UPKEEP_PAY = 30;
/** It also pays for the waypoints of others that are joined to its square, at most this far from there. */
const UPKEEP_FAR = 70;

/** A town where this many hovels work for others is a big one: more than any town does well with, so that takes two towns to trade with. Bots build one of every kind of shop there. */
const CITY_HOVELS = HOVELS_HOME + 1;

interface Errand {
  /** Where it will stand, and the way it faces (its front will face the bot). */
  at: Vec2;
  /** Where the building will be. */
  spot: Vec2;
  facing: number;
  order: BuildOrder;
  /** When it gives up: later by as long as something else kept it (a weapon to buy, a fight, its death), but never after `latest`. */
  until: number;
  latest: number;
  /** For a waypoint on the way to another town: the two waypoints it is to join. */
  joins?: [number, number];
  /** For the first shop of a new town: the middle of its square. */
  founds?: Vec2;
  /** For a waypoint that makes the network bigger: not when another is this close by now (meters). */
  gap?: number;
}

/** The part of a bot that runs its shops. */
export class Keeper {
  /** On its way to build this. */
  errand: Errand | null = null;
  private lookAt: number;
  /** The shop it walks to, to set its prices, and until when it tries. */
  private round: { shop: Shack; until: number } | null = null;
  /** The waypoint it walks to, to pay for its upkeep, and until when it tries. */
  private chore: { waypoint: Shack; until: number } | null = null;
  /** When it was last asked whether it has work to do: not while something else keeps it busy. */
  private askedAt = 0;
  /** It just built a shop: its prices can be set right away. */
  private fresh = false;
  private readonly pricedAt = new Map<number, number>();
  /** Games no road could be laid to, by arena id. */
  private readonly noRoad = new Set<number>();
  /** Pairs of waypoints with no way between them, and until when it does not look for one again. */
  private readonly noLink = new Map<string, number>();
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

  /** Whether it is on its way to build something, or to a shop or waypoint of its own. */
  get busy(): boolean {
    return !!this.errand || !!this.chore || !!this.round || this.fresh;
  }

  /** It cannot get there: it forgets what it was off to do. */
  drop() {
    this.errand = this.chore = this.round = null;
    this.lookAt = this.sim.time + PATIENCE;
  }

  /** When a shop was last looked after. */
  private last = (s: Shack) => this.pricedAt.get(s.id) ?? -Infinity;

  /**
   * Whether it has work to do for its shops now: something to build, or prices to look at. `free`: whether it can leave what it
   * is doing; `idle`: whether it is between two things, for work that can wait.
   */
  wants(free: boolean, idle: boolean): boolean {
    const { sim } = this;
    if (!free) {
      this.errand = this.chore = this.round = null;
      return false;
    }
    if (this.errand && sim.time - this.askedAt > 1) this.errand.until = Math.min(this.errand.latest, this.errand.until + sim.time - this.askedAt);
    this.askedAt = sim.time;
    if (this.errand && (sim.time > this.errand.until || (this.building && this.late(this.building, this.errand.spot)) || this.linked(this.errand) || (this.errand.founds && !this.roomForTown(this.errand.founds)))) {
      this.errand = null;
      this.lookAt = sim.time + PATIENCE;
    }
    if (this.errand) return true;
    if (this.chore && (sim.time > this.chore.until || !sim.shacks.includes(this.chore.waypoint))) this.chore = null;
    if (this.chore) return true;
    if (this.round && (sim.time > this.round.until || !sim.shacks.includes(this.round.shop))) this.round = null;
    if (this.round) return true;
    if (!idle && !this.fresh) return false;
    this.fresh = false;
    const due = this.shops().filter((s) => sim.time - this.last(s) > PRICE_EVERY);
    if (!due.length) return false;
    const shop = due.reduce((a, b) => (dist(b.pos, this.me.pos) < dist(a.pos, this.me.pos) ? b : a));
    this.round = { shop, until: sim.time + PATIENCE + (1.3 * dist(shop.pos, this.me.pos)) / WALK_SPEED };
    return true;
  }

  /** Thinks about building, now and then. `shortages`: the kinds there are too few of. `reserve`: it builds only with this many times the cost in coins. */
  look(shortages: ShackKind[], reserve: number) {
    const { sim, me } = this;
    if (this.errand || this.chore || sim.time < this.lookAt) return;
    if (this.upkeep()) return;
    this.lookAt = sim.time + LOOK_EVERY;
    // (Roads before hovels: there are always more hovels to build, and then no town had coins left for a road.)
    if (this.found() || this.road() || this.weave() || this.link() || this.stable() || this.hovel() || this.ball()) return;
    if (!sim.world.zoneAt(me.pos).villages || me.coins < SHACK_COST * reserve) return;
    this.lookForPlace(shortages);
  }

  /** Whether players have built enough shops of a kind (in a mixed world: in the zone of this spot): someone was first, then, if it was on its way to build one. */
  private enough(kind: ShackKind, spot: Vec2): boolean {
    const { sim } = this;
    const w = sim.world;
    const strip = w.stripAt(spot);
    const here = (x: { pos: Vec2 }) => w.stripAt(x.pos) === strip;
    return sim.shacks.filter((s) => s.kind === kind && s.owner >= 0 && here(s)).length >= enoughShacks(kind, sim.headcount().filter(here).length, w.zoneAt(spot));
  }

  /** Whether someone else was first: there are enough shops of this kind now, or there is one close to where it would build its own. */
  private late(kind: ShackKind, spot: Vec2): boolean {
    const town = townAt(this.sim.shacks, spot);
    if (town && this.cityLacks(town).includes(kind)) return false;
    // (It chose the square, and builds at the side of it.)
    return this.enough(kind, spot) || this.crowded(kind, spot, SAME_KIND - SQUARE);
  }

  /** The kinds of shop that a town lacks, if it is big enough to keep one of each, however many there are elsewhere: many of its hovels work for other towns. */
  private cityLacks(town: Shack): ShackKind[] {
    const { sim } = this;
    if (sim.hovelsAtWork(town.town) < CITY_HOVELS) return [];
    return (Object.keys(TRADE) as ShackKind[]).filter((k) => !this.brain.leftOpen(k, town.pos) && !sim.shacks.some((s) => s.kind === k && s.owner >= 0 && s.village === town.town));
  }

  /** Whether a shop of this kind here is too close to another of the same kind. */
  private crowded(kind: ShackKind, at: Vec2, apart = SAME_KIND): boolean {
    const { sim } = this;
    return sim.shacks.some((s) => s.kind === kind && s.owner >= 0 && within(s.pos, at, apart));
  }

  /** The places around a square where a shop could stand. */
  private slots(square: Vec2, from = 0): Vec2[] {
    const { sim } = this;
    const all = Array.from({ length: SLOTS }, (_, i) => onMap(add(square, scale(fromHeading(from + (i * Math.PI * 2) / SLOTS), SQUARE))));
    return all.filter((c) => !sim.inArena(c) && !sim.spotProblem(c, 'melee'));
  }

  /** Where the shops of players stand in a strip of the world: the middle of each town square there, and of what may become one. */
  private places(strip: number): Vec2[] {
    const { sim } = this;
    const found = sim.shacks.filter((s) => s.kind === 'town' && sim.world.stripAt(s.pos) === strip).map((s) => s.pos);
    for (const s of sim.shacks) {
      if (s.owner < 0 || !isShop(s.kind) || sim.world.stripAt(s.pos) !== strip || townAt(sim.shacks, s.pos)) continue;
      const q = squareOf(s);
      if (!found.some((x) => within(x, q, TOWN_REACH))) found.push(q);
    }
    return found;
  }

  /** Whether a new town can come here: far enough from every other, and from every shop that may become one. */
  private roomForTown(c: Vec2): boolean {
    const { sim } = this;
    if (sim.townSpotProblem(c)) return false;
    const gap = sim.world.zoneAt(c).townGap;
    return !gap || !this.places(sim.world.stripAt(c)).some((x) => dist(x, c) < gap);
  }

  /** Places for a new town where bots plan them: the first in the middle of the zone, the others around that one, as close as they may. */
  private sites(gap: number): Vec2[] {
    const { sim, me, rng } = this;
    const strip = sim.world.stripAt(me.pos);
    const middle = sim.world.middleOf(strip);
    const places = this.places(strip);
    const central = places.find((c) => within(c, middle, 2 * MIDDLE));
    if (places.length > TOWNS_AROUND) return [];
    const near = central ?? middle;
    const [from, to] = central ? [gap, gap + RING] : [0, MIDDLE];
    return Array.from({ length: 2 * SITES }, () => sim.world.findLand(rng, near, from, to, strip)).filter((c) => this.roomForTown(c) && this.slots(c).length >= ROOM);
  }

  /** Looks for the best place for a shop: in its own village, in someone else's, or somewhere new. */
  private lookForPlace(shortages: ShackKind[]) {
    const { sim, me, rng } = this;
    const cities = new Map(sim.shacks.filter((s) => s.kind === 'town').map((t) => [t, this.cityLacks(t)]));
    if (!shortages.length && ![...cities.values()].some((x) => x.length)) return;
    const mine = this.shops();
    const squares: Vec2[] = [];
    const gap = sim.world.zoneAt(me.pos).townGap;
    // A keeper stays with the village it has.
    for (const s of mine.length ? mine : sim.shacks.filter((x) => isShop(x.kind) && x.owner >= 0)) {
      const q = squareOf(s);
      // (Not at a shop that can never be in a town of its own.)
      if (gap && !mine.length && !townAt(sim.shacks, s.pos) && sim.townSpotProblem(q)) continue;
      // Only where there is room for one more: a full square must not keep it from building elsewhere.
      if (!squares.some((x) => within(x, q, SQUARE)) && this.slots(q).length) squares.push(q);
    }
    if (!mine.length && gap) squares.push(...this.sites(gap));
    else if (!mine.length) {
      const games = [...sim.ranges, ...sim.fields].map((g) => g.arena);
      for (let i = 0; i < SITES && games.length; i++) {
        const g = rng.pick(games);
        const c = sim.world.findLand(rng, g.center, Math.max(SITE_NEAR, g.radius + SQUARE), SITE_FAR);
        // Not right next to a village: there it joins, or stays away. And where it can have a town square of its own.
        if (sim.townSpotProblem(c)) continue;
        if (sim.shacks.some((s) => isShop(s.kind) && s.owner >= 0 && within(s.pos, c, VILLAGE_LINK + 2 * SQUARE))) continue;
        if (this.slots(c).length >= ROOM) squares.push(c);
      }
    }
    // A town that lost its shops has a square already.
    // (And a city wants one of each, also from someone with a shop elsewhere.)
    for (const t of sim.shacks)
      if (t.kind === 'town' && (!mine.length || cities.get(t)?.length) && !squares.some((x) => within(x, t.pos, SQUARE)) && this.slots(t.pos).length) squares.push(t.pos);
    let best: { kind: ShackKind; square: Vec2; score: number } | undefined;
    const strip = sim.world.stripAt(me.pos);
    for (const square of squares) {
      // (What there are too few of is counted per zone: this is about the one it is in.)
      if (sim.world.stripAt(square) !== strip || !sim.canGetTo(me, square)) continue;
      const shops = sim.shacks.filter((s) => isShop(s.kind) && s.owner >= 0 && within(s.pos, square, SQUARE + 3)).length;
      const good = gap ? (shops === 1 ? PLANNED.lone : shops ? PLANNED.grow : PLANNED.found) : shops ? COMPANY : 1;
      const lacks = cities.get(townAt(sim.shacks, square)!) ?? [];
      for (const kind of new Set([...shortages, ...lacks])) {
        if (!TRADE[kind] || (!lacks.includes(kind) && this.crowded(kind, square))) continue;
        const earns = bestLevel(sim, kind, square, me.id).earns * LIFE * (sim.world.zoneAt(square).war ? WAR_SALES : 1) * (townAt(sim.shacks, square) ? TOWN_BOOST : 1) * Math.exp(rng.range(-0.2, 0.2));
        // (Not the upkeep: what it expects to earn is on the low side, and in Frozen Hell bots then build too little for two villages.)
        const score = (times: number) => earns * times - SHACK_COST - dist(me.pos, square) * WALK_COIN;
        // (That a town grows last is about which place comes first, not about whether a shop there is worth it.)
        if (score(shops ? COMPANY : good) <= 0) continue;
        const rank = score(lacks.includes(kind) ? COMPANY : good);
        if (!best || rank > best.score) best = { kind, square, score: rank };
      }
    }
    if (!best) return;
    const { kind, square } = best;
    // Two on every corner of a square that is there, beside the streets that roads come in by; otherwise wherever there is room.
    const hub = this.hub(square);
    const corners = hub ? [0, 1, 2, 3].flatMap((k) => [-CORNER, CORNER].map((a) => onMap(add(square, scale(fromHeading(hub.turn + Math.PI / 4 + (k * Math.PI) / 2 + a), SQUARE))))) : [];
    const beside = corners.filter((c) => streetDist(hub!.pos, hub!.turn, c) >= SHOP_STREET && !sim.inArena(c) && !sim.spotProblem(c, kind));
    const turned = beside.length ? beside : this.slots(square, rng.range(0, 1));
    const slots = turned.length ? turned : this.slots(square);
    // Next to the shops there are already, so the square fills up from one side.
    const near = (c: Vec2) => Math.min(...sim.shacks.map((s) => dist(s.pos, c)), Infinity);
    const at = slots.reduce((a, b) => (near(b) < near(a) ? b : a));
    this.goBuild({ kind, turn: 0 }, at, square);
    if (gap && !sim.shacks.some((s) => (s.kind === 'town' || (isShop(s.kind) && s.owner >= 0)) && within(s.pos, square, TOWN_REACH))) this.errand!.founds = square;
    this.brain.onBuild(kind);
  }

  /** Sets off to build this here, with its front to `front`. */
  private goBuild(order: BuildOrder, spot: Vec2, front: Vec2, turn?: number) {
    const { sim, me } = this;
    const facing = heading(sub(spot, front));
    const at = onMap(add(spot, scale(fromHeading(facing), -BUILD_DIST)));
    const until = sim.time + PATIENCE + (1.3 * dist(me.pos, at)) / WALK_SPEED;
    this.errand = { at, spot, facing, order: { ...order, turn: turn ?? facing + Math.PI }, until, latest: until + KEPT };
    this.askedAt = sim.time;
  }

  /** Somewhere in the middle of a square with room for a waypoint or town square. */
  private inSquare(square: Vec2, kind: 'waypoint' | 'town'): Vec2 | undefined {
    const spots = [square, ...Array.from({ length: 6 }, (_, i) => onMap(add(square, scale(fromHeading((i * Math.PI) / 3), 2.2))))];
    return spots.find((c) => !this.sim.spotProblem(c, kind));
  }

  /** How to turn a square here, so that the shops around it stand in as few of the four streets to it as possible. */
  private squareTurn(at: Vec2): number {
    const { sim } = this;
    const shops = sim.shacks.filter((s) => !isWaypoint(s.kind) && within(s.pos, at, SQUARE + 4));
    let best = { turn: 0, room: -Infinity };
    for (let i = 0; i < TURNS; i++) {
      const turn = (i / TURNS) * (Math.PI / 2);
      const room = shops.reduce((sum, s) => sum + Math.min(0, streetDist(at, turn, s.pos) - SHOP_STREET), 0);
      if (room > best.room) best = { turn, room };
    }
    return best.turn;
  }

  /** Its village, by the middle of its square and the shop of its own that looks out on it, if it has one and coins to spare for it. */
  private home(): { square: Vec2; shop: Shack } | undefined {
    const { sim, me } = this;
    if (me.coins < SHACK_COST * 1.5) return undefined;
    const [shop] = this.shops();
    if (!shop || !sim.world.zoneAt(shop.pos).villages) return undefined;
    const square = squareOf(shop);
    return this.isVillage(square) ? { square, shop } : undefined;
  }

  /** The village whose roads it lays, by the middle of its square: where it has a shop, or the town close by that it belongs to. */
  private roadHome(): Vec2 | undefined {
    const { sim, me } = this;
    if (!this.roads) return undefined;
    const [shop] = this.shops();
    const own = shop && squareOf(shop);
    if (own && sim.world.zoneAt(own).villages && this.isVillage(own)) return own;
    return sim.shacks.find((t) => t.kind === 'town' && within(t.pos, me.pos, ROAD_COMES) && sim.world.zoneAt(t.pos).villages && sim.belongsTo(me, t.pos) && this.isVillage(t.pos) && sim.canGetTo(me, t.pos))?.pos;
  }

  /** How many coins it wants to keep when it builds roads from here (see ROAD_KEEPS). */
  private roadReserve(hub: Shack): number {
    return this.sim.roads.roads.filter((r) => r.from === hub || r.to === hub).length < ROADS ? ROAD_KEEPS : SHACK_COST;
  }

  /** Whether enough shops stand around this square to make it a village. */
  private isVillage(square: Vec2): boolean {
    return this.sim.shacks.filter((s) => isShop(s.kind) && s.owner >= 0 && within(s.pos, square, SQUARE + 3)).length >= VILLAGE_SHOPS;
  }

  /** It makes its village a town: with a square, and a name. */
  private found(): boolean {
    const { sim, rng } = this;
    const home = this.home();
    if (!home || sim.townSpotProblem(home.square)) return false;
    const spot = this.inSquare(home.square, 'town');
    if (!spot) return false;
    this.goBuild({ kind: 'town', turn: 0, town: sim.freeTownName(rng.next()) }, spot, home.shop.pos, this.squareTurn(spot));
    return true;
  }

  /** It builds a stable just outside its town, if no herds come to this land yet and players left it to the bots. */
  private stable(): boolean {
    const site = this.brain.stableLead().place(this.me, this.rng);
    if (!site) return false;
    this.goBuild({ kind: 'stable', turn: 0 }, site.spot, site.square.pos);
    return true;
  }

  /** It puts a hovel around the square of its town, if that does well and players left it to the bots. */
  private hovel(): boolean {
    const site = this.brain.hovelLead().place(this.me, this.rng);
    if (!site) return false;
    this.goBuild({ kind: 'hovel', turn: 0 }, site.spot, site.square.pos);
    return true;
  }

  /** It puts a map table at its town, behind the shops, if there is none yet. It asks little for a look: that is not worth much. */
  private ball(): boolean {
    const { sim, me } = this;
    const home = this.home();
    if (!home || me.coins < SHACK_COST + MAP_TABLE_COST || !townAt(sim.shacks, home.square)) return false;
    if (sim.shacks.some((s) => s.kind === 'crystal' && within(s.pos, home.square, TOWN_REACH))) return false;
    const spots = Array.from({ length: SLOTS }, (_, i) => onMap(add(home.square, scale(fromHeading((i * Math.PI * 2) / SLOTS), BALL_OUT))));
    const spot = spots.find((c) => !sim.inArena(c) && !sim.spotProblem(c, 'crystal'));
    if (!spot) return false;
    this.goBuild({ kind: 'crystal', turn: 0, fee: BOT_MAP_FEE }, spot, home.square);
    return true;
  }

  /** The waypoint or town square in the middle of a square, where its roads start. */
  private hub(square: Vec2): Shack | undefined {
    return this.sim.shacks.find((s) => isWaypoint(s.kind) && within(s.pos, square, SQUARE));
  }

  /** Whether someone else was first with the link this errand is for: the two are joined, or a new waypoint stands about there. */
  private linked({ joins, gap, spot }: Errand): boolean {
    const { sim } = this;
    if (gap) return sim.shacks.some((s) => isWaypoint(s.kind) && within(s.pos, spot, gap));
    if (!joins) return false;
    return sim.roads.joined(joins[0]).has(joins[1]) || sim.shacks.some((s) => isWaypoint(s.kind) && !joins.includes(s.id) && within(s.pos, spot, LINK_GAIN));
  }

  /** How wide a gap to another town it bridges with roads: more where towns stand further apart. */
  private linkMax(square: Vec2): number {
    return Math.max(LINK_MAX, 1.5 * this.sim.townGapAt(square));
  }

  /** The other towns that still have a shop, close enough to join. */
  private otherTowns(square: Vec2): Vec2[] {
    const { shacks } = this.sim;
    return shacks
      .filter((t) => t.kind === 'town' && !within(t.pos, square, SQUARE) && within(t.pos, square, this.linkMax(square)) && shacks.some((s) => isShop(s.kind) && s.owner >= 0 && within(s.pos, t.pos, TOWN_REACH)))
      .map((t) => t.pos);
  }

  /** It adds a waypoint to the web of roads around its town (see WEB_STEP). */
  private weave(): boolean {
    const { sim, me, rng } = this;
    const home = me.coins < ROAD_KEEPS + WAYPOINT_COST + WEB_STEP[0] ? undefined : this.roadHome();
    const hub = home && this.hub(home);
    if (!hub || me.coins < this.roadReserve(hub) + WAYPOINT_COST + WEB_STEP[0]) return false;
    const points = sim.shacks.filter((s) => isWaypoint(s.kind));
    const joined = sim.roads.joined(hub.id);
    const towns = this.otherTowns(hub.pos);
    const far = (c: Vec2) => dist(c, hub.pos) - WEB_PULL * Math.max(0, ...towns.map((t) => dist(hub.pos, t) - dist(c, t)));
    // (Not from the far side of a town it is joined to: that is for the keepers there.)
    const mine = points.filter((s) => joined.has(s.id) && far(s.pos) < WEB_RADIUS);
    if (!mine.length) return false;
    const least = (f: number) => (f < WEB_LOOSE ? 1 : 2);
    const spots: { spot: Vec2; far: number; to: Shack[] }[] = [];
    for (let i = 0; i < WEB_TRIES; i++) {
      const spot = onMap(add(rng.pick(mine).pos, scale(fromHeading(rng.range(0, 2 * Math.PI)), rng.range(WEB_STEP[0], WEB_STEP[1]))));
      const f = far(spot);
      if (f >= WEB_RADIUS || points.some((s) => within(s.pos, spot, WEB_GAP))) continue;
      const to = this.neighbors(spot, points);
      if (to.length >= least(f) && to.some((s) => joined.has(s.id))) spots.push({ spot, far: f, to });
    }
    const worth = (x: { far: number; to: Shack[] }) => x.to.length * WEB_TIE - x.far;
    spots.sort((a, b) => worth(b) - worth(a));
    let best: { spot: Vec2; roads: RoadOption[] } | undefined;
    let plans = 0;
    for (const { spot, far: f, to } of spots) {
      if (sim.spotProblem(spot, 'waypoint')) continue;
      if (++plans > WEB_PLANS) break;
      const roads = this.threads(spot, this.closest(mine, spot), to);
      if (roads.length < least(f) || !roads.some((r) => joined.has(r.to.id)) || roads.length <= (best?.roads.length ?? 0)) continue;
      best = { spot, roads };
      // It closes a loop: good enough. Otherwise it may have to do with a road that ends there, for now.
      if (roads.length > 1) break;
    }
    if (!best) return false;
    const { spot, roads } = best;
    if (me.coins < this.roadReserve(hub) + WAYPOINT_COST + roads.reduce((sum, r) => sum + r.cost, 0)) return false;
    this.goBuild({ kind: 'waypoint', turn: 0, links: roads.map((r) => r.to.id) }, spot, this.closest(mine, spot).pos);
    this.errand!.gap = WEB_GAP * 0.8;
    return true;
  }

  private closest(points: Shack[], spot: Vec2): Shack {
    return points.reduce((a, b) => (dist(b.pos, spot) < dist(a.pos, spot) ? b : a));
  }

  /** The waypoints that one here gets a road to in the web, if the land allows it: the closest on each side. */
  private neighbors(spot: Vec2, points: Shack[]): Shack[] {
    const { roads } = this.sim.roads;
    const apart = (a: Vec2, b: Vec2) => Math.abs(angleDiff(heading(a), heading(b))) >= WEB_ANGLE;
    const found: Shack[] = [];
    for (const to of points.filter((s) => within(s.pos, spot, WEB_THREAD)).sort((a, b) => dist(a.pos, spot) - dist(b.pos, spot))) {
      if (found.length === WEB_LINKS) break;
      // Not when another waypoint is in the circle between the two.
      if (points.some((s) => s !== to && dot(sub(s.pos, spot), sub(s.pos, to.pos)) < 0)) continue;
      if (found.some((s) => !apart(sub(s.pos, spot), sub(to.pos, spot)))) continue;
      const others = roads.flatMap((r) => (r.from === to ? [r.to] : r.to === to ? [r.from] : []));
      if (others.every((s) => apart(sub(s.pos, to.pos), sub(spot, to.pos)))) found.push(to);
    }
    return found;
  }

  /** The roads from here to these neighbors that can be built, without a long detour and without crossing a road or running along one. */
  private threads(spot: Vec2, front: Shack, to: Shack[]): RoadOption[] {
    const { sim } = this;
    return sim
      .roadOptions(spot, heading(sub(front.pos, spot)))
      .filter((r) => to.includes(r.to) && !r.problem && r.length <= WEB_DETOUR * dist(r.to.pos, spot))
      .filter((r) => !r.points.some((p) => dist(p, spot) > 4 && dist(p, r.to.pos) > 10 && sim.roads.on(onMap(p), 1)));
  }

  /**
   * It joins its town to the nearest one that it has no road to, one waypoint at a time, from wherever the roads of the two are closest.
   * The keepers there do the same from their side, and so in the end all towns are joined.
   */
  private link(): boolean {
    const { sim, me } = this;
    const home = me.coins < ROAD_KEEPS + WAYPOINT_COST ? undefined : this.roadHome();
    const hub = home && this.hub(home);
    if (!hub) return false;
    const points = sim.shacks.filter((s) => isWaypoint(s.kind));
    const joined = sim.roads.joined(hub.id);
    const mine = points.filter((s) => joined.has(s.id));
    // (Not to a town that lost its shops.)
    const lives = (t: Shack) => sim.shacks.some((s) => isShop(s.kind) && s.owner >= 0 && within(s.pos, t.pos, TOWN_REACH));
    const most = this.linkMax(hub.pos);
    let best: { a: Shack; b: Shack; far: number } | undefined;
    for (const town of points) {
      if (town.kind !== 'town' || joined.has(town.id) || !lives(town)) continue;
      const theirs = sim.roads.joined(town.id);
      for (const b of points) {
        if (!theirs.has(b.id)) continue;
        for (const a of mine) {
          const far = dist(a.pos, b.pos);
          if (far < (best?.far ?? most) && (this.noLink.get(`${a.id}-${b.id}`) ?? 0) <= sim.time) best = { a, b, far };
        }
      }
    }
    if (!best) return false;
    const { a, b } = best;
    const step = this.linkStep(a, b);
    if (!step) {
      this.noLink.set(`${a.id}-${b.id}`, sim.time + LINK_RETRY);
      return false;
    }
    if (me.coins < this.roadReserve(hub) + WAYPOINT_COST + step.cost) return false;
    this.goBuild({ kind: 'waypoint', turn: 0, links: step.links }, step.spot, a.pos);
    this.errand!.joins = [a.id, b.id];
    return true;
  }

  /** Where the next waypoint on the way from a to b can stand, the furthest along that a road can reach, and the roads it gets: also to b, if that is close enough. */
  private linkStep(a: Shack, b: Shack): { spot: Vec2; links: number[]; cost: number } | undefined {
    const { sim } = this;
    const way = sub(b.pos, a.pos);
    const far = dist(a.pos, b.pos);
    // Halfway if two roads will do.
    const steps = far < 2 * LINK_STEP ? [far / 2, far * 0.4, far * 0.6] : [LINK_STEP, LINK_STEP * 0.8, LINK_STEP * 0.6];
    const spots = steps.flatMap((d) => LINK_TURNS.map((t) => onMap(add(a.pos, scale(fromHeading(heading(way) + t), d)))));
    // Rivers can be crossed only at a bridge: just past one is a good place too.
    for (const br of sim.world.bridges) for (const k of [1, -1]) spots.push(onMap(add(br.center, scale(br.dir, k * (br.length / 2 + 4)))));
    const left = (c: Vec2) => dist(c, b.pos);
    const good = spots.filter((c) => within(c, a.pos, ROAD_MAX) && left(c) < far - Math.min(LINK_GAIN, far / 4)).sort((c, d) => left(c) + 0.5 * dist(c, a.pos) - left(d) - 0.5 * dist(d, a.pos));
    for (const spot of good) {
      if (sim.spotProblem(spot, 'waypoint')) continue;
      const roads = sim.roadOptions(spot, heading(sub(a.pos, spot))).filter((r) => !r.problem);
      const back = roads.find((r) => r.to === a);
      if (!back) continue;
      const on = roads.find((r) => r.to === b);
      return { spot, links: on ? [a.id, b.id] : [a.id], cost: back.cost + (on?.cost ?? 0) };
    }
    return undefined;
  }

  /** It lays roads from the square of its village to the games close by. */
  private road(): boolean {
    const { sim, me } = this;
    const square = me.coins < ROAD_KEEPS + WAYPOINT_COST ? undefined : this.roadHome();
    if (!square) return false;
    const hub = this.hub(square);
    if (!hub) {
      // (The middle is for a town square, if one can stand here: its owners save up for that.)
      if (!sim.townSpotProblem(square)) return false;
      this.noRoad.clear();
      const spot = this.inSquare(square, 'waypoint');
      if (!spot) return false;
      this.goBuild({ kind: 'waypoint', turn: 0 }, spot, me.pos, this.squareTurn(spot));
      return true;
    }
    if (sim.roads.roads.filter((r) => r.from === hub || r.to === hub).length >= ROADS) return false;
    const games = [...sim.fields, ...sim.ranges]
      .map((g) => g.arena)
      .filter((g) => !this.noRoad.has(g.id) && within(g.center, square, ROAD_MAX) && dist(g.center, square) - g.radius > 12)
      .sort((a, b) => dist(a.center, square) - dist(b.center, square));
    for (const g of games) {
      this.noRoad.add(g.id);
      const spot = onMap(add(g.center, scale(norm(sub(square, g.center)), g.radius + 1)));
      const turn = heading(sub(hub.pos, spot));
      if (sim.shacks.some((s) => isWaypoint(s.kind) && within(s.pos, spot, 10)) || sim.spotProblem(spot, 'waypoint')) continue;
      const road = sim.roadOptions(spot, turn).find((r) => r.to === hub);
      if (!road || road.problem || me.coins < ROAD_KEEPS + WAYPOINT_COST + road.cost) continue;
      this.goBuild({ kind: 'waypoint', turn: 0, links: [hub.id] }, spot, hub.pos);
      return true;
    }
    return false;
  }
  /** Whether it lays roads (off: to measure what those do). */
  roads = true;

  /** As long as it has a shop or a town, it keeps up the waypoints it built, and whoever built them, the one on its square and those close by that are joined to it. */
  private upkeep(): boolean {
    const { sim, me } = this;
    if (!this.roads || me.coins < UPKEEP_PAY * 2) return false;
    const [shop] = this.shops();
    const square = shop ? squareOf(shop) : this.roadHome();
    if (!square) return false;
    const hub = this.hub(square);
    const joined = hub && sim.roads.joined(hub.id);
    const ours = (s: Shack) => s.owner === me.id || within(s.pos, square, SQUARE) || (!!joined?.has(s.id) && within(s.pos, square, UPKEEP_FAR));
    const low = sim.shacks.filter((s) => s.upkeepAt !== undefined && sim.upkeepLeft(s) < UPKEEP_LOW && ours(s));
    if (!low.length) return false;
    const waypoint = low.reduce((a, b) => (dist(b.pos, me.pos) < dist(a.pos, me.pos) ? b : a));
    this.lookAt = sim.time + LOOK_EVERY;
    this.chore = { waypoint, until: sim.time + PATIENCE + (1.3 * dist(waypoint.pos, me.pos)) / WALK_SPEED };
    return true;
  }

  /** Works for its shops. Returns where it wants to walk to, if anywhere. */
  work(input: PlayerInput): Vec2 | null {
    const { sim, me } = this;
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
      this.fresh = isShop(e.order.kind);
      return null;
    }
    const waypoint = this.chore?.waypoint;
    if (waypoint) {
      if (dist(me.pos, waypoint.pos) > UPKEEP_REACH - 0.8) return waypoint.pos;
      this.chore = null;
      // (Someone else may just have paid.)
      if (sim.upkeepLeft(waypoint) < UPKEEP_LOW && me.coins >= UPKEEP_PAY) input.payUpkeep = { to: waypoint.id, amount: UPKEEP_PAY };
      return null;
    }
    const shop = this.round?.shop;
    if (!shop) return null;
    if (dist(me.pos, shop.pos) > SHACK_RANGE - 0.8) return shop.pos;
    this.round = null;
    this.pricedAt.set(shop.id, sim.time);
    if (sim.shackAt(me) !== shop) return null;
    const [lo, hi] = shop.sales ? [shop.price - PRICE_CHANGE, Math.min(PRICE_MAX, shop.price + PRICE_CHANGE)] : [];
    const { level } = bestLevel(sim, shop.kind, shop.pos, me.id, shop, lo, hi);
    if (level !== shop.price) input.setPrice = level;
    return null;
  }
}
