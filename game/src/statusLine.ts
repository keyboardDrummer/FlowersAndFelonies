/**
 * The line at the top of the screen: what this is, the one thing to do, and a number or two.
 *
 * It is meant to be read at a glance, so it stays one short line (test/statusLine.test.ts checks that), and the same
 * situation always gives the same line. Why, how far exactly and the exceptions are in the manual: every line names the
 * part of it that tells more, and H opens it there.
 */
import { BULLS, MEAT_SECONDS, running } from './sim/bull';
import { Cow, COW_CROWDS, drivable } from './sim/cattle';
import { HOWL_RANGE, prowls } from './sim/wolves';
import { CHALLENGE_BALL_TEAM, CHALLENGE_HERD_TEAM, CHALLENGE_PAY } from './sim/challenge';
import { bonesText } from './bones';
import { clock, escapeHtml } from './buildings/format';
import { golfNear, golfStatus } from './golfing';
import type { ManualPlace } from './manual';
import type { Bike } from './sim/bike';
import { Crate, crateName } from './sim/crates';
import { CrownSpot } from './sim/crown';
import {
  alive,
  calm,
  DEER_SIGHT,
  deerWatches,
  POINT_BLANK,
  POINT_BLANK_CALM,
} from './sim/herding';
import { dist, Vec2 } from './sim/math';
import { burstsIn, MUSHROOM_PICK_TIME, MUSHROOM_TREMBLE } from './sim/mushrooms';
import {
  ballMultiplier,
  compassDir,
  Player,
  ShootGame,
  Sim,
} from './sim/sim';
import { WAGON_CRATES } from './sim/wagon';
import {
  killsDeer,
  WEAPON_WORN_SECONDS,
  weaponClass,
  weaponSpec,
} from './sim/weapons';

export interface StatusLine {
  html: string;
  /** Where the manual tells more. */
  more: ManualPlace;
}

const line = (page: string, at: string | undefined, ...parts: (string | false | undefined)[]): StatusLine => ({
  html: parts.filter(Boolean).join(' · '),
  more: { page, at },
});
const warn = (text: string) => `<span class="warn">${text}</span>`;
/** After the name of a game that is harder now, and pays more (see sim/challenge.ts). */
const times = (hard: boolean) => (hard ? ` <b class="challenge">×${CHALLENGE_PAY}</b>` : '');
const until = (sim: Sim, t: number) => clock(Math.max(0, Math.ceil(t - sim.time)));
const meters = (me: Player, at: Vec2) => Math.round(dist(me.pos, at));

/** How far something is, and which way. */
export const whereFrom = (me: Player, at: Vec2) => `${meters(me, at)} m ${compassDir(me.pos, at)}`;

/** The towns that buy this crate, those that pay the most first. */
export const crateBuyers = (sim: Sim, c: Crate) =>
  sim
    .crateBuyers(c)
    .map((t) => ({ name: t.town ?? '', pos: t.pos, pay: sim.cratePay(c, t.pos) }))
    .sort((a, b) => b.pay - a.pay);

const pigeonsLeft = (sim: Sim, g: ShootGame) =>
  g.pigeonIds.filter((id) => {
    const pg = sim.pigeon(id);
    return !!pg && (pg.state === 'perched' || pg.state === 'sky' || (pg.state === 'flying' && !pg.leaving));
  }).length;

/** What the line at the top says now. */
export function statusLine(sim: Sim, me: Player): StatusLine {
  const s = activity(sim, me);
  // A duel goes on in the background, whatever else you are doing.
  const foe = me.duel && !me.ghost ? sim.duelFoe(me) : undefined;
  if (me.duel && foe) s.html += ` · <b class="devil">Duel</b>: ${escapeHtml(foe.name)} ${until(sim, me.duel.until)}`;
  return s;
}

function activity(sim: Sim, me: Player): StatusLine {
  if (me.bones) return line('bones', undefined, bonesText(sim, me));
  if (me.ghost) return ghostLine(sim, me);
  const wolves = wolfLine(sim, me);
  if (wolves) return wolves;
  if (me.quest) return questLine(sim, me);
  const crate = sim.crateOf(me);
  if (crate) return crateLine(sim, me, crate);
  const wagon = sim.wagonOf(me);
  if (wagon) return wagonLine(sim, me, wagon);
  const bull = bullLine(sim, me);
  if (bull) return bull;
  const cattle = cattleLine(sim, me);
  if (cattle) return cattle;
  // Sneaking up on deer: when to move and when to keep still matters more than what else is around.
  const stalking = me.sneaking && killsDeer(me.item) && sim.deer.some((d) => calm(d) && dist(me.pos, d.pos) <= DEER_SIGHT);
  const crown = sim.crownNear(me);
  if (crown && (me.crown || !stalking)) return crownLine(sim, me, crown);
  if (stalking) return deerLine(sim, me) ?? idleLine(sim, me);
  const golf = golfNear(sim, me);
  if (golf) return line('sports', 'golf', golfStatus(sim, me, golf));
  const shoot = sim.rangeOf(me)?.game;
  if (shoot) return pigeonLine(sim, me, shoot);
  return keepUpLine(sim, me) ?? mushroomLine(sim, me) ?? deerLine(sim, me) ?? flowerLine(sim, me) ?? idleLine(sim, me);
}

function ghostLine(sim: Sim, me: Player): StatusLine {
  const killer = sim.canTakeRevenge(me) ? sim.player(me.revengeOn!) : undefined;
  return line(
    'quests',
    'ghosts',
    '<b>Ghost</b>',
    'find a cyan <span class="revive">revival totem</span>, <kbd>Q</kbd> shows the way',
    killer && `<kbd>T</kbd>: <b class="devil">revenge</b> on ${escapeHtml(killer.name)}`,
  );
}

function questLine(sim: Sim, me: Player): StatusLine {
  const q = me.quest!;
  const left = until(sim, q.until);
  // What stops you from doing what it is about.
  const cannot =
    me.crate !== null ? warn('put the crate down first: <kbd>E</kbd>')
    : !sim.handsFree(me) ? warn('you cannot attack from here')
    : !me.carried ? warn('you need a weapon: buy one at a shop')
    : undefined;
  // A shield takes weapons, but does not kill.
  const cannotKill = cannot ?? (me.carried === 'shield' ? warn('a shield does not kill: you need a weapon') : undefined);
  if (q.kind === 'revenge') {
    const foe = sim.revengeFoe(me);
    const name = foe ? escapeHtml(foe.name) : 'nobody';
    return line(
      'quests',
      'revenge',
      `<b class="devil">Revenge</b> on ${name} ${left}`,
      cannotKill ?? `kill them for up to ${sim.revengePay(me.pos, q.robbedOf)} coins`,
      '<kbd>Q</kbd> shows the way',
    );
  }
  if (q.kind === 'law')
    return line('quests', 'law', `<b class="law">The law</b> ${left}`, cannotKill ?? 'kill who is wanted, for the fine', `${q.count} so far · <kbd>Q</kbd> shows the way`);
  if (q.kind === 'survival') {
    const payers = sim.taxpayers(sim.survivalGroup(me)).length;
    return line('quests', 'nobility', `<b class="survival">Nobility</b> ${left}`, payers ? 'stay near people: they pay you' : warn('nobody near to pay you: go where people are'), `<b>+${q.count}</b> so far`);
  }
  if (q.kind === 'devil') {
    const pack = sim.packOf(me).length > 1;
    return line('quests', 'devil', `<b class="devil">${pack ? 'Pack of devils' : 'Devil'}</b> ${left}`, cannotKill ?? 'kill players for their coins', `${q.count} kill${q.count === 1 ? '' : 's'}`);
  }
  if (q.kind === 'thief') return line('sneaking', 'pockets', `<b class="thief">Thief</b> ${left}`, 'sneak up behind someone and hold <kbd>E</kbd>: no crime now', `<b>+${q.count}</b> so far`);
  return line('quests', 'angel', `<b class="angel">Angel</b> ${left}`, cannot ?? 'kill or disarm devils, with red horns', `${q.count} so far`);
}

function crateLine(sim: Sim, me: Player, c: Crate): StatusLine {
  const [best] = crateBuyers(sim, c);
  return line(
    'shacks',
    'trade',
    `<b class="crate">${escapeHtml(c.town)} ${c.goods}</b>`,
    best ? `bring it to ${escapeHtml(best.name)}, ${whereFrom(me, best.pos)}: <b>+${best.pay}</b>` : warn('no other town to bring it to now'),
  );
}

/** Driving a wagon: the nearest town that wants some of what is on it, and what it pays for that. */
function wagonLine(sim: Sim, me: Player, b: Bike): StatusLine {
  const load = sim.cratesOn(b);
  const towns = new Map<string, { name: string; pos: Vec2; pay: number; n: number }>();
  // (What nobody in particular wants any more goes to whoever pays the most.)
  for (const c of load) {
    const [best] = crateBuyers(sim, c);
    if (!best) continue;
    const t = towns.get(best.name) ?? { ...best, pay: 0, n: 0 };
    towns.set(best.name, { ...t, pay: t.pay + best.pay, n: t.n + 1 });
  }
  const [next, ...others] = [...towns.values()].sort((a, z) => dist(me.pos, a.pos) - dist(me.pos, z.pos));
  return line(
    'shacks',
    'wagon',
    `<b class="crate">Wagon</b> ${load.length} of ${WAGON_CRATES}`,
    !load.length ? 'load crates at a town square'
    : next ? `bring ${next.n} to ${escapeHtml(next.name)}, ${whereFrom(me, next.pos)}: <b>+${next.pay}</b>`
    : warn('no town wants these now'),
    others.length > 0 && `${others.length} more town${others.length > 1 ? 's' : ''}`,
  );
}

/** What E does for the driver of a wagon, before what X does. */
export function wagonPrompt(sim: Sim, me: Player, b: Bike): string {
  const c = sim.loadableCrate(me);
  if (c) {
    const [best] = crateBuyers(sim, c);
    return `<kbd>E</kbd>: load a ${escapeHtml(crateName(c))}${best ? ` · <b>+${best.pay}</b> in ${escapeHtml(best.name)}` : ''} · `;
  }
  return sim.wagonOf(me) === b && sim.cratesOn(b).length >= WAGON_CRATES ? 'the wagon is full · ' : '';
}

/** Around a coin magnet: for the thief who wears it, and for whoever is after them. */
function crownLine(sim: Sim, me: Player, c: CrownSpot): StatusLine {
  const say = (...parts: string[]) => line('sports', 'magnet', `<b class="crown">Telekleptomania</b>${c.until === null ? '' : ` ${until(sim, c.until)}`}`, ...parts);
  const loot = `loot <b>◉ ${c.purse ?? 0}</b>`;
  if (me.crown) {
    if (sim.time < me.crown.glintUntil) return say(warn('everyone sees you! Get ready to dash'));
    if (sim.isVeiled(me)) return say(`nobody sees you for <b>${Math.ceil(me.crown.veilUntil - sim.time)} s</b>: dash away`);
    const what = sim.crownLingers(c) ? warn('it stopped stealing: move on') : sim.crownPay(c) ? 'stealing: stay close to people' : warn('sneak closer to people');
    return say(what, loot, `glints in ${Math.max(0, Math.ceil(c.glintAt - sim.time))} s`);
  }
  if (c.wearer === null) return say(`put on the coin magnet, ${whereFrom(me, c.pos)}, and steal coins`);
  const thief = sim.player(c.wearer);
  const name = escapeHtml(thief?.name ?? 'someone');
  if (thief && sim.canSeePlayer(me, thief)) return say(`<b>there is ${name}!</b> Take the magnet: <kbd>E</kbd>`, loot);
  return say(`${name} sneaks around here: look for them`, loot);
}

function pigeonLine(sim: Sim, me: Player, g: ShootGame): StatusLine {
  const what =
    g.leaving ? warn('the flock flies off')
    : !sim.canShootPigeons(me) ? warn('you need the slingshot or a bow')
    : sim.inSky(g) ? warn('wait for them to land')
    : 'shoot together with others';
  return line('sports', 'pigeons', `<b class="shoot">Pigeons</b> ${pigeonsLeft(sim, g)} left`, `you <b>${g.hits[me.id] ?? 0}</b>`, what);
}

function keepUpLine(sim: Sim, me: Player): StatusLine | null {
  const f = sim.fieldOf(me);
  if (!f) return null;
  const hard = f.balls.length ? f.balls.some((b) => b.hard) : sim.challenged(f.arena.center);
  const say = (...parts: string[]) => line('sports', 'keepup', `<b class="keepup">Keep-up</b>${times(hard)}`, ...parts);
  // The ball that comes down soonest, of those you may touch.
  const b = f.balls.filter((x) => x.lastTouch !== me.id && x.before !== me.id).sort((x, y) => dist(x.pos, x.target) - dist(y.pos, y.target))[0];
  if (b) return say('<b>jump</b> into the ball', b.lastTouch < 0 ? 'the first catch pays' : `next <b>+${ballMultiplier(b.streak) * sim.coopPay('pass', b.pos, !!b.hard)}</b>`);
  if (f.balls.length) return say(warn(hard ? 'two others have to touch it first' : 'someone else has to catch it now'));
  return say('get a ball at the post, and <b>jump</b> into it', hard ? `it takes ${CHALLENGE_BALL_TEAM}` : `${f.reserve} left`);
}

function mushroomLine(sim: Sim, me: Player): StatusLine | null {
  const m = sim.mushrooms.filter((x) => sim.noticesMushroom(me, x)).sort((a, b) => dist(me.pos, a.pos) - dist(me.pos, b.pos))[0];
  if (!m) return null;
  const left = burstsIn(m, sim.time);
  const bursts = `bursts in ${Math.ceil(left)} s`;
  return line(
    'sports',
    'mushrooms',
    `<b class="mushroom">Mushroom</b> worth <b>${sim.mushroomPay(m)}</b>, rising`,
    left < MUSHROOM_TREMBLE ? warn(bursts) : bursts,
    left < MUSHROOM_PICK_TIME && me.pickTarget !== m.id && warn('too late to pick it'),
  );
}

function deerLine(sim: Sim, me: Player): StatusLine | null {
  const herd = sim.deer.filter((d) => alive(d) && sim.canSeeDeer(me, d));
  if (!herd.length) return null;
  const say = (...parts: string[]) => line('sports', 'deer', ...parts);
  const hard = herd.some((d) => sim.challenged(d.pos));
  const deer = `<b class="deer">Deer</b>${times(hard)}`;
  const near = Math.round(Math.min(...herd.map((d) => dist(me.pos, d.pos))));
  const armed = killsDeer(me.item);
  const bow = weaponClass(me.item) === 'bow';
  const unaware = herd.every(calm);
  if (herd.some((d) => d.state === 'cornered')) return say('<b class="deer">Cornered!</b>', armed ? `strike a deer, or shoot from within ${POINT_BLANK} m` : 'keep the circle tight, for someone with a bow or blade');
  if (!armed) return say(`${deer} ${near} m`, 'you need a bow or a blade');
  if (near < (hard ? POINT_BLANK : POINT_BLANK_CALM) && bow && unaware) return say(`${deer} ${near} m`, '<b>close enough: shoot!</b>');
  if (unaware && me.sneaking && herd.some((d) => deerWatches(d, me, hard))) return say(`<b class="deer">Don't move!</b> A deer looks your way`);
  if (unaware && me.sneaking && near <= DEER_SIGHT) return say(`<b class="deer">Go on!</b> They have their backs to you`, `${near} m`);
  return say(`${deer} ${near} m`, hard ? `surround them with ${CHALLENGE_HERD_TEAM}` : 'surround them with 3, or sneak up: <kbd>C</kbd>');
}

/** A bull on the run, or its meat: what you can do about it from where you are. */
function bullLine(sim: Sim, me: Player): StatusLine | null {
  const say = (...parts: string[]) => line('sports', 'bulls', ...parts);
  const b = sim.bulls.find((x) => running(x) && sim.noticesCow(me, x));
  if (b) {
    const spec = BULLS[b.size];
    const name = `<b class="cattle">${spec.name[0].toUpperCase()}${spec.name.slice(1)}</b>`;
    const arrows = `<b>${b.arrows.length} of ${spec.arrows}</b> arrows in it`;
    if (sim.onLookout(me)) return say(name, whereFrom(me, b.pos), 'blow the horn, <kbd>F</kbd>');
    if (!sim.bike(me.ride?.vehicle ?? -1)) return say(name, whereFrom(me, b.pos), 'faster than you: get a bike');
    return say(name, me.ride!.seat === 'driver' ? 'ride beside it' : 'shoot from close by', arrows);
  }
  const meat = me.ghost ? [] : sim.meats.filter((m) => dist(me.pos, m.pos) < 30);
  if (!meat.length) return null;
  return say('<b class="cattle">Meat</b>', `${meat.length} left`, me.ride ? 'get off the bike: <kbd>X</kbd>' : `hold <kbd>E</kbd> for ${MEAT_SECONDS} s`, `<b>+${sim.payAt(meat[0].pos).meat}</b> each`);
}

/** Around a herd of cattle, or seeing one from a tower: where it is, or where to drive it. */
function cattleLine(sim: Sim, me: Player): StatusLine | null {
  let near: Cow | undefined;
  for (const c of sim.cattle) if (drivable(c) && sim.noticesCow(me, c) && (!near || dist(me.pos, c.pos) < dist(me.pos, near.pos))) near = c;
  if (!near) return null;
  const drove = sim.droves.find((d) => d.id === near.drove);
  const say = (...parts: string[]) => line('sports', 'cattle', `<b class="cattle">Cattle</b>${times(!!drove?.hard)}`, ...parts);
  if (me.ride) return say(whereFrom(me, near.pos), 'they pass by: blow the horn, <kbd>F</kbd>');
  const stable = sim.stablesNear(near.pos).sort((a, b) => dist(me.pos, a.pos) - dist(me.pos, b.pos))[0];
  if (!stable) return say(whereFrom(me, near.pos), 'no stable to drive them to');
  const home = drove?.home ?? 0;
  const advice = dist(me.pos, near.pos) < COW_CROWDS ? '<b>too close!</b> nervous cows break out' : 'walk behind them, in a line';
  return say(`to the stable, ${whereFrom(me, stable.pos)}`, advice, home ? `<b>${home} home</b>` : '<kbd>I</kbd>: fence');
}

/** Wolves on their way to a stable around here, or close by: what matters most now. */
function wolfLine(sim: Sim, me: Player): StatusLine | null {
  if (!sim.wolves.length) return null;
  const say = (...parts: (string | false)[]) => line('sports', 'wolves', '<b class="devil">Wolves</b>', ...parts);
  if (sim.holderOf(me)) return say(warn('a wolf has you! Only a friend can get it off'));
  const near = sim.wolves.filter((w) => prowls(w) && sim.noticesCow(me, w)).sort((a, b) => dist(me.pos, a.pos) - dist(me.pos, b.pos));
  const held = near.find((w) => w.state === 'hold');
  if (held) return say(`<b>${escapeHtml(sim.player(held.prey ?? -1)?.name ?? 'someone')} is caught!</b> ${killsDeer(me.item) ? 'Kill the wolf' : 'Sling a stone at the wolf'}`, whereFrom(me, held.pos));
  const pack = sim.wolfPacks.find((p) => p.leaves === null && dist(p.at, me.pos) < HOWL_RANGE);
  if (!pack && !near.length) return null;
  const left = `${near.length} in sight`;
  if (pack && sim.wolfProof(pack.at)) return say('they cannot get through the walls', left);
  const stable = pack && sim.shacks.find((s) => s.id === pack.stable);
  const torn = stable ? sim.wolves.filter((w) => w.pack === pack.id && w.state === 'gnaw').length : 0;
  return say(killsDeer(me.item) ? 'stay together, and strike' : 'get a weapon, and stay together', !!stable && `${torn ? warn(`${torn} at the stable`) : 'the stable'}, ${whereFrom(me, pack!.at)}`, left);
}

function flowerLine(sim: Sim, me: Player): StatusLine | null {
  if (!sim.growingFlowers().some((f) => sim.canSee(me, f))) return null;
  return line('sports', 'flowers', '<b>Flowers</b>', 'hold <kbd>E</kbd> to pick, and follow the bloom');
}

/** Nothing going on: the nearest thing to do, and how to find flowers (which are on no map). */
function idleLine(sim: Sim, me: Player): StatusLine {
  const places: { name: string; at: Vec2 }[] = [];
  for (const r of sim.ranges) if (r.game && !r.game.leaving) places.push({ name: '<span class="shoot">pigeon shoot</span>', at: r.arena.center });
  for (const c of sim.crowns) if (sim.hasCrown(c)) places.push({ name: '<span class="crown">telekleptomania</span>', at: c.known.pos });
  for (const c of sim.golfCourses) if (c.endsAt === null) places.push({ name: '<span class="golf">golf</span>', at: c.tee });
  for (const f of sim.fields) places.push({ name: '<span class="keepup">keep-up</span>', at: f.arena.center });
  for (const c of sim.crates) if (c.slot !== null && sim.crateBuyers(c).length) places.push({ name: '<span class="crate">crates to trade</span>', at: c.pos });
  const near = places.sort((a, b) => dist(me.pos, a.at) - dist(me.pos, b.at))[0];
  // (By tens of meters: a number that changes with every step draws the eye for nothing.)
  const far = near && `${Math.max(10, Math.round(meters(me, near.at) / 10) * 10)} m ${compassDir(me.pos, near.at)}`;
  const wears = me.carried && me.carriedUntil > 0 ? me.carriedUntil - sim.time : Infinity;
  return line(
    'basics',
    undefined,
    near && `<b>Nearest</b>: ${near.name}, ${far}`,
    '<kbd>B</kbd> finds <b>flowers</b>',
    wears < WEAPON_WORN_SECONDS && warn(`your ${weaponSpec(me.carried!)!.name.toLowerCase()} wears out in ${clock(Math.max(0, Math.ceil(wears)))}`),
  );
}
