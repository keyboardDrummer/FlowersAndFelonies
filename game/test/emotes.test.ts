import { describe, expect, it } from 'vitest';
import { AIDirector, BLOOM_COMFORT, BOT_TYPES, BotType, INVITE_EVERY } from '../src/sim/ai';
import { CROWD_GRACE } from '../src/sim/manners';
import { Emote } from '../src/sim/emotes';
import { Rng, Vec2, add, dist, fromHeading, heading, norm, scale, sub, v, wrap } from '../src/sim/math';
import { makeSnapshot } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { BLOOM_RADIUS, Player, Sim, bloomPos, emptyInput } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const quiet = { mushrooms: 0, shootSpots: 0, ballFields: 0, heistSpots: 0, storms: 0, herds: 0, totems: { devil: 0, angel: 0, survival: 0, judge: 0 } };
const DT = 1 / 30;

/** What each bot showed or did to the human: emojis by kind, and stones that stunned. */
function watch(sim: Sim, me: Player) {
  const seen = { invite: 0, welcome: 0, angry: 0, stones: 0 };
  const was = new Map<number, number>();
  let seq = sim.events.at(-1)?.seq ?? 0;
  return {
    seen,
    look() {
      for (const p of sim.players) {
        if (p.emote && p.emote.until !== was.get(p.id)) seen[p.emote.kind as Emote]++;
        if (p.emote) was.set(p.id, p.emote.until);
      }
      for (const e of sim.events) if (e.seq > seq && e.type === 'stun' && e.involves[1] === me.id) seen.stones++;
      seq = sim.events.at(-1)?.seq ?? seq;
    },
  };
}

/** A bloom with some bots picking flowers, and a human who stands in it from the start or walks in, and stays. */
function crowd(types: BotType[], opts: { inside?: boolean; arm?: boolean; seconds?: number } = {}) {
  const sim = new Sim(new World(5, undefined, zoneOf('start')), 6, { ...quiet, blooms: 1 });
  const ai = new AIDirector(sim, 7);
  const rng = new Rng(8);
  const middle = () => bloomPos(sim.blooms[0], sim.time);
  const me = sim.addPlayer({ name: 'Me', color: 0, skills, isHuman: true, pos: sim.world.findLand(rng, middle(), opts.inside ? 0 : BLOOM_RADIUS + 3, opts.inside ? 5 : BLOOM_RADIUS + 8) });
  for (const [i, t] of types.entries()) {
    const p = sim.addPlayer({ name: `B${i}`, color: 0, skills, pos: sim.world.findLand(rng, middle(), 2, 10) });
    if (opts.arm) p.item = p.carried = 'axe';
    ai.add(p, BOT_TYPES[t]).only = 'hunt';
  }
  const w = watch(sim, me);
  let entered = -1;
  let first = -1;
  for (let t = 0; t < (opts.seconds ?? 30); t += DT) {
    const to = sub(middle(), me.pos);
    const d = Math.hypot(to.x, to.z);
    me.input = { ...emptyInput(), move: d > 6 ? norm(to) : v(0, 0), face: heading(to) };
    if (entered < 0 && d <= BLOOM_RADIUS) entered = sim.time;
    ai.update(DT);
    sim.step(DT);
    w.look();
    if (first < 0 && w.seen.angry + w.seen.stones > 0) first = sim.time;
  }
  return { ...w.seen, entered, first };
}
const five = (t: BotType): BotType[] => Array.from({ length: BLOOM_COMFORT }, () => t);

describe('a human who walks into a full bloom', () => {
  it('sees angry pack hunters, after a moment, and again while they stay', () => {
    const r = crowd(five('pack hunter'));
    expect(r.angry).toBeGreaterThan(BLOOM_COMFORT);
    expect(r.stones).toBe(0);
    expect(r.first - r.entered).toBeGreaterThanOrEqual(CROWD_GRACE - 0.3);
  });

  it('gets stones from lone wolves, not all at once', () => {
    const r = crowd(five('lone wolf'));
    expect(r.angry).toBe(0);
    expect(r.stones).toBeGreaterThan(0);
    expect(r.stones).toBeLessThanOrEqual(5);
  });

  it('gets angry looks from lone wolves without a slingshot at hand', () => {
    const r = crowd(five('lone wolf'), { arm: true });
    expect(r.angry).toBeGreaterThan(0);
    expect(r.stones).toBe(0);
  });

  it('is left in peace by the peaceful, when there is still room, and when they were there first', () => {
    const none = { angry: 0, stones: 0 };
    expect(crowd([...five('hermit'), ...five('socialite')])).toMatchObject(none);
    expect(crowd(['pack hunter', 'pack hunter', 'lone wolf', 'lone wolf'])).toMatchObject(none);
    expect(crowd([...five('pack hunter'), ...five('lone wolf')], { inside: true })).toMatchObject(none);
  });

  it('can be tried in a playtest', () => {
    const sim = new Sim(new World(11), 5);
    const { me, step } = startPlaytest('crowded', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    const w = watch(sim, me);
    for (let t = 0; t < 30; t += DT) {
      const to = sub(bloomPos(sim.blooms[0], sim.time), me.pos);
      me.input = { ...emptyInput(), move: norm(to), face: heading(to) };
      step(DT);
      sim.step(DT);
      w.look();
    }
    expect(w.seen.angry).toBeGreaterThan(0);
    expect(w.seen.stones).toBeGreaterThan(0);
  });
});

/** Socialites near a human who looks at them; the herd is far away. */
function hunt(bots: number, act: (me: Player, bots: Player[], invitedFor: number) => void, seconds: number) {
  const sim = new Sim(new World(5, undefined, zoneOf('start')), 6, { ...quiet, blooms: 0, herds: 1 });
  const ai = new AIDirector(sim, 7);
  const rng = new Rng(8);
  const at: Vec2 = sim.world.spawnPoint;
  const me = sim.addPlayer({ name: 'Me', color: 0, skills, isHuman: true, pos: { ...at } });
  const team = Array.from({ length: bots }, (_, i) => {
    const p = sim.addPlayer({ name: `B${i}`, color: 0, skills, pos: sim.world.findLand(rng, wrap(add(at, scale(fromHeading(0), 12))), 0, 3) });
    ai.add(p, BOT_TYPES.socialite);
    return p;
  });
  const w = watch(sim, me);
  let invitedAt = Infinity;
  let teamed = 0;
  let searched = false;
  for (let t = 0; t < seconds; t += DT) {
    me.input = { ...emptyInput(), face: heading(sub(team[0].pos, me.pos)) };
    act(me, team, sim.time - invitedAt);
    ai.update(DT);
    sim.step(DT);
    w.look();
    if (w.seen.invite && invitedAt === Infinity) invitedAt = sim.time;
    if (ai.teams.length) teamed += DT;
    if (ai.teams.some((x) => x.phase !== 'gather' && x.guests.has(me.id))) searched = true;
  }
  return { sim, me, ai, seen: w.seen, teamed, searched };
}
/** Walks along with the nearest bot. */
const follow = (me: Player, bots: Player[], invitedFor: number) => {
  const b = bots.reduce((x, y) => (dist(y.pos, me.pos) < dist(x.pos, me.pos) ? y : x));
  me.input.face = heading(sub(b.pos, me.pos));
  if (invitedFor > 0 && dist(b.pos, me.pos) > 2) me.input.move = norm(sub(b.pos, me.pos));
};

describe('socialites who want to hunt deer', () => {
  it('ask a human to come along, welcome them, and set off with them as the third', () => {
    const r = hunt(2, follow, 40);
    expect(r.seen.invite).toBeGreaterThan(0);
    expect(r.seen.welcome).toBe(1);
    expect(r.searched).toBe(true);
    expect(r.seen.angry + r.seen.stones).toBe(0);
  });

  it('do not wait long for someone who stays where they are, and do not nag', () => {
    const r = hunt(2, () => {}, INVITE_EVERY - 5);
    expect(r.seen.invite).toBe(1);
    expect(r.seen.welcome).toBe(0);
    expect(r.teamed).toBeLessThan(25);
  });

  it('do not ask someone who looks the other way', () => {
    // (Only for a moment: later one of them may walk into view.)
    const away = hunt(2, (me, bots) => (me.input.face = me.facing = heading(sub(me.pos, bots[0].pos))), 1);
    expect(away.seen.invite).toBe(0);
    const facing = hunt(2, (me, bots) => (me.input.face = me.facing = heading(sub(bots[0].pos, me.pos))), 1);
    expect(facing.seen.invite).toBe(1);
  });

  it('ask with a full-sized team too', () => {
    const r = hunt(3, follow, 30);
    expect(r.seen.invite).toBeGreaterThan(0);
    expect(r.seen.welcome).toBe(1);
  });
});

it('guests get the emoji with the rest of the player, and it goes away', () => {
  const sim = new Sim(new World(5), 6, { ...quiet, blooms: 0 });
  const p = sim.addPlayer({ name: 'B', color: 0, skills });
  p.input = { ...emptyInput(), emote: 'angry' };
  sim.step(DT);
  p.input = emptyInput();
  expect(JSON.stringify(makeSnapshot(sim))).toContain('"emote":{"kind":"angry"');
  for (let t = 0; t < 3.2; t += DT) sim.step(DT);
  expect(p.emote).toBeNull();
});
