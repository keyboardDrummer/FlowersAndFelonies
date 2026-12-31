import { describe, expect, it } from 'vitest';
import { emptyInput, Player, Sim } from '../src/sim/sim';
import {
  add,
  dist,
  heading,
  Rng,
  sub,
  v,
} from '../src/sim/math';
import { stormPos, STRIKE_WARNING } from '../src/sim/storm';
import { STUN_IMMUNE, STUN_SECONDS } from '../src/sim/weapons';
import { World } from '../src/sim/world';

const world = new World(7);
const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

function run(sim: Sim, seconds: number, each?: () => void) {
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    sim.step(DT);
  }
}

/** A spot with nothing in the way for some meters to the north. */
function openSpot(w: World) {
  const rng = new Rng(1);
  for (;;) {
    const p = w.findLand(rng, v(0, 0), 0, 50);
    if ([0, 2, 4, 6, 8, 10].every((d) => !w.obstaclesNear(add(p, v(0, -d)), 1.5).length && !w.blocked(add(p, v(0, -d))) && Math.abs(w.groundAt(add(p, v(0, -d))) - w.groundAt(p)) < 1)) return p;
  }
}

function setup(storms = 0) {
  const sim = new Sim(world, 3, { blooms: 0, storms: storms ? ['big'] : [] });
  for (const s of sim.storms) s.nextAt = Infinity;
  const at = storms ? stormPos(sim.storms[0], sim.time) : openSpot(sim.world);
  const a = sim.addPlayer({ name: 'Ann', color: 0, skills, isHuman: true, pos: add(at, v(0, -8)) });
  const b = sim.addPlayer({ name: 'Ben', color: 0, skills, isHuman: true, pos: { ...at } });
  for (const p of [a, b]) p.safeUntil = 0;
  return { sim, a, b };
}

/** Ann slings one stone at where Ben stands now, and the shot flies until it lands (or for this long). */
function sling(sim: Sim, a: Player, b: Player, seconds = 0.9, each?: () => void) {
  let first = true;
  const aim = heading(sub(b.pos, a.pos));
  const d = dist(a.pos, b.pos);
  run(sim, seconds, () => {
    a.input = { ...emptyInput(), aim, aimDist: d, use: first };
    first = false;
    each?.();
  });
  a.input = emptyInput();
}

describe('the slingshot', () => {
  it('is what everyone holds when they carry nothing else', () => {
    const { a } = setup();
    expect(a.carried).toBeNull();
    expect(a.item).toBe('slingshot');
  });

  it('stuns for a moment, kills nobody, and stops whoever it hits', () => {
    const { sim, a, b } = setup();
    let stunnedAt = -1;
    sling(sim, a, b, 0.9, () => {
      if (stunnedAt < 0 && sim.isStunned(b)) stunnedAt = sim.time - DT;
    });
    expect(stunnedAt).toBeGreaterThan(0);
    expect(b.ghost).toBe(false);
    expect(sim.events.some((e) => e.type === 'stun')).toBe(true);
    // While stunned, pressing keys does nothing.
    const left = b.stunnedUntil - sim.time;
    if (left > 0) {
      const from = { ...b.pos };
      run(sim, left - DT, () => (b.input = { ...emptyInput(), move: v(1, 0), jump: true }));
      expect(dist(from, b.pos)).toBeLessThan(0.15);
      expect(b.jumpY).toBe(0);
    }
    expect(b.stunnedUntil - stunnedAt).toBeCloseTo(STUN_SECONDS, 1);
    // Then they move again.
    const from = { ...b.pos };
    run(sim, 0.5, () => (b.input = { ...emptyInput(), move: v(1, 0) }));
    expect(dist(from, b.pos)).toBeGreaterThan(1);
  });

  it('is very short, and not again right after', () => {
    expect(STUN_SECONDS).toBeLessThanOrEqual(1);
    const { sim, a, b } = setup();
    sling(sim, a, b);
    const first = b.stunnedUntil;
    expect(first).toBeGreaterThan(0);
    // A second stone a moment later does nothing.
    a.readyAt = 0;
    sling(sim, a, b);
    expect(b.stunnedUntil).toBe(first);
    // Once the immunity is over, it works again.
    run(sim, STUN_IMMUNE);
    a.readyAt = 0;
    sling(sim, a, b);
    expect(b.stunnedUntil).toBeGreaterThan(first);
  });

  it('breaks off picking a flower', () => {
    const { sim, a, b } = setup();
    b.pickTarget = 1;
    b.pickProgress = 0.8;
    sling(sim, a, b, 0.9, () => (b.input = { ...emptyInput(), interact: true }));
    expect(b.stunnedUntil).toBeGreaterThan(0);
    expect(b.pickProgress).toBeLessThan(0.8);
  });

  it('is stopped by a raised shield', () => {
    const { sim, a, b } = setup();
    b.carried = b.item = 'shield';
    const face = heading(sub(a.pos, b.pos));
    b.input = { ...emptyInput(), use: true, hold: true, aim: face };
    sim.step(DT);
    sling(sim, a, b, 0.9, () => (b.input = { ...emptyInput(), hold: true, aim: face }));
    expect(b.stunnedUntil).toBe(0);
    expect(sim.events.some((e) => e.type === 'block' && e.text.includes('a stone'))).toBe(true);
  });

  it('is enough to keep someone under lightning, even in sprint boots', () => {
    const escapes = (stun: boolean) => {
      const { sim, a, b } = setup(1);
      const storm = sim.storms[0];
      const c = stormPos(storm, sim.time);
      storm.from = { ...c };
      storm.to = { ...c };
      storm.arrivesAt = Infinity;
      b.boots = 'sprint';
      // Ann stands back, out of the circle, and slings as the bolt is marked on Ben.
      a.pos = add(b.pos, v(0, -9));
      if (stun) {
        // The bolt is marked the moment the stone hits.
        const aim = heading(sub(b.pos, a.pos));
        a.input = { ...emptyInput(), aim, aimDist: dist(a.pos, b.pos), use: true };
        for (let t = 0; t < 1.5 && !sim.isStunned(b); t += DT) {
          sim.step(DT);
          a.input = { ...emptyInput(), aim, aimDist: dist(a.pos, b.pos) };
        }
        a.input = emptyInput();
        expect(sim.isStunned(b)).toBe(true);
      }
      storm.strike = { pos: { ...b.pos }, at: sim.time + STRIKE_WARNING };
      // Ben runs at once (as soon as he can), sideways and away from Ann.
      run(sim, STRIKE_WARNING + 0.1, () => (b.input = { ...emptyInput(), move: v(1, 0), sprint: true }));
      return !b.ghost;
    };
    expect(escapes(false)).toBe(true);
    expect(escapes(true)).toBe(false);
  });
});
