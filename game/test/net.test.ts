import { describe, expect, it } from 'vitest';
import { AIDirector } from '../src/sim/ai';
import { populate } from '../src/sim/roster';
import {
  emptyInput,
  JUMP_AIR_TIME,
  JUMP_HEIGHT,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { Guest, makeSnapshot } from '../src/net';

describe('multiplayer snapshots', () => {
  it("a guest's mirror matches the host's game", () => {
    const world = new World(11);
    const host = new Sim(world, 2);
    const ai = new AIDirector(host, 3);
    populate(host, ai, { humanName: 'Host', humanSkills: { sight: 4, sixthSense: 4, running: 4 }, bots: 3 });
    // A flock of pigeons sits at each hunt spot.
    for (let i = 0; i < 600; i++) {
      ai.update(1 / 60);
      host.step(1 / 60);
    }
    const mirror = new Sim(new World(11));
    const guest = new Guest();
    // Through JSON, like the network.
    guest.apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(host))));
    guest.smooth(mirror, 10);
    expect(mirror.blooms).toEqual(host.blooms);
    expect(mirror.totems).toEqual(host.totems);
    expect(mirror.fields.map((f) => f.arena)).toEqual(host.fields.map((f) => f.arena));
    expect(mirror.players.map((p) => [p.id, p.name, p.coins])).toEqual(host.players.map((p) => [p.id, p.name, p.coins]));
    expect(mirror.players[1].pos.x).toBeCloseTo(host.players[1].pos.x, 3);
    expect(mirror.flowers.length).toBe(host.flowers.length);
    expect(mirror.ranges.map((r) => r.arena)).toEqual(host.ranges.map((r) => r.arena));
    expect(mirror.ranges.map((r) => r.game?.id)).toEqual(host.ranges.map((r) => r.game?.id));
    expect(mirror.pigeons.length).toBe(host.pigeons.length);
    expect(mirror.pigeons.length).toBeGreaterThan(0);
    expect(mirror.events.at(-1)?.seq).toBe(host.events.at(-1)?.seq);
    // The same world is generated from the seed.
    expect(mirror.world.terrainAt(10, 20)).toBe(host.world.terrainAt(10, 20));
  });

  it('a guest draws jumps smoothly between snapshots, and its own at once', () => {
    const world = new World(11);
    const host = new Sim(world, 2);
    const skills = { sight: 4, sixthSense: 4, running: 4 };
    const other = host.addPlayer({ name: 'O', color: 0, skills, pos: { x: 10, z: 10 } });
    const me = host.addPlayer({ name: 'M', color: 0, skills, pos: { x: 20, z: 20 } });
    host.step(1 / 60);
    const mirror = new Sim(new World(11));
    const guest = new Guest();
    guest.myId = me.id;
    const send = () => guest.apply(mirror, JSON.parse(JSON.stringify(makeSnapshot(host))));
    send();
    const drawnOther = () => mirror.player(other.id)!.jumpY;
    const drawnMe = () => mirror.player(me.id)!.jumpY;

    // Someone else jumps: between two snapshots their height keeps changing every frame.
    other.input = { ...emptyInput(), jump: true };
    for (let i = 0; i < 3; i++) host.step(1 / 60);
    send();
    const heights = [drawnOther()];
    for (let i = 0; i < 4; i++) {
      guest.smooth(mirror, 1 / 60);
      heights.push(drawnOther());
    }
    for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1]);
    // ... and they come down on their own.
    for (let i = 0; i < 60; i++) guest.smooth(mirror, 1 / 60);
    expect(drawnOther()).toBe(0);

    // Our own jump starts the moment we press it, and a snapshot from before the host saw it does not undo it.
    guest.smooth(mirror, 1 / 60, { ...emptyInput(), jump: true });
    guest.smooth(mirror, 1 / 60);
    const up = drawnMe();
    expect(up).toBeGreaterThan(0);
    send();
    expect(drawnMe()).toBe(up);
    for (let i = 0; i < 20; i++) guest.smooth(mirror, 1 / 60);
    expect(drawnMe()).toBeGreaterThan(up);
    expect(drawnMe()).toBeLessThanOrEqual(JUMP_HEIGHT + 1e-9);
    for (let i = 0; i < 60; i++) guest.smooth(mirror, 1 / 60);
    expect(drawnMe()).toBe(0);

    // Pressed again right after landing, while the host still has us in the air: drawn at once.
    me.input = { ...emptyInput(), jump: true };
    for (let i = 0; i < 3; i++) host.step(1 / 60);
    send();
    guest.smooth(mirror, 1 / 60, { ...emptyInput(), jump: true });
    expect(drawnMe()).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) host.step(1 / 60);
    for (let i = 0; i < 60; i++) guest.smooth(mirror, 1 / 60);
    expect(drawnMe()).toBe(0);

    // A jump only the host saw (long after ours) is drawn too.
    for (let i = 0; i < Math.ceil((JUMP_AIR_TIME + 1) * 60); i++) guest.smooth(mirror, 1 / 60);
    me.input = { ...emptyInput(), jump: true };
    for (let i = 0; i < 3; i++) host.step(1 / 60);
    send();
    expect(drawnMe()).toBeCloseTo(me.jumpY, 6);
    expect(drawnMe()).toBeGreaterThan(0);
  });
});
