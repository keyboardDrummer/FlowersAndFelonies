import { describe, expect, it } from 'vitest';
import { friendTag, isTag, parseFriendCode } from '../src/friends';
import { Guest, makeSnapshot } from '../src/net';
import { add, v } from '../src/sim/math';
import { Player, Sim, emptyInput } from '../src/sim/sim';
import { SENSE_COST, friendSenseDuration, senseMax } from '../src/sim/skills';
import { World } from '../src/sim/world';

const world = new World(7);
const build = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;
const CODE_A = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
const CODE_B = '9c858901-8a57-4791-81fe-4c455b099bc9';

function press(sim: Sim, p: Player, input: Partial<Player['input']>) {
  p.input = { ...emptyInput(), ...input };
  sim.step(DT);
  p.input = emptyInput();
}

describe('friend codes', () => {
  it('finds a code in pasted text, in lower case', () => {
    expect(parseFriendCode(`my code: ${CODE_A.toUpperCase()} !`)).toBe(CODE_A);
    expect(parseFriendCode('not a code')).toBeNull();
  });

  it('a tag is a stable hash, different per code, that does not contain the code', () => {
    expect(friendTag(CODE_A)).toBe(friendTag(CODE_A));
    expect(friendTag(CODE_A)).not.toBe(friendTag(CODE_B));
    expect(isTag(friendTag(CODE_A))).toBe(true);
    expect(friendTag(CODE_A)).not.toContain(CODE_A.slice(0, 8));
  });
});

describe('sensing friends', () => {
  function setup() {
    const sim = new Sim(world, 5);
    const me = sim.addPlayer({ name: 'Me', color: 0, skills: build, isHuman: true, tag: friendTag(CODE_A) });
    const friend = sim.addPlayer({ name: 'Bea', color: 0, skills: build, isHuman: true, tag: friendTag(CODE_B), pos: add(me.pos, v(0, 120)) });
    const stranger = sim.addPlayer({ name: 'Cy', color: 0, skills: build, isHuman: true, tag: friendTag('00000000-0000-4000-8000-000000000000') });
    const bot = sim.addPlayer({ name: 'Bot', color: 0, skills: build });
    return { sim, me, friend, stranger, bot };
  }

  it('finds the friends in the game, for a while, and costs Sixth sense', () => {
    const { sim, me, friend } = setup();
    press(sim, me, { senseFriends: [friendTag(CODE_B), friendTag(CODE_A)] });
    expect(me.senseEnergy).toBeCloseTo(senseMax(me.skills) - SENSE_COST.friends, 1);
    // Only the friend, never yourself, even when your own tag is on the list.
    expect(sim.sensedFriends(me)).toEqual([friend]);
    expect(me.friendSense!.until).toBeCloseTo(sim.time + friendSenseDuration(me.skills), 0);
    for (let t = 0; t < friendSenseDuration(me.skills) + 1; t += DT) sim.step(DT);
    expect(me.friendSense).toBeNull();
  });

  it('says so when no friend is in the game', () => {
    const { sim, me } = setup();
    press(sim, me, { senseFriends: [friendTag('11111111-1111-4111-8111-111111111111')] });
    expect(me.friendSense).not.toBeNull();
    expect(me.friendSense!.ids).toEqual([]);
  });

  it('needs enough Sixth sense', () => {
    const { sim, me } = setup();
    me.senseEnergy = SENSE_COST.friends - 1;
    press(sim, me, { senseFriends: [friendTag(CODE_B)] });
    expect(me.friendSense).toBeNull();
  });

  it('a friend who leaves drops off the compass', () => {
    const { sim, me, friend } = setup();
    press(sim, me, { senseFriends: [friendTag(CODE_B)] });
    sim.players.splice(sim.players.indexOf(friend), 1);
    expect(sim.sensedFriends(me)).toEqual([]);
  });

  it('guests get the tags and the sensed friends', () => {
    const { sim, me, friend } = setup();
    press(sim, me, { senseFriends: [friendTag(CODE_B)] });
    const mirror = new Sim(new World(7));
    new Guest().apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(sim))));
    const mine = mirror.player(me.id)!;
    expect(mirror.player(friend.id)!.tag).toBe(friendTag(CODE_B));
    expect(mirror.sensedFriends(mine).map((p) => p.id)).toEqual([friend.id]);
  });
});
