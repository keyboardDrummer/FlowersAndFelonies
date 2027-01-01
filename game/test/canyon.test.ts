import * as THREE from 'three';
import {
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';
import { cutCanyons, falls, farSide } from '../src/render/canyon';
import { DesertPlants, plantOf } from '../src/render/desert';
import { keepKind, ribbon, streamParts } from '../src/render/lava';
import { lookOf } from '../src/render/zoneLooks';
import { dist } from '../src/sim/math';
import { STREAM_HALF_WIDTH, World } from '../src/sim/world';
import { Risk, zoneOf } from '../src/sim/zones';

/** The land as WorldView builds it: a point per meter. */
function landOf(w: World) {
  const geo = new THREE.PlaneGeometry(w.sizeX, w.sizeZ, w.sizeX, w.sizeZ).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, w.terrainAt(pos.getX(i), pos.getZ(i)));
  return geo;
}
/** The middle of every triangle. */
function middles(geo: THREE.BufferGeometry) {
  const pos = geo.getAttribute('position');
  const at = (i: number) => (geo.index ? geo.index.getX(i) : i);
  const out: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < (geo.index?.count ?? pos.count); i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    out.push({ x: (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, y: (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, z: (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3 });
  }
  return out;
}

describe('the canyons of Midland', () => {
  let w: World;
  let land: THREE.BufferGeometry;
  let rock: THREE.Mesh;
  beforeAll(() => {
    w = new World(5, undefined, zoneOf('average'));
    land = landOf(w);
    rock = cutCanyons(w, land);
  });

  it('are open exactly where nobody can walk: the land stops at the line where the rules stop you', () => {
    // (The sea stops people too, but the land just runs on under it.)
    for (const s of w.streams) for (const p of s.points) if (w.inlandAt(p) > 5) expect(w.channelDistAt(p)).toBe(w.streamDistAt(p));
    // (Nor is the edge exact right at the shore, where a stream's channel ends.)
    expect(middles(land).filter((p) => w.inlandAt(p) > 2).every((p) => w.channelDistAt(p) > STREAM_HALF_WIDTH - 0.1)).toBe(true);
    const pos = land.getAttribute('position');
    // The points added along the edge lie on that line, as high as the ground someone stands on there.
    const grid = (w.sizeX + 1) * (w.sizeZ + 1);
    expect(pos.count).toBeGreaterThan(grid + 1000);
    for (let i = grid; i < pos.count; i++) {
      const p = { x: pos.getX(i), z: pos.getZ(i) };
      if (w.inlandAt(p) < 2) continue;
      expect(Math.abs(w.channelDistAt(p) - STREAM_HALF_WIDTH)).toBeLessThan(0.3);
      expect(Math.abs(pos.getY(i) - w.terrainAt(p.x, p.z))).toBeLessThan(0.3);
    }
  });

  it('are deep everywhere, with nothing sticking out above the land', () => {
    const box = new THREE.Box3().setFromBufferAttribute(rock.geometry.getAttribute('position') as THREE.BufferAttribute);
    for (const s of w.streams) for (const y of s.waterY) expect(y - box.min.y).toBeGreaterThan(10);
    expect(middles(rock.geometry).filter((p) => p.y > w.terrainAt(p.x, p.z) + 1.5)).toEqual([]);
    for (const name of ['position', 'normal', 'color']) expect(rock.geometry.getAttribute(name).array.every(Number.isFinite)).toBe(true);
  });

  it('run from edge to edge, and cross in one spot', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const land = new World(seed, undefined, zoneOf('average'));
      expect(land.streams.length).toBe(2);
      const [a, b] = land.streams;
      for (const s of [a, b]) for (const p of [s.points[0], s.points[s.points.length - 1]]) expect(land.inlandAt(p)).toBeLessThan(0);
      const shared = a.points.flatMap((p, i) => b.points.flatMap((q, j) => (dist(p, q) < 0.01 ? [[i, j]] : [])));
      expect(shared.length).toBeGreaterThan(0);
      for (const [i, j] of shared) expect(a.waterY[i]).toBeCloseTo(b.waterY[j]);
      // No bridge where they cross.
      const [i] = shared[0];
      for (const br of land.bridges) expect(dist(br.center, a.points[i])).toBeGreaterThan(10);
    }
  });

  it('are all around it too, instead of the sea: the land does not go down to its edge, and nobody gets over it', () => {
    const H = w.halfX;
    for (let k = -H + 1; k < H; k += 5) {
      for (const p of [{ x: k, z: -H + 1 }, { x: k, z: H - 1 }, { x: -H + 1, z: k }, { x: H - 1, z: k }]) {
        expect(w.waterName(p)).toBe('canyon');
        expect(w.isWater(p)).toBe(true);
      }
    }
    // As high along the edge as further inland, on average.
    const mean = (from: number, to: number) => {
      let [sum, n] = [0, 0];
      for (let x = -H; x < H; x += 3) {
        for (let z = -H; z < H; z += 3) {
          const p = { x, z };
          if (w.inlandAt(p) < from || w.inlandAt(p) > to || w.streamDistAt(p) < STREAM_HALF_WIDTH * 5) continue;
          sum += w.terrainAt(x, z);
          n++;
        }
      }
      return sum / n;
    };
    expect(Math.abs(mean(0, 40) - mean(60, 200))).toBeLessThan(2.5);
  });

  it('have more desert on the far side, out of reach', () => {
    const [desert, wall] = farSide(w);
    const far = middles(desert.geometry);
    expect(far.length).toBeGreaterThan(1000);
    for (const p of far) expect(w.shoreDist(p.x, p.z)).toBeLessThan(-20);
    for (const side of [(p: { x: number; z: number }) => p.x < -w.halfX, (p: { x: number; z: number }) => p.x > w.halfX, (p: { x: number; z: number }) => p.z < -w.halfZ, (p: { x: number; z: number }) => p.z > w.halfZ]) {
      expect(far.some(side)).toBe(true);
    }
    for (const mesh of [desert, wall]) for (const name of ['position', 'normal', 'color']) expect(mesh.geometry.getAttribute(name).array.every(Number.isFinite)).toBe(true);
  });
});

describe('streams at the borders of the mixed world', () => {
  let w: World;
  beforeAll(() => {
    w = new World(5, undefined, zoneOf('mixed'));
  });

  it('flow up to the canyon and fall into it there', () => {
    for (const [kind, risk] of [['water', 'safe'], ['lava', 'dangerous']] as ['water' | 'lava', Risk][]) {
      let drawn = 0;
      for (const s of w.streams) {
        for (const part of streamParts(w, s, kind)) {
          for (const p of middles(keepKind(w, ribbon(part.points, part.height), kind))) {
            drawn++;
            expect(w.zoneAt(p).risk).toBe(risk);
          }
        }
      }
      expect(drawn).toBeGreaterThan(100);
      const fall = falls(w, kind, 5, 1)!;
      for (const p of middles(fall)) {
        expect(w.streamKindAt(p.x)).toBe('canyon');
        // (Down a stream, or out of the sea into the canyon around Midland.)
        const sea = kind === 'water' ? w.shoreDist(p.x, p.z) : Infinity;
        expect(Math.min(w.channelDistAt(p) - STREAM_HALF_WIDTH, sea)).toBeLessThan(0.6);
      }
    }
  });

  it('are cut open only in the zones in between, also in land that comes in squares', () => {
    const size = w.stripWidth;
    w.strips.forEach((zone, k) => {
      const land = new THREE.PlaneGeometry(size, size, size / 2, size / 2).rotateX(-Math.PI / 2).translate(w.middleOf(k).x, 0, w.middleOf(k).z);
      const pos = land.getAttribute('position');
      for (let i = 0; i < pos.count; i++) pos.setY(i, w.terrainAt(pos.getX(i), pos.getZ(i)));
      cutCanyons(w, land, k === 0);
      const inStream = middles(land).filter((p) => w.channelDistAt(p) < STREAM_HALF_WIDTH - 1).length;
      if (zone.streams === 'canyon') expect(inStream).toBe(0);
      else expect(inStream).toBeGreaterThan(100);
    });
  });
});

describe('the plants of the desert', () => {
  it('are as high as the rules have it: pigeons sit on top, not in the air', () => {
    const w = new World(5, undefined, zoneOf('average'));
    const seen = new Set<string>();
    for (const t of w.trees) {
      const plant = plantOf(w, t);
      if (seen.has(plant)) continue;
      seen.add(plant);
      const plants = new DesertPlants();
      plants.add(plant, t, w.terrainAt(t.pos.x, t.pos.z) - 0.1, lookOf(w.zone).desert!);
      let top = -Infinity;
      for (const m of plants.meshes()) {
        const at = new THREE.Matrix4();
        m.getMatrixAt(0, at);
        m.geometry.applyMatrix4(at).computeBoundingBox();
        top = Math.max(top, m.geometry.boundingBox!.max.y);
      }
      expect(Math.abs(w.perchSpot(t, 0).y - top)).toBeLessThan(0.4);
    }
    expect([...seen].sort()).toEqual(['acacia', 'cactus', 'palm']);
  });
});
