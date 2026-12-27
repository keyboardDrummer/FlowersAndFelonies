import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import {
  add,
  angleDiff,
  fromHeading,
  heading,
  scale,
  sub,
  within,
} from '../src/sim/math';
import { Sim } from '../src/sim/sim';
import { Weapon } from '../src/sim/weapons';
import { World } from '../src/sim/world';

const DT = 1 / 30;
const world = new World(7);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const wolf = { aggression: 1, teamwork: 0, creativity: 0 };

/** A devil bot with one weapon goes for a victim with another, `gap` meters away. The victim fights back:
 * from the start, or only once it has had the bot in front of it for half a second (`strolls`: until then it picks flowers), like a human. */
function fight(seed: number, mine: Weapon, theirs: Weapon, opts: { tactics?: boolean; strolls?: boolean; gap?: number; seconds?: number }) {
  const sim = new Sim(world, seed);
  sim.totems.length = sim.shacks.length = 0;
  sim.weaponSurvival = 0;
  const ai = new AIDirector(sim, seed + 1);
  ai.contractsOn = false;
  const spot = sim.findTotemSpot();
  const a = sim.addPlayer({ name: 'Ann', color: 0, skills, pos: spot });
  const b = sim.addPlayer({ name: 'Bea', color: 0, skills, pos: add(spot, scale(fromHeading(seed), opts.gap ?? 40)) });
  const brain = ai.add(a, wolf);
  brain.tactics = opts.tactics ?? true;
  ai.add(b, { ...wolf, caution: 0 }).tactics = opts.tactics ?? true;
  a.carried = a.item = mine;
  b.carried = b.item = theirs;
  b.coins = 500; // worth killing
  a.quest = { kind: 'devil', until: 1e9, count: 0 };
  const alarm = () => (b.quest = { kind: 'angel', until: 1e9, count: 0 });
  if (!opts.strolls) alarm();
  let inFront = 0;
  let sneaked = 0;
  let blocks = 0;
  for (let t = 0; t < (opts.seconds ?? 90) && !a.ghost && !b.ghost && a.carried && b.carried; t += DT) {
    ai.update(DT);
    sim.step(DT);
    if (!b.quest) {
      const seen = sim.canSeePlayer(b, a) && within(a.pos, b.pos, 45) && Math.abs(angleDiff(heading(sub(a.pos, b.pos)), b.facing)) < 0.9;
      inFront = seen ? inFront + DT : 0;
      if (inFront > 0.5) alarm();
    }
    if (a.sneaking) sneaked++;
    if (sim.isBlocking(a)) blocks++;
  }
  return { sneaked, blocks, won: b.ghost, lost: a.ghost };
}

const tally = (n: number, mine: Weapon, theirs: Weapon, opts: Parameters<typeof fight>[3]) => {
  const c = { won: 0, lost: 0, open: 0, sneaked: 0, blocked: 0 };
  for (let s = 1; s <= n; s++) {
    const f = fight(s, mine, theirs, opts);
    if (f.sneaked) c.sneaked++;
    if (f.blocks) c.blocked++;
    c[f.won ? 'won' : f.lost ? 'lost' : 'open']++;
  }
  return c;
};

describe('bots against bows', () => {
  it('with a blade and no shield, sneak up on an archer who has not noticed them, and win more often for it', () => {
    const now = tally(40, 'sword', 'crossbow', { strolls: true });
    const before = tally(40, 'sword', 'crossbow', { strolls: true, tactics: false });
    expect(now.sneaked).toBeGreaterThan(20);
    expect(before.sneaked).toBe(0);
    expect(now.won).toBeGreaterThan(before.won);
  });

  it('do not sneak up on a sword, which has to come close anyway', () => {
    expect(tally(10, 'sword', 'sword', { strolls: true }).sneaked).toBe(0);
  });

  it('with a sword and shield, block some of what is shot at them, and win more often for it', () => {
    const now = tally(40, 'swordShield', 'crossbow', {});
    const before = tally(40, 'swordShield', 'crossbow', { tactics: false });
    expect(now.blocked).toBeGreaterThan(20);
    expect(now.sneaked).toBe(0);
    expect(now.won).toBeGreaterThan(before.won);
    // One roll of their reflex per attack: they can still be shot.
    expect(now.lost).toBeGreaterThan(5);
  });
});
