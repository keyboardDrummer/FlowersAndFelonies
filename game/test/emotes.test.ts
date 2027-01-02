import { describe, expect, it } from 'vitest';
import {
  AIDirector,
  BLOOM_COMFORT,
  BOT_TYPES,
  BotType,
  INVITE_EVERY,
} from '../src/sim/ai';
import { CROWD_GRACE, WARNING_SECONDS } from '../src/sim/manners';
import { Emote } from '../src/sim/emotes';
import {
  add,
  dist,
  fromHeading,
  heading,
  norm,
  onMap,
  Rng,
  scale,
  sub,
  v,
  Vec2,
} from '../src/sim/math';
import { makeSnapshot } from '../src/net';
import { startPlaytest } from '../src/playtest';
import {
  BLOOM_RADIUS,
  BLOOM_SPEED,
  bloomPos,
  emptyInput,
  Player,
  Sim,
} from '../src/sim/sim';
import { Weapon } from '../src/sim/weapons';
import { World } from '../src/sim/world';
import { ZoneId, zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const quiet = { mushrooms: 0, shootSpots: 0, ballFields: 0, crowns: 0, storms: [], herds: 0, totems: { devil: 0, angel: 0, thief: 0, survival: 0, judge: 0 } };
const DT = 1 / 30;

/** What each bot showed or did to the human: emojis by kind, and stones that stunned. */
function watch(sim: Sim, me: Player) {
  const seen = { deer: 0, ball: 0, welcome: 0, angry: 0, stones: 0 };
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
function crowd(types: BotType[], opts: { inside?: boolean; arm?: Weapon; seconds?: number; seed?: number; zone?: ZoneId } = {}) {
  const seed = opts.seed ?? 5;
  const sim = new Sim(new World(seed, undefined, zoneOf(opts.zone ?? 'average')), seed + 1, { ...quiet, blooms: 1 });
  const ai = new AIDirector(sim, 7);
  const rng = new Rng(8);
  const middle = () => bloomPos(sim.blooms[0], sim.time);
  const me = sim.addPlayer({ name: 'Me', color: 0, skills, isHuman: true, pos: sim.world.findLand(rng, middle(), opts.inside ? 0 : BLOOM_RADIUS + 3, opts.inside ? 5 : BLOOM_RADIUS + 8) });
  for (const [i, t] of types.entries()) {
    const p = sim.addPlayer({ name: `B${i}`, color: 0, skills, pos: sim.world.findLand(rng, middle(), 2, 10) });
    if (opts.arm) p.item = p.carried = opts.arm;
    ai.add(p, BOT_TYPES[t]).only = 'hunt';
  }
  const w = watch(sim, me);
  let entered = -1;
  let first = -1;
  let told = -1;
  let reason: typeof me.unwelcome = null;
  let hit = -1;
  let deathReason: typeof me.unwelcome = null;
  for (let t = 0; t < (opts.seconds ?? 30); t += DT) {
    const to = sub(middle(), me.pos);
    const d = Math.hypot(to.x, to.z);
    me.input = { ...emptyInput(), move: d > 6 ? norm(to) : v(0, 0), face: heading(to) };
    if (entered < 0 && d <= BLOOM_RADIUS) entered = sim.time;
    ai.update(DT);
    sim.step(DT);
    w.look();
    if (first < 0 && w.seen.angry + w.seen.stones > 0) first = sim.time;
    if (told < 0 && me.unwelcome) told = sim.time;
    reason ??= me.unwelcome;
    if (hit < 0 && (w.seen.stones || me.ghost)) hit = sim.time;
    if (me.ghost) deathReason = me.unwelcome;
  }
  const bots = sim.players.filter((p) => p !== me);
  return { ...w.seen, entered, first, told, hit, deathReason, killedBy: me.killedBy, reason, deaths: me.stats.deaths, others: bots.reduce((n, p) => n + p.stats.deaths, 0) };
}
const full = (t: BotType): BotType[] => Array.from({ length: BLOOM_COMFORT }, () => t);

describe('a human who walks into a full bloom', () => {
  it('sees angry pack hunters, after a moment, and again while they stay', () => {
    const r = crowd(full('pack hunter'));
    expect(r.angry).toBeGreaterThan(BLOOM_COMFORT);
    expect(r.stones).toBe(0);
    expect(r.first - r.entered).toBeGreaterThanOrEqual(CROWD_GRACE - 0.3);
  });

  it('gets stones from lone wolves, not all at once', () => {
    const r = crowd(full('lone wolf'));
    // Warned first, with the time to leave.
    expect(r.angry).toBeGreaterThan(0);
    expect(r.told).toBeGreaterThan(0);
    expect(r.hit - r.told).toBeGreaterThanOrEqual(WARNING_SECONDS - 0.3);
    expect(r.stones).toBeGreaterThan(0);
    expect(r.stones).toBeLessThanOrEqual(5);
  });

  it('is killed by lone wolves with a weapon, who hold back when others are in the way', () => {
    for (const arm of ['axe', 'spear', 'crossbow'] as const) {
      // Averaged over some games: how many walk into a swing under way is largely luck.
      const games = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => crowd(full('lone wolf'), { arm, seed }));
      const mean = (of: (r: (typeof games)[0]) => number) => games.reduce((n, r) => n + of(r), 0) / games.length;
      expect(mean((r) => r.angry), arm).toBeGreaterThan(0);
      expect(mean((r) => r.stones), arm).toBe(0);
      expect(mean((r) => r.deaths), arm).toBeGreaterThan(0.5);
      expect(mean((r) => r.others), arm).toBeLessThanOrEqual(1.25);
    }
  });

  it('is told what the anger is about, and as a ghost what they were killed for', () => {
    expect(crowd(full('pack hunter')).reason).toEqual({ place: 'bloom', hunters: [] });
    const killed = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => crowd(full('lone wolf'), { arm: 'axe', seed })).filter((r) => r.deaths);
    expect(killed.length).toBeGreaterThan(0);
    for (const r of killed) expect(r.hit - r.told).toBeGreaterThanOrEqual(WARNING_SECONDS - 0.3);
    // (One can also walk into a swing meant for nobody.)
    expect(killed.some((r) => r.deathReason?.place === 'bloom' && r.deathReason.hunters.includes(r.killedBy!))).toBe(true);
    expect(crowd(full('pack hunter'), { inside: true }).told).toBe(-1);
  });

  it('is not killed in the start zone: stones again and again while they stay, and only anger from those with another weapon', () => {
    const slings = crowd(full('lone wolf'), { zone: 'start' });
    expect(slings.stones).toBeGreaterThan(2);
    expect(slings.deaths).toBe(0);
    for (const arm of ['axe', 'spear', 'crossbow'] as const)
      for (const seed of [1, 2, 3, 4]) {
        const r = crowd(full('lone wolf'), { zone: 'start', arm, seed });
        expect(r, `${arm} ${seed}`).toMatchObject({ stones: 0, deaths: 0, others: 0 });
        expect(r.angry, `${arm} ${seed}`).toBeGreaterThan(0);
      }
  });

  it('is not killed by a lone wolf with a shield, by armed pack hunters, or when they were there first', () => {
    expect(crowd(full('lone wolf'), { arm: 'shield' })).toMatchObject({ stones: 0, deaths: 0 });
    expect(crowd(full('pack hunter'), { arm: 'axe' }).deaths).toBe(0);
    expect(crowd(full('lone wolf'), { arm: 'axe', inside: true })).toMatchObject({ angry: 0, deaths: 0 });
  });

  it('is left in peace by the peaceful, when there is still room, and when they were there first', () => {
    const none = { angry: 0, stones: 0 };
    expect(crowd([...full('hermit'), ...full('socialite')])).toMatchObject(none);
    expect(crowd(['pack hunter', 'pack hunter', 'lone wolf'])).toMatchObject(none);
    expect(crowd([...full('pack hunter'), ...full('lone wolf')], { inside: true })).toMatchObject(none);
  });

  it('is noticed whichever way the bloom travels, and also where it overlaps another game', () => {
    for (let i = 0; i < 12; i++) {
      const sim = new Sim(new World(5, undefined, zoneOf('start')), 6, { ...quiet, blooms: 1, ballFields: 1 });
      const ai = new AIDirector(sim, 7);
      const b = sim.blooms[0];
      const c = { ...bloomPos(b, sim.time) };
      // The bloom comes straight at them, half the time over a keep-up field.
      const dir = fromHeading((i * Math.PI) / 6);
      Object.assign(b, { from: c, to: onMap(add(c, scale(dir, 60))), leftAt: sim.time, arrivesAt: sim.time + 60 / BLOOM_SPEED });
      sim.fields[0].arena.center = onMap(add(c, scale(dir, i % 2 ? 15 : 100)));
      const me = sim.addPlayer({ name: 'Me', color: 0, skills, isHuman: true, pos: onMap(add(c, scale(dir, BLOOM_RADIUS + 3 + i * 0.13))) });
      const bots = full('pack hunter').map((t, k) => {
        const p = sim.addPlayer({ name: `B${k}`, color: 0, skills, pos: onMap(add(c, scale(fromHeading(k), 3))) });
        ai.add(p, BOT_TYPES[t]).only = 'hunt';
        return p;
      });
      const w = watch(sim, me);
      for (let t = 0; t < 8; t += DT) {
        ai.update(DT);
        // Everyone is put where they should be, so that only the edge and the walking count.
        const at = bloomPos(b, sim.time);
        bots.forEach((p, k) => (p.pos = onMap(add(at, scale(fromHeading(k), 3)))));
        const in_ = dist(me.pos, at) > 12 ? scale(dir, -4 * DT) : v(0, 0);
        me.pos = onMap(add(me.pos, in_));
        me.facing = heading(sub(at, me.pos));
        me.input = { ...emptyInput(), face: me.facing };
        sim.step(DT);
        w.look();
      }
      expect(w.seen.angry, `run ${i}`).toBeGreaterThan(0);
    }
  });

  it('can be tried in a playtest', () => {
    const sim = new Sim(new World(11), 5);
    const { me, step } = startPlaytest('crowded', sim, { humanName: 'Me', humanSkills: skills, humanTag: null });
    const at = bloomPos(sim.blooms[0], sim.time);
    expect(dist(me.pos, at)).toBeGreaterThan(BLOOM_RADIUS);
    expect(sim.players.filter((p) => p !== me && dist(p.pos, at) < BLOOM_RADIUS).length).toBeGreaterThanOrEqual(BLOOM_COMFORT);
    for (let t = 0; t < 5; t += DT) {
      step(DT);
      sim.step(DT);
    }
  });
});

/** Socialites near a human who looks at them; the herd is far away. */
function hunt(bots: number, act: (me: Player, bots: Player[], invitedFor: number) => void, seconds: number, armed: 'bot' | 'me' | 'nobody' = 'bot') {
  const sim = new Sim(new World(3, undefined, zoneOf('start')), 6, { ...quiet, blooms: 0, herds: 1 });
  const ai = new AIDirector(sim, 7);
  const rng = new Rng(8);
  const at: Vec2 = sim.world.spawnPoint;
  const me = sim.addPlayer({ name: 'Me', color: 0, skills, isHuman: true, pos: { ...at } });
  const team = Array.from({ length: bots }, (_, i) => {
    const p = sim.addPlayer({ name: `B${i}`, color: 0, skills, pos: sim.world.findLand(rng, onMap(add(at, scale(fromHeading(0), 12))), 0, 3) });
    if (armed === 'bot' && !i) p.item = p.carried = 'bow';
    ai.add(p, BOT_TYPES.socialite);
    return p;
  });
  if (armed === 'me') me.item = me.carried = 'bow';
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
    if (w.seen.deer && invitedAt === Infinity) invitedAt = sim.time;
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
    expect(r.seen.deer).toBeGreaterThan(0);
    expect(r.seen.welcome).toBe(1);
    expect(r.searched).toBe(true);
    expect(r.seen.angry + r.seen.stones).toBe(0);
  });

  it('need a bow or a blade among them: a human who has one will do, one without is not asked', () => {
    for (const n of [2, 3]) {
      const r = hunt(n, follow, 40, 'me');
      expect(r.seen, `${n} bots`).toMatchObject({ welcome: 1 });
      expect(r.searched, `${n} bots`).toBe(true);
      expect(hunt(n, follow, 20, 'nobody').seen.deer, `${n} bots`).toBe(0);
    }
  });

  it('do not wait long for someone who stays where they are, and do not nag', () => {
    const r = hunt(2, () => {}, INVITE_EVERY - 5);
    expect(r.seen.deer).toBe(1);
    expect(r.seen.welcome).toBe(0);
    expect(r.teamed).toBeLessThan(25);
  });

  it('do not ask someone who looks the other way', () => {
    // (Only for a moment: later one of them may walk into view.)
    const away = hunt(2, (me, bots) => (me.input.face = me.facing = heading(sub(me.pos, bots[0].pos))), 1);
    expect(away.seen.deer).toBe(0);
    const facing = hunt(2, (me, bots) => (me.input.face = me.facing = heading(sub(bots[0].pos, me.pos))), 1);
    expect(facing.seen.deer).toBe(1);
  });

  it('ask with a full-sized team too', () => {
    const r = hunt(3, follow, 30);
    expect(r.seen.deer).toBeGreaterThan(0);
    expect(r.seen.welcome).toBe(1);
  });
});

describe('a socialite alone at a keep-up field', () => {
  /** A human some way off the field who looks at the bot; comes over when invited, or does not. */
  function field(type: BotType, opts: { comes?: boolean; mates?: number; seconds?: number }) {
    const sim = new Sim(new World(5, undefined, zoneOf('start')), 6, { ...quiet, blooms: 0, ballFields: 1 });
    const ai = new AIDirector(sim, 7);
    const rng = new Rng(8);
    const f = sim.fields[0];
    const c = { ...f.arena.center };
    const me = sim.addPlayer({ name: 'Me', color: 0, skills, isHuman: true, pos: sim.world.findLand(rng, c, f.arena.radius + 6, f.arena.radius + 9) });
    for (let i = 0; i <= (opts.mates ?? 0); i++) {
      const p = sim.addPlayer({ name: `B${i}`, color: 0, skills, pos: sim.world.findLand(rng, c, 2, 5) });
      ai.add(p, BOT_TYPES[type]).goal = { kind: 'ball', field: f };
    }
    const bot = ai.brains[0];
    const w = watch(sim, me);
    let served = false;
    let waited = 0;
    for (let t = 0; t < (opts.seconds ?? 30); t += DT) {
      const to = sub(c, me.pos);
      const d = Math.hypot(to.x, to.z);
      me.input = { ...emptyInput(), face: heading(sub(bot.player.pos, me.pos)), move: opts.comes && w.seen.ball && d > 5 ? norm(to) : v(0, 0) };
      if (!t) me.facing = me.input.face!;
      ai.update(DT);
      sim.step(DT);
      w.look();
      if (f.balls.length) served = true;
      if (bot.askedToPlay) waited += DT;
    }
    return { ...w.seen, served, waited };
  }

  it('invites a human, welcomes them, and gets a ball', () => {
    expect(field('socialite', { comes: true })).toMatchObject({ ball: 1, welcome: 1, served: true });
  });

  it('waits a while for someone who does not come, and does not nag', () => {
    const r = field('socialite', { seconds: INVITE_EVERY - 5 });
    expect(r).toMatchObject({ ball: 1, welcome: 0, served: false });
    expect(r.waited).toBeGreaterThan(15);
    expect(r.waited).toBeLessThan(25);
  });

  it('does not invite when there are enough to play, and other bots never do', () => {
    expect(field('socialite', { mates: 1 }).ball).toBe(0);
    for (const t of ['hermit', 'pack hunter', 'lone wolf'] as BotType[]) expect(field(t, {}).ball).toBe(0);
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
