/** Up on a watchtower: what E and F do there, and the picture through the binoculars. (The rules are in sim/rules/lookouts.ts.) */
import type { WorldView } from './render/view';
import type { Player, PlayerInput, Sim } from './sim/sim';
import type { Vec2 } from './sim/math';

/** E takes the binoculars up or puts them away; with them up, F or a click blows the horn about the spot in the middle. */
export class Lookout {
  private held = false;

  apply(sim: Sim, me: Player, view: WorldView | null, i: PlayerInput): PlayerInput {
    const pressed = i.interact && !this.held;
    this.held = i.interact;
    if (!sim.onLookout(me)) return i;
    const spying = !!me.ride!.spying;
    const out: PlayerInput = { ...i, interact: false, ...(pressed ? { spy: !spying } : {}) };
    if (!spying) return out;
    const at: Vec2 | undefined = i.use ? view?.spyTarget() : undefined;
    return { ...out, use: false, hold: false, block: false, ...(at ? { horn: at } : {}) };
  }
}

/** The line at the bottom while you are on a tower. */
export function lookoutPrompt(sim: Sim, me: Player, target: Vec2 | undefined): string {
  if (me.ride!.phase === 'on') return 'Climbing up…';
  if (me.ride!.phase === 'off') return 'Climbing down…';
  if (!me.ride!.spying) return '<kbd>E</kbd>: binoculars · <kbd>X</kbd>: climb down';
  const tower = sim.towerOf(me);
  const wait = tower ? Math.ceil(sim.hornWait(tower)) : 0;
  const horn = `<kbd>F</kbd>: blow the horn, flare here${wait ? ` <small>(in ${wait} s)</small>` : target ? '' : ' <small>(too far)</small>'}`;
  const marked = sim.marking(me);
  const marks = marked ? `<b>${marked}</b> marked on the town's map · ` : '';
  return `${marks}${horn} · <kbd>E</kbd>: put away`;
}
