/**
 * AI players that hunt bulls (see bull.ts), always two on a bike: one rides, the other shoots from the back.
 *
 * They know as well as anyone that a bull comes every few minutes, so a while before the next is due a few pairs get ready: one gets a
 * bike, the other a bow, and together they ride about to look for it. What one of them sees, all of them know. When a person blows the
 * horn at it or writes about it in the guild chat, they come there. They ride along with it, each pair in a place of its own, until it falls. Then each cuts one
 * piece of meat, and leaves the rest to others for a while.
 *
 * A person on a bike with a free seat gets one of them along.
 */
import type { AIDirector, Lean } from './ai';
import { lean } from './ai';
import {
  Bike,
  BIKE_BOARD_SPEED,
  BIKE_PRICE,
  BIKE_REACH,
} from './bike';
import {
  Bull,
  BULL_AIM,
  BULL_SPEED,
  BULLS,
  Meat,
  running,
} from './bull';
import { HERD_AT_FLARE } from './cattle';
import {
  add,
  dist,
  heading,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
} from './math';
import { Shack, SHACK_RANGE } from './shacks';
import { priceAt } from './shops';
import type { Player, PlayerInput } from './sim';
import { compassDir } from './sim';
import { PICK_RANGE } from './rules/flowers';
import { weaponClass, weaponSpec } from './weapons';

/** How likely a bot is to come along (one roll for each bull). */
export const HUNT_WISH: Lean = { peaceful: { solo: 0.1, team: 0.7 }, aggressive: { solo: 0.2, team: 0.8 } };
/** They get ready this long before the next bull is due (seconds). */
export const HUNT_READY = 75;
/** At most this many pairs on one bull, people included. */
export const HUNT_PAIRS = 5;
/** And on this one: one pair to spare, for when others lose it. */
const roomFor = (bull: Bull) => Math.min(HUNT_PAIRS, BULLS[bull.size].pairs + 1);
/** They go this far for a bike, and for a bow (meters), and keep this many coins. */
const BIKE_FETCH = 220;
const BOW_FETCH = 160;
const KEEPS = 30;
/** A bike left standing is worth walking to when it lasts this much longer (seconds). */
const BIKE_LASTS = 150;
/** Who is this close to a bull hears of it from those who hunt it; and a bot this close to a person with a free seat comes along (meters). */
const HUNT_CALL = 90;
const ALONG = 35;
/** A bot that sees a bull gives people this long to say it first (seconds). */
const SAY = 3;
/** What nobody saw for this long is lost: they look for it again (seconds). */
const TRAIL = 10;
/** Closer than this they ride along with it, rather than to where it goes (meters). */
const ABREAST = 24;
/** They draw from this close: it is still close when the arrow leaves (meters). */
const DRAWS = BULL_AIM - 4;
/** After this long what is left of the meat is for whoever wants more (seconds). */
const MANNERS = 25;
const PLAN_EVERY = 0.25;
/** Where each pair rides: so far to the right of the bull, and ahead of its middle (meters). */
const PLACES: [number, number][] = [[5.5, 0], [-5.5, 0], [6, -5.5], [-6, -5.5], [0, -7.5]];
const ABOUT_BULLS = /\bbulls?\b/i;

/** What a hunter does now: go somewhere (slowing down to stop there), ride this fast that way, or nothing. */
export type HuntMove = { to: Vec2; stop?: boolean } | { vel: Vec2; trail: Vec2 } | null;

interface Pair {
  /** Who rides, and who shoots. With a person, whoever is where they are not. */
  driver: number;
  archer: number;
  /** The bike they have, once they do. */
  bike: number | null;
  /** Where they look for a bull now. */
  look: Vec2 | null;
  /** It stays with this person, whatever they do (a playtest). */
  lasting?: boolean;
}

interface Hunt {
  pairs: Pair[];
  /** The bull it is about, and where it was last seen. */
  bull: number | null;
  seen: { pos: Vec2; vel: Vec2; facing: number; at: number } | null;
  /** When someone first saw it, without saying so yet; and the guild that was told. */
  sightedAt: number | null;
  known: boolean;
  guild?: number;
  asked: Map<number, boolean>;
  /** When it fell, who had a piece of its meat, and which piece each goes for. */
  fellAt: number | null;
  fed: Set<number>;
  takes: Map<number, number>;
}

export class Hunters {
  /** Off: to measure what they do. */
  on = true;
  private readonly hunts = new Map<number, Hunt>();
  private readonly rng: Rng;
  private planAt = 0;
  private heard = 0;

  constructor(
    private readonly ai: AIDirector,
    seed: number,
  ) {
    this.rng = new Rng(seed * 6337 + 23);
  }

  private get sim() {
    return this.ai.sim;
  }

  /** How many pairs are out in a strip of the world, those with a person included. */
  pairsIn(strip: number): number {
    return this.hunts.get(strip)?.pairs.length ?? 0;
  }

  private hunt(strip: number): Hunt {
    let h = this.hunts.get(strip);
    if (!h) this.hunts.set(strip, (h = { pairs: [], bull: null, seen: null, sightedAt: null, known: false, asked: new Map(), fellAt: null, fed: new Set(), takes: new Map() }));
    return h;
  }

  /** Makes a pair at once, a bot with a person or another bot (for tests and playtests). */
  pairUp(strip: number, driver: Player, archer: Player, bike: Bike | null, lasting = false) {
    this.enlist(this.hunt(strip), { driver: driver.id, archer: archer.id, bike: bike?.id ?? null, look: null, ...(lasting ? { lasting: true } : {}) });
  }

  update() {
    const { sim } = this;
    if (sim.time < this.planAt) return;
    this.planAt = sim.time + PLAN_EVERY;
    for (const e of sim.events) {
      if (e.seq <= this.heard) continue;
      this.heard = e.seq;
      if (e.type === 'meat') for (const h of this.hunts.values()) h.fed.add(e.involves[0]);
    }
    for (const strip of new Set([...sim.bullAt.keys(), ...this.hunts.keys()])) this.lead(strip, this.hunt(strip));
  }

  private lead(strip: number, h: Hunt) {
    const { sim } = this;
    const here = sim.bulls.filter((b) => sim.world.stripAt(b.pos) === strip);
    const bull = here.find(running);
    if (bull && bull.id !== h.bull) Object.assign(h, { bull: bull.id, seen: null, sightedAt: null, known: false, guild: undefined, fellAt: null, fed: new Set(), takes: new Map() });
    const dead = bull ? undefined : here.find((b) => b.id === h.bull);
    if (dead) h.fellAt ??= sim.time;
    const due = (sim.bullAt.get(strip) ?? Infinity) - sim.time < HUNT_READY;
    // (Who came along for the last one is asked again for the next.)
    if (!bull && !dead && !due) h.asked.clear();
    for (const pair of [...h.pairs]) if (!this.on || !this.fit(pair, !!dead) || !(bull || dead || due || pair.lasting)) this.dissolve(h, pair);
    if (!this.on) return;
    if (bull) this.look(h, bull);
    if (bull && h.seen) this.thin(h, bull);
    if (due || bull) this.withPeople(h, strip);
    if (due || (bull && h.known && h.pairs.length < roomFor(bull) && bull.at < bull.stops.length - 1)) this.recruit(h, strip, due ? undefined : bull);
  }

  /** Too many for a bull of this size: the bots farthest from it go and do something else. */
  private thin(h: Hunt, bull: Bull) {
    const far = (x: Pair) => dist(this.sim.player(x.driver)!.pos, bull.pos);
    const bots = h.pairs.filter((x) => !x.lasting && ![x.driver, x.archer].some((id) => this.sim.player(id)!.isHuman)).sort((a, b) => far(b) - far(a));
    for (const pair of bots.slice(0, Math.max(0, h.pairs.length - roomFor(bull)))) this.dissolve(h, pair);
  }

  /** Whether both can go on with it. `down`: the bull is dead, and there is only meat to cut. */
  private fit(pair: Pair, down: boolean): boolean {
    const { sim } = this;
    return [pair.driver, pair.archer].every((id) => {
      const p = sim.player(id);
      if (!p || p.ghost || p.bones || p.quest || p.duel || p.crown || p.crate !== null) return false;
      if (!p.isHuman || pair.lasting || down) return true;
      // A person has to stay on their bike.
      return !!sim.bike(p.ride?.vehicle ?? -1) && p.ride!.vehicle === pair.bike && !sim.players.some((q) => q !== p && q.id !== pair.driver && q.id !== pair.archer && q.ride?.vehicle === pair.bike);
    });
  }

  private enlist(h: Hunt, pair: Pair) {
    h.pairs.push(pair);
    for (const id of [pair.driver, pair.archer]) {
      const b = this.ai.brainFor(id);
      if (b) b.hunting = (input) => this.act(h, pair, b.player, input);
    }
  }

  private dissolve(h: Hunt, pair: Pair) {
    h.pairs.splice(h.pairs.indexOf(pair), 1);
    for (const id of [pair.driver, pair.archer]) {
      const b = this.ai.brainFor(id);
      // (On a bike it gets off by itself: see BotBrain.)
      if (b && !h.pairs.some((x) => x.driver === id || x.archer === id)) b.hunting = null;
    }
  }

  /** What is known of the bull: by those who hunt it, by a person who tells, or by a bot that sees it, which tells its guild. */
  private look(h: Hunt, bull: Bull) {
    const { sim } = this;
    const saw = () => {
      h.known = true;
      h.seen = { pos: { ...bull.pos }, vel: { ...bull.vel }, facing: bull.facing, at: sim.time };
    };
    if (h.pairs.some((x) => [x.driver, x.archer].some((id) => sim.canSeeCow(sim.player(id)!, bull)))) saw();
    for (const f of sim.flares) {
      if (f.at < bull.since || (h.seen && h.seen.at >= f.at) || !within(f.pos, bull.pos, HERD_AT_FLARE + (sim.time - f.at) * BULL_SPEED)) continue;
      h.known = true;
      h.seen = { pos: { ...f.pos }, vel: v(0, 0), facing: bull.facing, at: f.at };
      h.guild ??= sim.watchedTown(f.from)?.guild;
    }
    if (h.guild === undefined) {
      const said = sim.chats.find((c) => !c.deed && c.at >= bull.since && sim.player(c.by)?.isHuman && ABOUT_BULLS.test(c.text));
      if (said) [h.guild, h.known] = [said.guild, true];
    }
    if (h.guild !== undefined) return;
    const b = this.ai.brains.find((x) => within(x.player.pos, bull.pos, 60) && !x.player.bones && sim.canSeeCow(x.player, bull));
    if (!b) return;
    h.sightedAt ??= sim.time;
    if (sim.time - h.sightedAt < SAY) return;
    saw();
    const guild = b.player.guild;
    const town = guild === undefined ? undefined : sim.guildTowns(guild).sort((x, y) => dist(x.pos, bull.pos) - dist(y.pos, bull.pos))[0];
    if (!town) return;
    h.guild = guild;
    sim.say(b.player, `A ${BULLS[bull.size].name} ${Math.round(dist(town.pos, bull.pos) / 10) * 10} m ${compassDir(town.pos, bull.pos)} of ${town.town}! Bikes and bows!`);
  }

  /** A person on a bike with the other seat free gets a bot along: in front, or on the back with a bow. */
  private withPeople(h: Hunt, strip: number) {
    const { sim } = this;
    for (const p of sim.players) {
      if (h.pairs.length >= HUNT_PAIRS) return;
      const bike = p.isHuman && p.ride?.phase === 'riding' ? sim.bike(p.ride.vehicle) : undefined;
      if (!bike || bike.wagon || sim.world.stripAt(p.pos) !== strip || sim.players.some((q) => q !== p && q.ride?.vehicle === bike.id) || h.pairs.some((x) => x.driver === p.id || x.archer === p.id)) continue;
      const drives = p.ride!.seat === 'driver';
      if (!drives && !this.hasBow(p)) continue;
      const mate = this.free(h, strip)
        .filter((q) => within(q.pos, p.pos, ALONG) && (!drives || this.hasBow(q)))
        .sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))[0];
      if (mate) this.enlist(h, { driver: drives ? p.id : mate.id, archer: drives ? mate.id : p.id, bike: bike.id, look: null });
    }
  }

  private hasBow = (p: Player) => p.carried !== null && weaponClass(p.carried) === 'bow';

  /** The bots that could come along, and feel like it. */
  private free(h: Hunt, strip: number): Player[] {
    const { sim } = this;
    return this.ai.brains
      .filter((b) => {
        if (b.hunting || sim.world.stripAt(b.player.pos) !== strip || !b.freeToDrive()) return false;
        let wants = h.asked.get(b.player.id);
        if (wants === undefined) h.asked.set(b.player.id, (wants = this.rng.next() < lean(HUNT_WISH, b.personality)));
        return wants;
      })
      .map((b) => b.player);
  }

  /** Makes pairs of those who have, or can buy, a bike and a bow. `bull`: one that runs already, so only who heard of it comes. */
  private recruit(h: Hunt, strip: number, bull: Bull | undefined) {
    if (h.pairs.length >= HUNT_PAIRS) return;
    const free = this.free(h, strip).filter((p) => !bull || (h.guild !== undefined && p.guild === h.guild) || within(p.pos, bull.pos, HUNT_CALL));
    if (free.length < 2) return;
    const riders = free.flatMap((p) => {
      const at = this.bikeFor(p)?.pos;
      return at ? [{ p, at, way: dist(p.pos, at) }] : [];
    });
    riders.sort((a, b) => a.way - b.way);
    const left = new Set(free);
    const taken = new Set<Vec2>();
    for (const { p, at } of riders) {
      if (h.pairs.length >= HUNT_PAIRS) return;
      const parked = this.sim.bikes.some((b) => b.pos === at);
      if (!left.has(p) || (parked && taken.has(at))) continue;
      const archer = [...left]
        .filter((q) => q !== p && (this.hasBow(q) || this.shopFor(q, 'ranged', this.bowPrice, BOW_FETCH)))
        .sort((a, b) => Number(this.hasBow(b)) - Number(this.hasBow(a)) || dist(a.pos, at) - dist(b.pos, at))[0];
      if (!archer) return;
      if (parked) taken.add(at);
      left.delete(p);
      left.delete(archer);
      this.enlist(h, { driver: p.id, archer: archer.id, bike: null, look: null });
    }
  }

  private readonly bowPrice = weaponSpec('bow')!.price;

  /** The nearest shop of a kind that a bot can get to and pay at. */
  private shopFor(p: Player, kind: Shack['kind'], price: number, reach: number): Shack | undefined {
    const { sim } = this;
    return sim.shacks
      .filter((s) => s.kind === kind && within(s.pos, p.pos, reach) && p.coins >= priceAt(price, s.price) + KEEPS && sim.canGetTo(p, s.pos))
      .sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))[0];
  }

  /** The bike a bot can have: one that nobody is on, its own or someone else's who left it, or else a shop that sells them. */
  private bikeFor(p: Player): Bike | Shack | undefined {
    const { sim } = this;
    const spoken = new Set([...this.hunts.values()].flatMap((h) => h.pairs.map((x) => x.bike)));
    const parked = sim.bikes
      .filter((b) => !b.wagon && !spoken.has(b.id) && b.until > sim.time + BIKE_LASTS && !sim.player(b.owner)?.isHuman && within(b.pos, p.pos, BIKE_FETCH) && !sim.players.some((q) => q.ride?.vehicle === b.id) && sim.canGetTo(p, b.pos))
      .sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))[0];
    return parked ?? this.shopFor(p, 'vehicles', BIKE_PRICE, BIKE_FETCH);
  }

  // ---- what each of them does ------------------------------------------------------

  private act(h: Hunt, pair: Pair, p: Player, input: PlayerInput): HuntMove {
    const { sim } = this;
    const mate = sim.player(pair.driver === p.id ? pair.archer : pair.driver);
    if (!mate) return null;
    const bull = sim.bulls.find((b) => b.id === h.bull);
    if (bull && !running(bull)) return this.eat(h, pair, p, bull, input);
    const ride = p.ride;
    if (ride) {
      if (ride.phase !== 'riding') return null;
      if (ride.seat === 'passenger') return this.shoot(p, bull, input);
      return this.drive(h, pair, p, mate, bull);
    }
    const bike = pair.bike === null ? undefined : sim.bike(pair.bike);
    if (!bike) pair.bike = null;
    if (mate.isHuman) return this.follow(pair, p, mate, input);
    if (p.id === pair.driver) {
      if (bike) return this.board(p, bike, input);
      const at = this.bikeFor(p);
      const bought = sim.bikes.find((b) => b.owner === p.id && !b.wagon && within(b.pos, p.pos, 4) && !sim.players.some((q) => q.ride?.vehicle === b.id));
      if (bought) pair.bike = bought.id;
      else if (at && !('kind' in at)) pair.bike = at.id;
      else if (at && within(p.pos, at.pos, SHACK_RANGE - 0.8)) input.buyVehicle = 'bike';
      else return at ? { to: at.pos } : null;
      return null;
    }
    if (!this.hasBow(p)) return this.buyBow(p, input);
    if (bike && mate.ride?.vehicle === bike.id) return this.board(p, bike, input);
    return within(p.pos, mate.pos, 4) ? null : { to: mate.pos };
  }

  private buyBow(p: Player, input: PlayerInput): HuntMove {
    const shop = this.shopFor(p, 'ranged', this.bowPrice, BOW_FETCH * 1.5);
    if (!shop) return null;
    if (!within(p.pos, shop.pos, SHACK_RANGE - 0.8)) return { to: shop.pos };
    input.arm = 'bow';
    return null;
  }

  private board(p: Player, bike: Bike, input: PlayerInput): HuntMove {
    if (!within(p.pos, bike.pos, BIKE_REACH - 0.4)) return { to: bike.pos };
    if (bike.speed < BIKE_BOARD_SPEED && this.sim.boardable(p)?.bike === bike) input.mount = true;
    return null;
  }

  /** With a person: whatever seat they leave free. */
  private follow(pair: Pair, p: Player, mate: Player, input: PlayerInput): HuntMove {
    const bike = this.sim.bike(mate.ride?.vehicle ?? -1);
    if (!bike || bike.wagon) return within(p.pos, mate.pos, 3.5) ? null : { to: mate.pos };
    pair.bike = bike.id;
    const drives = mate.ride!.seat === 'driver';
    [pair.driver, pair.archer] = drives ? [mate.id, p.id] : [p.id, mate.id];
    return this.board(p, bike, input);
  }

  private drive(h: Hunt, pair: Pair, p: Player, mate: Player, bull: Bull | undefined): HuntMove {
    const { sim } = this;
    const on = mate.ride?.vehicle === p.ride!.vehicle;
    // Fetch the archer first.
    if (!on) return within(p.pos, mate.pos, 1.7) ? { vel: v(0, 0), trail: p.pos } : { to: mate.pos, stop: true };
    if (mate.ride!.phase !== 'riding') return { vel: v(0, 0), trail: p.pos };
    const seen = bull && h.seen && sim.time - h.seen.at < TRAIL ? h.seen : null;
    if (!seen) return this.patrol(pair, p);
    if (sim.canSeeCow(p, bull!) && within(p.pos, bull!.pos, ABREAST)) {
      const size = BULLS[bull!.size].scale;
      const [aside, ahead] = PLACES[Math.max(0, h.pairs.indexOf(pair)) % PLACES.length];
      const [s, c] = [Math.sin(bull!.facing), Math.cos(bull!.facing)];
      const right = aside + Math.sign(aside) * (size - 1);
      const place = add(bull!.pos, v(c * right + s * ahead, -s * right + c * ahead));
      return { vel: add(bull!.vel, scale(sub(place, p.pos), 0.9)), trail: bull!.pos };
    }
    // To where it will be by then.
    const gone = sim.time - seen.at;
    const to = onMap(add(seen.pos, scale(seen.vel, gone + Math.min(4, dist(p.pos, seen.pos) / 12))));
    return { to: sim.world.blocked(to) ? seen.pos : to };
  }

  /** Riding about to look for it. */
  private patrol(pair: Pair, p: Player): HuntMove {
    const { world } = this.sim;
    const strip = world.stripAt(p.pos);
    for (let k = 0; k < 5 && (!pair.look || within(p.pos, pair.look, 12) || !this.sim.canGetTo(p, pair.look)); k++) pair.look = world.findLand(this.rng, world.middleOf(strip), 30, world.halfSize * 0.75, strip);
    return pair.look && { to: pair.look };
  }

  /** On the back: shoot whenever it is close enough to hit. */
  private shoot(p: Player, bull: Bull | undefined, input: PlayerInput): HuntMove {
    if (!bull || !running(bull) || !within(p.pos, bull.pos, p.action ? BULL_AIM + 6 : DRAWS) || !this.hasBow(p)) return null;
    input.aim = input.face = heading(sub(bull.pos, p.pos));
    input.aimDist = dist(p.pos, bull.pos);
    input.use = !p.action && this.sim.time >= p.readyAt;
    return null;
  }

  /** Its piece of the meat. */
  private eat(h: Hunt, pair: Pair, p: Player, bull: Bull, input: PlayerInput): HuntMove {
    const { sim } = this;
    const late = sim.time - (h.fellAt ?? sim.time) > MANNERS;
    const meat = h.fed.has(p.id) && !late ? undefined : this.pieceFor(h, p, bull);
    if (p.ride) {
      if (p.ride.phase !== 'riding') return null;
      const bike = sim.bike(p.ride.vehicle);
      // (Who sits on the back gets off as soon as the other does.)
      const left = p.ride.seat === 'passenger' && !sim.players.some((q) => q.ride && q.ride.vehicle === bike?.id && q.ride.seat === 'driver' && q.ride.phase !== 'off');
      const near = left || within(p.pos, bull.pos, 4 + 2.5 * BULLS[bull.size].scale);
      if (near || !meat) {
        if (bike && bike.speed < 3) input.mount = true;
        return { vel: v(0, 0), trail: p.pos };
      }
      return p.ride.seat === 'driver' ? { to: bull.pos, stop: true } : null;
    }
    if (!meat) {
      // Done: back to other games.
      if (!pair.lasting) this.release(p);
      return null;
    }
    if (!within(p.pos, meat.pos, PICK_RANGE - 0.4)) return { to: meat.pos };
    input.interact = true;
    return null;
  }

  private pieceFor(h: Hunt, p: Player, bull: Bull): Meat | undefined {
    const { sim } = this;
    const mine = sim.meats.find((m) => m.id === h.takes.get(p.id));
    const busy = (m: Meat) => sim.players.some((q) => q !== p && !q.ghost && q.pickTarget === m.id);
    if (mine && !busy(mine)) return mine;
    const spoken = new Set([...h.takes].filter(([id]) => id !== p.id && !h.fed.has(id)).map(([, m]) => m));
    const next = sim.meats.filter((m) => within(m.pos, bull.pos, 15) && !spoken.has(m.id) && !busy(m)).sort((a, b) => dist(p.pos, a.pos) - dist(p.pos, b.pos))[0];
    if (next) h.takes.set(p.id, next.id);
    return next;
  }

  private release(p: Player) {
    const b = this.ai.brainFor(p.id);
    if (b) b.hunting = null;
  }
}
