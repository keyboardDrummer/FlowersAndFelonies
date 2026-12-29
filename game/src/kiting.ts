/** What the screen says about storm kites (see sim/kites.ts). */
import { helps } from './sim/kites';
import { Player, Sim } from './sim/sim';
import { stormPos, STORMS } from './sim/storm';

/** The prompt close to a storm: how to fly a kite, and with one up, what it does. Empty when there is nothing to say. */
export function kiteText(sim: Sim, me: Player): string {
  if (me.kite === null) {
    const s = sim.kiteStorm(me);
    if (!s) return '';
    const { kites } = STORMS[s.kind];
    return `<kbd>Y</kbd>: pull the storm along with a kite${kites > 1 ? ` · ${sim.fliers(s).length} of ${kites} kites` : ''}`;
  }
  const s = sim.storms.find((x) => x.id === me.kite);
  if (!s) return '';
  const c = stormPos(s, sim.time);
  const { sum, moves } = sim.pull(s);
  const others = sim.fliers(s).filter((p) => p !== me);
  const down = '<kbd>Y</kbd>: kite down';
  if (moves && helps(c, sum, me.pos)) {
    return `<b>The storm follows you</b>: walk ahead of it · ${down}`;
  }
  if (moves) return `<span class="warn">The others pull harder</span> · ${down}`;
  const { kites } = STORMS[s.kind];
  if (others.length + 1 >= kites && others.length) return `<span class="warn">You pull different ways</span>: ${'stand together on one side'} · ${down}`;
  if (kites > 1) return `<span class="warn">Not enough kites</span>: ${others.length + 1} of ${kites} · ${down}`;
  return `<span class="warn">The storm does not follow</span>: step out from under it · ${down}`;
}
