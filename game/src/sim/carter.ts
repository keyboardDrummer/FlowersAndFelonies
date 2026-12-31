/**
 * Bots that drive a wagon (see wagon.ts). When more crates of goods wait than one can carry, a bot with coins to spare may buy a wagon and go
 * round the towns with it: it loads what waits on a square, sells that where it is wanted, and loads again there. When nothing worth the way is
 * left, or danger comes, it gets off. Its wagon stays where it is, and it may come back for it.
 */
import { type BotBrain, lean, type Lean } from './ai';
import { type Bike, BIKE_REACH } from './bike';
import { type Crate, CRATE_DOOR } from './crates';
import { dist, Rng, within } from './math';
import type { Vec2 } from './math';
import { type Shack, SHACK_RANGE } from './shacks';
import type { Player, PlayerInput, Sim } from './sim';
import { WALK_SPEED } from './skills';
import { WAGON_CRATES, WAGON_PRICE, WAGON_REACH } from './wagon';

/** The chance that it takes up a wagon when it picks something new to do, and that is worth it. */
export const CART_WISH: Lean = { peaceful: 0.4, aggressive: 0.1 };
/** It keeps this many coins after buying one, for boots and the like. */
const CART_RESERVE = 100;
/** With this many crates on one square for a start: a single one it can carry. */
const CART_CRATES = 2;
/** There is work for a wagon for every so many towns that trade. (Those of players count, so bots leave them the work.) */
export const TOWNS_PER_CART = 2;
/** It walks at most this far to a shop for one, or to the one it left, and from there to the first crates (meters). */
const CART_FETCH = 200;
/** It brings crates at most this far (meters). */
const CART_HAUL = 260;
/** It must earn this much a minute on the way, times what risky games pay there. */
const CART_WAGE = 55;
/** On top of twice the way (seconds), before it gives up on a stop, and then it does something else for this long. */
const PATIENCE = 20;
const GIVE_UP = 60;
/** It takes on no crates that the wagon will not last for, with this much to spare (seconds). */
const SPARE = 10;

interface Stop {
  town: Shack;
  what: 'load' | 'sell';
  until: number;
}

/** The bots on foot to a wagon or a shop for one, and until when: there is work for only so many. */
const coming = new WeakMap<Sim, Map<number, number>>();

export class Carter {
  /** Whether it takes up wagons (off: to measure what that does). */
  on = true;
  /** On foot to a wagon it left, or to a shop to buy one, and until when it tries. */
  private plan: { shop: Shack | null; until: number } | null = null;
  private stop: Stop | null = null;
  private notBefore = 0;

  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
  ) {}

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** On a wagon, or getting on or off: it does nothing else then. (Not something it remembers, so a saved game goes on.) */
  get riding(): boolean {
    const r = this.me.ride;
    return !!r && !!this.sim.bike(r.vehicle)?.wagon;
  }

  /** Whether it is on its way to a wagon, or on one. */
  get busy(): boolean {
    return !!this.plan || this.riding;
  }

  /** The wagon it bought, if nobody took it. */
  private get mine(): Bike | undefined {
    return this.sim.bikes.find((b) => b.wagon && b.owner === this.me.id && b.until > this.sim.time + SPARE && !this.sim.players.some((p) => p !== this.me && p.ride?.vehicle === b.id));
  }

  private get others(): Map<number, number> {
    let m = coming.get(this.sim);
    if (!m) coming.set(this.sim, (m = new Map()));
    return m;
  }

  /** The best town to bring this crate to, and what it pays: undefined if it cannot get there before the wagon falls apart. */
  private buyer(c: Crate, from: Vec2, until: number): { pay: number; way: number } | undefined {
    const { sim, me } = this;
    let best: { pay: number; way: number } | undefined;
    for (const t of sim.crateBuyers(c)) {
      const way = Math.max(1, dist(from, t.pos) - CRATE_DOOR);
      if (way > CART_HAUL || sim.time + (1.3 * way) / WALK_SPEED + SPARE > until || !sim.canGetTo(me, t.pos)) continue;
      const pay = sim.cratePay(c, t.pos);
      if (!best || pay / way > best.pay / best.way) best = { pay, way };
    }
    return best;
  }

  /** The square with crates that is worth the most for the way there and on from there, with room for this many. */
  private loadStop(from: Vec2, room: number, until: number, least: number): { town: Shack; rate: number; way: number } | undefined {
    const { sim, me } = this;
    const waiting = new Map<number, { n: number; pay: number; way: number }>();
    for (const c of sim.crates) {
      if (c.slot === null) continue;
      const w = waiting.get(c.from) ?? { n: 0, pay: 0, way: Infinity };
      if (w.n >= room) continue;
      const b = this.buyer(c, c.made, until);
      if (b) waiting.set(c.from, { n: w.n + 1, pay: w.pay + b.pay, way: Math.min(w.way, b.way) });
    }
    let best: { town: Shack; rate: number; way: number } | undefined;
    for (const [id, w] of waiting) {
      const town = sim.shacks.find((s) => s.id === id);
      if (!town || w.n < least) continue;
      const way = dist(from, town.pos);
      const rate = w.pay / ((way + w.way) / WALK_SPEED);
      if (way > CART_FETCH || rate * 60 < CART_WAGE * sim.world.zoneAt(town.pos).multiplier.competitiveRisky || (best && best.rate >= rate) || !sim.canGetTo(me, town.pos)) continue;
      best = { town, rate, way };
    }
    return best;
  }

  /** Whether there is work for one more wagon than there are, and are coming. */
  private roomForOne(own: Bike | undefined): boolean {
    const { sim, me } = this;
    for (const [id, until] of this.others) if (until < sim.time) this.others.delete(id);
    const towns = sim.shacks.filter((t) => t.kind === 'town' && sim.tradePartners(t).length > 0).length;
    // (One that nobody drives, and that is not its own, does no work.)
    const driven = sim.bikes.filter((b) => b.wagon && b !== own && sim.rider(b, 'driver')).length;
    return driven + [...this.others.keys()].filter((id) => id !== me.id).length < Math.floor(towns / TOWNS_PER_CART);
  }

  /** Whether it goes for a wagon: `free` when it has nothing better to do, `between` when it is choosing what to do next. */
  wants(free: boolean, between: boolean): boolean {
    const { sim, me } = this;
    if (this.plan) {
      const { shop, until } = this.plan;
      if (this.on && free && sim.time < until && (this.mine || (shop && sim.shacks.includes(shop) && this.affords(shop)))) return true;
      this.leave();
      return false;
    }
    if (!this.on || !free || !between || sim.time < this.notBefore || sim.crates.length < CART_CRATES || me.crate !== null || me.ride) return false;
    if (this.rng.next() >= lean(CART_WISH, this.brain.personality)) return false;
    const own = this.mine;
    const at = own && within(own.pos, me.pos, CART_FETCH) && sim.canGetTo(me, own.pos) ? own : undefined;
    let shop: Shack | null = null;
    if (!at) for (const s of sim.shacks) if (s.kind === 'vehicles' && within(s.pos, me.pos, shop ? dist(shop.pos, me.pos) : CART_FETCH) && this.affords(s) && sim.canGetTo(me, s.pos)) shop = s;
    const from = at?.pos ?? shop?.pos;
    if (!from || !this.roomForOne(own) || !this.loadStop(from, WAGON_CRATES, at?.until ?? Infinity, at ? 1 : CART_CRATES)) return false;
    this.plan = { shop, until: sim.time + PATIENCE + (1.5 * dist(me.pos, from)) / WALK_SPEED };
    this.others.set(me.id, this.plan.until);
    return true;
  }

  private affords(shop: Shack): boolean {
    return this.me.coins >= WAGON_PRICE * shop.price + CART_RESERVE;
  }

  private leave() {
    this.plan = null;
    this.stop = null;
    this.others.delete(this.me.id);
    this.notBefore = this.sim.time + GIVE_UP;
  }

  /** Gets off, whatever is on the wagon: danger is near, or there is nothing left to do. It may come back for it. */
  getOff(input: PlayerInput): null {
    // (Once: a second press while it gets off does nothing, but one while it gets on calls that off.)
    if (this.me.ride && this.me.ride.phase !== 'off') input.mount = true;
    this.leave();
    return null;
  }

  /** Buys a wagon or walks to its own, gets on, and drives it round. Returns where it wants to go to, if anywhere. */
  work(input: PlayerInput): Vec2 | null {
    const { sim, me } = this;
    if (!this.riding) {
      const own = this.mine;
      if (own) {
        if (dist(me.pos, own.pos) > BIKE_REACH - 0.6) return own.pos;
        input.mount = true;
        return null;
      }
      const shop = this.plan?.shop;
      if (!shop) return null;
      if (dist(me.pos, shop.pos) > SHACK_RANGE - 0.8) return shop.pos;
      input.buyVehicle = 'wagon';
      return null;
    }
    this.plan = null;
    this.others.delete(me.id);
    if (me.ride!.phase !== 'riding') return null;
    const wagon = sim.wagonOf(me);
    // A duel or a quest needs its hands.
    if (!wagon || me.quest || me.duel) return this.getOff(input);
    const s = this.stop && this.goesOn(this.stop, wagon) ? this.stop : (this.stop = this.next(wagon));
    if (!s || sim.time > s.until) return this.getOff(input);
    if (s.what === 'sell') return s.town.pos;
    const c = this.waits(s.town)[0];
    if (dist(wagon.pos, c.pos) > WAGON_REACH - 0.7) return c.pos;
    // It rolls to a stop, and takes one with every press.
    if (sim.loadableCrate(me)) input.interact = !me.input.interact;
    return null;
  }

  /** What waits on a square that it can sell somewhere, those on top of the stack first. */
  private waits(town: Shack): Crate[] {
    return this.sim.crates.filter((c) => c.slot !== null && c.from === town.id).sort((a, b) => b.slot! - a.slot!);
  }

  private goesOn(s: Stop, wagon: Bike): boolean {
    const { sim, me } = this;
    if (!sim.shacks.includes(s.town) || !sim.canGetTo(me, s.town.pos)) return false;
    const load = sim.cratesOn(wagon);
    if (s.what === 'sell') return load.some((c) => sim.crateBuyers(c).includes(s.town));
    return load.length < WAGON_CRATES && this.waits(s.town).length > 0;
  }

  /** Where to next: load where it stands, or else what earns the most for the way. */
  private next(wagon: Bike): Stop | null {
    const { sim, me } = this;
    const load = sim.cratesOn(wagon);
    const more = load.length < WAGON_CRATES ? this.loadStop(wagon.pos, WAGON_CRATES - load.length, wagon.until, 1) : undefined;
    const stop = (town: Shack, what: Stop['what']): Stop => ({ town, what, until: sim.time + PATIENCE + (2 * dist(wagon.pos, town.pos)) / WALK_SPEED });
    if (more && more.way < CRATE_DOOR * 2) return stop(more.town, 'load');
    let sell: { town: Shack; rate: number } | undefined;
    for (const town of sim.shacks) {
      if (town.kind !== 'town' || !sim.canGetTo(me, town.pos)) continue;
      const pay = load.reduce((sum, c) => sum + (sim.crateBuyers(c).includes(town) ? sim.cratePay(c, town.pos) : 0), 0);
      const rate = pay / (Math.max(1, dist(wagon.pos, town.pos) - CRATE_DOOR) / WALK_SPEED);
      if (pay && (!sell || rate > sell.rate)) sell = { town, rate };
    }
    if (sell && (!more || sell.rate >= more.rate)) return stop(sell.town, 'sell');
    return more ? stop(more.town, 'load') : null;
  }
}
