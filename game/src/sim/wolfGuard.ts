/**
 * What an AI player does about wolves (the rules are in rules/wolves.ts): what anyone in a town would.
 *
 * - **Close by.** One with a blade or a bow fights them. One without slings a stone at the wolf that comes for it, and runs, to someone
 *   with a weapon if there is one.
 * - **A friend in need.** Whoever sees a wolf hold someone goes for that wolf first, with whatever they have: a stone is enough.
 * - **The howl.** Those who hear that a pack is after a stable, and can leave what they do, go and stand by it. On the way they buy a weapon if they can.
 *   When walls keep the wolves from it, they do not bother.
 */
import { type BotBrain, Lean, lean } from './ai';
import {
  add,
  dist,
  fromHeading,
  onMap,
  Rng,
  scale,
  Vec2,
  within,
} from './math';
import { killsDeer as kills, weaponClass } from './weapons';
import {
  HOWL_RANGE,
  prowls,
  Wolf,
  WolfPack,
  WOLVES_STAY,
} from './wolves';

/** How likely a bot is to come and help when wolves are after a stable (one roll for each pack). */
export const GUARD_WISH: Lean = { peaceful: { solo: 0.35, team: 0.9 }, aggressive: { solo: 0.5, team: 1 } };
/** It sees what wolves do this far off (meters). */
const SEES = 30;
/** One with a weapon takes them on from this close, or from anywhere in sight when it came to help. One without minds them from this close. */
const TAKES_ON = 16;
const MINDS = 10;
/** It goes this far to get a wolf off someone: with a bow, and otherwise (meters). */
const SAVES = { bow: 28, other: 18 };
/** The slingshot is no use on a wolf that is this close already. */
const SLING_FROM = 2.5;
/** Without a weapon it runs to someone who has one, if they are this close (meters). */
const SHELTER = 30;
/** Where they stand around the stable (meters from its middle). */
const POST = 4.5;

export type WolfMove = { do: 'fight'; wolf: Wolf } | { do: 'run'; to: Vec2 } | { do: 'shield'; wolf: Wolf };

export class WolfGuard {
  /** What it rolled for the last pack it heard of. */
  private roll: { pack: number; comes: boolean } | null = null;

  constructor(
    private readonly brain: BotBrain,
    private readonly rng: Rng,
  ) {}

  /** What to do about the wolves around, if anything. */
  react(): WolfMove | null {
    const { sim, player: p } = this.brain;
    if (!sim.wolves.length || p.ghost || p.bones || sim.isStunned(p) || (p.ride && !sim.wagonOf(p))) return null;
    const near = sim.wolves.filter((w) => prowls(w) && within(w.pos, p.pos, SEES) && !sim.wallBetween(p.pos, w.pos)).sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos));
    if (!near.length) return null;
    const armed = kills(p.item);
    const bow = armed && weaponClass(p.item) === 'bow';
    const held = near.find((w) => w.state === 'hold' && within(w.pos, p.pos, bow ? SAVES.bow : SAVES.other));
    if (held && (armed || p.item === 'slingshot')) return { do: 'fight', wolf: held };
    const mine = near.filter((w) => w.prey === p.id && w.state === 'run');
    if (armed) {
      const wolf = mine[0] ?? near.find((w) => w.state !== 'scared') ?? near[0];
      return within(wolf.pos, p.pos, this.pack() ? SEES : TAKES_ON) ? { do: 'fight', wolf } : null;
    }
    const wolf = mine[0] ?? near.find((w) => w.state !== 'scared' && within(w.pos, p.pos, w.state === 'gnaw' && sim.time < w.bold ? MINDS / 2 : MINDS));
    if (!wolf) return null;
    if (p.item === 'shield') return { do: 'shield', wolf };
    const close = dist(wolf.pos, p.pos);
    if (p.item === 'slingshot' && sim.time >= wolf.bold && (p.action || (sim.time >= p.readyAt && close > SLING_FROM))) return { do: 'fight', wolf };
    const friend = sim.players.filter((q) => q !== p && !q.ghost && kills(q.item) && within(q.pos, p.pos, SHELTER) && dist(q.pos, wolf.pos) > 3).sort((a, b) => dist(a.pos, p.pos) - dist(b.pos, p.pos))[0];
    if (friend && dist(friend.pos, p.pos) > 3) return { do: 'run', to: friend.pos };
    return { do: 'run', to: sim.awayFrom(p, near.filter((w) => within(w.pos, p.pos, MINDS + 4))) };
  }

  /** The pack that it helps against now: one that is after a stable around here, and can get to it. */
  private pack(): WolfPack | undefined {
    const { sim, player: p } = this.brain;
    if (!sim.wolfPacks.length || p.ghost || p.bones) return undefined;
    const pack = sim.wolfPacks.find((x) => x.leaves === null && within(x.at, p.pos, HOWL_RANGE) && sim.time - x.since < WOLVES_STAY && !sim.wolfProof(x.at) && sim.canGetTo(p, x.at));
    if (!pack) return undefined;
    if (this.roll?.pack !== pack.id) this.roll = { pack: pack.id, comes: this.rng.next() < lean(GUARD_WISH, this.brain.personality) };
    return this.roll.comes ? pack : undefined;
  }

  /** Whether it is on its way to help, or there. `free`: whether it can leave what it is doing. */
  wants(free: boolean): boolean {
    return free && !this.brain.player.ride && !!this.pack();
  }

  /** Whether it should get a weapon for that. */
  get needsWeapon(): boolean {
    return this.brain.player.carried === null && !!this.pack();
  }

  /** Where it stands by the stable, each on a side of its own, a little toward where they come from. */
  post(): Vec2 | null {
    const { sim, player: p } = this.brain;
    const pack = this.pack();
    if (!pack) return null;
    const around = (r: number) => onMap(add(pack.at, scale(fromHeading(p.id * 2.4), r)));
    const spot = [POST, POST + 1.5, POST + 3].map(around).find((s) => !sim.world.blocked(s) && !sim.wallBetween(pack.at, s));
    return spot ?? pack.at;
  }
}
