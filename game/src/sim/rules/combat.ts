/** Weapons in use, stuns, dying, and weapons on the ground. */
import { BULL_HEIGHT, BULLS, running } from '../bull';
import { PLAYER_RADIUS } from '../constants';
import { decorWidth } from '../decorations';
import { alive, DEER_HEIGHT, DEER_LENGTH } from '../herding';
import {
  add,
  angleDiff,
  dist,
  fromHeading,
  heading,
  isPos,
  scale,
  sub,
  v,
  Vec2,
} from '../math';
import { shackBody } from '../shacks';
import type { Sim } from '../sim';
import { closestOn } from '../walls';
import { prowls } from '../wolves';
import {
  BASH_DELAY,
  BASH_RANGE,
  BLOCK_ARC,
  BLOCK_COOLDOWN,
  BLOCK_TIME,
  BOW_SHOT,
  hasShield,
  isSword,
  isWeapon,
  shotStats,
  SLING_SHOT,
  STUN_IMMUNE,
  STUN_SECONDS,
  SWORD_SHIELD_LOWER,
  Weapon,
  WEAPON_SURVIVAL,
  weaponClass,
  weaponSpec,
  weaponWithArticle,
} from '../weapons';
import { OnSim } from './onSim';
import type { Player, PlayerInput } from './types';

/**
 * Sword combo: a slash from the right, a backhand from the left, then an overhead
 * finisher with more reach. The first swing is raised longest (the telegraph); a
 * follow-up pressed soon after a strike comes faster. Each strike lunges forward.
 */
export const SWORD_WINDUP = 0.3;
export const SWORD_COMBO_WINDUP = 0.25;
export const SWORD_FINISHER_WINDUP = 0.35;
/** How long after a strike the next press continues the combo. */
export const SWORD_COMBO_WINDOW = 0.7;
export const SWORD_RANGE = 2.3;
export const SWORD_FINISHER_RANGE = 2.9;
/** Half-angle of a slash, in radians. The overhead finisher is narrower. */
export const SWORD_ARC = 1.1;
export const SWORD_FINISHER_ARC = 0.55;
export const SWORD_LUNGE = 0.7;
/** Pause after a slash before the next, and after the finisher before starting over. */
export const SWORD_RECOVER = 0.12;
export const SWORD_FINISHER_RECOVER = 1.0;
/** Drawing the bow takes a while: the archer is slow and exposed. */
export const BOW_DRAW = BOW_SHOT.draw;
export const BOW_COOLDOWN = BOW_SHOT.cooldown;
/** Arrows fly in an arc under gravity, aimed to come down at the chosen distance. (A longbow's and a crossbow's fly faster: see weapons.ts.) */
export const ARROW_SPEED = BOW_SHOT.speed;
export const ARROW_GRAVITY = 9.8;
export const ARROW_MIN_RANGE = 6;
export const ARROW_MAX_RANGE = BOW_SHOT.maxRange;
export const ARROW_DEFAULT_RANGE = 25;
/** Arrows start at this height above the archer's feet. */
export const ARROW_LAUNCH_HEIGHT = 1.3;
export const ARROW_HIT_RADIUS = 0.55;
/** Body height an arrow can hit. */
export const PLAYER_HEIGHT = 1.8;
/**
 * The slingshot everyone holds when they carry nothing else: what the pigeon shoot is played with.
 * It is quick to draw, and its stones kill nobody: a hit stuns for a moment (see weapons.ts).
 */
export const SLING_DRAW = SLING_SHOT.draw;
export const SLING_COOLDOWN = SLING_SHOT.cooldown;
/** Shots aimed at something high can be close by. */
export const HIGH_SHOT_MIN_RANGE = 2;
/** A weapon on the ground, where its carrier died (or swapped it for another). Anyone alive can pick it up. */
export interface DroppedWeapon {
  id: number;
  weapon: Weapon;
  pos: Vec2;
  /** It is gone at this time. */
  until: number;
  /** When the weapon wears out, also in new hands (0: never). */
  wearsOut: number;
}
export interface Arrow {
  id: number;
  owner: number;
  pos: Vec2;
  /** Height above sea level. */
  y: number;
  /** Horizontal direction (unit). */
  dir: Vec2;
  /** Vertical speed: arrows rise, then fall. */
  vy: number;
  traveled: number;
  /** A slingshot stone: it can hit pigeons, and stuns the players it hits. */
  stone?: boolean;
  /** The scatters it was let go together with (a volley): it can hit the pigeons they sent up as they take off. */
  volleys?: number[];
  /** When it was let go (a volley is shots let go together). */
  firedAt?: number;
  /** Speed and how far it can fly, when not a plain bow's (a longbow or crossbow shot). */
  speed?: number;
  maxRange?: number;
  /** Shot right at a bull: it harms nobody else. */
  atBull?: true;
  /** What shot it, for the sound it makes landing. */
  weapon?: Weapon;
}

export class CombatRules extends OnSim {
  static readonly lists = {
    dropped: 'shared',
    arrows: 'copied',
  } as const;
  static readonly ids = {
    nextArrowId: (sim: Sim) => sim.arrows.map((a) => a.id),
    nextDropId: (sim: Sim) => sim.dropped.map((d) => d.id),
  };

  static readonly mends = {
    dropped: (x: Partial<DroppedWeapon>): DroppedWeapon | undefined => (isWeapon(x.weapon) && isPos(x.pos) ? { until: 0, wearsOut: 0, ...(x as Pick<DroppedWeapon, 'id' | 'weapon' | 'pos'>) } : undefined),
    arrows: (x: Partial<Arrow>) => (isPos(x.pos) && (x.weapon === undefined || isWeapon(x.weapon)) ? x : undefined),
  };

  /** The chance that a weapon drops when its carrier dies (a field, so tests can fix it). */
  weaponSurvival = WEAPON_SURVIVAL;
  /** Weapons lying on the ground. */
  readonly dropped: DroppedWeapon[] = [];
  readonly arrows: Arrow[] = [];
  nextArrowId = 1;
  nextDropId = 1;
  /** Who picked up a weapon and still holds E: they must let go first, or they would swap back and forth. */
  readonly grabbing = new Set<number>();

  /** Whether a raised shield is up right now. */
  isBlocking(this: Sim, p: Player): boolean {
    return p.action?.kind === 'block' && p.action.end > this.time;
  }

  /**
   * How far away a shot aimed this way should come down: at whoever, or whichever deer, bull or wolf, is closest to the line of aim,
   * otherwise at a shack on it.
   */
  aimDistance(this: Sim, me: Player, aim: number): number {
    const { maxRange } = shotStats(me.item);
    const targets = [
      ...this.players.filter((q) => q !== me && !q.ghost && !this.aloft(q) && this.canSeePlayer(me, q)),
      ...this.deer.filter((d) => alive(d) && this.canSeeDeer(me, d)),
      ...this.wolves.filter((w) => prowls(w) && this.canSeeCow(me, w)),
      ...this.bulls.filter((b) => running(b) && this.canSeeCow(me, b)),
    ];
    let best: number | undefined;
    let bestOff = 0.3;
    for (const q of targets) {
      const d = dist(me.pos, q.pos);
      const off = Math.abs(angleDiff(heading(sub(q.pos, me.pos)), aim));
      if (d > maxRange || off >= bestOff) continue;
      bestOff = off;
      best = d;
    }
    if (best !== undefined) return best;
    for (const s of this.shacks) {
      const { pos } = shackBody(s);
      const d = dist(me.pos, pos);
      if (s.owner === me.id || d > maxRange) continue;
      const off = Math.abs(angleDiff(heading(sub(pos, me.pos)), aim));
      if (off * d < 1.2 && d < (best ?? Infinity)) best = d;
    }
    if (best !== undefined) return best;
    const wall = this.walls.length ? this.wallNet.between(me.pos, add(me.pos, scale(fromHeading(aim), maxRange))) : undefined;
    if (wall && wall.owner !== me.id) return dist(me.pos, closestOn(wall, me.pos));
    for (const x of this.decorNear(me.pos, maxRange)) {
      const d = dist(me.pos, x.pos);
      if (Math.abs(angleDiff(heading(sub(x.pos, me.pos)), aim)) * d < 0.7 && d < (best ?? Infinity)) best = d;
    }
    return best ?? ARROW_DEFAULT_RANGE;
  }

  canBeHit(this: Sim, p: Player): boolean {
    return !p.ghost && !this.isDown(p) && this.time >= p.safeUntil;
  }

  /** Whether a slingshot stone has a player stunned right now. */
  isStunned(this: Sim, p: Player): boolean {
    return !p.ghost && this.time < p.stunnedUntil;
  }

  /** Whether a stone would stun them: not again until a while after the last stun. */
  canBeStunned(this: Sim, p: Player): boolean {
    return this.canBeHit(p) && (p.stunnedUntil === 0 || this.time >= p.stunnedUntil + STUN_IMMUNE);
  }

  /**
   * A slingshot stone hits q: for a moment they cannot move or act. Whatever they were doing breaks off:
   * a swing, a draw or a raised shield, picking, a ritual, a theft, sneaking. It kills nobody.
   */
  stun(this: Sim, q: Player, by: Player | undefined) {
    if (!this.canBeStunned(q)) return;
    this.pinDown(q, STUN_SECONDS);
    this.log('stun', `${by ? by.name : 'Someone'} stunned ${q.name} with a stone`, 'info', by ? [by.id, q.id] : [q.id], q.pos);
  }

  /** For so long (seconds) q cannot move or act, and what they were doing breaks off. */
  pinDown(this: Sim, q: Player, seconds: number) {
    q.stunnedUntil = this.time + seconds;
    q.action = null;
    q.combo = null;
    q.ritual = null;
    q.pickTarget = null;
    q.pickProgress = 0;
    q.warp = 0;
    q.steal = null;
    if (q.ride?.spying) q.ride = { ...q.ride, spying: false };
    q.sprinting = false;
    q.sneaking = false;
    q.hideWidth = null;
    q.cover = null;
    q.glide = 0;
    if (!q.ride) q.vel = v(0, 0);
  }

  /** The shield goes up, if the hands are free for it. A swing under way is committed, so it comes first. */
  raiseShield(this: Sim, p: Player, input: PlayerInput) {
    if (p.ghost || p.action || this.time < p.readyAt || !this.handsFree(p) || this.aloft(p)) return;
    if (input.aim !== undefined) p.facing = input.aim;
    p.pickTarget = null;
    p.pickProgress = 0;
    p.combo = null;
    p.action = { kind: 'block', start: this.time, end: this.time + BLOCK_TIME };
    p.readyAt = p.action.end + this.shieldPause(p);
    this.log('raise', `${p.name} raises a shield`, 'info', [p.id], p.pos, undefined, 'shield');
  }

  /** How long after lowering the shield the hands are free again. */
  shieldPause(this: Sim, p: Player): number {
    return p.item === 'shield' ? BLOCK_COOLDOWN - BLOCK_TIME : SWORD_SHIELD_LOWER;
  }

  use(this: Sim, p: Player, input: PlayerInput) {
    if (p.item === 'shield') {
      this.raiseShield(p, input);
      return;
    }
    if (p.ghost || !p.item || p.action || this.time < p.readyAt || !this.handsFree(p)) return;
    // From up in a zeppelin a blade reaches nobody; on a watchtower only who else is up there.
    if (this.aloft(p) && weaponClass(p.item) !== 'bow' && !this.onLookout(p)) return;
    if (input.aim !== undefined) p.facing = input.aim;
    p.pickTarget = null;
    p.pickProgress = 0;
    const t = this.time;
    const strike = weaponSpec(p.item)?.strike;
    if (isSword(p.item)) {
      const c = p.combo && t <= p.combo.until && p.combo.step < 2 ? p.combo.step + 1 : 0;
      const windup = c === 0 ? SWORD_WINDUP : c === 1 ? SWORD_COMBO_WINDUP : SWORD_FINISHER_WINDUP;
      p.action = { kind: 'swing', start: t, end: t + windup, step: c };
    } else if (strike) {
      p.action = { kind: 'swing', start: t, end: t + strike.windup, step: 0 };
    } else if (p.item === 'slingshot') {
      p.action = { kind: 'draw', start: t, end: t + SLING_DRAW };
    } else {
      p.action = { kind: 'draw', start: t, end: t + shotStats(p.item).draw };
      this.log('draw', `${p.name} draws the ${weaponSpec(p.item)!.name.toLowerCase()}`, 'info', [p.id], p.pos, undefined, p.item as Weapon);
    }
  }

  stepAction(this: Sim, p: Player, input: PlayerInput) {
    const a = p.action;
    if (!a) return;
    // A drawn bow and a raised shield follow the aim; a swing is committed.
    if (a.kind !== 'swing' && input.aim !== undefined) p.facing = input.aim;
    if (a.kind === 'golf') {
      if (this.time >= a.end) p.action = null;
      return;
    }
    if (a.kind === 'block') {
      if ((input.block || (input.hold && p.item === 'shield')) && hasShield(p.item)) {
        // Held: the shield stays up; the pause before raising it again starts on letting go.
        a.end = Math.max(a.end, this.time + 0.05);
        p.readyAt = Math.max(p.readyAt, a.end + this.shieldPause(p));
      }
      if (this.time >= a.end || !hasShield(p.item)) p.action = null;
      else if (p.item === 'shield' && this.time >= a.start + BASH_DELAY) this.shieldBash(p);
      return;
    }
    if (this.time < a.end) return;
    p.action = null;
    const strike = weaponSpec(p.item)?.strike;
    if (a.kind === 'swing' && strike) {
      p.readyAt = this.time + strike.recover;
      if (!p.ride) this.moveBy(p, scale(fromHeading(p.facing), strike.lunge));
      this.log('swing', `${p.name} swings ${weaponWithArticle(p.item as Weapon)}`, 'info', [p.id], p.pos, undefined, p.item as Weapon);
      this.strike(p, 0, strike);
    } else if (a.kind === 'swing') {
      const step = a.step ?? 0;
      p.readyAt = this.time + (step === 2 ? SWORD_FINISHER_RECOVER : SWORD_RECOVER);
      p.combo = step === 2 ? null : { step, until: this.time + SWORD_COMBO_WINDOW };
      // Lunge into the strike.
      if (!p.ride) this.moveBy(p, scale(fromHeading(p.facing), SWORD_LUNGE));
      this.log('swing', `${p.name} swings a sword`, 'info', [p.id], p.pos, undefined, 'sword');
      this.strike(p, step);
    } else if (p.item === 'slingshot') {
      if (input.holdFire) {
        p.readyAt = this.time + 0.2;
        return;
      }
      p.readyAt = this.time + Math.max(0.2, SLING_COOLDOWN - SLING_DRAW);
      this.shoot(p, input.aimDist, input.aimY, true);
    } else if (weaponClass(p.item) === 'bow') {
      const shot = shotStats(p.item);
      p.readyAt = this.time + Math.max(0.3, shot.cooldown - shot.draw);
      this.shoot(p, input.aimDist, input.aimY);
    }
  }

  /** Whether a raised shield faces something coming from the given point. */
  shieldFaces(this: Sim, p: Player, from: Vec2): boolean {
    return this.isBlocking(p) && Math.abs(angleDiff(heading(sub(from, p.pos)), p.facing)) <= BLOCK_ARC;
  }

  /** A raised shield pushed into someone holding a weapon takes it away from them. Another shield it cannot take (with or without a sword), nor a slingshot. */
  shieldBash(this: Sim, p: Player) {
    for (const q of this.players) {
      if (q === p || q.ghost || !q.item || q.item === 'slingshot' || hasShield(q.item) || this.shareRide(p, q) || this.aloft(q)) continue;
      if (dist(p.pos, q.pos) > BASH_RANGE + 2 * PLAYER_RADIUS) continue;
      if (Math.abs(angleDiff(heading(sub(q.pos, p.pos)), p.facing)) > BLOCK_ARC || this.wallBetween(p.pos, q.pos)) continue;
      this.disarm(q, p);
    }
  }

  /**
   * Takes away what q holds. They have only the slingshot until they buy something at a shack. A duel ends with nobody winning. An angel who disarms a devil takes
   * as much from them as for killing them. Only disarming a devil is a good deed (the disarmer hears a celebration); anyone else is just disarmed.
   * A disarmed devil is a devil no more: their quest ends. Any other quest goes on.
   */
  disarm(this: Sim, q: Player, by: Player) {
    const lost = q.item!;
    const foe = this.duelFoe(q);
    if (foe) this.finishDuel(q, foe, null, `${q.name} was disarmed`);
    q.carried = null;
    q.item = 'slingshot';
    q.action = null;
    q.combo = null;
    q.readyAt = this.time + 0.3;
    by.stats.disarms++;
    let bonus = '';
    const devil = q.quest?.kind === 'devil';
    if (by.quest?.kind === 'angel' && devil) {
      by.quest.count++;
      bonus = this.rob(q, by, this.payAt(q.pos).devil);
    }
    this.log('disarm', `${by.name} knocked ${weaponWithArticle(lost as Weapon)} out of ${q.name}'s hands${bonus}!`, devil ? 'good' : 'info', [by.id, q.id], q.pos);
    if (devil) this.endQuest(q, 'disarmed, ');
  }

  /**
   * Fires an arrow (or a slingshot stone) in an arc that is at the aimed height when it
   * has flown the aimed distance: chest height by default, or up in a tree for a pigeon.
   */
  shoot(this: Sim, p: Player, aimDist?: number, aimY?: number, stone = false) {
    const shot = stone ? SLING_SHOT : shotStats(p.item);
    const deer = stone ? undefined : this.pointBlank(p);
    const bull = stone || deer ? undefined : this.bullAhead(p);
    const prey = deer ?? bull;
    if (prey) {
      // Right at it, wherever exactly it was aimed: at where it will be.
      const at = bull ? this.bullMeets(p.pos, bull, shot.speed) : add(prey.pos, scale(prey.vel, dist(p.pos, prey.pos) / shot.speed));
      p.facing = heading(sub(at, p.pos));
      aimDist = dist(p.pos, at);
      aimY = this.world.groundAt(at) + (bull ? BULL_HEIGHT * BULLS[bull.size].scale : DEER_HEIGHT) / 2;
    }
    const dir = fromHeading(p.facing);
    const y = this.footing(p) + ARROW_LAUNCH_HEIGHT;
    // Up into a tree, or down from a zeppelin.
    const high = (aimY !== undefined && aimY > y + 1) || !!this.aloft(p);
    const min = prey ? PLAYER_RADIUS + 0.5 : high ? HIGH_SHOT_MIN_RANGE : ARROW_MIN_RANGE;
    const range = Math.min(shot.maxRange, Math.max(min, aimDist ?? ARROW_DEFAULT_RANGE));
    const start = add(p.pos, scale(dir, PLAYER_RADIUS + 0.2));
    // y(T) = target, with T the time to fly the rest of the way.
    const land = add(p.pos, scale(dir, range));
    const targetY = aimY ?? this.world.groundAt(land) + 1.1;
    const T = Math.max(0.05, (range - PLAYER_RADIUS - 0.2) / shot.speed);
    const vy = (targetY - y + 0.5 * ARROW_GRAVITY * T * T) / T;
    const fast = shot !== BOW_SHOT && !stone ? { speed: shot.speed, maxRange: shot.maxRange } : {};
    const weapon = stone ? {} : { weapon: p.item as Weapon };
    this.arrows.push({ id: this.nextArrowId++, owner: p.id, pos: start, y, dir, vy, traveled: 0, firedAt: this.time, ...(stone ? { stone: true } : {}), ...(bull ? { atBull: true as const } : {}), ...fast, ...weapon });
    if (stone) this.log('sling', `${p.name} slings a stone`, 'info', [p.id], p.pos);
    else this.log('shoot', `${p.name} shoots ${p.item === 'crossbow' ? 'a bolt' : 'an arrow'}`, 'info', [p.id], p.pos, undefined, p.item as Weapon);
  }

  strike(this: Sim, p: Player, step = 0, stats?: { range: number; arc: number; minRange?: number }) {
    const range = stats?.range ?? (step === 2 ? SWORD_FINISHER_RANGE : SWORD_RANGE);
    const arc = stats?.arc ?? (step === 2 ? SWORD_FINISHER_ARC : SWORD_ARC);
    for (const q of this.players) {
      if (q === p || !this.canBeHit(q) || this.spared(q)) continue;
      const deck = this.shareRide(p, q) && this.onLookout(p) && this.onLookout(q);
      if (!deck && (this.shareRide(p, q) || this.aloft(q) || this.aloft(p))) continue;
      const d = dist(p.pos, q.pos);
      if (d > range || d < (stats?.minRange ?? 0) || Math.abs(angleDiff(heading(sub(q.pos, p.pos)), p.facing)) > arc || this.wallBetween(p.pos, q.pos)) continue;
      if (this.shieldFaces(q, p.pos)) {
        this.log('block', `${q.name} blocked ${p.name}'s ${weaponSpec(p.item)?.name.toLowerCase() ?? 'blow'}`, 'good', [q.id, p.id], q.pos, undefined, (p.item ?? 'sword') as Weapon);
        continue;
      }
      this.kill(q, p, 'sword', (p.item ?? 'sword') as Weapon);
    }
    if (this.aloft(p)) return;
    for (const x of this.deer) {
      if (!alive(x)) continue;
      const d = dist(p.pos, x.pos);
      if (d - DEER_LENGTH > range || d < (stats?.minRange ?? 0) || Math.abs(angleDiff(heading(sub(x.pos, p.pos)), p.facing)) > arc || this.wallBetween(p.pos, x.pos)) continue;
      this.killDeer(p, x);
    }
    this.strikeWolves(p, range, arc, stats?.minRange);
    for (const c of this.cattle) if (this.blowReaches(p, c, p.facing, range, arc, stats?.minRange)) this.killCow(p, c);
    // A shack within reach takes one hit a strike. (It is too big to be inside a spear's point.)
    for (const s of [...this.shacks]) {
      const { pos, radius } = shackBody(s);
      const d = dist(p.pos, pos);
      if (d - radius > range || Math.abs(angleDiff(heading(sub(pos, p.pos)), p.facing)) > arc || this.wallBetween(p.pos, pos)) continue;
      this.hitShack(s, p, (p.item ?? 'sword') as Weapon);
    }
    this.strikeWall(p, range, arc, (p.item ?? 'sword') as Weapon);
    for (const x of this.decorNear(p.pos, range + 1.2)) {
      if (dist(p.pos, x.pos) - decorWidth(x.kind) > range || Math.abs(angleDiff(heading(sub(x.pos, p.pos)), p.facing)) > arc) continue;
      this.breakDecor(x, p, (p.item ?? 'sword') as Weapon);
    }
  }

  stepArrows(this: Sim, dt: number) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      let gone = false;
      // Sub-steps so a fast arrow cannot skip over a player.
      const n = 4;
      const h = dt / n;
      for (let s = 0; s < n && !gone; s++) {
        const speed = a.speed ?? ARROW_SPEED;
        const from = a.pos;
        a.pos = add(a.pos, scale(a.dir, speed * h));
        a.y += a.vy * h - 0.5 * ARROW_GRAVITY * h * h;
        a.vy -= ARROW_GRAVITY * h;
        a.traveled += speed * h;
        const ground = this.world.groundAt(a.pos);
        this.shotBreaksDecor(a, ground);
        if (a.traveled > (a.maxRange ?? ARROW_MAX_RANGE) * 1.6) gone = true;
        else if (a.y < ground || (a.y < ground + 4 && this.world.obstaclesNear(a.pos, 0.1).some((o) => dist(o.pos, a.pos) < o.radius))) {
          // Stuck in the ground or a tree.
          gone = true;
          if (!a.stone) this.log('stick', 'An arrow lands', 'info', [a.owner], a.pos, Math.max(a.y, ground), a.weapon);
        }
        else if (this.shotHitsBull(a, ground)) gone = true;
        else if (a.atBull) continue;
        else if (this.shotHitsWall(a, from)) gone = true;
        else if (this.shotHitsShack(a, ground)) gone = true;
        else if (this.shotHitsZeppelin(a)) gone = true;
        else if (this.shotNearPigeons(a)) gone = true;
        else if (this.shotHitsDeer(a, ground)) gone = true;
        else if (this.shotHitsCow(a, ground)) gone = true;
        else if (this.shotHitsWolf(a, ground)) gone = true;
        else {
          for (const q of this.players) {
            if (q.id === a.owner || !this.canBeHit(q) || this.spared(q) || dist(q.pos, a.pos) > ARROW_HIT_RADIUS) continue;
            const shooter = this.player(a.owner);
            if (shooter && this.shareRide(shooter, q)) continue;
            const feet = this.footing(q);
            if (a.y < feet || a.y > feet + PLAYER_HEIGHT) continue; // over their head
            if (this.shieldFaces(q, sub(a.pos, a.dir))) {
              this.log('block', `${q.name} blocked ${a.stone ? 'a stone' : 'an arrow'}${shooter ? ` from ${shooter.name}` : ''}`, 'good', [q.id, a.owner], q.pos, undefined, a.stone ? undefined : (a.weapon ?? 'bow'));
            } else if (a.stone) this.stun(q, shooter);
            else this.kill(q, shooter, 'arrow', a.weapon ?? 'bow');
            gone = true;
            break;
          }
        }
      }
      if (gone) this.arrows.splice(i, 1);
    }
  }

  /** Whoever beat q takes up to this many of their coins, and q is told. Returns how to say it in the log. */
  rob(this: Sim, q: Player, by: Player, most: number): string {
    const coins = this.takeCoins(q, by, most, true);
    if (!coins) return '';
    this.log('robbed', `${q.name} was robbed of ${coins} coins by ${by.name}`, 'bad', [q.id], q.pos);
    return ` (+${coins})`;
  }

  kill(this: Sim, q: Player, by: Player | undefined, how: 'sword' | 'arrow' | 'lightning' | 'wolf', weapon?: Weapon) {
    if (q.bones) {
      this.smash(q, by);
      return;
    }
    // Up in a zeppelin: they fall out of it.
    const ship = this.aloft(q);
    if (ship) this.comeDown(q, ship);
    const foe = this.duelFoe(q);
    const duelWin = !!foe && by === foe;
    // (Before anything makes them lose it.)
    const cargo = by ? this.cargoWorth(q) : 0;
    const fine = by?.quest?.robbedOf;
    // What the victim was doing counts, so read it before the death clears it.
    const wasDevil = q.quest?.kind === 'devil';
    // (Of its own pack: that is no part of the quest.)
    const byDevil = by?.quest?.kind === 'devil' && !this.samePack(by, q);
    // An angel who stops a devil.
    const angel = by?.quest?.kind === 'angel' && wasDevil;
    const noble = !!by && this.isPrey(by, q);
    const bounty = noble ? this.bountyOn(q) : 0;
    const group = q.quest?.kind === 'survival' ? q.quest.group : undefined;
    const revenged = !!by && this.revengeFoe(by) === q;
    // (Who hunts for the law gets the fine for one crime, and that is settled.)
    const justice = !!by && !revenged && !duelWin && by.quest?.kind === 'law' && this.isOutlaw(q);
    const penalty = justice ? this.fineOn(q) : 0;
    if (foe) this.finishDuel(q, foe, duelWin ? foe : null, `${q.name} was killed by someone else`);
    this.stopSeekingDuel(q);
    q.ritual = null;
    q.ghost = true;
    q.killedBy = by?.id ?? q.killedBy;
    q.markSense = null;
    q.item = null;
    q.stunnedUntil = 0;
    // The weapon is lost to them: it drops to the ground, or breaks. (Only what they carry: a lent sword goes back.)
    if (q.carried && this.rng.next() < this.weaponSurvival) this.dropWeapon(q, q.pos);
    q.carried = null;
    q.boots = 'plain';
    q.bootsUntil = 0;
    q.glide = 0;
    // Their bike or zeppelin stays where it is, with anyone else who is on it.
    q.ride = null;
    q.quest = null;
    q.duel = null;
    q.action = null;
    q.pickTarget = null;
    q.pickProgress = 0;
    q.steal = null;
    q.sense = null;
    q.seek = null;
    q.sprinting = false;
    q.sneaking = false;
    q.hideWidth = null;
    q.cover = null;
    q.stats.deaths++;
    // The victim may take revenge as a ghost; not for a duel it agreed to, not for a revenge kill, not on a devil,
    // and not as a devil on the angel who stopped it.
    q.revengeOn = by && !duelWin && !revenged && !byDevil && !angel && !justice ? by.id : null;
    if (cargo || q.robbedOf) q.robbedOf = cargo;
    let bonus = '';
    if (by) {
      by.stats.kills++;
      if (byDevil || angel || justice) by.quest!.count++;
      if (justice) q.crimes!.shift();
      // (Their victim punished them: that counts for one of the crimes against that victim.)
      if (revenged) this.settleCrime(q, by);
      // Any other killing that the victim can take revenge for is against the law. (Nobles are there to be hunted.)
      if (q.revengeOn === by.id && !noble) this.breakLaw(by, q, this.revengePay(q.pos, cargo));
      // It all comes out of the victim's pocket: killing makes no new coins, or friends could kill each other for them.
      // What it takes depends on where the victim falls.
      const here = this.payAt(q.pos);
      bonus = this.rob(q, by, (revenged ? this.revengePay(q.pos, fine) : byDevil ? this.killLoot(q) : angel ? here.devil : penalty) + bounty);
    }
    const verb = how === 'sword' ? 'cut down' : how === 'arrow' ? 'shot' : how === 'wolf' ? 'killed' : 'struck';
    this.log(
      'kill',
      `${by ? by.name : how === 'lightning' ? 'Lightning' : how === 'wolf' ? 'A wolf' : 'Someone'} ${verb} ${q.name}${bonus}${justice ? ': justice!' : revenged ? ': revenge!' : ''}. ${q.name} is a ghost now`,
      'bad',
      by ? [by.id, q.id] : [q.id],
      q.pos,
      undefined,
      weapon,
    );
    if (by && revenged) by.quest = null;
    // (Where fighting pays nothing, a contract on someone stays open.)
    if (by && this.fightingPays(q.pos)) this.payMarks(by, q);
    this.failProtection((o) => o.kind === 'protect' && o.target === q.id, by, q.pos);
    if (group !== undefined) {
      const left = this.survivors(group).length;
      this.log('survival', left ? `${left} noble${left === 1 ? '' : 's'} left of ${q.name}'s group` : `Revolution! No nobles are left of ${q.name}'s group`, 'info', [q.id], q.pos);
    }
  }
}
