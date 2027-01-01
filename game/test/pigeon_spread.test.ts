import { expect, it } from 'vitest';
import {
  add,
  dist,
  heading,
  norm,
  scale,
  sub,
  v,
} from '../src/sim/math';
import {
  emptyInput,
  Pigeon,
  Player,
  Sim,
  SPOOK_RADIUS,
} from '../src/sim/sim';
import { WALK_SPEED } from '../src/sim/skills';
import { World } from '../src/sim/world';
const DT = 1 / 30;
const build = { sight: 4, sixthSense: 4, running: 4 };
function standFor(sim: Sim, from: Vec, pg: Pigeon) {
  let best: Vec | null = null;
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    for (const d of [9, 11, 13]) {
      const pos = v(pg.pos.x + Math.sin(a) * d, pg.pos.z + Math.cos(a) * d);
      if (sim.world.blocked(pos) || sim.world.obstaclesNear(pos, 1).length || !sim.clearShot(pos, pg.pos)) continue;
      if (!best || dist(pos, from) < dist(best, from)) best = pos;
    }
  }
  return best;
}
type Vec = { x: number; z: number };
/** Three good shooters: they always let go together, hit HIT of their shots, and move between the groups. */
it('three good shooters who shoot together need about a minute to clear a flock (all but one)', () => {
  for (const HIT of [0.8]) {
  const times: number[] = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let st = seed * 9301; const rng = () => ((st = (st * 16807) % 2147483647) / 2147483647);
    const sim = new Sim(new World(seed), seed, { blooms: 0, shootSpots: 1, ballFields: 0, crowns: 0, mushrooms: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 0 } } as any);
    sim.step(DT);
    const r = sim.ranges[0];
    const g = r.game!;
    const team: Player[] = [0, 1, 2].map((i) => sim.addPlayer({ name: `T${i}`, color: 0, skills: build, pos: v(r.arena.center.x + i, r.arena.center.z) }));
    const target = new Map<number, { pg: Pigeon; at: Vec | null }>();
    const bad = new Set<number>();
    const missBy = new Map<number, number>();
    let t = 0;
    let volleys = 0;
    // Until all but one are down (a last straggler a real player tracks down; the scripted team may not).
    while (r.game === g && g.hit < g.pigeonIds.length - 1 && t < 400) {
      // Pick targets: the group with most perched pigeons near the team; distinct pigeons.
      const perched = g.pigeonIds.map((id) => sim.pigeon(id)!).filter((c) => c && c.state === 'perched');
      for (const p of team) {
        const cur = target.get(p.id);
        if (cur && cur.pg.state === 'perched') continue;
        const taken = new Set([...target.values()].filter((x) => x.pg.state === 'perched').map((x) => x.pg.id));
        const mates = [...target.values()].filter((x) => x.pg.state === 'perched').map((x) => x.pg);
        const free = perched.filter((c) => !taken.has(c.id) && !bad.has(c.id));
        if (!free.length) { target.delete(p.id); continue; }
        // Prefer one near a team-mate's target (same group: one volley), else the one with most neighbours.
        const score = (c: Pigeon) => (mates.length ? Math.min(...mates.map((m) => dist(m.pos, c.pos))) : -perched.filter((o) => dist(o.pos, c.pos) < SPOOK_RADIUS).length * 5) + dist(p.pos, c.pos) * 0.05;
        const pg = free.sort((a, b) => score(a) - score(b))[0];
        const at = standFor(sim, p.pos, pg);
        if (!at) { bad.add(pg.id); target.delete(p.id); continue; }
        target.set(p.id, { pg, at });
      }
      // Walk to stand spots; fire together when all are there and ready.
      let allReady = true;
      for (const p of team) {
        const tg = target.get(p.id);
        p.input = emptyInput();
        if (!tg || !tg.at || tg.pg.state !== 'perched') continue;
        const d = dist(p.pos, tg.at);
        if (d > 0.6) {
          const step = Math.min(d, WALK_SPEED * DT);
          const dir = norm(sub(tg.at, p.pos));
          p.pos = add(p.pos, scale(dir, step));
          allReady = false;
        }
        if (sim.time < p.readyAt || p.action) allReady = false;
      }
      const shooting = team.filter((p) => target.get(p.id)?.pg.state === 'perched');
      if (allReady && shooting.length) {
        volleys++;
        for (const p of shooting) {
          const pg = target.get(p.id)!.pg;
          // A good shot hits HIT of the time; a miss goes just wide (and still scatters them).
          missBy.set(p.id, rng() > HIT ? Math.atan2(2, dist(p.pos, pg.pos)) * (rng() < 0.5 ? -1 : 1) : 0);
          p.input = { ...emptyInput(), use: true, aim: heading(sub(pg.pos, p.pos)) + missBy.get(p.id)!, aimDist: dist(p.pos, pg.pos), aimY: pg.y };
        }
      } else {
        for (const p of team) { const tg = target.get(p.id); if (p.action && tg) p.input = { ...emptyInput(), aim: heading(sub(tg.pg.pos, p.pos)) + (missBy.get(p.id) ?? 0), aimDist: dist(p.pos, tg.pg.pos), aimY: tg.pg.y }; }
      }
      sim.step(DT);
      t += DT;
    }
    times.push(g.hit >= g.pigeonIds.length - 1 ? t : 999);
    if (false) (globalThis as any).process.stderr.write(`seed ${seed}: ${g.hit === g.pigeonIds.length ? 'cleared' : 'NOT cleared'} in ${t.toFixed(0)} s, hits ${g.hit}/${g.pigeonIds.length}, volleys ${volleys}, scatters ${g.scatters}\n`);
  }
  const sorted = [...times].sort((a, b) => a - b);
  expect(sorted[Math.floor(sorted.length / 2)]).toBeGreaterThanOrEqual(60);
  expect(sorted[0]).toBeGreaterThanOrEqual(40);
  }
}, 600000);

it('a flock sits spread out: a hit sends up the pigeons around it, most keep sitting, and it stays spread', () => {
  for (const seed of [1, 2, 3, 4]) {
    const sim = new Sim(new World(seed), seed, { blooms: 0, shootSpots: 1, ballFields: 0, crowns: 0, mushrooms: 0, totems: { devil: 0, angel: 0, thief: 0, revive: 0 } } as any);
    sim.step(DT);
    const g = sim.ranges[0].game!;
    const birds = g.pigeonIds.map((id) => sim.pigeon(id)!);
    // Room for at least three spooks that do not overlap: three birds more than two spook ranges apart from each other.
    const apart = (list: Pigeon[]) => {
      const picked: Pigeon[] = [];
      for (const b of list) if (picked.every((o) => dist(o.pos, b.pos) > 2 * SPOOK_RADIUS)) picked.push(b);
      return picked.length;
    };
    expect(apart(birds.filter((b) => b.state === 'perched'))).toBeGreaterThanOrEqual(3);
    const p = sim.addPlayer({ name: 'A', color: 0, skills: build, pos: v(0, 0) });
    const pg = birds[0];
    p.pos = standFor(sim, pg.pos, pg)!;
    for (let t = 0; t < 1.5 && pg.state === 'perched'; t += DT) {
      p.input = { ...emptyInput(), use: t < DT, aim: heading(sub(pg.pos, p.pos)), aimDist: dist(p.pos, pg.pos), aimY: pg.y };
      sim.step(DT);
    }
    // Hit, or sent up by a near miss on its neighbour.
    expect(['hit', 'sky']).toContain(pg.state);
    expect(birds.filter((b) => b.state === 'perched').length).toBeGreaterThanOrEqual(birds.length / 2);
    // After they land again, still room for three.
    for (let t = 0; t < 15; t += DT) {
      p.input = emptyInput();
      sim.step(DT);
    }
    expect(apart(birds.filter((b) => b.state === 'perched'))).toBeGreaterThanOrEqual(3);
  }
});
