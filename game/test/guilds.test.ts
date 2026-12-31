import { describe, expect, it } from 'vitest';
import { makeSnapshot, sanitizeInput } from '../src/net';
import { startPlaytest } from '../src/playtest';
import { add, v } from '../src/sim/math';
import {
  CHAT_EVERY,
  CHAT_KEPT,
  CHAT_MAX,
  emptyInput,
  GUILD_NAMES,
  Player,
  PlayerInput,
  Sim,
} from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';

const skills = { sight: 4, sixthSense: 4, running: 4 };
const DT = 1 / 30;

/** Two towns, and two people at the square of the first, which is Ann's. */
function setup(zone = 'start') {
  const sim = new Sim(new World(7, undefined, zoneOf(zone)), 5, { storms: [] });
  sim.shacks.length = sim.totems.length = 0;
  const at = sim.findTotemSpot();
  const player = (name: string, dx: number, isHuman = true) => sim.addPlayer({ name, color: 0, skills, isHuman, pos: add(at, v(dx, 0)) });
  const [ann, bea] = [player('Ann', 1), player('Bea', -1)];
  const east = sim.placeShack('town', at, 0, ann, [], undefined, 'East');
  const west = sim.placeShack('town', add(at, v(80, 0)), 0, undefined, [], undefined, 'West');
  return { sim, ann, bea, east, west, player };
}
/** The same, with both in the Night Owls. */
function owls(zone?: string) {
  const s = setup(zone);
  press(s.sim, s.ann, { guild: { found: 'Night Owls' } });
  press(s.sim, s.bea, { guild: { join: s.ann.guild! } });
  expect(s.sim.guildMembers(s.ann.guild!)).toEqual([s.ann, s.bea]);
  return s;
}
function press(sim: Sim, p: Player, i: Partial<PlayerInput>) {
  p.input = { ...emptyInput(), ...i };
  sim.step(DT);
  p.input = emptyInput();
}
const wait = (sim: Sim, seconds: number) => {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
};
const said = (sim: Sim, p: Player) => sim.chats.filter((c) => c.guild === p.guild && !c.deed).map((c) => `${c.name}: ${c.text}`);

describe('a guild', () => {
  it('is founded anywhere, and gets the towns its founder built', () => {
    const { sim, ann, east, west } = setup();
    ann.pos = add(west.pos, v(20, 0));
    press(sim, ann, { guild: { found: 'Night Owls' } });
    expect(sim.guildOf(ann)?.name).toBe('Night Owls');
    expect(sim.guildTowns(ann.guild!)).toEqual([east]);
  });

  it('needs a name of its own', () => {
    const { sim, ann, bea } = setup();
    press(sim, ann, { guild: { found: 'Night Owls' } });
    press(sim, bea, { guild: { found: 'night owls' } });
    expect([sim.guilds.length, bea.guild]).toEqual([1, undefined]);
  });

  it('is joined near someone in it or at its town, and nowhere else', () => {
    const { sim, ann, bea, east, player } = setup();
    press(sim, ann, { guild: { found: 'Night Owls' } });
    const { guild } = ann;
    ann.pos = add(east.pos, v(60, 0));
    press(sim, bea, { guild: { join: guild } });
    expect(bea.guild).toBe(guild);
    const [cas, dee] = [player('Cas', 30), player('Dee', 62)];
    press(sim, cas, { guild: { join: guild } });
    press(sim, dee, { guild: { join: guild } });
    expect([cas.guild, dee.guild]).toEqual([undefined, guild]);
  });

  it('goes on without its town, keeps a town its builder leaves, and ends with neither', () => {
    const { sim, ann, bea, east } = owls();
    const { guild } = ann;
    press(sim, ann, { guild: { leave: true } });
    expect([ann.guild, east.guild]).toEqual([undefined, guild]);
    while (sim.shacks.includes(east)) sim.hitShack(east, undefined, 'axe');
    wait(sim, 1.2);
    expect([sim.guildOf(bea)?.name, sim.guildTowns(guild!)]).toEqual(['Night Owls', []]);
    press(sim, bea, { say: 'we go on' });
    press(sim, bea, { guild: { leave: true } });
    wait(sim, 1.2);
    expect([sim.guilds, sim.chats]).toEqual([[], []]);
  });

  it('owns the towns its people build', () => {
    const { sim, bea, east } = owls();
    bea.coins = 1000;
    for (let k = 0; k < 200 && (!k || sim.buildProblem(bea, 0, 'town')); k++) bea.pos = sim.world.findLand(sim.rng, east.pos, 160, 230);
    press(sim, bea, { build: { kind: 'town', turn: 0, town: 'North' }, face: 0 });
    expect(sim.guildTowns(bea.guild!).map((s) => s.town)).toEqual(['East', 'North']);
  });

  it('decides which side its people are on where villages are at war', () => {
    const { sim, ann, bea, west, player } = owls('warzone');
    wait(sim, 1.2);
    expect([ann.village, bea.village]).toEqual(['East', 'East']);
    const cas = player('Cas', 30);
    const shop = sim.placeShack('boots', add(west.pos, v(0, 9)), 0, player('Owner', 40, false));
    sim.sideWith(ann, shop);
    sim.sideWith(cas, shop);
    expect([ann.village, cas.village]).toEqual(['East', 'West']);
  });

  it('is made by an AI player that builds a town, and has those of its village at war', () => {
    const { sim, west, player } = setup('warzone');
    const [bot, other] = [player('Bot', 70, false), player('Other', 75, false)];
    west.owner = bot.id;
    sim.placeShack('boots', add(west.pos, v(0, 9)), 0, bot);
    other.village = 'West';
    wait(sim, 1.2);
    expect(GUILD_NAMES).toContain(sim.guildOf(west)?.name);
    expect([bot.guild, other.guild]).toEqual([west.guild, west.guild]);
  });
});

describe('the guild playtest', () => {
  it('puts you at the town of a guild with people, still in none', () => {
    const sim = new Sim(new World(7), 5);
    const { me } = startPlaytest('guild', sim, { humanName: 'You', humanSkills: skills, humanTag: null });
    const { guild } = sim.squareAt(me)!;
    expect(me.guild).toBeUndefined();
    expect(sim.guildMembers(guild!).length).toBeGreaterThan(3);
    press(sim, me, { guild: { join: guild } });
    expect(me.guild).toBe(guild);
  });
});

describe('the guild chat', () => {
  it('goes to your guild, and to nobody without one', () => {
    const { sim, ann, bea, east } = setup();
    press(sim, ann, { say: 'anyone?' });
    expect(sim.chats).toEqual([]);
    press(sim, ann, { guild: { found: 'Night Owls' } });
    press(sim, bea, { guild: { join: ann.guild } });
    bea.pos = add(east.pos, v(60, 0));
    press(sim, ann, { say: 'come home' });
    press(sim, bea, { say: 'on my way' });
    expect(said(sim, ann)).toEqual(['Ann: come home', 'Bea: on my way']);
    expect(JSON.stringify(makeSnapshot(sim))).toContain('on my way');
  });

  it('keeps the last lines of each guild, and nobody can flood it', () => {
    const { sim, ann } = owls();
    press(sim, ann, { say: 'one' });
    press(sim, ann, { say: 'two' });
    expect(said(sim, ann)).toEqual(['Ann: one']);
    for (let i = 0; i < CHAT_KEPT + 5; i++) {
      wait(sim, CHAT_EVERY);
      press(sim, ann, { say: `${i}` });
    }
    expect(sim.chats.length).toBe(CHAT_KEPT);
    expect(sim.chats.at(-1)!.text).toBe(`${CHAT_KEPT + 4}`);
  });

  it('takes only clean text and orders from other browsers', () => {
    const clean = (i: object) => sanitizeInput(emptyInput(), { ...emptyInput(), ...i } as PlayerInput);
    expect(clean({ say: `  a\n\u202eb ${'x'.repeat(500)}` }).say).toBe(`a b ${'x'.repeat(CHAT_MAX - 4)}`);
    expect(clean({ say: { a: 1 } })).not.toHaveProperty('say');
    expect(clean({ guild: { found: ' Owls\n', join: 3, x: 1 } }).guild).toEqual({ found: 'Owls' });
    for (const guild of ['Owls', { join: 'x' }, { found: '  ' }, null]) expect(clean({ guild })).not.toHaveProperty('guild');
  });

  it('tells where to look when the horn of a watchtower by its town is blown', () => {
    const { sim, ann, east, player } = owls();
    const tower = sim.placeShack('watchtower', add(east.pos, v(12, 0)), 0, ann);
    sim.hornNews(player('Cas', 12), tower.pos, add(east.pos, v(0, -84)));
    const line = sim.chats.at(-1)!;
    expect([line.guild, line.name, line.text]).toEqual([ann.guild, 'Cas', 'blew the horn: look 80 m north of East']);
  });
});
