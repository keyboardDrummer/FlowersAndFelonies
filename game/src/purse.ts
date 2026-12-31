import type { ExpenseKind } from './sim/shares';
import type { Player, Sim } from './sim/sim';

/** The coins you have, at the top of a window where you spend them on this; and what is in the bank of your guild, if that pays for it. */
export const purseHtml = (sim: Sim, me: Player, kind: ExpenseKind) => {
  const g = sim.sharedBy(me, kind);
  return `<div class="coins">◉ <b>${me.coins}</b> coins${g ? `<br><small>the guild bank pays first: ◉ ${g.bank ?? 0}</small>` : ''}</div>`;
};
