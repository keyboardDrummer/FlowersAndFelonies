import type { ExpenseKind } from './sim/shares';
import type { Player, Sim } from './sim/sim';

/** The coins you have, at the top of a window where you spend them on this; and what there is with your guild, if it shares that. */
export const purseHtml = (sim: Sim, me: Player, kind: ExpenseKind) =>
  `<div class="coins">◉ <b>${me.coins}</b> coins${sim.sharers(me, kind).length > 1 ? `<br><small>shared cost: ◉ ${sim.funds(me, kind)} with your guild</small>` : ''}</div>`;
