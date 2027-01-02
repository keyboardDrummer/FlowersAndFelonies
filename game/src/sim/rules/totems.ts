/** Totems, and the quests they give. */
import { CROWN_ROOM } from '../crown';
import {
  add,
  dist,
  fromHeading,
  onMap,
  Rng,
  scale,
  Vec2,
  within,
} from '../math';
import type { Sim, SimOptions } from '../sim';
import { staminaMax, totemSightRange } from '../skills';
import { OnSim } from './onSim';
import { loot, STEAL_MAX } from './pickpocketing';
import { SURVIVAL_RANGE, SURVIVAL_SECONDS } from './survival';
import type { Player, TotemKind } from './types';
import type { Zone } from '../zones';

export const TOTEM_RANGE = 2.5;
/** How long a devil's quest lasts, and an angel's: an angel has to find its devils first. */
export const DEVIL_QUEST_SECONDS = 60;
export const ANGEL_QUEST_SECONDS = 600;
/** For this long, whoever took a thief totem's quest can pick pockets (see pickpocketing.ts). Without it nobody can. */
export const THIEF_QUEST_SECONDS = 180;
/**
 * Weapons are bought at shacks and lost on death. On a devil's quest every kill takes coins from the victim: this many times what a
 * pickpocket would take (see loot), so the rich are worth hunting and the poor are not.
 */
export const KILL_LOOT = 2;
/** The most a devil's kill takes. */
export const MAX_KILL_LOOT = KILL_LOOT * STEAL_MAX;
/** On an angel's quest, killing or disarming a devil (someone on a devil's quest) takes this many coins from them. */
export const COINS_PER_DEVIL = 60;
/** A devil or angel totem returns somewhere else this long after its quest was taken. */
export const QUEST_TOTEM_RESPAWN = 15;
/** A revival totem disappears when its last charge is used and appears somewhere else after this long. */
export const REVIVE_TOTEM_RESPAWN = 3;
/** Devils outnumber angels: fights should be common. The revival totems are counted from the map's area (see reviveTotemCount). */
export const TOTEM_COUNTS: Record<'devil' | 'angel' | 'thief' | 'survival' | 'judge' | 'law', number> = { devil: 4, angel: 2, thief: 2, survival: 2, judge: 2, law: 2 };
/**
 * How far, on average, a ghost is from the nearest revival totem. The map's area sets the number of revival
 * totems: a ghost at a random spot is about 0.44 * sqrt(area / count) from the nearest one that is there
 * (measured: on a perfect grid it would be 0.38, but a new totem takes the best of a few random spots, and
 * some are respawning). So count = 0.44² * area / distance².
 */
export const REVIVE_DISTANCE = 40;
export const reviveTotemCount = (area: number, distance = REVIVE_DISTANCE) => Math.max(1, Math.round((0.44 * 0.44 * area) / (distance * distance)));
/**
 * K: the charges a new revival totem gets, against the ghosts that walk to it during one ghost's walk. The ghosts
 * on the map divided by the revival totems is about that number (Little's law), so a new totem gets
 * ceil(K * ghosts / totems) charges, at least one. If ghosts were spread evenly, K = 1.5 would have a ghost walk
 * to 1.5 totems on average; but the ghosts of a fight all head for the same totem at once, so it takes more.
 * Tuned with `npm run tune:revive` (bot games of 10, 30 and 60 bots): K = 12 gave 1.4 to 1.7 totems walked to
 * per revival, against 1.5 to 2.2 for K = 3; with revenge and everyone armed from the start, 1.3 to 1.4 (since weapons must be bought: not retuned). Retune when ghost speed, the map or the bots' choice of totem change.
 */
export const REVIVE_CHARGE_FACTOR = 12;
/** The ghost count for the charges is averaged over about this long, so a big fight does not swing it. */
export const GHOST_AVERAGE_SECONDS = 45;
export const reviveCharges = (ghosts: number, totems: number, k = REVIVE_CHARGE_FACTOR) =>
  Math.max(1, Math.ceil((k * ghosts) / Math.max(1, totems)));
/** After reviving, a player cannot be hit for a moment. */
export const REVIVE_SAFE_SECONDS = 3;
/** The ghost world's totems: revival and judge totems. Only ghosts see them, and the living walk through them. */
export const ghostOnly = (kind: TotemKind) => kind === 'revive' || kind === 'judge';
const TOTEM_KINDS: Record<TotemKind, true> = { devil: true, angel: true, thief: true, revive: true, survival: true, judge: true, law: true, challenge: true };
export const isTotemKind = (x: unknown): x is TotemKind => typeof x === 'string' && Object.hasOwn(TOTEM_KINDS, x);
export interface Totem {
  id: number;
  kind: TotemKind;
  pos: Vec2;
  /** The totem is there and usable from this time. Before that it is gone. */
  readyAt: number;
  /** A revival totem's uses left: it moves elsewhere when they run out. Quest totems have one use. */
  charges: number;
  /** A survival totem whose gathering countdown runs: the survival starts at this time. */
  gatherUntil?: number;
  /** Who started the gathering (player id). */
  gatherBy?: number;
  /** A challenge totem: until when the games around it are harder (see ../challenge.ts). */
  challengeUntil?: number;
}
/**
 * The totems someone has found: seen with their own eyes or reached with the finding
 * spell. A remembered totem is forgotten when you come back and it is no longer there.
 * The map (for humans) and the bots' choices both use this, so nobody knows more than
 * they found.
 */
export class TotemMemory {
  readonly known = new Map<number, { kind: TotemKind; pos: Vec2 }>();

  /** Looks around; returns the totems found just now. */
  update(sim: Sim, p: Player): Totem[] {
    const found: Totem[] = [];
    for (const t of sim.totems) {
      if (!sim.canSeeTotem(p, t)) continue;
      const k = this.known.get(t.id);
      if (!k || dist(k.pos, t.pos) > 0.5) {
        found.push(t);
        this.known.set(t.id, { kind: t.kind, pos: { ...t.pos } });
      }
    }
    const look = totemSightRange(p.skills) * 0.8;
    for (const [id, k] of this.known) {
      if (dist(p.pos, k.pos) > look) continue;
      const t = sim.totems.find((x) => x.id === id);
      if (!t || t.readyAt > sim.time || dist(t.pos, k.pos) > 0.5) this.known.delete(id);
    }
    return found;
  }
}

/** Totems by place: those in each square of CELL meters, in the order they have in the list. Made anew at most once a step. */
interface TotemIndex {
  time: number;
  count: number;
  cells: Map<number, number[]>;
  /** Those where people may get together for a quest (see BotBrain.gathers). */
  quests: Totem[];
}
const CELL = 8;
const cellOf = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
const indexes = new WeakMap<Sim, TotemIndex>();

function indexOf(sim: Sim): TotemIndex {
  let index = indexes.get(sim);
  if (index && index.time === sim.time && index.count === sim.totems.length) return index;
  index = { time: sim.time, count: sim.totems.length, cells: new Map(), quests: [] };
  sim.totems.forEach((t, i) => {
    const key = cellOf(t.pos.x, t.pos.z);
    const cell = index!.cells.get(key);
    if (cell) cell.push(i);
    else index!.cells.set(key, [i]);
    if (t.kind === 'survival' || t.kind === 'devil') index!.quests.push(t);
  });
  indexes.set(sim, index);
  return index;
}

export class TotemRules extends OnSim {
  static readonly lists = {
    totems: 'shared',
  } as const;
  static readonly ids = {
    nextTotemId: (sim: Sim) => sim.totems.map((t) => t.id),
  };

  static readonly mends = {
    // (Law totems once stood for one killer each, for a while.)
    totems: (x: Partial<Totem> & { law?: unknown }) => (x.kind && isTotemKind(x.kind) && !x.law ? x : undefined),
  };

  /** The number of ghosts, averaged over about GHOST_AVERAGE_SECONDS. */
  ghostAverage = 0;
  /** K for new revival totems' charges (a field, so the tuning script can try others). */
  reviveChargeFactor = REVIVE_CHARGE_FACTOR;
  readonly totems: Totem[] = [];
  nextTotemId = 1;

  /** The totems, as the game starts. */
  setUpTotems(this: Sim, seed: number, opts: SimOptions) {
    const { world } = this;
    const stripArea = world.stripWidth * world.sizeZ;
    const countsIn = (zone: Zone) => ({ ...TOTEM_COUNTS, revive: reviveTotemCount(stripArea, zone.reviveDistance), ...zone.totems, ...opts.totems });
    for (const kind of ['revive', 'devil', 'angel', 'survival'] as const) {
      for (const { zone, region, home } of world.regions) {
        for (let i = 0; i < countsIn(zone)[kind]; i++) {
          // The first quest totems are not too far from the start (in a mixed world, those of the zone you start in).
          const near = kind === 'revive' || !home ? undefined : world.spawnPoint;
          this.totems.push({ id: this.nextTotemId++, kind, pos: this.findTotemSpot(near, this.rng, region), readyAt: 0, charges: 1 });
        }
      }
    }
    // Judge totems, for ghosts to swear revenge at, anywhere on the map. Their own random numbers too.
    const judgeRng = new Rng(seed * 15485863 + 47);
    for (const { zone, region } of world.regions) {
      for (let i = 0; i < countsIn(zone).judge; i++) {
        this.totems.push({ id: this.nextTotemId++, kind: 'judge', pos: this.findTotemSpot(undefined, judgeRng, region), readyAt: 0, charges: 1 });
      }
    }
    // And so do law totems, which stay where they are, in every zone.
    const lawRng = new Rng(seed * 49979687 + 67);
    for (const { zone, region } of world.regions) {
      for (let i = 0; i < countsIn(zone).law; i++) {
        this.totems.push({ id: this.nextTotemId++, kind: 'law', pos: this.findTotemSpot(undefined, lawRng, region), readyAt: 0, charges: 1 });
      }
    }
    // And thief totems: without the quest of one, stealing is against the law.
    const thiefRng = new Rng(seed * 32452843 + 53);
    for (const { zone, region } of world.regions) {
      for (let i = 0; i < countsIn(zone).thief; i++) {
        this.totems.push({ id: this.nextTotemId++, kind: 'thief', pos: this.findTotemSpot(undefined, thiefRng, region), readyAt: 0, charges: 1 });
      }
    }
  }

  /** The totems within r of a spot, in the order they have in the list. (A big world has hundreds, and every bot looks where it walks.) */
  totemsNear(this: Sim, p: Vec2, r: number): Totem[] {
    const { cells } = indexOf(this);
    const found: number[] = [];
    for (let x = Math.floor((p.x - r) / CELL); x * CELL <= p.x + r; x++) {
      for (let z = Math.floor((p.z - r) / CELL); z * CELL <= p.z + r; z++) {
        for (const i of cells.get(x * 65536 + z) ?? []) if (this.totems[i] && within(this.totems[i].pos, p, r)) found.push(i);
      }
    }
    return found.sort((a, b) => a - b).map((i) => this.totems[i]);
  }

  /** The devil and nobility totems: where people get together for a quest. */
  questTotems(this: Sim): readonly Totem[] {
    return indexOf(this).quests;
  }

  /** Whether this game has totems of any of these kinds at all (they may be away for a moment). */
  hasTotem(this: Sim, ...kinds: TotemKind[]): boolean {
    return this.totems.some((t) => kinds.includes(t.kind));
  }

  /** The totem a player can use right now, if any. A ghost with a killer to pay back can use a judge totem. */
  usableTotem(this: Sim, p: Player): Totem | undefined {
    if (p.ride) return undefined;
    return this.totems.find((t) => {
      if (t.readyAt > this.time || dist(p.pos, t.pos) > TOTEM_RANGE) return false;
      if (p.ghost) return t.kind === 'revive' || (t.kind === 'judge' && this.canTakeRevenge(p));
      return t.kind !== 'revive' && t.kind !== 'judge' && (!p.quest || t.kind === 'challenge') && t.challengeUntil === undefined && t.gatherUntil === undefined && (t.kind !== 'law' || this.canEnforce(p));
    });
  }

  /** A survival totem whose gathering countdown runs, near enough to join, if any. */
  gatheringNear(this: Sim, p: Player): Totem | undefined {
    return this.totems.find((t) => t.gatherUntil !== undefined && within(p.pos, t.pos, SURVIVAL_RANGE));
  }

  /** Whether q is on a survival that p is not part of: killing q pays p the bounty (see bountyOn). */
  isPrey(this: Sim, p: Player, q: Player): boolean {
    if (q.ghost || q.quest?.kind !== 'survival') return false;
    return !(p.quest?.kind === 'survival' && p.quest.group === q.quest.group);
  }

  /**
   * Whether p would gain coins by killing q: on a devil's quest anyone with coins pays (but no one of its own pack), on an
   * angel's quest a devil does, in a duel or a revenge the foe does, and a survivor
   * pays its bounty to anyone outside its group. So does the target of a kill contract p took, and
   * whoever endangers what p protects: that saves p's stake. And whoever carries a crate of goods: p can bring it to a town. Bots only attack when it does.
   */
  killPays(this: Sim, p: Player, q: Player): boolean {
    return this.killRewards(p, q) || (!p.ghost && !q.ghost && p !== q && this.contracts.some((o) => o.kind === 'protect' && o.takers.includes(p.id) && this.endangers(q, o)));
  }

  /** The same, leaving out what p protects. */
  killRewards(this: Sim, p: Player, q: Player): boolean {
    if (p.ghost || q.ghost || p === q || p.bones) return false;
    // It brings no coins, but keeps a skeleton off you for a while.
    if (q.bones) return !this.isDown(q);
    // (A duel both agreed to: also where nothing is at stake.)
    if (this.duelFoe(p) === q || this.revengeFoe(p) === q) return true;
    if (p.quest?.kind === 'law' && this.fineOn(q) > 0) return true;
    // Whoever carries a crate, or drives a wagon with some, loses it, and it pays whoever brings it to a town.
    if (this.cargoOf(q).length && !this.samePack(p, q)) return true;
    if (!this.fightingPays(q.pos)) return false;
    if (this.contracts.some((o) => o.kind === 'kill' && o.target === q.id && o.takers.includes(p.id))) return true;
    const k = p.quest?.kind;
    if (k === 'devil' && !this.samePack(p, q)) return this.killLoot(q) > 0;
    if (k === 'angel' && q.quest?.kind === 'devil') return true;
    return this.isPrey(p, q) && this.bountyOn(q) > 0;
  }

  /** Whether a devil's kill, a duel or a kill contract brings coins here: not in the peaceful zones. Anyone can fight there all the same, and revenge and the law pay everywhere. */
  fightingPays(this: Sim, at: Vec2): boolean {
    return this.world.zoneAt(at).multiplier.competitiveDangerous > 0;
  }

  /** What a devil takes by killing q. */
  killLoot(this: Sim, q: Player): number {
    return loot(q.coins, KILL_LOOT * this.world.zoneAt(q.pos).multiplier.competitiveDangerous);
  }

  /** Whether a player notices a totem: it is there and near enough. The same rule for humans and AI. Only ghosts see revival and judge totems. */
  canSeeTotem(this: Sim, p: Player, t: Totem): boolean {
    if (ghostOnly(t.kind) && !p.ghost) return false;
    // A survival being gathered draws the eye, like a challenge, and like a devil totem where others wait: it is seen from much further.
    const range = totemSightRange(p.skills);
    if (t.readyAt <= this.time && within(p.pos, t.pos, 3 * range) && (t.gatherUntil !== undefined || t.challengeUntil !== undefined || this.packWaiting(t).some((q) => q !== p))) return true;
    return t.readyAt <= this.time && (within(p.pos, t.pos, range) || this.spies(p, t.pos));
  }

  useTotem(this: Sim, p: Player, t: Totem) {
    p.seek = null;
    if (p.ghost) {
      const killer = t.kind === 'judge' ? this.player(p.revengeOn ?? -1) : undefined;
      this.revive(p, t);
      if (killer) {
        // Revenge: back to life, with a quest on the killer and a first glimpse of where they are.
        const gift = this.goAfter(p, killer, p.robbedOf);
        this.log('revenge', `${p.name} swore revenge on ${killer.name} at a judge totem${gift}`, 'bad', [p.id, killer.id], t.pos);
        // No charges: the judge stays where it is, for the next ghost.
      } else {
        this.log('revive', `${p.name} came back to life at a revival totem`, 'info', [p.id], t.pos);
        // (A totem from an older host may have no charges: it has one.)
        t.charges = (t.charges ?? 1) - 1;
        if (t.charges <= 0) this.relocateTotem(t, REVIVE_TOTEM_RESPAWN);
      }
      return;
    }
    if (t.kind === 'law') {
      this.enforce(p, t);
      return;
    }
    if (t.kind === 'survival') {
      this.startGathering(p, t);
      return;
    }
    if (t.kind === 'challenge') {
      this.startChallenge(p, t);
      return;
    }
    if (t.kind === 'devil') {
      this.startPack(p, t);
      return;
    }
    p.pickTarget = null;
    p.pickProgress = 0;
    if (t.kind === 'thief') {
      p.quest = { kind: 'thief', until: this.time + THIEF_QUEST_SECONDS, count: 0 };
      // (Only they are told: nobody can tell a thief by their looks.)
      this.log('quest', `${p.name} took the thief's quest: pick pockets for ${THIEF_QUEST_SECONDS / 60} minutes`, 'good', [p.id], t.pos);
      this.relocateTotem(t, QUEST_TOTEM_RESPAWN);
      return;
    }
    p.quest = { kind: 'angel', until: this.time + ANGEL_QUEST_SECONDS, count: 0 };
    this.log('quest', `${p.name} took the angel's quest: every devil killed or disarmed pays`, 'good', [p.id], t.pos);
    this.relocateTotem(t, QUEST_TOTEM_RESPAWN);
  }

  /** A ghost comes back to life next to a totem with only the slingshot: a weapon must be bought again. Its chance of revenge is over. */
  revive(this: Sim, p: Player, t: Pick<Totem, 'pos'>) {
    p.ghost = false;
    p.revengeOn = null;
    p.carried = null;
    p.item = 'slingshot';
    p.stunnedUntil = 0;
    p.action = null;
    p.combo = null;
    p.readyAt = this.time + 0.3;
    p.pos = onMap(add(t.pos, scale(fromHeading(p.facing), -1.2)));
    if (this.world.blocked(p.pos)) p.pos = this.world.findLand(this.rng, t.pos, 1, 2.5);
    p.safeUntil = this.time + REVIVE_SAFE_SECONDS;
    p.stamina = staminaMax(p.skills);
    p.exhausted = false;
  }

  /** Ends p's quest; `why` goes before the tally in the log of a devil's or angel's quest. */
  endQuest(this: Sim, p: Player, why = '') {
    const q = p.quest!;
    if (q.kind === 'survival') this.stepSurvival(p); // the last taxes fall due at the very end
    p.quest = null;
    if (q.kind === 'survival') {
      this.log('questEnd', `${p.name} retires from the nobility after ${SURVIVAL_SECONDS / 60} minutes: +${q.count} in all`, 'good', [p.id]);
      return;
    }
    if (q.kind === 'revenge') {
      const foe = q.foe !== undefined ? this.player(q.foe) : undefined;
      this.log('questEnd', `${p.name}'s revenge${foe ? ` on ${foe.name}` : ''} is over: ${foe ? "time's up" : 'they left'}`, 'info', [p.id]);
      return;
    }
    if (q.kind === 'law') {
      this.log('questEnd', `${p.name} no longer hunts for the law: ${q.count} crime${q.count === 1 ? '' : 's'} punished`, q.count ? 'good' : 'info', [p.id]);
      return;
    }
    if (q.kind === 'thief') {
      this.log('questEnd', `${p.name}'s time as a thief is over: +${q.count} stolen`, q.count ? 'good' : 'info', [p.id]);
      return;
    }
    const what = q.kind === 'devil' ? `${q.count} kill${q.count === 1 ? '' : 's'}` : `${q.count} devil${q.count === 1 ? '' : 's'} killed`;
    this.log('questEnd', `${p.name}'s ${q.kind} quest is over: ${why}${what}`, 'info', [p.id]);
  }

  /** It moves somewhere else (in a mixed world: in the same zone), and is there after this long. */
  relocateTotem(this: Sim, t: Totem, after: number) {
    const region = this.world.regionOf(t.pos);
    if (t.kind === 'revive') {
      // Keep revival totems spread out, so a ghost anywhere has one within reach:
      // of a few candidate spots, take the one furthest from the other revival totems.
      let best = t.pos;
      let bestGap = -1;
      for (let i = 0; i < 12; i++) {
        const c = this.findTotemSpot(undefined, this.rng, region);
        const gap = Math.min(...this.totems.filter((o) => o !== t && o.kind === 'revive').map((o) => dist(o.pos, c)), Infinity);
        if (gap > bestGap) {
          bestGap = gap;
          best = c;
        }
      }
      t.pos = best;
      const count = this.totems.filter((o) => o.kind === 'revive').length;
      t.charges = reviveCharges(this.ghostAverage, count, this.reviveChargeFactor);
    } else {
      t.pos = this.findTotemSpot(undefined, this.rng, region);
      t.charges = 1;
    }
    t.readyAt = this.time + after;
  }

  /** Somewhere on dry, open land, away from game areas and other totems; with a region, in that strip of a mixed world. */
  findTotemSpot(this: Sim, near?: Vec2, rng: Rng = this.rng, region?: number): Vec2 {
    const w = this.world;
    for (let attempt = 0; attempt < 600; attempt++) {
      const relax = attempt > 400;
      const c = near ? w.pointNear(rng, near, 20, 60, region) : w.pointIn(rng, region);
      if (w.blocked(c) || w.streamDistAt(c) < 4 || w.obstaclesNear(c, 2, true).length > 0) continue;
      if (this.fields.some((h) => dist(c, h.arena.center) < h.arena.radius + 6)) continue;
      if (this.crowns.some((h) => dist(c, h.known.pos) < CROWN_ROOM + 6)) continue;
      if (this.ranges.some((r) => dist(c, r.arena.center) < r.arena.radius * 0.6)) continue;
      // (Not where walls are around it either: whoever comes back to life there would be past them.)
      if (this.wallNear(c, 4) || this.walledIn(c)) continue;
      if (!relax && this.totems.some((t) => dist(c, t.pos) < 25)) continue;
      if (!relax && this.shacks.some((s) => dist(c, s.pos) < 12)) continue;
      return c;
    }
    return region === undefined ? w.findLand(this.rng, w.spawnPoint, 6, 20) : w.findLand(this.rng, w.pointIn(this.rng, region), 0, 20, region);
  }
}
