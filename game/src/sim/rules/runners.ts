/**
 * The runner: swift shoes lie somewhere. Whoever takes them puts up a stake, and everyone in a wide circle is asked whether they
 * want to chase. The first few to say yes have a place, and only they can catch the runner. Then they stand still while the
 * runner gets away. The runner is faster than all of them, and is paid for as long as chasers are near, straight into their purse.
 * When the time is up they get the stake back; one touch ends it, and then the chasers share the stake equally, wherever they are.
 * So a catch always pays the same, and the longer the runner lasted, the less they lose by it.
 * During a run boots do not count: everyone in it has the bar of their own stamina skill, full at the start. Chasing a faster
 * player from behind never works; it takes a few who close in from all sides. (On open land it takes at least
 * pi / asin(1 / RUN_SPEED) players to leave no way out: with 1.25 that is 3.4, and rivers, woods and stones do some of the work.)
 * A competitive risky game: the stake goes from one player to others, and no coins are made by a catch.
 */
import {
  dist,
  Rng,
  v,
  Vec2,
  within,
} from '../math';
import type { Sim, SimOptions } from '../sim';
import { staminaMax } from '../skills';
import { OnSim } from './onSim';
import type { Player } from './types';

/** The runner walks and sprints this many times as fast as they would without the shoes. */
export const RUN_SPEED = 1.25;
/** Everyone in a run starts it with a full bar, whatever boots they have, and it comes back this fast while they do not sprint, also while walking (seconds of sprint per second). */
export const RUN_REGEN = 0.15;
/** Sprinting in the swift shoes costs this much of the usual stamina: a chaser with a longer bar cannot just wait until the runner is tired. */
export const RUN_COST = 0.5;
/** Everyone this close to the shoes is asked whether they want to chase, for this long (seconds), while the runner waits. */
export const RUN_ASK = 80;
export const RUN_CALL_SECONDS = 10;
/** So many can chase, and with fewer than this many there is no run: the runner gets the stake back. */
export const RUN_PLACES = 4;
export const RUN_MIN_CHASERS = 2;
/** A chaser this far from the runner has given up. While a place is free, others can take it up to this long before the end. */
export const RUN_LOST = 100;
export const RUN_LAST_JOIN = 15;
/** The head start: for this long the chasers stand still, and nobody can catch the runner. It pays nothing. */
export const RUN_HEAD_START = 5;
/** Whoever is free this long after that has made it (seconds). */
export const RUN_SECONDS = 90;
/**
 * What it takes to start, which goes to the chasers if they catch the runner. At this, three or four chasers each earn a bit more
 * than an average player, and the runner about breaks even; with two the runner gains (see balanceGuide.md).
 */
export const RUN_STAKE = 500;
/** What the runner is paid every RUN_PAY_SECONDS with someone after them, and how many times that with someone close. */
export const COINS_PER_RUN = 10;
export const RUN_PAY_SECONDS = 2;
export const RUN_CLOSE_PAY = 2;
/** Someone within this many meters is after them, and within this many is close: running far away earns nothing. */
export const RUN_NEAR = 25;
export const RUN_CLOSE = 8;
/** It pays nothing while they have been within RUN_ROAM meters of one place for longer than RUN_LINGER seconds. */
export const RUN_LINGER = 4;
export const RUN_ROAM = 4;
/**
 * A stone stops the runner for a moment, like anyone. But whoever slung it cannot make the catch for this long after (seconds), so
 * that someone else has to: alone with a slingshot, catching a runner would be easy.
 */
export const RUN_STONE_WAIT = 2;
/** This close (from middle to middle) is a touch. */
export const RUN_TOUCH = 1.4;
/** From how close you can take the shoes off the ground. */
export const RUN_REACH = 1.9;
/** New shoes come up this long after a run, at least this far from every living player if they can. */
export const RUN_GAP = 15;
export const RUN_CLEAR = 20;

export interface RunSpot {
  /** Another number for every new pair of shoes. */
  id: number;
  /** In a mixed world: the strip of the zone it belongs to. The next shoes come up there too. */
  strip?: number;
  /** Where the shoes lie, or their runner is. */
  pos: Vec2;
  /** Who runs in them (player id), or wants to and waits for chasers, or null while they are anyone's. */
  runner: number | null;
  /** While the runner waits for chasers: until when. */
  callUntil: number | null;
  /** When their head start is over, and when they have made it. */
  startsAt: number;
  until: number;
  /** The runner's coins at stake (set aside), what the run paid them so far, and when it pays next. */
  stake: number;
  earned: number;
  payAt: number;
  /** Where the runner has been hanging around, since when. */
  stay: { pos: Vec2; since: number };
  /** Who stopped them with a stone last, and until when that player cannot catch them. */
  stone: { by: number; until: number } | null;
  /** When the next shoes come up somewhere else; null while there are some here. */
  nextAt: number | null;
}

export class RunnerRules extends OnSim {
  static readonly lists = {
    runs: 'shared',
  } as const;
  static readonly ids = {
    nextRunId: (sim: Sim) => sim.runs.map((r) => r.id),
  };

  static readonly orders = {
    chase: (x: unknown) => (x === true ? true : undefined),
  };

  /** The swift shoes, on the ground or on someone's feet. */
  readonly runs: RunSpot[] = [];
  nextRunId = 1;
  runRng!: Rng;

  /** The shoes, as the game starts. Zones say how many there are; without a zone, none. */
  setUpRuns(this: Sim, seed: number, opts: SimOptions) {
    const { world } = this;
    this.runRng = new Rng(seed * 49979687 + 29);
    for (const { zone, region, home } of world.regions)
      for (let i = 0; i < (opts.runs ?? zone.games.runs ?? 0); i++) {
        // The first ones are not too far from the start.
        const pos = home && i === 0 ? this.findShoeSpot(world.spawnPoint, 30, 90, region) : this.findShoeSpot(v(0, 0), 0, world.halfSize * 1.4, region);
        this.runs.push({ id: this.nextRunId++, ...(region === undefined ? {} : { strip: region }), pos, runner: null, callUntil: null, startsAt: 0, until: 0, stake: 0, earned: 0, payAt: 0, stay: { pos, since: 0 }, stone: null, nextAt: null });
      }
  }

  /** The run someone is the runner of, or is about to be. */
  runOf(this: Sim, p: Player): RunSpot | undefined {
    return this.runs.find((r) => r.runner === p.id);
  }

  /** The run a player takes part in, if any: as the runner or as a chaser. */
  runWith(this: Sim, p: Player): RunSpot | undefined {
    return this.runs.find((r) => r.runner === p.id || (r.runner !== null && p.chases === r.id));
  }

  /** Who has a place after this runner, within this many meters: alive and on their feet. */
  chasers(this: Sim, r: RunSpot, range = Infinity): Player[] {
    return this.players.filter((p) => p.chases === r.id && !p.ghost && !p.ride && within(p.pos, r.pos, range));
  }

  /** The run a player can take a place in now, if any: the nearest. */
  runToJoin(this: Sim, p: Player): RunSpot | undefined {
    if (p.ghost || p.ride || p.crown || this.runWith(p)) return undefined;
    let best: RunSpot | undefined;
    for (const r of this.runs) {
      if (r.runner === null || !within(p.pos, r.pos, RUN_ASK) || (r.callUntil === null && this.time > r.until - RUN_LAST_JOIN)) continue;
      if (this.chasers(r).length < RUN_PLACES && (!best || dist(p.pos, r.pos) < dist(p.pos, best.pos))) best = r;
    }
    return best;
  }

  /** Whether they have to stand still: a runner who waits for chasers, and the chasers during the head start. */
  heldBack(this: Sim, p: Player): boolean {
    if (p.ghost) return false;
    const r = this.runWith(p);
    return !!r && (r.runner === p.id ? r.callUntil !== null : r.callUntil === null && this.time < r.startsAt);
  }

  /** What it takes to put these shoes on. */
  runStake(this: Sim, r: RunSpot): number {
    return this.payAt(r.pos).runStake;
  }

  /** The shoes a player can put on right now, if any. */
  takeableShoes(this: Sim, p: Player): RunSpot | undefined {
    const r = this.shoesHere(p);
    return r && p.coins >= this.runStake(r) ? r : undefined;
  }

  /** The shoes within a player's reach, whether they have the coins or not. */
  shoesHere(this: Sim, p: Player): RunSpot | undefined {
    if (p.ghost || p.ride || p.crown || p.action || this.runWith(p)) return undefined;
    return this.runs.find((r) => r.nextAt === null && r.runner === null && within(p.pos, r.pos, RUN_REACH));
  }

  /** Someone wants to run: they put up the stake, and everyone around is asked to chase. */
  takeShoes(this: Sim, p: Player, r: RunSpot) {
    p.kite = null;
    p.pickTarget = null;
    p.pickProgress = 0;
    r.runner = p.id;
    r.callUntil = this.time + RUN_CALL_SECONDS;
    r.stake = Math.min(p.coins, this.runStake(r));
    p.coins -= r.stake;
    r.earned = 0;
    r.stone = null;
    this.log('runCall', `${p.name} wants to run in the swift shoes, for ${r.stake} coins`, 'info', [p.id], r.pos);
  }

  /** A place among the chasers, if there is one left. Whoever comes in later gets going right away. */
  joinRun(this: Sim, p: Player) {
    const r = this.runToJoin(p);
    if (!r) return;
    p.chases = r.id;
    p.kite = null;
    this.freshen(p);
    this.log('runJoin', `${p.name} chases ${this.player(r.runner!)?.name ?? 'the runner'}`, 'info', [p.id, r.runner!], p.pos);
  }

  /** A full bar for the run. */
  freshen(this: Sim, p: Player) {
    p.stamina = staminaMax(p.skills);
    p.exhausted = false;
  }

  /** There are enough chasers: off goes the runner. */
  startRun(this: Sim, r: RunSpot, p: Player) {
    p.run = true;
    r.callUntil = null;
    r.startsAt = this.time + RUN_HEAD_START;
    r.until = r.startsAt + RUN_SECONDS;
    r.payAt = r.startsAt + RUN_PAY_SECONDS;
    r.pos = { ...p.pos };
    r.stay = { pos: { ...p.pos }, since: r.startsAt };
    const after = this.chasers(r);
    for (const q of [p, ...after]) this.freshen(q);
    this.log('run', `${p.name} runs in the swift shoes`, 'good', [p.id, ...after.map((q) => q.id)], p.pos);
  }

  stepRuns(this: Sim, dt: number) {
    for (const r of this.runs) {
      if (r.nextAt !== null) {
        if (this.time >= r.nextAt) this.placeShoes(r);
        continue;
      }
      if (r.runner === null) continue;
      const p = this.player(r.runner);
      // Who died, rode off or stayed far behind has given up their place.
      for (const q of this.players) {
        if (q.chases !== r.id) continue;
        if (q.ghost || q.ride || !within(q.pos, r.pos, RUN_LOST)) q.chases = null;
        // Their own boots do nothing meanwhile, so they do not wear out either.
        else if (q.boots !== 'plain') q.bootsUntil += dt;
      }
      if (!p || p.ghost || p.ride) {
        this.loseShoes(r, p);
        continue;
      }
      if (p.boots !== 'plain') p.bootsUntil += dt;
      if (r.callUntil !== null) {
        const n = this.chasers(r).length;
        if (n >= RUN_PLACES || (this.time >= r.callUntil && n >= RUN_MIN_CHASERS)) this.startRun(r, p);
        else if (this.time >= r.callUntil) {
          p.coins += r.stake;
          this.log('runOff', `Too few want to chase ${p.name}`, 'info', [p.id, ...this.chasers(r).map((q) => q.id)], p.pos);
          this.endRun(r, p);
        }
        continue;
      }
      r.pos = { ...p.pos };
      if (!within(p.pos, r.stay.pos, RUN_ROAM)) r.stay = { pos: { ...p.pos }, since: this.time };
      if (this.time < r.startsAt) continue;
      const by = this.touching(r);
      if (by) {
        this.catchRunner(r, p, by);
        continue;
      }
      if (this.time >= r.payAt) {
        r.payAt = this.time + RUN_PAY_SECONDS;
        const pay = this.runPay(r);
        r.earned += pay;
        if (pay) this.award(p, pay);
      }
      if (this.time >= r.until) {
        p.coins += r.stake;
        this.log('runWon', `${p.name} outran everyone (+${r.earned})`, 'good', [p.id, ...this.chasers(r).map((q) => q.id)], p.pos);
        this.endRun(r, p);
      }
    }
  }

  /** Whether q can catch the runner now: not while stunned, and not right after stopping them with a stone. */
  canCatch(this: Sim, r: RunSpot, q: Player): boolean {
    return !this.isStunned(q) && !(r.stone && r.stone.by === q.id && this.time < r.stone.until);
  }

  /** Who touches the runner, if anyone: the closest. */
  touching(this: Sim, r: RunSpot): Player | undefined {
    let best: Player | undefined;
    for (const q of this.chasers(r, RUN_TOUCH)) if (this.canCatch(r, q) && (!best || dist(q.pos, r.pos) < dist(best.pos, r.pos))) best = q;
    return best;
  }

  /** Whether the runner has been in one place for too long to be paid. */
  runLingers(this: Sim, r: RunSpot): boolean {
    return this.time - r.stay.since > RUN_LINGER;
  }

  /** What the runner is paid next: nothing with nobody after them or while they stand still, more with someone close. */
  runPay(this: Sim, r: RunSpot): number {
    if (this.runLingers(r) || !this.chasers(r, RUN_NEAR).length) return 0;
    return this.payAt(r.pos).run * (this.chasers(r, RUN_CLOSE).length ? RUN_CLOSE_PAY : 1);
  }

  /** The chasers share the stake; what does not divide goes to the first of them. Returns what each gets. */
  shareStake(this: Sim, r: RunSpot, p: Player | undefined, chasers: Player[]): number {
    const each = Math.floor(r.stake / chasers.length);
    // (It was set aside: back to the runner first, if they are still here.)
    if (p) p.coins += r.stake;
    chasers.forEach((q, i) => {
      const part = each + (i ? 0 : r.stake - each * chasers.length);
      if (p) this.takeCoins(p, q, part);
      else q.coins += part;
    });
    r.stake = 0;
    return each;
  }

  /** The runner is caught: all chasers share the stake, wherever they are. Cutting off a way out counts as much as the touch. */
  catchRunner(this: Sim, r: RunSpot, p: Player, by: Player) {
    const all = [by, ...this.chasers(r).filter((q) => q !== by)];
    const lost = r.stake;
    const each = this.shareStake(r, p, all);
    this.log(
      'runCaught',
      `${by.name} caught ${p.name}, who earned ${r.earned} and lost ${lost}: ${each} coins for ${all.length === 1 ? 'the catch' : `each of the ${all.length} chasers`}`,
      'info',
      [by.id, p.id, ...all.slice(1).map((q) => q.id)],
      p.pos,
    );
    this.endRun(r, p);
  }

  /** The runner died, left, or got on a bike or a zeppelin. That is no way out: the chasers share the stake. Before the start, or with no chasers left, they get it back. */
  loseShoes(this: Sim, r: RunSpot, p: Player | undefined) {
    const chasers = r.callUntil === null ? this.chasers(r) : [];
    if (chasers.length) this.shareStake(r, p, chasers);
    else if (p) p.coins += r.stake;
    this.log('runLost', p ? `${p.name} lost the swift shoes${chasers.length ? ' and the stake' : ''}` : 'The swift shoes are gone', 'info', [...(p ? [p.id] : []), ...chasers.map((q) => q.id)], r.pos);
    this.endRun(r, p);
  }

  /** The shoes are gone: new ones come up somewhere else. */
  endRun(this: Sim, r: RunSpot, p: Player | undefined) {
    if (p) p.run = null;
    for (const q of this.players) if (q.chases === r.id) q.chases = null;
    Object.assign(r, { runner: null, callUntil: null, stake: 0, nextAt: this.time + RUN_GAP });
  }

  /** New shoes come up, not right next to anyone: nobody gets them just because they happened to stand there. */
  placeShoes(this: Sim, r: RunSpot) {
    const living = this.players.filter((p) => !p.ghost);
    let best = r.pos;
    let bestRoom = -1;
    for (let k = 0; k < 12 && bestRoom < RUN_CLEAR; k++) {
      const at = this.findShoeSpot(r.pos, 40, this.world.halfSize * 1.4, r.strip);
      const room = Math.min(RUN_CLEAR, ...living.map((p) => dist(p.pos, at)));
      if (room > bestRoom) [best, bestRoom] = [at, room];
    }
    r.id = this.nextRunId++;
    r.pos = { ...best };
    r.stay = { pos: { ...best }, since: this.time };
    r.nextAt = null;
  }

  /** Open, dry land to put shoes on: not among the trees, at the water, or where E does something else. */
  findShoeSpot(this: Sim, near: Vec2, minDist: number, maxDist: number, region?: number): Vec2 {
    const { world } = this;
    let at = near;
    for (let k = 0; k < 40; k++) {
      at = world.findLand(this.runRng, near, minDist, maxDist, region);
      if (world.streamDistAt(at) > 10 && world.obstaclesNear(at, 7).length <= 4 && !this.nearInteraction(at)) break;
    }
    return { ...at };
  }
}
