/** What the screen says about storm kites (see sim/kites.ts). */
import { escapeHtml } from './buildings/format';
import { helps, KITE_METERS } from './sim/kites';
import { Player, Sim } from './sim/sim';
import { stormPos } from './sim/storm';

/** The prompt close to a storm: how to fly a kite, and with one up, what it does. Empty when there is nothing to say. */
export function kiteText(sim: Sim, me: Player): string {
  if (me.kite === null) {
    const s = sim.kiteStorm(me);
    if (!s) return '';
    const n = sim.fliers(s).length;
    const who = n ? `: ${n === 1 ? `${escapeHtml(sim.fliers(s)[0].name)} is` : `${n} others are`} flying one` : '';
    return `<kbd>Y</kbd> flies your kite: with two or more on one side you pull the storm along${who}`;
  }
  const s = sim.storms.find((x) => x.id === me.kite);
  if (!s) return '';
  const c = stormPos(s, sim.time);
  const { sum, moves } = sim.pull(s);
  const others = sim.fliers(s).filter((p) => p !== me);
  const down = '<kbd>Y</kbd> takes your kite down';
  if (moves && helps(c, sum, me.pos)) {
    const mates = others.filter((p) => helps(c, sum, p.pos)).map((p) => escapeHtml(p.name));
    const list = mates.length > 2 ? `${mates.length} others` : mates.join(' and ');
    return `<b>The storm follows you</b>${list ? ` and ${list}` : ''}: walk on ahead of it, together · +${sim.pay.kite} every ${KITE_METERS} m · ${down}`;
  }
  if (moves) return `<span class="warn">The others pull harder</span>: the storm goes their way · ${down}`;
  if (others.length) return `<span class="warn">You pull different ways</span>: stand on the same side of the storm · ${down}`;
  return `<span class="warn">One kite is not enough</span>: someone else has to fly one on your side of the storm · ${down}`;
}
