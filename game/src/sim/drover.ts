/**
 * AI players that drive cattle (see cattle.ts). It is something a guild does together: whoever of it sees the herd says so in the guild
 * chat, or blows the horn of a watchtower by its town, and the others leave their games and come from all over. They drive the herd to the
 * nearest stable by a town of the guild. Others who are close by may lend a hand. The bots of another guild leave a herd to whoever called first,
 * unless it is a person who calls them.
 *
 * They make a line behind the herd, around to both sides, and move up together, with people in the line as part of it. Whoever is
 * closest fetches the cows that stray.
 */
import type { AIDirector, BotBrain, Lean } from './ai';
import { lean } from './ai';
import {
  Cow,
  COW_MINDS,
  COW_SIGHT,
  drivable,
  Drove,
  groupsOf,
  HERD_AT_FLARE,
  middleOf,
} from './cattle';
import {
  add,
  angleDiff,
  dist,
  dot,
  fromHeading,
  heading,
  len,
  norm,
  onMap,
  Rng,
  scale,
  sub,
  Vec2,
  within,
} from './math';
import type { Player } from './sim';
import { compassDir } from './sim';

/** How likely a bot is to come, once it knows of a herd (one roll for each herd). */
export const DROVE_WISH: Lean = { peaceful: { solo: 0.45, team: 0.95 }, aggressive: { solo: 0.1, team: 0.5 } };
/** The chance that it comes when its guild calls. */
export const DROVE_GUILD = 0.95;
/** Those who drive it are heard by others this close to the herd (meters). */
export const DROVE_CALL = 70;
/** At most this many bots on one herd, people in the line included. */
export const DROVERS_MAX = 14;
/** A bot that sees a herd gives people of its guild this long to say it first (seconds). */
export const DROVE_SAY = 4;
/** What people may call it in the chat. */
const ABOUT_CATTLE = /\b(cattle|cows?|herds?)\b/i;
/** With fewer than this many, people included, a herd only scatters: they walk along at a distance until there are enough, but not for ever (seconds). */
export const DROVERS_MIN = 6;
export const DROVERS_WAIT = 75;
const ALONG = 9;
/** They stay this far outside the herd (meters): closer than is wise (see COW_CROWDS), so nervous cows break out and they never bring a whole herd home. And the line reaches this far around to each side (radians). */
const LINE_ROOM = 3;
const LINE_HALF = 1.95;
/** Cows further than this from the middle, compared to most, have strayed (meters). */
const STRAY = 9;
const FETCH = 45;
/** A group this far from the one they are at must be twice as big for them to leave it (meters). */
const GROUP_FAR = 30;
const PLAN_EVERY = 0.25;
/** Who has nothing to do with a herd stays this far outside it: no cow minds them there, not even when they run (meters). */
const PASS_ROOM = COW_MINDS.run + 2;

export interface DroveOrder {
  to: Vec2;
  sprint: boolean;
}

interface Drive {
  members: Set<number>;
  /** The stable it goes to (shack id), and the way there from the herd. */
  stable: number | null;
  path: Vec2[];
  /** The middle of the group of cows they drive. */
  at?: Vec2;
  pathAt: number;
  /** Since when they walk along, and whether they drive it by now. */
  since: number;
  drives: boolean;
  /** Who made up their mind about it, and who did when the guild called. */
  asked: Set<number>;
  told: Set<number>;
  /** The guild that called its people to it, and whether a person did. */
  guild?: number;
  byHuman: boolean;
  /** When a bot of each guild first saw the herd. */
  seenAt: Map<number, number>;
}

export class Drovers {
  /** Off: to measure what they do. */
  on = true;
  /** Whether the others walk around a herd. Off: to measure what that does. */
  aware = true;
  private readonly drives = new Map<number, Drive>();
  private readonly rng: Rng;
  private planAt = 0;
  /** The cows that are together, for those who walk around them: the middle, and how far the furthest is from it. */
  private herds: { pos: Vec2; reach: number }[] = [];

  constructor(
    private readonly ai: AIDirector,
    seed: number,
  ) {
    this.rng = new Rng(seed * 7927 + 3);
  }

  update() {
    const { sim } = this.ai;
    if (sim.time < this.planAt || (!sim.droves.length && !this.drives.size)) return;
    this.planAt = sim.time + PLAN_EVERY;
    for (const [id, drive] of this.drives) {
      if (sim.droves.some((d) => d.id === id)) continue;
      for (const m of drive.members) this.leave(drive, m);
      this.drives.delete(id);
    }
    this.herds = this.aware ? groupsOf(sim.cattle.filter(drivable)).map((g) => middleOf(g)!) : [];
    if (this.on) for (const d of sim.droves) this.lead(d);
  }

  /**
   * Where someone who is not after the cattle walks first, to get to their goal around the herds they see instead of through them.
   * A goal among the cows they just walk to.
   */
  around(p: Player, goal: Vec2): Vec2 {
    const { world } = this.ai.sim;
    for (const { pos, reach } of this.herds) {
      const room = reach + PASS_ROOM;
      if (!within(p.pos, pos, reach + COW_SIGHT) || within(goal, pos, room)) continue;
      const mine = sub(p.pos, pos);
      const way = sub(goal, p.pos);
      // The spot on the way there that is closest to the middle of the herd.
      const k = Math.max(0, Math.min(1, -dot(mine, way) / Math.max(0.01, dot(way, way))));
      if (len(add(mine, scale(way, k))) >= room - 1) continue;
      const from = heading(mine);
      const side = Math.sign(angleDiff(heading(sub(goal, pos)), from)) || 1;
      // The shorter way around, or else the other one.
      for (const turn of [side, -side]) {
        for (const wider of [1, 7]) {
          const to = onMap(add(pos, scale(fromHeading(from + turn * 0.6), room + wider)));
          if (!world.blocked(to)) return to;
        }
      }
    }
    return goal;
  }

  /** Whether cows would mind someone who runs here. */
  nearCows(p: Player): boolean {
    return this.herds.some((h) => within(p.pos, h.pos, h.reach + PASS_ROOM)) && this.ai.sim.cattle.some((c) => drivable(c) && within(c.pos, p.pos, PASS_ROOM));
  }

  private leave(drive: Drive, id: number) {
    drive.members.delete(id);
    const b = this.ai.brainFor(id);
    if (b) b.driving = null;
  }

  private lead(d: Drove) {
    const { sim } = this.ai;
    let drive = this.drives.get(d.id);
    if (!drive) this.drives.set(d.id, (drive = { members: new Set(), stable: null, path: [], pathAt: -99, since: sim.time, drives: false, asked: new Set(), told: new Set(), byHuman: false, seenAt: new Map() }));
    const cows = sim.cattle.filter((c) => c.drove === d.id && drivable(c));
    const middle = middleOf(cows);
    // (Those that broke out are lost: once only they are left, everyone goes back to what they were doing.)
    if (!middle) for (const id of [...drive.members]) this.leave(drive, id);
    if (!middle || (!drive.members.size && !sim.stablesNear(middle.pos).length)) return;
    // The biggest group that is still together, and rather the one they were at: a herd that broke up they bring home group by group.
    let herd = cows;
    let at = middle.pos;
    let most = 0;
    for (const group of groupsOf(cows)) {
      const { pos } = middleOf(group)!;
      const worth = group.length / (1 + (drive.at ? dist(pos, drive.at) / GROUP_FAR : 0));
      if (worth > most) [herd, at, most] = [group, pos, worth];
    }
    drive.at = at;
    this.callGuild(drive, d, cows, at);
    const stable = this.stable(drive, at);
    for (const id of [...drive.members]) if (!stable || !this.ai.brainFor(id)?.freeToDrive(drive.told.has(id))) this.leave(drive, id);
    if (!stable) return;
    this.gather(drive, d, cows, at);
    if (!drive.members.size) {
      drive.since = sim.time;
      drive.drives = false;
      return;
    }
    // Enough of them close by, or people who have begun already.
    const there = [...drive.members].filter((id) => within(sim.player(id)!.pos, at, 40)).length;
    const people = sim.players.filter((p) => p.isHuman && !p.ghost && within(p.pos, at, 28)).length;
    if (there + people >= DROVERS_MIN || sim.drovers(d).some((p) => p.isHuman)) drive.drives = true;
    else if (!drive.drives && sim.time - drive.since > DROVERS_WAIT) {
      for (const id of [...drive.members]) this.leave(drive, id);
      return;
    }

    if (sim.time - drive.pathAt > 2) {
      // (From a cow: the middle of them may be in a stream.)
      const from = herd.reduce((a, b) => (dist(a.pos, at) <= dist(b.pos, at) ? a : b)).pos;
      drive.path = this.ai.nav.findPath(from, stable) ?? [stable];
      drive.pathAt = sim.time;
    }
    while (drive.path.length > 1 && within(at, drive.path[0], 5)) drive.path.shift();
    this.line(drive, herd, cows, at, norm(sub(drive.path[0], at)));
  }

  /** Who calls their guild to it: a person with the horn or in the chat, or else the first bot that sees the herd. */
  private callGuild(drive: Drive, d: Drove, cows: Cow[], at: Vec2) {
    if (drive.byHuman) return;
    const { sim } = this.ai;
    const call = (guild: number, byHuman: boolean) => {
      if (drive.guild !== guild) {
        for (const id of [...drive.members]) this.leave(drive, id);
        drive.stable = null;
        drive.told.clear();
      }
      drive.guild = guild;
      drive.byHuman = byHuman;
    };
    const has = (guild: number | undefined): guild is number => guild !== undefined && sim.guildTowns(guild).length > 0;
    for (const f of sim.flares) {
      const guild = cows.some((c) => within(c.pos, f.pos, HERD_AT_FLARE)) ? sim.watchedTown(f.from)?.guild : undefined;
      if (has(guild)) return call(guild, true);
    }
    const said = sim.chats.find((c) => !c.deed && c.at >= d.since && has(c.guild) && sim.player(c.by)?.isHuman && ABOUT_CATTLE.test(c.text));
    if (said) return call(said.guild, true);
    if (drive.guild !== undefined) return;
    for (const b of this.ai.brains) {
      const p = b.player;
      if (!has(p.guild) || p.ghost || p.bones || !within(p.pos, at, 60) || !cows.some((c) => sim.canSeeCow(p, c))) continue;
      const since = drive.seenAt.get(p.guild) ?? sim.time;
      drive.seenAt.set(p.guild, since);
      if (sim.time - since < DROVE_SAY || lean(DROVE_WISH, b.personality) < 0.3) continue;
      const town = sim.guildTowns(p.guild).sort((x, y) => dist(x.pos, at) - dist(y.pos, at))[0];
      sim.say(p, `Cattle ${Math.round(dist(town.pos, at) / 10) * 10} m ${compassDir(town.pos, onMap(at))} of ${town.town}! Come and drive them home!`);
      return call(p.guild, false);
    }
  }

  /** The stable it goes to: the nearest by a town of the guild that called, or of all, and then that one for as long as it stands. */
  private stable(drive: Drive, at: Vec2): Vec2 | undefined {
    const { sim } = this.ai;
    const all = sim.stablesNear(at);
    const own = all.filter((s) => drive.guild !== undefined && sim.watchedTown(s.pos)?.guild === drive.guild);
    const stables = own.length ? own : all;
    const stable = stables.find((s) => s.id === drive.stable) ?? stables.sort((a, b) => dist(a.pos, at) - dist(b.pos, at))[0];
    drive.stable = stable?.id ?? null;
    return stable?.pos;
  }

  /** Whoever knows of it and feels like it joins, the nearest first. */
  private gather(drive: Drive, d: Drove, cows: Cow[], at: Vec2) {
    const { sim } = this.ai;
    const people = sim.drovers(d).filter((p) => p.isHuman).length;
    if (drive.members.size + people >= DROVERS_MAX) return;
    const called = drive.members.size > 0 || people > 0;
    const ours = (p: Player) => drive.guild !== undefined && p.guild === drive.guild;
    // (Bots of another guild leave it to the one that called.)
    const knows = (p: Player) =>
      ours(p) || ((drive.guild === undefined || p.guild === undefined) && ((called && within(p.pos, at, DROVE_CALL)) || (within(p.pos, at, 60) && cows.some((c) => sim.canSeeCow(p, c)))));
    const strip = sim.world.stripAt(at);
    const free = this.ai.brains.filter((b) => {
      const p = b.player;
      const mine = ours(p);
      return !(mine ? drive.told : drive.asked).has(p.id) && !drive.members.has(p.id) && sim.world.stripAt(p.pos) === strip && b.freeToDrive(mine) && knows(p);
    });
    free.sort((a, b) => dist(a.player.pos, at) - dist(b.player.pos, at));
    for (const b of free) {
      if (drive.members.size + people >= DROVERS_MAX) return;
      const mine = ours(b.player);
      (mine ? drive.told : drive.asked).add(b.player.id);
      if (this.rng.next() < (mine ? DROVE_GUILD : lean(DROVE_WISH, b.personality))) drive.members.add(b.player.id);
    }
  }

  /** Everyone's place: a line around the back of the herd, as seen from where it has to go. */
  private line(drive: Drive, herd: Cow[], cows: Cow[], at: Vec2, way: Vec2) {
    const { sim } = this.ai;
    const back = heading(scale(way, -1));
    const brains = [...drive.members].map((id) => this.ai.brainFor(id)!);
    const free = new Set(brains);
    // Strays first: get behind them, and send them back.
    const strays = cows.filter((c) => !herd.includes(c) || dist(c.pos, at) > this.edge(herd, at, norm(sub(c.pos, at)), c) + STRAY).filter((c) => within(c.pos, at, FETCH));
    for (const c of drive.drives ? strays : []) {
      if (free.size <= Math.max(2, brains.length * 0.6)) break;
      const b = [...free].reduce((x, y) => (dist(x.player.pos, c.pos) <= dist(y.player.pos, c.pos) ? x : y));
      free.delete(b);
      this.order(b, at, onMap(add(c.pos, scale(norm(sub(c.pos, at)), 4))), herd);
    }
    // People stand where they like: they count, and bots take the other places.
    const people = sim.players.filter((p) => p.isHuman && !p.ghost && within(p.pos, at, 28));
    const line = [...[...free].map((b) => ({ b, p: b.player })), ...people.map((p) => ({ b: undefined, p }))]
      .map((x) => ({ ...x, a: angleDiff(heading(sub(x.p.pos, at)), back) }))
      .sort((x, y) => x.a - y.a);
    const half = LINE_HALF * Math.min(1, line.length / 8);
    line.forEach(({ b }, i) => {
      if (!b) return;
      const a = line.length === 1 ? 0 : -half + (2 * half * i) / (line.length - 1);
      const out = fromHeading(back + a);
      // Those behind press on; those at the sides only keep the cows in.
      const room = LINE_ROOM + (Math.abs(a) > 1.1 ? 2 : 0) + (drive.drives ? 0 : ALONG);
      this.order(b, at, onMap(add(at, scale(out, this.edge(herd, at, out) + room))), herd);
    });
  }

  /** How far the herd reaches this way from its middle. */
  private edge(herd: Cow[], at: Vec2, out: Vec2, but?: Cow): number {
    let far = 0;
    for (const c of herd) {
      if (c === but) continue;
      const off = sub(c.pos, at);
      const along = dot(off, out);
      // Of the cows about that way.
      if (along > far && Math.abs(off.x * out.z - off.z * out.x) < 5) far = along;
    }
    return far;
  }

  /** Around the herd rather than through it, and walking when close: running makes them bolt. */
  private order(b: BotBrain, at: Vec2, to: Vec2, herd: Cow[]) {
    const p = b.player;
    const mine = sub(p.pos, at);
    const goal = sub(to, at);
    const turn = angleDiff(heading(goal), heading(mine));
    if (Math.abs(turn) > 0.8 && dist(p.pos, at) < 40) {
      const out = fromHeading(heading(mine) + Math.sign(turn) * 0.6);
      to = onMap(add(at, scale(out, this.edge(herd, at, out) + 9)));
    }
    const close = herd.some((c) => within(c.pos, p.pos, 10));
    b.driving = { to, sprint: !close && dist(p.pos, to) > 6 && p.stamina > 1 };
  }
}
