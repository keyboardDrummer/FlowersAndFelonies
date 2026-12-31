/**
 * How creative bots decorate (see decorations.ts). An artist thinks up a composition, such as a round garden with a fountain, a
 * lane of lanterns or a parliament of gnomes, looks for a place where it fits and where people come by, and puts it
 * down piece by piece, as its coins allow. Each artist has a style of its own: a few favourite compositions and colours.
 */
import {
  type BotBrain,
  DECOR_WISH,
  isCreative,
  lean,
} from './ai';
import {
  DECOR_COLORS,
  DECOR_MAX,
  DECOR_REACH,
  DecorKind,
  DecorOrder,
  decorSpec,
} from './decorations';
import {
  add,
  dist,
  heading,
  norm,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
  within,
} from './math';
import type { Player, PlayerInput, Sim } from './sim';
import { WALK_SPEED } from './skills';

/** One piece of a composition: where it stands from the middle (z is the front), and which way it faces (a heading). */
export interface Piece {
  kind: DecorKind;
  color: number;
  at: Vec2;
  turn: number;
}

const RED = 0;
const ORANGE = 1;
const YELLOW = 2;
const BLUE = 4;
const PINK = 6;
const WHITE = 7;
const TURN = Math.PI * 2;
const round = (r: number, a: number): Vec2 => v(Math.sin(a) * r, Math.cos(a) * r);
/** Facing the middle. */
const inward = (at: Vec2) => heading(v(-at.x, -at.z));

/** Adds n pieces at the same distance from each other on a circle around c; `shift` turns it by that part of a step. */
function ring(out: Piece[], n: number, r: number, piece: (at: Vec2, i: number) => Omit<Piece, 'at'>, c = v(0, 0), shift = 0) {
  for (let i = 0; i < n; i++) {
    const at = round(r, ((i + shift) / n) * TURN);
    out.push({ ...piece(at, i), at: add(c, at) });
  }
}

/** A spot in a composition once that is turned. */
const turned = (at: Vec2, turn: number): Vec2 => v(at.x * Math.cos(turn) + at.z * Math.sin(turn), at.z * Math.cos(turn) - at.x * Math.sin(turn));

/** The compositions. Each gets the artist's colours (two different ones) and its dice, and starts with what is in the middle. */
export const COMPOSITIONS: Record<string, (colors: [number, number], rng: Rng) => Piece[]> = {
  /** A fountain in a ring of flower boxes, with lanterns and benches around it. */
  garden([a, b], rng) {
    const out: Piece[] = [{ kind: rng.pick(['fountain', 'fountain', 'birdbath', 'topiary'] as const), color: a, at: v(0, 0), turn: 0 }];
    for (let i = 0; i < 10; i++) {
      const at = round(2.4, (i / 10) * TURN);
      out.push({ kind: 'planter', color: i % 2 ? a : b, at, turn: inward(at) });
    }
    for (let i = 0; i < 8; i++) {
      const at = round(4.3, ((i + 0.5) / 8) * TURN);
      if (i % 4 !== 1) out.push({ kind: i % 2 ? 'bench' : 'lantern', color: b, at, turn: inward(at) });
    }
    return out;
  },
  /** Two rows of clipped bushes and lanterns, with flowers between them and an arch at both ends. */
  lane([a, b]) {
    const out: Piece[] = [{ kind: 'arch', color: a, at: v(0, -5.6), turn: 0 }];
    for (let i = 0; i < 5; i++) {
      for (const x of [-1.8, 1.8]) {
        const z = -4.2 + i * 2.1;
        out.push({ kind: i % 2 ? 'lantern' : 'topiary', color: i % 2 ? b : a, at: v(x, z), turn: inward(v(x, 0)) });
        if (i < 4) out.push({ kind: 'planter', color: b, at: v(x, z + 1.05), turn: inward(v(x, 0)) });
      }
    }
    out.push({ kind: 'arch', color: a, at: v(0, 5.6), turn: Math.PI });
    return out;
  },
  /** Painted stones in all colours, winding out from a pinwheel. */
  spiral([a], rng) {
    const out: Piece[] = [{ kind: rng.pick(['pinwheel', 'birdbath'] as const), color: a, at: v(0, 0), turn: 0 }];
    let angle = 0;
    for (let i = 0; i < 18; i++) {
      const r = 1.1 + i * 0.17;
      const at = round(r, angle);
      out.push({ kind: 'stone', color: (a + i) % DECOR_COLORS.length, at, turn: angle });
      angle += 0.95 / r;
    }
    return out;
  },
  /** A heart of flowers. */
  heart([a], rng) {
    const color = rng.pick([RED, PINK, a]);
    const out: Piece[] = [{ kind: 'gnome', color, at: v(0, 0.2), turn: 0 }];
    const edge = (t: number) => v(2.8 * Math.sin(t) ** 3, 0.175 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)));
    // (Along the edge at the same distance from each other.)
    let last = edge(0);
    out.push({ kind: 'planter', color, at: last, turn: 0 });
    for (let t = 0; t < TURN; t += 0.02) {
      const at = edge(t);
      if (Math.hypot(at.x - last.x, at.z - last.z) < 0.95 || (t > 5 && Math.hypot(at.x - edge(0).x, at.z - edge(0).z) < 0.7)) continue;
      out.push({ kind: 'planter', color, at, turn: 0 });
      last = at;
    }
    return out;
  },
  /** Gnomes in two rows, all listening to one speaker. */
  parliament([a, b], rng) {
    const out: Piece[] = [{ kind: rng.pick(['scarecrow', 'snowman'] as const), color: a, at: v(0, 0), turn: 0 }];
    for (const [n, r] of [[5, 2.4], [8, 4]]) {
      for (let i = 0; i < n; i++) {
        const at = round(r, (i / (n - 1) - 0.5) * 3.4);
        // (The left of the house against the right.)
        out.push({ kind: 'gnome', color: at.x < 0 ? a : b, at, turn: inward(at) });
      }
    }
    return out;
  },
  /** A ring of flags around pinwheels. */
  fair([a, b]) {
    const out: Piece[] = [{ kind: 'flag', color: WHITE, at: v(0, 0), turn: 0 }];
    for (let i = 0; i < 5; i++) {
      const at = round(2, (i / 5) * TURN);
      out.push({ kind: 'pinwheel', color: i % 2 ? a : b, at, turn: heading(at) });
    }
    for (let i = 0; i < 8; i++) {
      const at = round(4.2, ((i + 0.5) / 8) * TURN);
      out.push({ kind: 'flag', color: i % 2 ? a : b, at, turn: heading(at) });
    }
    return out;
  },
  /** The sun: a fountain in a ring of flowers, with long and short rays of painted stones. */
  sun(_colors, rng) {
    const out: Piece[] = [{ kind: rng.pick(['fountain', 'birdbath'] as const), color: YELLOW, at: v(0, 0), turn: 0 }];
    ring(out, 8, 1.8, (at) => ({ kind: 'planter', color: YELLOW, turn: inward(at) }));
    ring(out, 8, 2.8, (at) => ({ kind: 'stone', color: ORANGE, turn: heading(at) }));
    ring(out, 4, 3.6, (at) => ({ kind: 'stone', color: ORANGE, turn: heading(at) }));
    return out;
  },
  /** A star of painted stones, with a light at each of its points. */
  star([a, b]) {
    const out: Piece[] = [{ kind: 'lantern', color: b, at: v(0, 0), turn: 0 }];
    const corner = (i: number) => round(i % 2 ? 1.5 : 3.6, (i / 10) * TURN);
    for (let i = 0; i < 10; i++) {
      const at = corner(i);
      out.push({ kind: i % 2 ? 'stone' : 'lantern', color: i % 2 ? a : b, at, turn: heading(at) });
      out.push({ kind: 'stone', color: a, at: scale(add(at, corner(i + 1)), 0.5), turn: heading(at) });
    }
    return out;
  },
  /** A rainbow of flower boxes, with a gnome where it ends. */
  rainbow() {
    const out: Piece[] = [{ kind: 'gnome', color: YELLOW, at: v(0, 0), turn: 0 }];
    for (const [n, r, color] of [[5, 1.6, BLUE], [7, 2.6, YELLOW], [9, 3.6, RED]]) {
      for (let i = 0; i < n; i++) {
        const at = round(r, (i / (n - 1) - 0.5) * Math.PI);
        out.push({ kind: 'planter', color, at, turn: inward(at) });
      }
    }
    return out;
  },
  /** A smiling face, with a gnome for a nose. */
  smile([a, b]) {
    const out: Piece[] = [{ kind: 'gnome', color: RED, at: v(0, 0), turn: 0 }];
    for (const x of [-1.1, 1.1]) out.push({ kind: 'lantern', color: b, at: v(x, 1), turn: 0 });
    for (let i = 0; i < 5; i++) out.push({ kind: 'stone', color: RED, at: round(1.6, Math.PI + (i - 2) * 0.5), turn: 0 });
    ring(out, 14, 2.9, (at) => ({ kind: 'planter', color: a === RED ? YELLOW : a, turn: inward(at) }));
    return out;
  },
  /** The sign of peace: artists harm nobody. */
  peace([a, b]) {
    const out: Piece[] = [{ kind: 'lantern', color: b, at: v(0, 0), turn: 0 }];
    for (const r of [1.05, 2.05]) {
      for (const angle of [0, Math.PI - 0.8, Math.PI, Math.PI + 0.8]) out.push({ kind: 'stone', color: b, at: round(r, angle), turn: angle });
    }
    ring(out, 14, 3.1, (at) => ({ kind: 'planter', color: a, turn: inward(at) }));
    return out;
  },
  /** A butterfly: four wings of flowers on a body of stones. */
  butterfly([a, b]) {
    const out: Piece[] = [-0.9, 0, 0.9].map((z) => ({ kind: 'stone', color: WHITE, at: v(0, z), turn: 0 }));
    for (const side of [-1, 1]) {
      for (const [n, r, x, z, color] of [[6, 1.3, 2, 1.2, a], [4, 0.9, 1.6, -1.9, b]]) {
        ring(out, n, r, (at) => ({ kind: 'planter', color, turn: inward(at) }), v(side * x, z));
      }
    }
    return out;
  },
  /** A sundial: a flag in a ring of twelve hours, every third of them a clipped bush. */
  sundial([a, b]) {
    const out: Piece[] = [{ kind: 'flag', color: a, at: v(0, 0), turn: 0 }];
    ring(out, 12, 3.2, (at, i) => ({ kind: i % 3 ? 'stone' : 'topiary', color: i % 3 ? b : a, turn: inward(at) }));
    return out;
  },
  /** Gnomes marching through an arch behind their leader, between flags. */
  parade([a, b], rng) {
    const out: Piece[] = [{ kind: 'arch', color: a, at: v(0, 0), turn: 0 }];
    out.push({ kind: rng.pick(['snowman', 'scarecrow'] as const), color: b, at: v(0, 5.5), turn: 0 });
    for (let i = 0; i < 7; i++) out.push({ kind: 'gnome', color: i % 2 ? a : b, at: v(0, -5.2 + i * 1.5), turn: 0 });
    for (const x of [-2, 2]) for (const z of [-3.4, 0, 3.4]) out.push({ kind: 'flag', color: z ? b : a, at: v(x, z), turn: 0 });
    return out;
  },
  /** Rows of flowers, with a scarecrow in the middle and a gnome at both ends. */
  patch([a, b]) {
    const out: Piece[] = [{ kind: 'scarecrow', color: b, at: v(0, 0), turn: 0 }];
    for (const z of [-1.5, 0, 1.5]) {
      for (let i = -2; i <= 2; i++) if (i || z) out.push({ kind: 'planter', color: z ? a : b, at: v(i * 1.3, z), turn: 0 });
    }
    for (const x of [-3.9, 3.9]) out.push({ kind: 'gnome', color: a, at: v(x, 0), turn: 0 });
    return out;
  },
  /** Snowmen dancing in a circle, with lights around them. */
  dance([a, b]) {
    const out: Piece[] = [{ kind: 'flag', color: WHITE, at: v(0, 0), turn: 0 }];
    ring(out, 7, 2.6, (at, i) => ({ kind: 'snowman', color: i % 2 ? a : b, turn: inward(at) }));
    ring(out, 7, 4.3, (at) => ({ kind: 'lantern', color: a, turn: inward(at) }), v(0, 0), 0.5);
    return out;
  },
  /** Two rows of pinwheels in a wave, around a flag that shows the wind. */
  breeze([a, b]) {
    const out: Piece[] = [{ kind: 'flag', color: WHITE, at: v(0, 0), turn: 0 }];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const x = (i - 3.5) * 1.25;
        out.push({ kind: 'pinwheel', color: side > 0 ? a : b, at: v(x, side * 1.6 + Math.sin(x * 1.1) * 0.7), turn: 0 });
      }
    }
    return out;
  },
  /** Benches around a birdbath, with gnomes for company and flowers around it all. */
  picnic([a, b]) {
    const out: Piece[] = [{ kind: 'birdbath', color: a, at: v(0, 0), turn: 0 }];
    ring(out, 4, 2.2, (at) => ({ kind: 'bench', color: a, turn: inward(at) }));
    ring(out, 4, 2.7, (at) => ({ kind: 'gnome', color: b, turn: inward(at) }), v(0, 0), 0.5);
    ring(out, 8, 4.1, (at) => ({ kind: 'planter', color: b, turn: inward(at) }), v(0, 0), 0.5);
    return out;
  },
};
/** How many compositions and colours an artist likes. */
const FAVOURITES = 3;
const PALETTE = 3;

/** It thinks about making something this often (seconds)... */
const LOOK_EVERY = 8;
/** ...at one of so many places, this far around something people come to (meters), and at most this far away. */
const SITES = 8;
const SITE_FAR = 20;
const SITE_WALK = 90;
/** At least this part of the pieces must have room there. */
const FITS = 0.8;
/** It keeps this many coins, and starts (or goes on, once it ran out) with enough for so many coins of pieces. */
const RESERVE = 40;
const PURSE = 120;
/** With this many it does not wait until it has nothing else to do: art goes before coins. */
const INSPIRED = 250;
/** It takes a moment to look at each piece (seconds). A piece it cannot get to it skips after a while. */
const ADMIRE = 0.7;
const PATIENCE = 12;
/** A composition that is still not done after this long stays as it is. */
const TIRED = 600;
/** It stands this far from where a piece goes. */
const STAND = 1.7;

export class Decorator {
  /** What is still to be put down of what it is making, the next one first. */
  private todo: DecorOrder[] = [];
  /** Whether it is at it now, or does something else first. */
  private working = false;
  private lookAt: number;
  private pauseUntil = 0;
  private giveUpAt = 0;
  private tiredAt = 0;
  private readonly likes: string[];
  private readonly palette: number[];
  /** Whether it decorates (off: to measure what that does). */
  on = true;
  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
  ) {
    this.lookAt = brain.sim.time + rng.range(0, LOOK_EVERY);
    const some = <T>(all: T[], n: number) => {
      const left = [...all];
      return Array.from({ length: n }, () => left.splice(rng.int(0, left.length), 1)[0]);
    };
    this.likes = some(Object.keys(COMPOSITIONS), FAVOURITES);
    this.palette = some(DECOR_COLORS.map((_, i) => i), PALETTE);
  }

  private get sim(): Sim {
    return this.brain.sim;
  }
  private get me(): Player {
    return this.brain.player;
  }

  /** Whether it is in the middle of making something. */
  get busy(): boolean {
    return this.working;
  }

  /** How many it likes to have standing. */
  get wish(): number {
    const { personality } = this.brain;
    return isCreative(personality) ? Math.min(DECOR_MAX, Math.round(lean(DECOR_WISH, personality))) : 0;
  }

  /** Whether it decorates now. `free`: whether it can leave what it is doing; `idle`: whether it is between two things. */
  wants(free: boolean, idle: boolean): boolean {
    const { sim, me, todo } = this;
    if (!this.wish || !this.on) return false;
    if (!free) return (this.working = false);
    if (this.working) {
      if (todo.length && me.coins >= decorSpec(todo[0].kind).cost + RESERVE) return true;
      // Done, or out of coins: back to earning some.
      this.lookAt = sim.time + LOOK_EVERY;
      return (this.working = false);
    }
    if (!(idle || me.coins >= INSPIRED) || sim.time < this.lookAt) return false;
    this.lookAt = sim.time + LOOK_EVERY;
    if (todo.length && (sim.time > this.tiredAt || !within(todo[0].pos, me.pos, SITE_WALK))) this.todo = [];
    if (!this.todo.length && me.coins >= PURSE + RESERVE) this.plan();
    const rest = this.todo.reduce((sum, o) => sum + decorSpec(o.kind).cost, 0);
    if (!rest || me.coins < Math.min(rest, PURSE) + RESERVE) return false;
    this.pauseUntil = 0;
    this.giveUpAt = 0;
    return (this.working = true);
  }

  /** Thinks something up, and finds a place for it. */
  private plan() {
    const { sim, me, rng } = this;
    const room = this.wish - sim.decorCount(me);
    const [a, b] = rng.next() < 0.5 ? [this.palette[0], this.palette[1]] : [this.palette[1], this.palette[2]];
    const ideas = this.likes.map((k) => COMPOSITIONS[k]([a, b], rng)).filter((x) => x.length <= room);
    if (!ideas.length) return;
    const pieces = rng.pick(ideas);
    // Where people come by: the games, the shops, and wherever it is itself.
    const crowds = [me.pos, ...sim.fields.map((f) => f.arena.center), ...sim.shacks.map((s) => s.pos)].filter((c) => within(c, me.pos, SITE_WALK - SITE_FAR));
    let best: { orders: DecorOrder[]; score: number } | undefined;
    for (let i = 0; i < SITES; i++) {
      const c = sim.world.findLand(rng, rng.pick(crowds), 7, SITE_FAR);
      if (!sim.canGetTo(me, c)) continue;
      const turn = rng.range(0, TURN);
      const orders = pieces
        .map(({ kind, color, at, turn: t }) => ({
          kind,
          color,
          pos: onMap(add(c, turned(at, turn))),
          main: at === pieces[0].at,
          turn: t + turn,
        }))
        .filter((o) => !sim.decorSpotProblem(o.kind, o.pos, me));
      // What it is all about must fit, and it stays away from what others made.
      const fits = orders.length / pieces.length;
      if (fits < FITS || !orders[0].main || sim.decorNear(c, 9).length) continue;
      const score = fits - dist(c, me.pos) / 200;
      if (!best || score > best.score) best = { orders: orders.map(({ main: _main, ...o }) => o), score };
    }
    if (!best) return;
    this.todo = best.orders;
    this.tiredAt = sim.time + TIRED;
  }

  /** Puts down the next piece. Returns where it wants to walk to, if anywhere. */
  work(input: PlayerInput): Vec2 | null {
    const { sim, me, todo } = this;
    const o = todo[0];
    if (!o) return null;
    const far = dist(me.pos, o.pos);
    const near = decorSpec(o.kind).radius + 0.5;
    if (sim.time < this.pauseUntil) {
      input.face = heading(sub(o.pos, me.pos));
      return null;
    }
    this.giveUpAt ||= sim.time + PATIENCE + (1.5 * far) / WALK_SPEED;
    const skip = sim.time > this.giveUpAt || (far < 8 && sim.decorSpotProblem(o.kind, o.pos, me) !== null);
    if (!skip && (far > DECOR_REACH - 0.2 || far < near)) {
      // From the side it comes from; if it stands on the spot, a step back.
      const side = far > 0.1 ? norm(sub(me.pos, o.pos)) : v(1, 0);
      return onMap(add(o.pos, scale(side, STAND + 0.5)));
    }
    todo.shift();
    this.giveUpAt = 0;
    if (skip) return null;
    input.decorate = o;
    input.face = heading(sub(o.pos, me.pos));
    this.pauseUntil = sim.time + ADMIRE;
    // The next one is the closest, so it works its way around.
    if (todo.length) todo.unshift(todo.splice(todo.reduce((k, x, i) => (dist(x.pos, me.pos) < dist(todo[k].pos, me.pos) ? i : k), 0), 1)[0]);
    return null;
  }
}
