/**
 * Cattle drives: now and then a big herd of cows crosses the land, and is gone when it reaches the other side. Nobody is told:
 * from the ground it is easily missed, and a watchtower sees its dust from far off. Cows walk away from people close by, so
 * a line of people can turn the herd and drive it to a stable, which pays for every cow. A gap in the line lets them out.
 *
 * It is hard to bring a whole herd home. Some cows are nervous, in one herd many more than in another: crowded for too long, such a cow
 * breaks out and is lost for good. So keep your distance: a cow walks away from you well before you crowd it.
 *
 * Walk: whoever runs up to cows makes them bolt. Cows go over bridges but not into streams, and walls and fences stop them, so
 * the land and a fence put up in time can stand in for people in the line. A cow that bolts goes right through a fence.
 */
import {
  dist,
  dot,
  len,
  norm,
  scale,
  sub,
  Vec2,
  within,
} from './math';

export interface Cow {
  id: number;
  /** Which drove it belongs to. */
  drove: number;
  pos: Vec2;
  vel: Vec2;
  facing: number;
  /** Wild: it broke out, minds nobody anymore and does not come home. */
  state: 'roam' | 'bolt' | 'wild' | 'home' | 'dead';
  /** The stop of its drove that it is off to. */
  at: number;
  /** For how long it can still be crowded before it breaks out (seconds); null for a cow that puts up with it. */
  nerves: number | null;
  /** When it stops bolting; once home or dead, when it is gone. */
  until: number;
  /** When it last felt someone push, itself or by those around it. */
  pushed: number;
}

/** The cows that cross the land together. */
export interface Drove {
  id: number;
  /** Where it means to go, one place after the other. The last is where it leaves. */
  stops: Vec2[];
  since: number;
  /** The town at whose stable the last cow came home, and how many came home in all. */
  town: string | null;
  home: number;
  /** Taken on in a challenge (see challenge.ts): it is harder to drive, and pays more. */
  hard?: boolean;
  /** When each player last pushed a cow of it: they share in the pay. (By player id.) */
  drovers: Record<string, number>;
  /** The parts of coins each is still owed: a cow's pay does not always divide. */
  owed: Record<string, number>;
}

/** A piece of fence. Only cows mind it: people climb over. */
export interface Fence {
  id: number;
  a: Vec2;
  b: Vec2;
  until: number;
}

/** Whether it is still on its way: not home, and not dead. */
export const onHoof = (c: Pick<Cow, 'state'>) => c.state === 'roam' || c.state === 'bolt' || c.state === 'wild';
/** Whether it can still be driven home. */
export const drivable = (c: Pick<Cow, 'state'>) => c.state === 'roam' || c.state === 'bolt';

/** Cows in a drove. */
export const DROVE_SIZE = 60;
/** The first comes this long after a game starts, and the next this long after the last cow was gone (seconds). */
export const DROVE_FIRST = 90;
export const DROVE_EVERY = 300;
/** After this long it has had enough: the cows mind nobody anymore and run for the other side (seconds). */
export const DROVE_MAX = 600;
/** Coins for a cow that comes home, before the zone's multiplier, shared by everyone who drove the herd in the last DROVER_SECONDS. */
export const COINS_PER_COW = 50;
export const DROVER_SECONDS = 60;
/** A cow is home this close to a stable (meters), and stands there for a while (seconds). */
export const COW_HOME = 12;
export const COW_STANDS = 15;
/** Whoever kills a cow loses karma: this many coins, or all they have. That is more than it would have brought, and nobody gets them. */
export const KARMA_PER_COW = 100;
/** A dead one lies there this long (seconds), and those this close to it bolt (meters). */
export const COW_LIES = 8;
export const COW_SCARE = 7;
/** An arrow this close to the middle of a cow hits it, below this height; and a blade reaches it this much sooner (meters). */
export const COW_HIT = 1;
export const COW_HEIGHT = 1.6;
export const COW_LENGTH = 0.7;

/** Cows walk away from who comes this close (meters): someone who sneaks, walks or runs. */
export const COW_MINDS = { sneak: 3, walk: 7, run: 9 };
/** In a challenge they mind people only from closer by, and this part of the steady ones is nervous too. */
export const COW_MINDS_HARD = { sneak: 3, walk: 6, run: 8 };
export const NERVOUS_TOO = 0.3;
/** Who runs this close to a cow makes it bolt, for this long (seconds). */
export const COW_BOLT_RANGE = 5;
export const COW_BOLT_SECONDS = 2.5;
/** Anyone closer than this crowds a cow (meters): inside the distance at which it walks away from them. */
export const COW_CROWDS = 5;
/** The part of a herd that is nervous: each herd is different. */
export const NERVOUS = { min: 0.3, max: 0.8 };
/** How long a nervous cow is crowded before it breaks out (seconds). */
export const COW_NERVES = { min: 0.5, max: 2 };
/** One that breaks out takes this much off the nerves of those this close to it (seconds, meters). */
export const WILD_SCARES = 1;
export const WILD_NEAR = 5;
/** How fast it goes on its way after that (meters a second). */
export const COW_WILD = 4.5;
/** Meters a second: on its own, pushed (slower than anyone walks) and bolting. */
export const COW_ROAMS = 1.9;
export const COW_DRIVEN = 3;
export const COW_BOLTS = 7;
/** Left alone for this long, it goes on where it was going (seconds). */
export const COW_FORGETS = 3;
/** How much a cow that is pushed copies those around it. */
export const COW_COPIES = 0.5;
/** How far a push is passed on: cows this close feel it this much later (seconds). */
export const COW_FOLLOWS = 5;
export const COW_FOLLOW_DELAY = 2;
/** They keep this far apart (meters). */
export const COW_ROOM = 2.1;
export const COW_RADIUS = 0.6;
/** Cows no further apart than this are together (meters). */
export const COW_LINK = 9;
/** A cow pushed at a stream looks for a bridge this close (meters). */
export const COW_BRIDGE = 16;
/** The living see cows from this far (meters). From a watchtower, or a zeppelin, they see the dust from TOWER_SEES. */
export const COW_SIGHT = 45;
export const TOWER_SEES = 130;

/** A horn blown at a spot this close to a cow is about the herd (meters). */
export const HERD_AT_FLARE = 25;

/** A piece of fence: how long (meters), what it costs, how long it stands (seconds), and how far in front of you it comes. */
export const FENCE_LENGTH = 4;
export const FENCE_COST = 5;
export const FENCE_SECONDS = 480;
export const FENCE_AHEAD = 1.6;
/** A new piece joins an end this close, and goes in place of one whose middle is this close: that one is taken down. */
export const FENCE_JOIN = 1.8;
export const FENCE_SAME = 1.2;

/** The spot of a fence closest to p. */
export function onFence(f: Pick<Fence, 'a' | 'b'>, p: Vec2): Vec2 {
  const ab = sub(f.b, f.a);
  const l2 = dot(ab, ab);
  const t = l2 ? Math.max(0, Math.min(1, dot(sub(p, f.a), ab) / l2)) : 0;
  return { x: f.a.x + ab.x * t, z: f.a.z + ab.z * t };
}

/** Whether a step from p to q crosses a fence. */
export function crossesFence(f: Pick<Fence, 'a' | 'b'>, p: Vec2, q: Vec2): boolean {
  const ab = sub(f.b, f.a);
  const ap = sub(p, f.a);
  const aq = sub(q, f.a);
  const side = (o: Vec2) => ab.x * o.z - ab.z * o.x;
  const sp = side(ap);
  const sq = side(aq);
  if (sp > 0 === sq > 0) return false;
  const k = sp / (sp - sq);
  const at = dot({ x: ap.x + (aq.x - ap.x) * k, z: ap.z + (aq.z - ap.z) * k }, ab) / dot(ab, ab);
  return at >= 0 && at <= 1;
}

/** The middle of some cows, and how far the furthest is from it. */
export function middleOf(cows: readonly { pos: Vec2 }[]): { pos: Vec2; reach: number } | undefined {
  if (!cows.length) return undefined;
  const o = cows[0].pos;
  let x = 0;
  let z = 0;
  for (const c of cows) {
    x += c.pos.x - o.x;
    z += c.pos.z - o.z;
  }
  const pos = { x: o.x + x / cows.length, z: o.z + z / cows.length };
  return { pos, reach: Math.max(...cows.map((c) => dist(c.pos, pos))) };
}

/** A vector no longer than 1. */
export const atMost1 = (a: Vec2): Vec2 => (len(a) > 1 ? norm(a) : scale(a, 1));

/** The cows that are still together: groups in which each has another this close (meters). */
export function groupsOf<T extends { pos: Vec2 }>(cows: readonly T[], link = COW_LINK): T[][] {
  const left = new Set(cows);
  const groups: T[][] = [];
  for (const first of left) {
    left.delete(first);
    const group = [first];
    for (const c of group) {
      for (const m of left) {
        if (!within(m.pos, c.pos, link)) continue;
        left.delete(m);
        group.push(m);
      }
    }
    groups.push(group);
  }
  return groups;
}
