import {
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';
import { landBlocks } from '../src/sim/nav';
import {
  add,
  dist,
  fromHeading,
  scale,
  v,
} from '../src/sim/math';
import { MOUNTAIN_HEIGHT, MOUNTAIN_RADIUS, World } from '../src/sim/world';
import { WorldId, zoneOf } from '../src/sim/zones';

const WORLDS: WorldId[] = ['start', 'average', 'warzone', 'mixed'];

describe.each(WORLDS)('the mountains (%s)', (id) => {
  let all: World[];
  beforeAll(() => {
    all = (id === 'mixed' ? [1, 2, 3] : [1, 2, 3, 4, 5, 6, 7, 8]).map((seed) => new World(seed, undefined, zoneOf(id)));
  }, 60000);

  it('stand one in each zone without canyons, high above the land around them, and leave the middle free for a town', () => {
    for (const w of all) {
      const wet = w.strips.flatMap((z, k) => (z.streams === 'canyon' ? [] : [k]));
      expect(wet.length).toBe({ start: 1, average: 0, warzone: 1, mixed: 6 }[id as string]);
      expect(w.mountains.map((m) => w.stripAt(m.center))).toEqual(wet);
      w.mountains.forEach(({ center }, i) => {
        const k = wet[i];
        expect(dist(center, w.middleOf(k))).toBeGreaterThan(MOUNTAIN_RADIUS * 1.2 + 20);
        const top = w.terrainAt(center.x, center.z);
        expect(Math.abs(top - MOUNTAIN_HEIGHT)).toBeLessThan(4);
        const around = [...Array(16).keys()].map((i) => add(center, scale(fromHeading((i / 8) * Math.PI), MOUNTAIN_RADIUS * 1.25)));
        const mean = around.reduce((sum, p) => sum + w.terrainAt(p.x, p.z), 0) / around.length;
        expect(top - mean).toBeGreaterThan(12);
      });
      for (const t of w.trees) expect(w.mountainAt(t.pos)).toBeLessThan(0.35);
    }
  });

  it('are where every stream springs, and it ends in the sea or in another stream', () => {
    for (const w of all) {
      // (Four from a mountain. Two canyons cross in Midland, and run from edge to edge.)
      expect(w.streams.length).toBe({ start: 4, average: 2, warzone: 4, mixed: 24 }[id as string]);
      for (const s of w.streams) {
        if (w.streamKindAt(s.points[0].x) === 'canyon') continue;
        const m = w.mountains.find((x) => dist(x.center, s.points[0]) < MOUNTAIN_RADIUS / 2)!;
        expect(m).toBeDefined();
        // Down the mountain, and never up one again.
        for (let i = 1; i < 6; i++) expect(s.waterY[i]).toBeLessThan(s.waterY[i - 1]);
        for (const p of s.points) if (dist(p, m.center) > MOUNTAIN_RADIUS * 1.3) expect(w.mountainAt(p)).toBe(0);
        const last = s.points.length - 1;
        const other = w.streams.find((x) => x !== s && x.points.some((p) => dist(p, s.points[last]) < 0.01));
        if (other) expect(s.waterY[last]).toBeCloseTo(other.waterY[other.points.findIndex((p) => dist(p, s.points[last]) < 0.01)]);
        else expect(w.inlandAt(s.points[last])).toBeLessThan(0);
      }
      // In the full world one between each two zones that are next to each other.
      const joined = w.streams.filter((s) => w.inlandAt(s.points[s.points.length - 1]) > 10 && (!w.mixed || w.stripAt(s.points[0]) !== w.stripAt(s.points[s.points.length - 1])));
      expect(joined.length).toBe(w.mixed ? 12 : 0);
    }
  });

  it('leave the land in one piece, their tops included', () => {
    for (const w of all) {
      const blocked = landBlocks(w);
      const { sizeX: nx, sizeZ: nz } = w;
      const at = (x: number, z: number) => Math.round(z + w.halfZ) * nx + Math.round(x + w.halfX);
      const seen = new Uint8Array(nx * nz);
      const open = [at(w.spawnPoint.x, w.spawnPoint.z)];
      while (open.length) {
        const i = open.pop()!;
        if (seen[i] || blocked[i]) continue;
        seen[i] = 1;
        const [x, z] = [i % nx, Math.floor(i / nx)];
        if (x > 0) open.push(i - 1);
        if (x < nx - 1) open.push(i + 1);
        if (z > 0) open.push(i - nx);
        if (z < nz - 1) open.push(i + nx);
      }
      let land = 0;
      let missed = 0;
      for (let i = 0; i < blocked.length; i++) if (!blocked[i]) (land++, seen[i] || missed++);
      expect(missed / land).toBeLessThan(0.01);
      for (const { center } of w.mountains) {
        const near = [...Array(25).keys()].map((k) => add(center, v((k % 5) - 2, Math.floor(k / 5) - 2)));
        expect(near.some((p) => seen[at(p.x, p.z)])).toBe(true);
      }
    }
  });
});
