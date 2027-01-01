/**
 * Herding: herds of deer hop and graze on the land. A cooperative safe game without a totem or a clock: whoever finds
 * a herd can play. A deer is faster than anyone and runs from whoever it notices close by.
 *
 * It runs for the middle of the widest gap between the players around it. From one player that is straight away; two
 * always leave it half the world. Only when no gap is wide enough (see CORNER_GAP) is it cornered: that takes three.
 * Then it darts about inside the circle, and bolts when that opens up. It takes a weapon to kill it: a blade, or an
 * arrow from so close that it cannot react. A slingshot's stone only makes it run. Everyone around gets the full pay.
 *
 * Alone, you have to sneak up on it: it sees anyone move nearly all around (see DEER_BLIND), and the herd warns each
 * other. So creep closer while they have their backs to you, and keep still while one of them looks your way. A shot
 * from close enough always hits.
 *
 * The last way is to shoot from afar. A deer hops aside for the shot that would hit it first, but cannot turn in
 * mid-hop or right after it lands: one archer hardly ever hits, several shooting together may.
 */
import {
  angleDiff,
  dist,
  dot,
  fromHeading,
  heading,
  Rng,
  sub,
  v,
  Vec2,
} from './math';
import { sightRange, Skills } from './skills';

export type DeerState = 'graze' | 'hop' | 'flee' | 'dodge' | 'cornered' | 'dead';

export interface Deer {
  id: number;
  /** Which herd it belongs to. */
  herd: number;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  state: DeerState;
  /** When what it does now ends (a hop, a dodge, a mouthful of grass); when it died. */
  until: number;
  /** How far it ran since it was startled (meters). */
  ran: number;
  /** How long it has seen someone move, since it last had nobody in view (seconds): at DEER_REACT it runs. */
  wary: number;
}

/** How many herds a zone has, when it does not say (see Zone.games). */
export const HERD_COUNT = 1;
/** Deer in a new herd. */
export const HERD_SIZE = 5;
/** When all deer of a herd are dead, a new herd comes this much later, where nobody is. */
export const HERD_DELAY = 10;
/** Coins for a killed deer, to each of the players who helped, before the zone's multiplier. */
export const COINS_PER_DEER = 60;

/** A deer runs from a player it notices this close (meters): it hears anyone who does not sneak. */
export const DEER_ALARM = 10;
/** It sees someone move from this close (meters), sneaking or not, but not someone who keeps still... */
export const DEER_SIGHT = 15;
/** ...once they moved in its view for this long (seconds): time to freeze when it turns around. */
export const DEER_REACT = 0.6;
/** Slower than this (m/s) is keeping still. */
export const DEER_STILL = 0.5;
/** It sees nearly all around. Only this far to either side of straight behind it (radians) it does not. */
export const DEER_BLIND = (30 / 180) * Math.PI;
/** This close (meters) it notices anyone, also behind it or keeping still: just out of reach of a sword or an axe, lunge and all, but not of a spear. */
export const DEER_TOUCH = 4;
/** The deer of a herd graze facing about the same way (give or take this, radians), and turn after so many seconds. */
export const HERD_TURN = 0.2;
export const HERD_WAY_MIN = 8;
export const HERD_WAY_MAX = 16;
/** An arrow at a deer from this close (meters) hits: one that would pass within POINT_BLANK_AIM of its middle flies right at it. */
export const POINT_BLANK = 5;
/** At a deer that did not notice anyone yet, that goes from this close. */
export const POINT_BLANK_CALM = 10;
export const POINT_BLANK_AIM = 1;
/** Once running it looks out for players this close; those also share in the pay. */
export const DEER_AWARE = 22;
/** Meters a second: faster than any player on foot, and than a bike. */
export const DEER_SPEED = 14;
/** How far it runs before it calms down. */
export const DEER_RUN = 35;
/** A startled deer takes along the deer of its herd this close. */
export const DEER_STARTLE = 12;
/** A deer finds no way out when no gap between the players around it is wider than this (radians): two always leave a gap of 180°. */
export const CORNER_GAP = (150 / 180) * Math.PI;
/** A cornered deer breaks out once a gap is this much wider: nearly between two players. */
export const CORNER_SLACK = (28 / 180) * Math.PI;
/** In a challenge (see challenge.ts) both are smaller: three players leave a gap of 120°, and it takes four. */
export const CORNER_GAP_HARD = (112 / 180) * Math.PI;
export const CORNER_SLACK_HARD = (7 / 180) * Math.PI;
/** A cornered deer darts to where it has the most room, this fast, up to this far at a time (meters). */
export const DART_SPEED = 5;
export const DART_MIN = 1;
export const DART_MAX = 2.5;
/** Between darts it stops for at most this long (seconds), but not with someone closer than DART_PRESSED (meters). */
export const DART_PAUSE = 0.4;
export const DART_PRESSED = 4;
/** How well it judges where there is room (meters): the higher, the wilder it darts. */
export const DART_PANIC = 1;
/** A blade reaches this much further to a deer than to a player: it is long. */
export const DEER_LENGTH = 0.3;
/** How long a dead deer still lies there. */
export const DEER_GONE_SECONDS = 2;
/** Grazing: hops of this speed, with a rest in between. */
export const HOP_SPEED = 3;
/** Deer graze within about this distance of the middle of their herd. */
export const HERD_SPREAD = 4;

/** A deer sees an arrow coming this long before it hits (seconds). */
export const DODGE_NOTICE = 0.5;
/** It cannot react to a shot that hits sooner than this (seconds): one from POINT_BLANK away... */
export const DODGE_REACT = 0.2;
/** ...or, when it did not notice anyone yet, from POINT_BLANK_CALM. */
export const DODGE_REACT_CALM = 0.4;
/** It hops aside for one that would pass this close (meters). */
export const DODGE_MISS = 1.1;
/** The hop aside: speed and seconds. */
export const DODGE_SPEED = 6.5;
export const DODGE_HOP = 0.25;
/** After the hop it lands and cannot dodge again for this long. */
export const DODGE_LAND = 0.3;
/** How close to its middle an arrow hits, and how high. */
export const DEER_HIT_RADIUS = 0.6;
export const DEER_HEIGHT = 1.5;
/** Archers whose arrow it dodged this recently share in the pay. */
export const VOLLEY_SECONDS = 2;

/** You see a deer from twice as far as a flower. */
export const deerSightRange = (s: Skills) => 2 * sightRange(s);

export const alive = (d: Deer) => d.state !== 'dead';
/** Whether it did not notice anyone: it grazes, or hops about. */
export const calm = (d: Pick<Deer, 'state'>) => d.state === 'graze' || d.state === 'hop';
/** From how close an arrow at this deer always hits (meters). In a challenge it is always on its guard. */
export const sureHit = (d: Pick<Deer, 'state'>, hard = false) => (calm(d) && !hard ? POINT_BLANK_CALM : POINT_BLANK);

/** Whether a grazing deer notices a player at once: it hears them, or they are right next to it. */
export function deerHears(d: Pick<Deer, 'pos'>, p: { pos: Vec2; sneaking: boolean }): boolean {
  return dist(p.pos, d.pos) <= (p.sneaking ? DEER_TOUCH : DEER_ALARM);
}

/** Whether a deer looks a player's way, close enough to see them move: it does unless its back is turned to them. In a challenge it looks all around. */
export function deerWatches(d: Pick<Deer, 'pos' | 'facing'>, p: { pos: Vec2 }, hard = false): boolean {
  return dist(p.pos, d.pos) <= DEER_SIGHT && Math.abs(angleDiff(heading(sub(p.pos, d.pos)), d.facing)) <= Math.PI - (hard ? 0 : DEER_BLIND);
}

/**
 * The widest gap between the players around a spot: how wide it is, and the way through its middle (headings).
 * One player leaves a full circle, with its middle right opposite.
 */
export function widestGap(from: Vec2, players: Vec2[]): { width: number; way: number } | undefined {
  if (!players.length) return undefined;
  const angles = players.map((p) => heading(sub(p, from))).sort((a, b) => a - b);
  let width = 0;
  let way = 0;
  angles.forEach((a, i) => {
    const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
    if (next - a > width) {
      width = next - a;
      way = a + width / 2;
    }
  });
  return { width, way: angleDiff(way, 0) };
}

/** An arrow on its way, as a deer sees it. */
export interface Shot {
  pos: Vec2;
  dir: Vec2;
  speed: number;
}

/** When a shot passes a spot (seconds from now), and how far to the side of it (along the shot's right). */
function passing(s: Shot, at: Vec2): { t: number; side: number } {
  const rel = sub(at, s.pos);
  return { t: dot(rel, s.dir) / s.speed, side: rel.x * s.dir.z - rel.z * s.dir.x };
}

/** Which way a deer hops for the shots coming at it, and the shot it hops for; undefined when none will hit. */
export function dodge<T extends Shot>(at: Vec2, shots: T[], react = DODGE_REACT): { way: Vec2; shot: T } | undefined {
  let first: T | undefined;
  let soonest = DODGE_NOTICE;
  let side = 0;
  for (const s of shots) {
    const p = passing(s, at);
    if (p.t < react || p.t > soonest || Math.abs(p.side) > DODGE_MISS) continue;
    first = s;
    soonest = p.t;
    side = p.side;
  }
  if (!first) return undefined;
  // Square to the shot, to the side it is already on. It has no time to look where the other arrows go.
  const right = { x: first.dir.z, z: -first.dir.x };
  const s = side >= 0 ? 1 : -1;
  return { way: { x: right.x * s, z: right.z * s }, shot: first };
}

/** The middle of the deer of a group around the one nearest to `near`. */
export function herdMiddle(deer: Deer[], near: Vec2, within = 9): Vec2 | undefined {
  let first: Deer | undefined;
  for (const d of deer) if (!first || dist(d.pos, near) < dist(first.pos, near)) first = d;
  if (!first) return undefined;
  const group = deer.filter((d) => dist(d.pos, first!.pos) <= within);
  const off = group.map((d) => sub(d.pos, first!.pos));
  return { x: first.pos.x + off.reduce((s, o) => s + o.x, 0) / group.length, z: first.pos.z + off.reduce((s, o) => s + o.z, 0) / group.length };
}

export const headingVec = (h: number, speed: number): Vec2 => {
  const f = fromHeading(h);
  return { x: f.x * speed, z: f.z * speed };
};

/** How many random places are tried, to find the one furthest from everyone. */
const HERD_TRIES = 60;
/** Further than this from everyone is far enough (meters): any such place will do, so a herd does not always go to a corner of the island, where no team looks. */
const HERD_FAR = 60;
/** And it comes at least this far from the sea (meters): on the shore teams did not find it. */
export const HERD_INLAND = 50;

/**
 * Where a new herd comes: of some random dry places, the one furthest from the nearest living player and from
 * the places in the way (the other herds). Undefined: no place found.
 */
export function herdSite(
  rng: Rng,
  halfSize: number,
  land: (rng: Rng, c: Vec2, rMin: number, rMax: number) => Vec2,
  ok: (p: Vec2) => boolean,
  players: Vec2[],
  avoid: Vec2[],
): Vec2 | undefined {
  let best: Vec2 | undefined;
  let bestD = -1;
  for (let i = 0; i < HERD_TRIES; i++) {
    const p = land(rng, v(0, 0), 0, halfSize * 1.42);
    if (!ok(p)) continue;
    const d = Math.min(HERD_FAR, ...players.map((q) => dist(p, q)), ...avoid.map((q) => dist(p, q) * 2));
    if (d > bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}
