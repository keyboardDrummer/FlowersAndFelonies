import { describe, expect, it } from 'vitest';
import { friendTag } from '../src/friends';
import { makeSnapshot } from '../src/net';
import { AIDirector } from '../src/sim/ai';
import { add, dist, v } from '../src/sim/math';
import { populate } from '../src/sim/roster';
import {
  BLOOM_COMPASS_SECONDS,
  BLOOM_RITUAL_SECONDS,
  FLOWER_GUIDE_SECONDS,
  FLOWER_RITUAL_SECONDS,
  COMPASS_RITUAL_SECONDS,
  DEVIL_COMPASS_SECONDS,
  DEVIL_RITUAL_SECONDS,
  DEVIL_WARN_RANGE,
  DUEL_COMPASS_SECONDS,
  DUEL_RITUAL_SECONDS,
  DUEL_SECONDS,
  DUEL_STAKE,
  CATAPULT_LEASH,
  PRESTIGE_PER_KILL,
  Player,
  Sim,
  SWORD_WINDUP,
  bloomPos,
  emptyInput,
} from '../src/sim/sim';
import { SENSE_COST, senseMax } from '../src/sim/skills';
import { SHACK_RANGE } from '../src/sim/shacks';
import { World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
const CODE_A = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const CODE_B = '9c858901-8a57-4791-81fe-4c455b099bc9';
const CODE_C = '00000000-0000-4000-8000-000000000000';

function setup() {
  const sim = new Sim(world, 5);
  const a = sim.addPlayer({ name: 'Ann', color: 0, skills: build, isHuman: true, tag: friendTag(CODE_A) });
  const b = sim.addPlayer({ name: 'Bea', color: 0, skills: build, isHuman: true, tag: friendTag(CODE_B), pos: add(a.pos, v(0, 100)) });
  const c = sim.addPlayer({ name: 'Cy', color: 0, skills: build, isHuman: true, tag: friendTag(CODE_C), pos: add(a.pos, v(100, 0)) });
  return { sim, a, b, c };
}

function press(sim: Sim, p: Player, input: Partial<Player['input']>) {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
}

function wait(sim: Sim, seconds: number) {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
}

/** Performs the duel ritual standing still, open to anyone or limited to these friend tags. */
function callDuel(sim: Sim, p: Player, friends?: string[]) {
  press(sim, p, { ritual: 'duel', ...(friends ? { duelFriends: friends } : {}) });
  wait(sim, DUEL_RITUAL_SECONDS + 0.1);
}

/** Puts a in front of b, facing b, and strikes until the sword lands. */
function cutDown(sim: Sim, a: Player, b: Player) {
  a.pos = add(b.pos, v(0, -1.5));
  const aim = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
  a.facing = aim;
  wait(sim, 0.4); // the sword is ready a moment after it is handed out
  press(sim, a, { use: true, aim });
  wait(sim, SWORD_WINDUP + 0.1);
}

describe('rituals', () => {
  it('the duel ritual takes keeping still, and then you look for a duel', () => {
    const { sim, a } = setup();
    press(sim, a, { ritual: 'duel' });
    expect(a.ritual?.kind).toBe('duel');
    wait(sim, DUEL_RITUAL_SECONDS / 2);
    expect(sim.ritualProgress(a)).toBeGreaterThan(0.4);
    expect(a.duelSeek).toBeNull();
    wait(sim, DUEL_RITUAL_SECONDS / 2 + 0.1);
    expect(a.ritual).toBeNull();
    expect(a.duelSeek).toEqual({ friendsOnly: false, since: expect.any(Number) });
  });

  it('moving breaks the ritual off', () => {
    const { sim, a } = setup();
    press(sim, a, { ritual: 'duel' });
    wait(sim, 1);
    press(sim, a, { move: v(1, 0) });
    expect(a.ritual).toBeNull();
    wait(sim, DUEL_RITUAL_SECONDS);
    expect(a.duelSeek).toBeNull();
  });

  it('a quest is no matter: you can call for a duel during one, and stop leaves the pool', () => {
    const { sim, a } = setup();
    a.quest = { kind: 'devil', until: sim.time + 60, count: 0 };
    callDuel(sim, a);
    expect(a.quest?.kind).toBe('devil');
    expect(a.duelSeek).not.toBeNull();
    press(sim, a, { ritual: 'stop' });
    expect(a.duelSeek).toBeNull();
  });

  it('a ritual costs Sixth sense, paid up front, and needs enough of it', () => {
    const { sim, a } = setup();
    press(sim, a, { ritual: 'duel' });
    expect(a.senseEnergy).toBeCloseTo(senseMax(a.skills) - SENSE_COST.duel, 1);
    // Broken off: the Sixth sense is spent all the same.
    press(sim, a, { move: v(1, 0) });
    expect(a.ritual).toBeNull();
    expect(a.senseEnergy).toBeLessThan(senseMax(a.skills) - SENSE_COST.duel + 0.1);
    a.senseEnergy = SENSE_COST.duel - 0.5;
    press(sim, a, { ritual: 'duel' });
    expect(a.ritual).toBeNull();
  });

  it('the compass ritual costs Sixth sense too', () => {
    const { sim, a, b } = setup();
    callDuel(sim, a);
    callDuel(sim, b);
    a.senseEnergy = SENSE_COST.compass - 0.5;
    press(sim, a, { ritual: 'compass' });
    expect(a.ritual).toBeNull();
    a.senseEnergy = SENSE_COST.compass + 1;
    press(sim, a, { ritual: 'compass' });
    expect(a.ritual?.kind).toBe('compass');
    expect(a.senseEnergy).toBeCloseTo(1, 1);
  });

  it('the compass ritual only works during a duel', () => {
    const { sim, a } = setup();
    press(sim, a, { ritual: 'compass' });
    expect(a.ritual).toBeNull();
  });
});

describe('duels', () => {
  it('two players who look for a duel are matched, wherever they are, and both get a sword', () => {
    const { sim, a, b } = setup();
    callDuel(sim, a);
    expect(a.duel).toBeNull();
    callDuel(sim, b);
    expect(a.duel?.foe).toBe(b.id);
    expect(b.duel?.foe).toBe(a.id);
    expect(a.quest).toBeNull(); // a duel is no quest
    expect(sim.duelFoe(a)).toBe(b);
    expect(sim.duelFoe(b)).toBe(a);
    expect(a.item).toBe('sword');
    expect(b.item).toBe('sword');
    expect(a.duelSeek).toBeNull();
    expect(a.duel!.until - sim.time).toBeCloseTo(DUEL_SECONDS, 0);
  });

  it('whoever kills the other takes the stake from them: zero sum, coins untouched', () => {
    const { sim, a, b } = setup();
    a.prestige = 500;
    b.prestige = 500;
    const coins = [a.coins, b.coins];
    callDuel(sim, a);
    callDuel(sim, b);
    cutDown(sim, a, b);
    expect(b.ghost).toBe(true);
    expect(a.prestige).toBe(500 + DUEL_STAKE);
    expect(b.prestige).toBe(500 - DUEL_STAKE);
    expect([a.coins, b.coins]).toEqual(coins);
    expect(a.duel).toBeNull();
    expect(a.item).toBe(a.carried); // back to what they carried before
  });

  it('a kill by someone else ends the duel and nobody pays', () => {
    const { sim, a, b, c } = setup();
    callDuel(sim, a);
    callDuel(sim, b);
    c.item = 'sword';
    c.quest = { kind: 'devil', until: sim.time + 60, count: 0 };
    cutDown(sim, c, b);
    expect(b.ghost).toBe(true);
    expect(a.duel).toBeNull();
    expect(a.item).toBe(a.carried);
    expect(a.prestige).toBe(0);
    expect(b.prestige).toBe(0);
  });

  it('you duel with the weapon you carry, and still hold it afterwards; empty-handed, you are lent a sword', () => {
    const { sim, a, b } = setup();
    a.carried = a.item = 'longbow';
    callDuel(sim, a);
    callDuel(sim, b);
    expect(a.duel?.foe).toBe(b.id);
    expect(a.item).toBe('longbow');
    expect(b.item).toBe('sword');
    expect(b.carried).toBeNull();
    wait(sim, DUEL_SECONDS + 1);
    expect(a.item).toBe('longbow');
    expect(b.item).toBeNull();
  });

  it('a catapult held outside any pigeon shoot goes back to your weapon once the duel starts', () => {
    const { sim, a, b } = setup();
    a.carried = 'spear';
    a.item = 'catapult';
    callDuel(sim, a);
    callDuel(sim, b);
    expect(a.item).toBe('spear');
  });

  it('a weapon bought during a duel is the one you fight with', () => {
    const { sim, a, b } = setup();
    a.carried = a.item = 'sword';
    callDuel(sim, a);
    callDuel(sim, b);
    const bowyer = sim.placeShack('ranged', sim.findTotemSpot(), 0);
    const smithy = sim.placeShack('melee', sim.findTotemSpot(), 0);
    a.pos = add(bowyer.pos, v(0, SHACK_RANGE - 1));
    a.coins = 500;
    press(sim, a, { arm: 'longbow' });
    expect(a.item).toBe('longbow');
    // Lent a sword, you keep it until the duel is over.
    b.pos = add(smithy.pos, v(0, SHACK_RANGE - 1));
    b.coins = 500;
    press(sim, b, { arm: 'spear' });
    expect(b.item).toBe('sword');
    wait(sim, DUEL_SECONDS + 1);
    expect(b.item).toBe('spear');
  });

  it('when time runs out nobody wins', () => {
    const { sim, a, b } = setup();
    callDuel(sim, a);
    callDuel(sim, b);
    wait(sim, DUEL_SECONDS + 1);
    expect(a.duel).toBeNull();
    expect(b.duel).toBeNull();
    expect(a.prestige).toBe(0);
    expect(b.prestige).toBe(0);
  });

  it('the compass ritual points to the opponent, very briefly', () => {
    const { sim, a, b } = setup();
    callDuel(sim, a);
    callDuel(sim, b);
    // The duel starts with a first glimpse, which soon fades.
    expect(sim.foeCompass(a)).toBe(b);
    wait(sim, DUEL_COMPASS_SECONDS + 0.1);
    expect(sim.foeCompass(a)).toBeUndefined();
    press(sim, a, { ritual: 'compass' });
    wait(sim, COMPASS_RITUAL_SECONDS + 0.1);
    expect(sim.foeCompass(a)).toBe(b);
    wait(sim, DUEL_COMPASS_SECONDS);
    expect(sim.foeCompass(a)).toBeUndefined();
  });

  it('friends only: no match with a stranger, but with a friend', () => {
    const { sim, a, b, c } = setup();
    callDuel(sim, a, [friendTag(CODE_B)]);
    expect(a.duelSeek?.friendsOnly).toBe(true);
    callDuel(sim, c);
    expect(a.duel).toBeNull();
    expect(c.duel).toBeNull();
    callDuel(sim, b);
    expect(sim.duelFoe(a)).toBe(b);
    expect(c.duelSeek).not.toBeNull(); // still waiting for someone
  });

  it('a call to friends involves the friends in the game, so it stands out for them', () => {
    const { sim, a, b, c } = setup();
    callDuel(sim, a, [friendTag(CODE_B)]);
    const call = sim.events.filter((e) => e.type === 'ritual').at(-1)!;
    expect(call.text).toContain('with a friend');
    expect(call.involves).toEqual([a.id, b.id]);
    expect(call.involves).not.toContain(c.id);
  });

  it('a friends-only seeker is never matched with themselves or with a bot', () => {
    const { sim, a } = setup();
    const bot = sim.addPlayer({ name: 'Bot', color: 0, skills: build });
    callDuel(sim, a, [friendTag(CODE_A)]);
    callDuel(sim, bot);
    expect(a.duel).toBeNull();
    expect(bot.duel).toBeNull();
  });

  it('guests are not sent who a friends-only seeker accepts', () => {
    const { sim, a } = setup();
    callDuel(sim, a, [friendTag(CODE_B)]);
    const snap = JSON.stringify(makeSnapshot(sim));
    expect(snap).toContain('"friendsOnly":true');
    // Bea's tag is there once, as her own: not again as someone Ann accepts.
    expect(snap.split(friendTag(CODE_B)).length - 1).toBe(1);
  });
});

describe('a duel runs in the background', () => {
  it('you can take a devil quest during a duel, and a kill of the opponent pays both', () => {
    const { sim, a, b } = setup();
    a.prestige = 500;
    b.prestige = 500;
    callDuel(sim, a);
    callDuel(sim, b);
    const t = sim.totems.find((x) => x.kind === 'devil' && x.readyAt <= sim.time)!;
    a.pos = add(t.pos, v(0, -1));
    expect(sim.usableTotem(a)).toBe(t);
    press(sim, a, { interact: true });
    expect(a.quest?.kind).toBe('devil');
    expect(sim.duelFoe(a)).toBe(b);
    expect(a.item).toBe('sword'); // the duel's sword stays in hand
    cutDown(sim, a, b);
    expect(b.ghost).toBe(true);
    expect(a.prestige).toBe(500 + DUEL_STAKE + PRESTIGE_PER_KILL);
    expect(a.quest?.count).toBe(1);
    expect(a.duel).toBeNull();
  });

  it('a duel can start during a quest', () => {
    const { sim, a, b } = setup();
    a.quest = { kind: 'angel', until: sim.time + 60, count: 0 };
    callDuel(sim, a);
    callDuel(sim, b);
    expect(sim.duelFoe(a)).toBe(b);
    expect(a.quest?.kind).toBe('angel');
  });

  it('you can borrow a catapult during a duel; the sword comes back with the duel still on', () => {
    const { sim, a, b } = setup();
    callDuel(sim, a);
    callDuel(sim, b);
    const r = sim.ranges[0];
    a.pos = add(r.arena.center, v(1, 0));
    press(sim, a, { interact: true });
    expect(r.game).not.toBeNull();
    expect(a.item).toBe('catapult');
    expect(sim.duelFoe(a)).toBe(b);
    a.pos = add(r.arena.center, v(r.arena.radius + CATAPULT_LEASH + 5, 0));
    wait(sim, 0.1);
    expect(a.item).toBe('sword');
  });

  it('a duel that starts or ends during a pigeon shoot leaves the catapult in hand', () => {
    const { sim, a, b } = setup();
    const r = sim.ranges[0];
    a.pos = add(r.arena.center, v(1, 0));
    press(sim, a, { interact: true });
    expect(a.item).toBe('catapult');
    callDuel(sim, a);
    callDuel(sim, b);
    expect(sim.duelFoe(a)).toBe(b);
    expect(a.item).toBe('catapult');
    wait(sim, DUEL_SECONDS + 1);
    expect(a.duel).toBeNull();
    // The shoot is long over by now, so the catapult went back to what Ann carries.
    expect(a.item).toBe(a.carried);
  });
});

describe('duels between bots', () => {
  it('bots call for duels, answer them, and fight them out', () => {
    const seen: Record<string, number> = {};
    // Now and then a game goes by without a duel won, so a few games may be needed.
    for (let seed = 5; seed < 8 && !seen.duelWon; seed++) {
      const sim = new Sim(new World(7), seed);
      const ai = new AIDirector(sim, seed + 6);
      const human = populate(sim, ai, { humanName: 'Remy', humanSkills: build, bots: 8 });
      human.pos = v(60, 60);
      const log = sim.log.bind(sim);
      sim.log = (type, text, kind, ...rest) => {
        const key = type === 'duelEnd' && kind === 'good' ? 'duelWon' : type;
        seen[key] = (seen[key] ?? 0) + 1;
        log(type, text, kind, ...rest);
      };
      for (let t = 0; t < 900 && !seen.duelWon; t += DT) {
        ai.update(DT);
        sim.step(DT);
      }
    }
    expect(seen.duel ?? 0).toBeGreaterThanOrEqual(1);
    expect(seen.duelWon ?? 0).toBeGreaterThanOrEqual(1);
  });

  describe('the bloom finding ritual', () => {
    it('points a compass to the middle of the nearest bloom for a while, and follows it', () => {
      const { sim, a } = setup();
      const before = a.senseEnergy;
      press(sim, a, { ritual: 'bloom' });
      expect(a.senseEnergy).toBeCloseTo(before - SENSE_COST.bloom, 1);
      expect(sim.sensedBloom(a)).toBeUndefined();
      wait(sim, BLOOM_RITUAL_SECONDS + 0.1);
      const first = sim.sensedBloom(a)!;
      const gaps = sim.blooms.map((b) => dist(a.pos, bloomPos(b, sim.time)));
      expect(dist(a.pos, first)).toBeCloseTo(Math.min(...gaps), 5);
      wait(sim, BLOOM_COMPASS_SECONDS / 2);
      expect(dist(sim.sensedBloom(a)!, first)).toBeGreaterThan(1);
      wait(sim, BLOOM_COMPASS_SECONDS / 2);
      expect(a.bloomSense).toBeNull();
    });

    it('is broken off by moving, and finds nothing where nothing blooms', () => {
      const { sim, a } = setup();
      press(sim, a, { ritual: 'bloom' });
      press(sim, a, { move: v(1, 0) });
      wait(sim, BLOOM_RITUAL_SECONDS);
      expect(a.bloomSense).toBeNull();
      sim.blooms.length = 0;
      a.senseEnergy = SENSE_COST.bloom;
      press(sim, a, { ritual: 'bloom' });
      wait(sim, BLOOM_RITUAL_SECONDS + 0.1);
      expect(a.bloomSense?.id).toBeNull();
      expect(sim.sensedBloom(a)).toBeUndefined();
    });
  });

  describe('the flower finding ritual', () => {
    it('leads to the nearest flower however far, and on to the next when it is gone', () => {
      const { sim, a } = setup();
      const before = a.senseEnergy;
      press(sim, a, { ritual: 'flowerGuide' });
      expect(a.senseEnergy).toBeCloseTo(before - SENSE_COST.flowerGuide, 1);
      wait(sim, FLOWER_RITUAL_SECONDS + 0.1);
      const first = sim.flower(a.sense!.flowerId!)!;
      expect(first).toBe(sim.nearestFlower(a.pos));
      first.state = 'picked';
      first.endedAt = sim.time;
      wait(sim, 0.1);
      const next = sim.flower(a.sense!.flowerId!)!;
      expect(next).not.toBe(first);
      expect(next.state).toBe('growing');
      wait(sim, FLOWER_GUIDE_SECONDS);
      expect(a.sense).toBeNull();
    });
  });

  describe('the devil finding ritual', () => {
    it('points a compass to the nearest devil for a while, any time', () => {
      const { sim, a, b, c } = setup();
      b.quest = { kind: 'devil', until: sim.time + 600, count: 0 };
      c.quest = { kind: 'devil', until: sim.time + 600, count: 0 };
      b.pos = add(a.pos, v(0, 60));
      c.pos = add(a.pos, v(90, 0));
      const before = a.senseEnergy;
      press(sim, a, { ritual: 'devil' });
      expect(a.senseEnergy).toBeCloseTo(before - SENSE_COST.devil, 1);
      wait(sim, DEVIL_RITUAL_SECONDS + 0.1);
      expect(a.ritual).toBeNull();
      expect(sim.sensedDevil(a)).toBe(b);
      expect(sim.foeCompasses(a)).toContainEqual({ foe: b, kind: 'devil' });
      wait(sim, DEVIL_COMPASS_SECONDS);
      expect(sim.sensedDevil(a)).toBeUndefined();
      expect(a.devilSense).toBeNull();
    });

    it('warns anyone but a devil when a devil is close', () => {
      const { sim, a, b, c } = setup();
      b.quest = { kind: 'devil', until: sim.time + 600, count: 0 };
      b.pos = add(a.pos, v(0, DEVIL_WARN_RANGE + 5));
      expect(sim.devilNear(a)).toBeUndefined();
      b.pos = add(a.pos, v(0, DEVIL_WARN_RANGE - 5));
      expect(sim.devilNear(a)).toBe(b);
      // A devil is not warned of another devil, nor is a ghost.
      c.quest = { kind: 'devil', until: sim.time + 600, count: 0 };
      c.pos = add(b.pos, v(1, 0));
      expect(sim.devilNear(c)).toBeUndefined();
      a.ghost = true;
      expect(sim.devilNear(a)).toBeUndefined();
    });

    it('finds nothing when no devil is out, and moving breaks it off', () => {
      const { sim, a } = setup();
      press(sim, a, { ritual: 'devil' });
      press(sim, a, { move: v(1, 0) });
      expect(a.ritual).toBeNull();
      wait(sim, 1);
      press(sim, a, { ritual: 'devil' });
      wait(sim, DEVIL_RITUAL_SECONDS + 0.1);
      expect(a.devilSense?.id).toBeNull();
      expect(sim.sensedDevil(a)).toBeUndefined();
    });
  });
});
