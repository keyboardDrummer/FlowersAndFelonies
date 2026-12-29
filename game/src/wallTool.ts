import { add, fromHeading, scale } from './sim/math';
import type { WallPlan } from './sim/rules/walls';
import type { Player, PlayerInput, Sim } from './sim/sim';
import { wallCost, WallOrder } from './sim/walls';

/** How far in front of you the next piece goes (meters). */
const AHEAD = 3;
/** The same piece is asked for again after this long (seconds): a guest sees what it built a moment later. */
const AGAIN = 0.6;

/** Building town walls: F or the mouse button held down builds one piece after the other as you walk, E takes one down, Z switches to gates. */
export class WallTool {
  on = false;
  gate = false;
  plan: WallPlan | null = null;
  private asked = '';
  private askedAt = 0;

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
  ) {}

  start() {
    this.on = true;
    this.gate = false;
    this.plan = null;
  }

  stop() {
    this.on = false;
    this.plan = null;
  }

  /** What you point at now. */
  update(yaw: number) {
    this.plan = this.on ? this.sim.wallPlan(this.me, add(this.me.pos, scale(fromHeading(yaw), AHEAD)), this.gate) : null;
  }

  private key(o: WallOrder): string {
    return `${o.a.x},${o.a.z},${o.b.x},${o.b.z},${!!o.gate}`;
  }

  /** What to do this tick. */
  orders(build: boolean, takeDown: boolean): Pick<PlayerInput, 'wall' | 'unwall'> {
    const { plan, sim } = this;
    if (takeDown && plan?.there && sim.decidesOn(this.me, plan.there)) return { unwall: plan.there.id };
    if (!build || !plan?.order || plan.problem) return {};
    const key = this.key(plan.order);
    if (key === this.asked && sim.time - this.askedAt < AGAIN) return {};
    this.asked = key;
    this.askedAt = sim.time;
    return { wall: plan.order };
  }

  /** The line on the screen while you build. */
  prompt(): string {
    const { plan } = this;
    const gate = plan?.order?.gate ?? this.gate;
    const what = plan?.problem && !(plan.there && !plan.order)
      ? `<span class="warn">Not here: ${plan.problem}</span>`
      : `Hold <kbd>F</kbd>/click and walk: ${gate ? 'a gate' : 'wall'} for ◉ ${wallCost(gate || undefined)} a piece`;
    const down = plan?.there && this.sim.decidesOn(this.me, plan.there) ? ' · <kbd>E</kbd>: take this one down' : '';
    return `${what} · <kbd>Z</kbd>: ${this.gate ? 'wall' : 'gate'}${down} · <kbd>X</kbd>: done`;
  }
}
