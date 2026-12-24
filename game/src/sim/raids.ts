/**
 * How bots wage war between villages (the rules are in rules/war.ts): now and then those who fight for a village and are up for
 * it gather on its square with their weapons, and march on another one together. Whoever they find there, they fight.
 */
import type { AIDirector, BotBrain } from './ai';
import { killer, lean, type Lean } from './ai';
import {
  dist,
  Rng,
  Vec2,
  within,
} from './math';
import { shackFor } from './shacks';
import { priceAt, Village, villages } from './shops';
import type { Player } from './sim';
import { WEAPONS } from './weapons';

/** The chance that a bot comes along on a raid (one roll for each). */
export const RAID_WISH: Lean = { peaceful: { solo: 0.2, team: 0.5 }, aggressive: { solo: 0.8, team: 1 } };
/** How likely a bot is to go for an enemy it runs into (one roll for each), and one who comes near its own village. */
export const SKIRMISH_WISH: Lean = { peaceful: 0.2, aggressive: 0.95 };
export const DEFEND_WISH: Lean = { peaceful: 0.6, aggressive: 1 };
/** It goes for enemies it sees within this far (meters), for this long (seconds), and near home is within this far of its village. */
export const WAR_SIGHT = 40;
export const WAR_CHASE = 15;
export const HOME_RANGE = 45;
/** On its way with a raid it leaves enemies alone that are further than this (meters), so that they get there together... */
export const RAID_SIGHT = 20;
/** ...and whoever is this far ahead of the last of them (meters) waits. */
export const RAID_ABREAST = 9;
/** The numbers of a raid: a village starts one this often (seconds, after a bit of chance), with this many, from this far around (meters). */
const RAID_EVERY = 45;
const RAID_MIN = 4;
const RAID_MAX = 10;
const RAID_RECRUIT = 160;
/** They wait this long for each other (seconds), and are there within this far of the square (meters). */
const RAID_WAIT = 45;
const RAID_NEAR = 12;
/** They stay this long at the other village (seconds), and take no longer than this in all. */
const RAID_STAY = 60;
const RAID_LONGEST = 200;

export interface Raid {
  from: string;
  on: string;
  members: Set<number>;
  /** Where they gather, and where they go. */
  home: Vec2;
  target: Vec2;
  phase: 'gather' | 'march' | 'fight';
  since: number;
  until: number;
}

export class WarCouncil {
  readonly raids: Raid[] = [];
  readonly stats = { raids: 0, arrived: 0 };
  /** Whether villages raid each other (off: to measure what that does). */
  raiding = true;
  private readonly nextAt = new Map<string, number>();
  private readonly rng = new Rng(5557);

  constructor(private readonly director: AIDirector) {}

  /** Whether a bot can be on a raid: alive, armed or able to buy a weapon at home, and with nothing else on its hands. */
  private free(b: BotBrain): boolean {
    const p = b.player;
    return !p.ghost && !p.quest && !p.duel && !p.crown && !p.ride && !b.gang && !b.team && !b.shooting && !b.protecting && (killer(p.item) || (p.carried === null && this.canArm(p)));
  }

  /** Whether there is a weapon for sale in p's village that they can pay for. */
  private canArm(p: Player): boolean {
    const { sim } = this.director;
    return sim.shacks.some((s) => s.village === p.village && WEAPONS.some((w) => w.id !== 'shield' && shackFor(w.id) === s.kind && p.coins >= priceAt(w.price, s.price)));
  }

  private leave(r: Raid, id: number) {
    r.members.delete(id);
    const b = this.director.brainFor(id);
    if (b?.raid === r) b.raid = null;
  }

  /** Calls up raids, leads them, and ends them. */
  update() {
    const { sim, brains } = this.director;
    if (!sim.world.zone.war) return;
    const all = villages(sim.shacks);
    for (let i = this.raids.length - 1; i >= 0; i--) {
      const r = this.raids[i];
      for (const id of [...r.members]) {
        const b = this.director.brainFor(id);
        if (!b || !this.free(b) || b.player.village !== r.from) this.leave(r, id);
      }
      const now = sim.time;
      const near = (at: Vec2) => [...r.members].filter((id) => within(sim.player(id)!.pos, at, RAID_NEAR));
      if (r.phase === 'gather') {
        const here = near(r.home).filter((id) => killer(sim.player(id)!.item));
        if ((here.length === r.members.size && here.length >= RAID_MIN - 1) || (now - r.since > RAID_WAIT && here.length > 1)) {
          for (const id of [...r.members]) if (!here.includes(id)) this.leave(r, id);
          r.phase = 'march';
          sim.log('raid', `${r.members.size} of ${r.from} march on ${r.on}`, 'bad', [...r.members], r.home);
        }
      } else if (r.phase === 'march' && near(r.target).length) {
        r.phase = 'fight';
        r.until = Math.min(r.until, now + RAID_STAY);
        this.stats.arrived++;
      }
      const small = r.phase === 'gather' ? 2 : 1;
      if (r.members.size >= small && now < r.until && (r.phase !== 'gather' || now - r.since < 2 * RAID_WAIT) && all.some((v) => v.name === r.on)) continue;
      for (const id of [...r.members]) this.leave(r, id);
      this.raids.splice(i, 1);
    }
    if (!this.raiding || all.length < 2) return;
    for (const v of all) {
      const at = this.nextAt.get(v.name) ?? sim.time + this.rng.range(0.3, 1) * RAID_EVERY;
      this.nextAt.set(v.name, at);
      if (sim.time < at || this.raids.some((r) => r.from === v.name)) continue;
      // (Too few: it tries again soon.)
      this.nextAt.set(v.name, sim.time + (this.start(v, all, brains) ? RAID_EVERY * this.rng.range(0.7, 1.3) : 10));
    }
  }

  private start(v: Village, all: Village[], brains: readonly BotBrain[]): boolean {
    const { sim } = this.director;
    const able = brains
      .filter((b) => b.player.village === v.name && !b.raid && this.free(b) && !b.keeper.busy && within(b.player.pos, v.center, RAID_RECRUIT) && this.rng.next() < lean(RAID_WISH, b.personality))
      .sort((a, b) => dist(a.player.pos, v.center) - dist(b.player.pos, v.center))
      .slice(0, RAID_MAX);
    if (able.length < RAID_MIN) return false;
    const on = all.filter((x) => x !== v).reduce((a, b) => (dist(b.center, v.center) < dist(a.center, v.center) ? b : a));
    const r: Raid = { from: v.name, on: on.name, members: new Set(able.map((b) => b.player.id)), home: v.center, target: on.center, phase: 'gather', since: sim.time, until: sim.time + RAID_LONGEST };
    for (const b of able) b.raid = r;
    this.raids.push(r);
    this.stats.raids++;
    return true;
  }
}
