import { expect, it } from 'vitest';
import { sha256 } from '../src/secrets';
import {
  openSave,
  parseSave,
  SAVE_FORMAT,
  saveOf,
  saveText,
} from '../src/save';

/**
 * Worlds saved by earlier versions of the game: every later version must be able to play on with them. Never change these files to make
 * a test pass: players have saves like them. A new format gets an example of its own: a world downloaded from the game, format<n>.json.
 */
const examples = import.meta.glob<string>('./saves/*.json', { query: '?raw', import: 'default', eager: true });

it('there is an example of every format', () => {
  for (let n = 1; n <= SAVE_FORMAT; n++) expect(Object.keys(examples)).toContain(`./saves/format${n}.json`);
});

it('a friend in a world of an earlier version is still known by their secret, with what is theirs', () => {
  const save = parseSave(examples['./saves/format1-friends.json']);
  const { sim } = openSave(save);
  const kim = save.members.find((m) => m.key === sha256('0123456789abcdef0123456789abcdef'))!;
  expect(sim.absent).toEqual([{ id: kim.id, name: 'Kim' }]);
  const back = sim.comeBack(kim.id)!;
  expect([back.coins, back.carried, back.outfit.hat]).toEqual([777, 'spear', 'beanie']);
  expect(sim.shacks.filter((s) => s.owner === back.id).map((s) => s.kind)).toEqual(['fun']);
});

for (const [file, text] of Object.entries(examples))
  it(`${file} still opens, with all that its players built`, () => {
    const save = parseSave(text);
    const { sim, ai, me } = openSave(save);
    expect([me.name, me.coins, me.boots, me.outfit.hat]).toEqual(['Remy', save.state.players[0].coins, 'skates', 'beanie']);
    const built = sim.shacks.filter((s) => s.owner === me.id).map((s) => s.kind);
    expect(built).toEqual(expect.arrayContaining(['town', 'boots', 'melee', 'waypoint', 'monument']));
    expect(sim.decorations.length).toBe(save.state.decorations!.length);
    expect([sim.bikes.length, sim.zeppelins.length]).toEqual([1, 1]);
    for (let i = 0; i < 60 * 60; i++) {
      ai.update(1 / 60);
      sim.step(1 / 60);
    }
    // And it can be saved again, in the format of today.
    const { id, code, name, zone, createdAt, members } = save;
    const next = parseSave(saveText(saveOf({ id, code, name, zone, createdAt, members }, sim, ai, me)));
    expect(openSave(next).sim.time).toBe(sim.time);
  });
