/** What the screen says about storm kites (see sim/kites.ts). */
import { escapeHtml } from './buildings/format';
import { helps } from './sim/kites';
import { Player, Sim } from './sim/sim';
import { stormPos, STORMS } from './sim/storm';

/** The prompt close to a storm: how to fly a kite, and with one up, what it does. Empty when there is nothing to say. */
export function kiteText(sim: Sim, me: Player): string {
  if (me.kite === null) {
    const s = sim.kiteStorm(me);
    if (!s) return '';
    const n = sim.fliers(s).length;
    const who = n ? `: ${n === 1 ? `${escapeHtml(sim.fliers(s)[0].name)} is` : `${n} others are`} flying one` : '';
    const { name, kites } = STORMS[s.kind];
    return `<kbd>Y</kbd> flies your kite: ${kites > 1 ? `with ${kites} or more on one side you pull this ${name} along` : `you can pull this ${name} along on your own`}${who}`;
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
    return `<b>The storm follows you</b>${list ? ` and ${list}` : ''}: walk on ahead of it, together · ${down}`;
  }
  if (moves) return `<span class="warn">The others pull harder</span>: the storm goes their way · ${down}`;
  const { name, kites } = STORMS[s.kind];
  if (others.length + 1 >= kites && others.length) return `<span class="warn">You pull different ways</span>: ${kites > 1 ? 'stand close together on one side of the storm' : 'someone on the other side holds it back'} · ${down}`;
  if (kites > 1) return `<span class="warn">Not enough kites</span>: a ${name} takes ${kites} on one side, and there ${others.length ? `are ${others.length + 1}` : 'is only yours'} · ${down}`;
  return `<span class="warn">The storm does not follow</span>: step out from under its middle · ${down}`;
}
