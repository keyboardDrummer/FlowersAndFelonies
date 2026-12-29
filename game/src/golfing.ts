/** Golf at the keyboard: hold to swing back at your ball, let go to hit it. And what the screen says about it (see sim/rules/golf.ts). */
import { escapeHtml } from './buildings/format';
import type { WorldView } from './render/view';
import { dist, Vec2, within } from './sim/math';
import {
  chargeAt,
  GOLF_HOLES,
  GOLF_LAST_CALL,
  GOLF_LOFT_MAX,
  GolfCourse,
  GolfShot,
  Player,
  PlayerInput,
  Sim,
} from './sim/sim';

/** The camera's usual tilt gives a shot this high (radians). Look up for a higher one, down at the ball for a putt. */
const USUAL_PITCH = 0.42;
const USUAL_LOFT = 0.65;
/** Tilted down further than this it is a putt. */
export const PUTT_PITCH = 0.85;

/** How high the ball goes for a tilt of the camera. */
export function loftAt(pitch: number): number {
  if (pitch > PUTT_PITCH) return 0;
  const up = USUAL_PITCH - pitch;
  return Math.max(0.2, Math.min(GOLF_LOFT_MAX, USUAL_LOFT + up * (up > 0 ? 0.75 : 1)));
}

/** Turns the attack button into a swing while you are at your ball, also for the slower road to the host: the swing is timed here. */
export class Swing {
  private held: number | null = null;
  /** The shot as it would go now, while swinging back; else null. */
  shot: GolfShot | null = null;

  /** Takes the attack button out of the input while it is used to swing. One call per step of the game. */
  apply(sim: Sim, me: Player, view: WorldView | null, i: PlayerInput, step: number): PlayerInput {
    const ball = view && sim.hittableBall(me);
    if (!ball || i.block) {
      this.held = this.shot = null;
      return i;
    }
    const rest: PlayerInput = { ...i, use: false, hold: false };
    // (A swing at a ball that just left: the button must come up first.)
    if (this.held === null && !i.use) return rest;
    if (this.held === null && me.action) return rest;
    this.held = this.held === null ? 0 : this.held + step;
    const shot = { power: chargeAt(this.held), loft: loftAt(view.cameraPitch), aim: view.cameraYaw };
    if (i.hold) {
      this.shot = shot;
      return { ...rest, golfCharge: { power: shot.power, loft: shot.loft } };
    }
    this.held = this.shot = null;
    return { ...rest, golfCharge: { power: shot.power, loft: shot.loft }, golfHit: shot };
  }
}

// ---- what the screen says ----------------------------------------------------------

const GOLF_CSS = '#9be34b';
const place = (n: number) => ['1st', '2nd', '3rd'][n] ?? `${n + 1}th`;
const strokes = (n: number) => `${n} stroke${n === 1 ? '' : 's'}`;
/** The club you would play with this shot. */
const clubFor = (loft: number) => (loft === 0 ? 'Putt' : loft < 0.45 ? 'Low drive' : loft < 0.85 ? 'Drive' : 'High lob');

/** The hole you play, or whose tee or flag you are at. */
export function golfNear(sim: Sim, me: Player): GolfCourse | undefined {
  const ball = sim.golfBallOf(me);
  return (ball && sim.courseOf(ball)) ?? sim.golfCourses.find((c) => within(me.pos, c.tee, 12) || within(me.pos, c.flag, 12));
}

/** The signs over the tee and the flag: without them it is easy to wait at the wrong one. */
export function golfSigns(sim: Sim, me: Player, c: GolfCourse): { tee: string; flag: string } {
  const joins = !me.ghost && c.endsAt === null && sim.golfBallOf(me)?.course !== c.id;
  const starts = c.phase === 'countdown' ? ` · tee-off in ${Math.max(0, Math.ceil(c.startAt - sim.time))} s` : '';
  return { tee: `<b>Golf: start</b>${joins ? ' · <kbd>E</kbd> for a ball' : ''}${starts}`, flag: '<b>Golf: finish</b>' };
}

/** The status line of a hole. */
export function golfStatus(sim: Sim, me: Player, c: GolfCourse): string {
  const say = (...parts: (string | false)[]) => [`<b class="golf">Golf</b> hole ${c.hole} of ${GOLF_HOLES}`, ...parts].filter(Boolean).join(' · ');
  const pays = sim.payAt(c.flag).golf;
  const ball = sim.golfBallOf(me);
  const mine = c.finished.find((f) => f.player === me.id);
  const left = (t: number) => Math.max(0, Math.ceil(t - sim.time));
  // At the flag without a ball: this is not where you join.
  if (!ball && !mine && c.endsAt === null && !within(me.pos, c.tee, 12)) return say(`<b>this is the finish</b>: get a ball at the start, ${Math.round(dist(me.pos, c.tee))} m away`);
  if (c.phase === 'open') return say(`flag at ${Math.round(dist(c.tee, c.flag))} m`, `first in the hole wins <b>◉&nbsp;${pays[0]}</b>`);
  if (c.phase === 'countdown') return say(`tee-off in <b>${left(c.startAt)} s</b>`, ball ? 'turn to the red light' : '<b class="warn">get a ball first</b>: <kbd>E</kbd> at the post');
  const ends = c.endsAt !== null && `<b class="warn">${left(c.endsAt)} s</b> left`;
  if (mine) return say(`you were <b>${place(c.finished.indexOf(mine))}</b>: <b>+${mine.pay}</b>`, ends);
  if (!ball) return say(ends || 'you can still join: <kbd>E</kbd> at the post');
  const next = `next one in wins <b>◉&nbsp;${pays[Math.min(c.finished.length, pays.length - 1)]}</b>`;
  return say(ends, ball.state === 'lost' ? '<span class="warn">your ball is gone: it comes back</span>' : 'hit your ball to the flag', next);
}

/** What E or the attack button does for a golfer here, if anything. */
export function golfPrompt(sim: Sim, me: Player, shot: GolfShot | null): string {
  const tee = sim.teeFor(me);
  if (tee) return '<kbd>E</kbd>: get a golf ball';
  const ball = sim.hittableBall(me);
  if (!ball) return '';
  return shot
    ? `${clubFor(shot.loft)} · let go to hit · right click: stop`
    : 'Hold <kbd>F</kbd>/click to swing, let go to hit · look up: higher · look down: putt';
}

/** The ways to your ball and to the flag, or to the start when you are at a hole without a ball, for the compass. */
export function golfWays(sim: Sim, me: Player): { pos: Vec2; color: string; text: string }[] {
  const ball = sim.golfBallOf(me);
  const c = ball && sim.courseOf(ball);
  if (me.ghost) return [];
  if (!c) {
    const near = golfNear(sim, me);
    if (!near || near.endsAt !== null || sim.teeFor(me) === near) return [];
    return [{ pos: near.tee, color: GOLF_CSS, text: `Start: get a ball here · ${Math.round(dist(me.pos, near.tee))} m` }];
  }
  const ways = [{ pos: c.flag, color: '#ff5b4f', text: `Flag · ${Math.round(dist(ball.state === 'still' ? ball.pos : me.pos, c.flag))} m${ball.state === 'still' ? ' from your ball' : ''}` }];
  if ((ball.state === 'still' || ball.state === 'moving') && !within(me.pos, ball.pos, 3)) ways.unshift({ pos: ball.pos, color: GOLF_CSS, text: `Your ball · ${Math.round(dist(me.pos, ball.pos))} m` });
  return ways;
}

/** A banner for what just happened in golf, or null. */
export function golfBanner(sim: Sim, me: Player, e: { type: string; text: string; involves: number[] }): { html: string; bad?: boolean } | null {
  const mine = e.involves[0] === me.id;
  if (e.type === 'golfLost' && mine) return { html: 'Your ball is gone<br><small>It comes back where you hit it from</small>', bad: true };
  if (e.type === 'golfOut' && mine) return { html: 'Your golf ball was taken away<br><small>You left it alone for too long</small>', bad: true };
  if (e.type !== 'golfIn') return null;
  const c = sim.golfCourses.find((x) => x.finished.some((f) => f.player === e.involves[0]));
  const at = c?.finished.findIndex((f) => f.player === e.involves[0]) ?? -1;
  if (!c || at < 0) return null;
  const f = c.finished[at];
  if (mine) return { html: `In the hole! You are ${place(at)}<br><small>${strokes(f.strokes)} · +${f.pay} coins</small>` };
  if (at === 0 && sim.golfBallOf(me)?.course === c.id) return { html: `${escapeHtml(f.name)} is in first<br><small>${GOLF_LAST_CALL} seconds to get yours in</small>`, bad: true };
  return null;
}

/** How far you swung back: a bar next to the middle of the screen. */
export class PowerBar {
  private readonly root = document.createElement('div');
  private readonly fill = document.createElement('i');

  constructor() {
    this.root.className = 'golf-power';
    this.root.append(this.fill);
    document.body.append(this.root);
  }

  show(shot: GolfShot | null) {
    this.root.style.display = shot ? 'block' : 'none';
    if (!shot) return;
    this.fill.style.height = `${Math.round(shot.power * 100)}%`;
    this.fill.style.background = shot.power > 0.97 ? '#fff' : `hsl(${Math.round(100 - shot.power * 100)} 85% 55%)`;
  }
}

/** Where golf is on the map: the tee (and whether you can still join there), the flag (joined by a line) and your own ball. Nobody else's: those would show where they are. */
export function golfOnMap(sim: Sim, me: Player): { tee: Vec2; flag: Vec2; ball: Vec2 | null; open: boolean }[] {
  return sim.golfCourses.map((c) => {
    const b = sim.golfBalls.find((x) => x.owner === me.id && x.course === c.id && (x.state === 'still' || x.state === 'moving'));
    return { tee: c.tee, flag: c.flag, ball: b?.pos ?? null, open: c.endsAt === null };
  });
}
