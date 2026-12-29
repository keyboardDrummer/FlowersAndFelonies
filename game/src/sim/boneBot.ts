/**
 * How bots play the bone curse (see rules/bones.ts), both as a skeleton and as someone who sees one. Skeleton zero is played just like
 * any other skeleton, so nobody can tell it apart. Bots know no more than players do: they judge how late it is by what they saw.
 */
import { type BotBrain, Lean, lean } from './ai';
import {
  add,
  dist,
  heading,
  Rng,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import { BONE_PRICE, BONE_SPEED, BONE_TOUCH } from './rules/bones';
import { SWORD_LUNGE, SWORD_RANGE, SWORD_WINDUP } from './rules/combat';
import type { Player, PlayerInput } from './sim';
import {
  hasShield,
  killsDeer as kills,
  weaponClass,
  weaponSpec,
} from './weapons';

/** A skeleton goes after people it sees this close (meters)... */
const HUNT_RANGE = 60;
/** ...and someone looking at it with a weapon in hand counts as this much further away. */
const ARMED_COST = 12;
/** ...and someone who holds a shield up to it as this much: it does not keep running into that. */
const SHIELD_COST = 30;
/** Someone who sees a skeleton minds it from this close, and notices how many there are from further. Nobody goes after them: that pays nothing. */
const MINDS = 16;
const NOTICES = 42;
/** With more skeletons than this around, even the armed run. */
const TOO_MANY = 3;
/** How far off a bot is at most when it judges when to swing at a skeleton that comes for it (meters): too soon or too late, and it is caught. */
const MISJUDGES = 1.1;
/** The slingshot is for keeping one off: not when it is this close already. */
const SLING_FROM = 6;
/** The chance that a bot lets itself be caught, as long as it thinks that it is early: the greedy ones. */
export const JOIN_WISH: Lean = { peaceful: 0.05, aggressive: 0.3 };
/** It thinks so for this long after it first saw a skeleton (seconds), and as long as it never saw more than this many together. */
const EARLY_SECONDS = 25;
const EARLY_SEEN = 1;
/** Having seen no skeleton for this long, it takes the next one for a new outbreak. */
const FORGET = 240;

/** What someone does about the skeletons it sees. */
export type BoneMove = { do: 'fight'; foe: Player } | { do: 'run'; to: Vec2 } | { do: 'shield'; foe: Player; to: Vec2 } | { do: 'join'; foe: Player };

export class BoneBot {
  private target: number | null = null;
  private roam: { to: Vec2; until: number } | null = null;
  /** The skeletons it sees, refreshed when it looks around. */
  private seen: Player[] = [];
  /** When it first and last saw a skeleton in this outbreak, and the most together. */
  private first = -Infinity;
  private last = -Infinity;
  private most = 0;
  private joins = false;
  /** How far off its next swing is. */
  private error = 0;

  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
  ) {}

  /** Looks around for skeletons, now and then. */
  look() {
    const { sim, player: p } = this.brain;
    this.seen = [];
    if (p.ghost || !sim.curses.length) return;
    for (const q of sim.players) if (q !== p && q.bones && within(p.pos, q.pos, NOTICES) && sim.canSeePlayer(p, q)) this.seen.push(q);
    if (!this.seen.length) return;
    if (sim.time - this.last > FORGET) {
      this.first = sim.time;
      this.most = 0;
      this.joins = this.rng.next() < lean(JOIN_WISH, this.brain.personality);
    }
    this.last = sim.time;
    this.most = Math.max(this.most, this.seen.length);
  }

  /** Whether it takes this for the start of an outbreak: it may well be wrong. */
  get thinksEarly(): boolean {
    return this.most <= EARLY_SEEN && this.brain.sim.time - this.first < EARLY_SECONDS;
  }

  /** Whether it would let a skeleton catch it now. */
  get joining(): boolean {
    const p = this.brain.player;
    return this.joins && this.thinksEarly && !p.quest && !p.duel && !p.crown && p.coins >= BONE_PRICE;
  }

  /** Someone alive: what to do about the skeletons around, if anything. */
  react(): BoneMove | null {
    if (!this.seen.length) return null;
    const { sim, player: p } = this.brain;
    if (p.ride || !sim.world.zoneAt(p.pos).cursed) return null;
    const up = this.seen.filter((q) => q.bones && !sim.isDown(q)).sort((a, b) => dist(p.pos, a.pos) - dist(p.pos, b.pos));
    const foe = up[0];
    if (!foe) return null;
    const d = dist(p.pos, foe.pos);
    const armed = kills(p.item);
    if (this.joining) return d < MINDS ? { do: 'join', foe } : null;
    const near = up.filter((q) => within(p.pos, q.pos, MINDS));
    if (armed && near.length <= TOO_MANY && !p.crown) {
      const reach = weaponClass(p.item) === 'bow' ? MINDS : MINDS / 2;
      return d < reach ? { do: 'fight', foe } : null;
    }
    if (d > MINDS) return null;
    const to = sim.awayFrom(p, near);
    if (hasShield(p.item) && d < 4) return { do: 'shield', foe, to };
    if (p.item === 'slingshot' && d > SLING_FROM && near.length === 1 && sim.canBeStunned(foe)) return { do: 'fight', foe };
    return { do: 'run', to };
  }

  /**
   * Whether to swing a blade now at a skeleton that comes for it: soon enough, since it covers some meters during the wind-up, and a
   * strike that lands after its touch is no use.
   */
  swings(foe: Player): boolean {
    const { sim, player: p } = this.brain;
    if (p.action || sim.time < p.readyAt) return false;
    const { windup, range, lunge, minRange } = weaponSpec(p.item)?.strike ?? { windup: SWORD_WINDUP, range: SWORD_RANGE, lunge: SWORD_LUNGE, minRange: undefined };
    const d = dist(p.pos, foe.pos);
    // How fast it closes in: not at all if it runs away or stands still.
    const closing = Math.max(0, -(foe.vel.x * (foe.pos.x - p.pos.x) + foe.vel.z * (foe.pos.z - p.pos.z)) / Math.max(0.1, d));
    if (d > closing * windup + (Math.max(BONE_TOUCH, minRange ?? 0) + range + lunge) / 2 + this.error) return false;
    this.error = this.rng.range(-MISJUDGES, MISJUDGES);
    return true;
  }

  /** A skeleton: where it goes. */
  haunt(input: PlayerInput): Vec2 | null {
    const { sim, player: p } = this.brain;
    this.first = this.last = -Infinity;
    if (sim.isDown(p)) return null;
    const people = sim.players.filter((q) => sim.catchable(q) && within(p.pos, q.pos, HUNT_RANGE) && sim.canGetTo(p, q.pos) && sim.canSeePlayer(p, q));
    const armed = (q: Player) => kills(q.item);
    let best: Player | undefined;
    let least = Infinity;
    for (const q of people) {
      const d = dist(p.pos, q.pos);
      const faces = Math.cos(heading(sub(p.pos, q.pos)) - q.facing) > 0.5;
      const cost = d + (armed(q) && faces ? ARMED_COST : 0) + (sim.shieldFaces(q, p.pos) ? SHIELD_COST : 0) - (q.id === this.target ? 5 : 0) - (q.pickTarget !== null ? 4 : 0);
      if (cost < least) {
        least = cost;
        best = q;
      }
    }
    this.target = best?.id ?? null;
    if (best) {
      this.roam = null;
      const d = dist(p.pos, best.pos);
      // Where they will be, if they keep going.
      const to = add(best.pos, scale(best.vel, Math.min(1, d / BONE_SPEED) * 0.6));
      if (d < 3) input.face = heading(sub(best.pos, p.pos));
      return d < 3 ? best.pos : to;
    }
    // Nobody in sight: to where people tend to be, a shop or a game, one after the other.
    if (!this.roam || sim.time > this.roam.until || within(p.pos, this.roam.to, 4)) {
      const here = sim.world.stripAt(p.pos);
      const places = [...sim.shacks.map((s) => s.pos), ...sim.gameArenas().map((a) => a.center)].filter((x) => sim.world.stripAt(x) === here && !within(x, p.pos, 15) && within(x, p.pos, 120));
      const to = places.length && this.rng.next() < 0.8 ? sim.world.findLand(this.rng, this.rng.pick(places), 3, 9) : sim.world.findLand(this.rng, p.pos, 30, 70);
      this.roam = { to, until: sim.time + 30 };
    }
    return this.roam.to;
  }
}
