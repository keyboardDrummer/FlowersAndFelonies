import { expect, it } from 'vitest';
import {
  openSave,
  parseSave,
  saveOf,
  saveText,
} from '../src/save';
import { AIDirector } from '../src/sim/ai';
import { populate } from '../src/sim/roster';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';
import { savedZone } from './savedZone';

// (In a file of its own, so that it runs next to the other zones.)
it('a saved mixed world goes on as it was, and plays on', { timeout: 120000 }, () => savedZone('mixed'));

it('one from when the world was a single row of three zones opens with everything in the square of its zone', { timeout: 120000 }, () => {
  const sim = new Sim(new World(5, undefined, zoneOf('mixed')), 5);
  const ai = new AIDirector(sim, 5);
  const me = populate(sim, ai, { humanName: 'Host', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 9 });
  const old = parseSave(saveText(saveOf({ id: 'w-1', code: 'abc234', name: 'Row', zone: 'mixed', createdAt: 1, members: [{ id: me.id, name: 'Host', at: 2 }] }, sim, ai, me)));
  // As it was: 1500 x 500 m, the Meadows, Midland and Frozen Hell from west to east.
  Object.assign(old, { build: 'older', high: undefined, land: 'another' });
  const shack = { ...old.state.shacks![0], kind: 'boots', owner: me.id };
  old.state.shacks = [-480, 20, 520].map((x, i) => ({ ...shack, id: 900 + i, pos: { x, z: 30 } }));
  Object.assign(old.state.kept!, { droveAt: [[0, 9e9]], bullAt: [[0, 9e9]], nextMushroomAt: [9e9, 9e9, 9e9] });
  const { sim: now } = openSave(old);
  expect([900, 901, 902].map((id) => now.world.zoneAt(now.shacks.find((s) => s.id === id)!.pos).id)).toEqual(['start', 'average', 'warzone']);
  expect(now.shacks.find((s) => s.id === 900)!.pos).toEqual({ x: -480, z: 530 });
  // Bulls come in the Meadows, which were square 0 and are 6 now, and cattle also in the other zones that have them now.
  expect([[...now.droveAt.keys()], [...now.bullAt.keys()]]).toEqual([[4, 5, 6, 7, 8], [6]]);
  expect(now.nextMushroomAt.every((t) => t < 9e9)).toBe(true);
  // The storms come anew, as the zones have them now.
  expect(now.storms.length).toBe(zoneOf('mixed').strips!.reduce((n, z) => n + (z.storms?.length ?? 0), 0));
});
