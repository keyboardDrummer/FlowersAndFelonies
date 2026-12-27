/**
 * The runner: swift shoes lie somewhere, and whoever puts them on is faster than everyone else and has to stay out of their
 * hands. It takes a stake to start. For as long as someone is after them, the runner is paid, straight into their purse. When the
 * time is up they get the stake back; one touch ends it, and then everyone close to the catch shares the stake, whoever made the
 * touch. So a catch always pays the same, and the longer the runner lasted, the less they lose by it. Chasing a faster player
 * from behind never works, so it takes a few who close in from all sides. (On open land it takes at least pi / asin(1 / RUN_SPEED)
 * players to leave no way out: with 1.25 that is 3.4, and rivers, woods and stones do some of the work.)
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
import { OnSim } from './onSim';
import type { Player } from './types';

/** The runner walks and sprints this many times as fast as they would without the shoes. */
export const RUN_SPEED = 1.25;
/** Their stamina can fill the whole bar, whatever boots they had, and comes back this fast while they do not sprint, also while walking (seconds of sprint per second). */
export const RUN_REGEN = 0.15;
/** For this long after putting the shoes on nobody can catch them: their head start. It pays nothing. */
export const RUN_HEAD_START = 5;
/** Whoever is free this long after that has made it (seconds). */
export const RUN_SECONDS = 90;
/**
 * What it takes to start, which goes to whoever catches the runner. With five after them it pays each chaser about what an average
 * player earns, and the runner about nothing: running pays while few are after you (see balanceGuide.md).
 */
export const RUN_STAKE = 400;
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
/** Everyone this close to the catch shares the stake: cutting off a way out counts as much as the touch. */
export const RUN_SHARE = 15;
/** From how close you can take the shoes off the ground. */
export const RUN_REACH = 1.9;
/** New shoes come up this long after a run, at least this far from every living player if they can. */
export const RUN_GAP = 15;
export const RUN_CLEAR = 20;
/** Whoever is this close to a run is told about it. */
export const RUN_HUNT = 60;

export interface RunSpot {
  /** Another number for every new pair of shoes. */
  id: number;
  /** In a mixed world: the strip of the zone it belongs to. The next shoes come up there too. */
  strip?: number;
  /** Where the shoes lie, or their runner is. */
  pos: Vec2;
  /** Who runs in them (player id), or null while they lie on the ground. */
  runner: number | null;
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
        this.runs.push({ id: this.nextRunId++, ...(region === undefined ? {} : { strip: region }), pos, runner: null, startsAt: 0, until: 0, stake: 0, earned: 0, payAt: 0, stay: { pos, since: 0 }, stone: null, nextAt: null });
      }
  }

  /** The run someone is the runner of. */
  runOf(this: Sim, p: Player): RunSpot | undefined {
    return p.run ? this.runs.find((r) => r.runner === p.id) : undefined;
  }

  /** The run a player has something to do with, if any: their own, or the nearest one going on around here. */
  runNear(this: Sim, p: Player): RunSpot | undefined {
    if (p.ghost) return undefined;
    if (p.run) return this.runOf(p);
    let best: RunSpot | undefined;
    for (const r of this.runs) if (r.runner !== null && within(p.pos, r.pos, RUN_HUNT) && (!best || dist(p.pos, r.pos) < dist(p.pos, best.pos))) best = r;
    return best;
  }

  /** Who may be after the runner, within this many meters: everyone alive and on their feet. */
  chasers(this: Sim, r: RunSpot, range: number): Player[] {
    return this.players.filter((p) => !p.ghost && !p.ride && p.id !== r.runner && within(p.pos, r.pos, range));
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
    if (p.ghost || p.ride || p.crown || p.run || p.action) return undefined;
    return this.runs.find((r) => r.nextAt === null && r.runner === null && within(p.pos, r.pos, RUN_REACH));
  }

  takeShoes(this: Sim, p: Player, r: RunSpot) {
    p.run = true;
    p.kite = null;
    p.pickTarget = null;
    p.pickProgress = 0;
    r.runner = p.id;
    r.startsAt = this.time + RUN_HEAD_START;
    r.until = r.startsAt + RUN_SECONDS;
    r.payAt = r.startsAt + RUN_PAY_SECONDS;
    r.stake = Math.min(p.coins, this.runStake(r));
    p.coins -= r.stake;
    r.earned = 0;
    r.stone = null;
    r.pos = { ...p.pos };
    r.stay = { pos: { ...p.pos }, since: r.startsAt };
    this.log('run', `${p.name} runs in the swift shoes`, 'good', [p.id], p.pos);
  }

  stepRuns(this: Sim) {
    for (const r of this.runs) {
      if (r.nextAt !== null) {
        if (this.time >= r.nextAt) this.placeShoes(r);
        continue;
      }
      if (r.runner === null) continue;
      const p = this.player(r.runner);
      if (!p || p.ghost || p.ride) {
        this.loseShoes(r, p);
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
        this.log('runWon', `${p.name} outran everyone (+${r.earned})`, 'good', [p.id], p.pos);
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

  /** Everyone around shares the stake; what does not divide goes to the first of them. Returns what each gets. */
  shareStake(this: Sim, r: RunSpot, p: Player | undefined, around: Player[]): number {
    const each = Math.floor(r.stake / around.length);
    // (It was set aside: back to the runner first, if they are still here.)
    if (p) p.coins += r.stake;
    around.forEach((q, i) => {
      const part = each + (i ? 0 : r.stake - each * around.length);
      if (p) this.takeCoins(p, q, part);
      else q.coins += part;
    });
    r.stake = 0;
    return each;
  }

  /** The runner is caught: everyone around, who helped to leave them no way out, shares the stake. */
  catchRunner(this: Sim, r: RunSpot, p: Player, by: Player) {
    const helpers = [by, ...this.chasers(r, RUN_SHARE).filter((q) => q !== by)];
    const lost = r.stake;
    const each = this.shareStake(r, p, helpers);
    this.log(
      'runCaught',
      `${by.name} caught ${p.name}, who earned ${r.earned} and lost ${lost}: ${each} coins for ${helpers.length === 1 ? 'the catch' : `each of the ${helpers.length} around`}`,
      'info',
      [by.id, p.id, ...helpers.slice(1).map((q) => q.id)],
      p.pos,
    );
    this.endRun(r, p);
  }

  /** The runner died, left, or got on a bike or a zeppelin. That is no way out: whoever is around shares the stake. With nobody there they get it back. */
  loseShoes(this: Sim, r: RunSpot, p: Player | undefined) {
    const around = this.chasers(r, RUN_SHARE).filter((q) => q !== p);
    if (around.length) this.shareStake(r, p, around);
    else if (p) p.coins += r.stake;
    this.log('runLost', p ? `${p.name} lost the swift shoes${around.length ? ' and the stake' : ''}` : 'The swift shoes are gone', 'info', p ? [p.id, ...around.map((q) => q.id)] : around.map((q) => q.id), r.pos);
    this.endRun(r, p);
  }

  /** The shoes are gone: new ones come up somewhere else. */
  endRun(this: Sim, r: RunSpot, p: Player | undefined) {
    if (p) p.run = null;
    Object.assign(r, { runner: null, stake: 0, nextAt: this.time + RUN_GAP });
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
