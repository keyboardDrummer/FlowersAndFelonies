import { expect } from 'vitest';
import {
  openSave,
  OpenWorld,
  parseSave,
  saveOf,
  saveText,
  WorldCard,
} from '../src/save';
import { AIDirector } from '../src/sim/ai';
import { playersIn, populate } from '../src/sim/roster';
import { KEPT, ListName, LISTS } from '../src/sim/rules';
import { Player, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const card = (zone: WorldCard['zone']): WorldCard => ({ id: 'w-1', code: 'abc234', name: 'Our town', zone, createdAt: 1, members: [] });

function play({ sim, ai }: Pick<OpenWorld, 'sim' | 'ai'>, seconds: number) {
  for (let i = 0; i < seconds * 60; i++) {
    ai.update(1 / 60);
    sim.step(1 / 60);
  }
}

function game(zone: WorldCard['zone'], bots: number) {
  const sim = new Sim(new World(5, undefined, zoneOf(zone)), 5);
  const ai = new AIDirector(sim, 5);
  const me = populate(sim, ai, { humanName: 'Host', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots });
  return { sim, ai, me };
}
const save = (g: Pick<OpenWorld, 'sim' | 'ai' | 'me'>, zone: WorldCard['zone']) => saveOf(card(zone), g.sim, g.ai, g.me);
/** What a game is like, without what is only the host's (input). */
const lists = (sim: Sim) => Object.fromEntries((Object.keys(LISTS) as ListName[]).map((k) => [k, JSON.parse(JSON.stringify(sim[k]))]));
const person = ({ input: _, ...p }: Player) => JSON.parse(JSON.stringify(p));

/** Saves a game of this zone, opens it again, checks that it is the same, and plays on for some minutes. */
export function savedZone(zone: WorldCard['zone']) {
  const g = game(zone, Math.min(48, playersIn(zoneOf(zone))));
  play(g, 90);
  const text = saveText(save(g, zone));
  const w = openSave(parseSave(text));
  expect([w.newLand, w.afresh, w.leftOut]).toEqual([false, [], 0]);
  expect(lists(w.sim)).toEqual(lists(g.sim));
  expect(w.sim.players.map(person)).toEqual(g.sim.players.map(person));
  expect([w.sim.time, w.me.id, w.me.name]).toEqual([g.sim.time, g.me.id, 'Host']);
  expect(w.sim.counters()).toEqual(g.sim.counters());
  const hidden = (s: Sim) => KEPT.map((k) => (s as unknown as Record<string, unknown>)[k]);
  expect(hidden(w.sim)).toEqual(hidden(g.sim));
  expect(w.ai.brains.map((b) => [b.player.id, b.personality, b.home])).toEqual(g.ai.brains.map((b) => [b.player.id, b.personality, b.home]));
  // Nothing happens in between: opening it does not even take a tick.
  expect({ ...parseSave(saveText(save(w, zone))), savedAt: 0 }).toEqual({ ...parseSave(text), savedAt: 0 });
  const coins = w.sim.players.reduce((n, p) => n + p.stats.picked, 0);
  play(w, 150);
  expect(w.sim.players.every((p) => Number.isFinite(p.pos.x) && Number.isFinite(p.coins))).toBe(true);
  // The bots have things to do again.
  expect(w.sim.players.reduce((n, p) => n + p.stats.picked, 0)).toBeGreaterThan(coins);
}
